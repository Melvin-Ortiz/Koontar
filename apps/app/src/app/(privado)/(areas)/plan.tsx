// Plan: el presupuesto del mes (sencillo: un total; completo: por categoría y base cero),
// las metas con su progreso y los SAN. Desde aquí se llega al cierre de mes y a la regalía.
import {
  aMensaje,
  calendarioSan,
  comparar,
  esCero,
  fechas,
  fondoEmergenciaSugerido,
  leerEntrada,
  negar,
  proporcion,
  restar,
  sumar,
} from '@koontar/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Consejo } from '@/features/ayuda/Consejo';
import { GUIAS } from '@/features/ayuda/guias';
import { useRecientes } from '@/features/historia/recientes';
import {
  useAccion,
  useCategorias,
  useMetas,
  usePresupuesto,
  useSanes,
  useSerie,
} from '@/lib/datos';
import { clienteConsultas, releerTodo } from '@/lib/consultas';
import { useEspacio } from '@/lib/espacio';
import { corto } from '@/lib/nombres';
import { porPaginaDe } from '@/lib/paginas';
import { rpc, supabase } from '@/lib/supabase';
import type { Categoria, LineaPresupuesto, PresupuestoMes, San } from '@/lib/tipos';
import {
  Aviso,
  Barra,
  Boton,
  Campo,
  Chips,
  Divisor,
  Enlace,
  Esqueleto,
  Fila,
  FilaInterruptor,
  Insignia,
  Kpi,
  MensajeError,
  Seccion,
  Tarjeta,
  Texto,
  Acciones,
  FichaIcono,
  LineaMontos,
  Reparto,
} from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { Cabecera, EstadoError, EstadoVacio, Hoja, Pantalla, useEmergente } from '@/ui/estructura';
import { hapticos } from '@/ui/hapticos';
import { Pila } from '@/ui/crece';
import { Parejas } from '@/ui/Parejas';
import { esIcono } from '@/ui/iconos';
import { ListaPaginas } from '@/ui/paginas';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

import {
  gastoMensualTipico,
  inicioPeriodo,
  moverPeriodo,
  nombrePeriodo,
  periodoDe,
  porAsignar,
  totalLinea,
} from '@/features/plan/logica';
import { usePlanVigente } from '@/features/ruta/datos';
import { NavegadorMes, Rejilla, TarjetaMeta } from '@/features/plan/ui';

const FRECUENCIA: Record<San['frecuencia'], string> = {
  semanal: 'cada semana',
  quincenal: 'cada quincena',
  mensual: 'cada mes',
};

export default function Plan() {
  const v = useVentana();
  const { hoy, completa } = useEspacio();
  const [periodo, setPeriodo] = useState(periodoDe(hoy));
  const [refrescando, setRefrescando] = useState(false);

  async function refrescar() {
    setRefrescando(true);
    try {
      await Promise.all(
        ['presupuesto', 'metas', 'sanes', 'serie'].map((k) =>
          clienteConsultas.invalidateQueries({ queryKey: [k] }),
        ),
      );
    } finally {
      setRefrescando(false);
    }
  }

  const vigente = usePlanVigente().data;
  const cabecera = <Cabecera titulo="Plan" />;

  const presupuesto = (
    <BloquePresupuesto
      periodo={periodo}
      alCambiarPeriodo={(d) => setPeriodo((p) => moverPeriodo(p, d))}
    />
  );
  const herramientas = (
    <Seccion titulo="Herramientas">
      {vigente ? (
        <>
          <Fila
            icono="trend-down"
            titulo="Salir de deudas"
            subtitulo={
              vigente.seguido && vigente.libreEn
                ? `Tu plan: libre en ${fechas.nombreMes(vigente.libreEn)}`
                : 'Arma tu ruta con una fecha'
            }
            alPresionar={() => router.push('/deudas')}
          />
          <Divisor sangria={70} />
        </>
      ) : null}
      <Fila
        icono="seal-check"
        titulo="Cierre de mes"

        alPresionar={() => router.push('/cierre')}
      />
      <Divisor sangria={70} />
      <Fila
        icono="confetti"
        titulo="Regalía pascual"
        subtitulo="Calcula tu doble sueldo"
        alPresionar={() => router.push('/herramientas/regalia')}
      />
    </Seccion>
  );

  return (
    <Pantalla alRefrescar={() => void refrescar()} refrescando={refrescando}>
      {cabecera}
      <Consejo de="plan" />
      {v.grande ? (
        <Parejas
          minimoDerecha={320}
          izquierda={[presupuesto, completa ? null : herramientas]}
          derecha={[
            <BloqueMetas key="metas" columnas={1} />,
            <BloqueSanes key="sanes" />,
            // Con una línea por categoría, el presupuesto es lo largo: las herramientas van al lado.
            completa ? herramientas : null,
          ]}
        />
      ) : (
        <>
          {presupuesto}
          <BloqueMetas columnas={2} />
          <BloqueSanes />
          {herramientas}
        </>
      )}
    </Pantalla>
  );
}

// ------------------------------------------------------------------ presupuesto

type Edicion = {
  categoriaId: string | null;
  monto: string;
  arrastre: boolean;
  nueva: boolean;
  antes: { monto: string; arrastre: boolean } | null;
};

const NUEVA: Edicion = {
  categoriaId: null,
  monto: '',
  arrastre: false,
  nueva: true,
  antes: null,
};

function BloquePresupuesto({
  periodo,
  alCambiarPeriodo,
}: {
  periodo: string;
  alCambiarPeriodo: (delta: number) => void;
}) {
  const t = useTema();
  const v = useVentana();
  const emergente = useEmergente();
  const { espacio, completa, moneda, hoy, cambiarVista } = useEspacio();
  const q = usePresupuesto(inicioPeriodo(periodo));
  // Sin presupuesto el mes pasado no hay nada que copiar: el botón sería un callejón.
  const antes = usePresupuesto(inicioPeriodo(moverPeriodo(periodo, -1)));
  const hayAnterior = antes.data ? !esCero(antes.data.planificado) : false;
  const cats = useCategorias();
  const { limite } = useLocalSearchParams<{ limite?: string }>();
  const [edicion, setEdicion] = useState<Edicion | null>(() =>
    // Desde los primeros pasos se llega con la hoja abierta: sin buscar otro botón igual.
    limite === '1' ? NUEVA : null,
  );
  const [ingresoAbierto, setIngresoAbierto] = useState(false);

  const copiar = useAccion(() =>
    rpc<number>('copiar_presupuesto', {
      p_espacio: espacio.id,
      p_desde: inicioPeriodo(moverPeriodo(periodo, -1)),
      p_hacia: inicioPeriodo(periodo),
    }),
  );

  async function copiarAnterior() {
    try {
      const n = await copiar.mutateAsync(undefined);
      hapticos.exito();
      emergente(
        n > 0
          ? `Se copiaron ${n} ${n === 1 ? 'categoría' : 'categorías'} de ${nombrePeriodo(moverPeriodo(periodo, -1)).toLowerCase()}.`
          : 'No había nada nuevo que copiar del mes anterior.',
      );
    } catch (e) {
      emergente(aMensaje(e), { error: true });
    }
  }

  const agregar = () => setEdicion(NUEVA);

  const navegador = (
    <NavegadorMes
      periodo={periodo}
      alCambiar={alCambiarPeriodo}
      maximo={moverPeriodo(periodoDe(hoy), 12)}
    />
  );
  const titulo = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: v.grande ? 'nowrap' : 'wrap',
        gap: t.esp.sm,
        // Las flechas del mes son más altas que un título: al lado de Metas empezaría más abajo.
        height: v.grande && t.escalaLetra === 1 ? 32 : undefined,
      }}
    >
      <Texto rol="subtitulo" rolAccesible="header">
        Presupuesto
      </Texto>
      {navegador}
    </View>
  );

  if (q.isPending) {
    return (
      <View style={{ gap: t.esp.md }}>
        {titulo}
        <Esqueleto alto={140} radio={t.radio.lg} />
        {completa ? <Esqueleto alto={260} radio={t.radio.lg} /> : null}
      </View>
    );
  }
  if (q.isError) {
    return (
      <View style={{ gap: t.esp.md }}>
        {titulo}
        <Tarjeta>
          <EstadoError error={q.error} alReintentar={() => void q.refetch()} />
        </Tarjeta>
      </View>
    );
  }
  const d = q.data;
  const sinPlan = esCero(d.planificado) && d.lineas.every((l) => esCero(l.planificado));

  return (
    <View style={{ gap: t.esp.md }}>
      {titulo}
      {completa ? (
        <PresupuestoCompleto
          d={d}
          sinPlan={sinPlan}
          copiando={copiar.isPending}
          alCopiar={hayAnterior ? () => void copiarAnterior() : undefined}
          alEditar={(l) =>
            setEdicion({
              categoriaId: l.categoria_id,
              monto: esCero(l.planificado) ? '' : l.planificado,
              arrastre: l.tiene_arrastre,
              nueva: false,
              antes:
                esCero(l.planificado) && !l.tiene_arrastre
                  ? null
                  : { monto: l.planificado, arrastre: l.tiene_arrastre },
            })
          }
          alAgregar={agregar}
          alEditarIngreso={() => setIngresoAbierto(true)}
          categorias={cats.data ?? []}
        />
      ) : (
        <PresupuestoSencillo
          d={d}
          sinPlan={sinPlan}
          copiando={copiar.isPending}
          alCopiar={hayAnterior ? () => void copiarAnterior() : undefined}
          alAgregar={agregar}
          alVerCategorias={() => cambiarVista('completa')}
        />
      )}
      {edicion ? (
        <HojaAsignar
          periodo={periodo}
          edicion={edicion}
          lineas={d.lineas}
          categorias={cats.data ?? []}
          moneda={moneda}
          alCerrar={() => setEdicion(null)}
        />
      ) : null}
      {ingresoAbierto ? (
        <HojaIngreso
          periodo={periodo}
          actual={d.ingreso_esperado}
          alCerrar={() => setIngresoAbierto(false)}
        />
      ) : null}
    </View>
  );
}

/** Vista sencilla: un solo monto, lo gastado en el mes frente a lo planificado. */
function PresupuestoSencillo({
  d,
  sinPlan,
  copiando,
  alCopiar,
  alAgregar,
  alVerCategorias,
}: {
  d: PresupuestoMes;
  sinPlan: boolean;
  copiando: boolean;
  /** Falta si el mes pasado no tuvo presupuesto. */
  alCopiar?: () => void;
  alAgregar: () => void;
  alVerCategorias: () => void;
}) {
  const t = useTema();
  const { moneda } = useEspacio();
  // Solo cuenta lo gastado donde hay límite: con dos categorías limitadas, el resto no se pasa.
  const conLimite = d.lineas.filter((l) => !esCero(l.planificado));
  const gastado = sumar(conLimite.map((l) => l.gastado));
  const queda = restar(d.planificado, gastado);
  const pasado = comparar(queda, '0') < 0;
  const p = proporcion(gastado, d.planificado);
  return (
    <Tarjeta>
      <View style={{ gap: t.esp.md }}>
        <Kpi
          etiqueta="Gastaste este mes"
          valor={<Monto valor={d.gastos} moneda={moneda} rol="cifraGrande" decimales={false} />}
        />
        {sinPlan ? (
          <>
            <Texto rol="apoyo" tono="suave">
              Todavía sin presupuesto.
            </Texto>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.sm }}>
              {alCopiar ? (
                <Boton
                  icono="copy"
                  etiqueta="Copiar del mes anterior"
                  cargando={copiando}
                  alPresionar={alCopiar}
                />
              ) : (
                <Boton icono="plus" etiqueta="Poner un límite" alPresionar={alAgregar} />
              )}
            </View>
          </>
        ) : (
          <>
            <Barra
              valor={p}
              tono={pasado ? 'peligro' : p >= 0.9 ? 'aviso' : 'primario'}
              etiqueta={`Gastaste el ${Math.round(p * 100)} % de lo planificado`}
            />
            <Reparto>
              <Kpi
                etiqueta="Planificaste"
                valor={<Monto valor={d.planificado} moneda={moneda} decimales={false} />}
              />
              <Kpi
                etiqueta={pasado ? 'Te pasaste por' : 'Te queda'}
                valor={
                  <Monto
                    valor={pasado ? negar(queda) : queda}
                    moneda={moneda}
                    decimales={false}
                    tipo={pasado ? 'peligro' : 'neutro'}
                  />
                }
                nota={pasado ? 'Te pasaste del plan.' : undefined}
                tonoNota="peligro"
              />
            </Reparto>
          </>
        )}
        <Enlace
          etiqueta="Planificar por categorías"
          icono="caret-right"
          alPresionar={alVerCategorias}
        />
      </View>
    </Tarjeta>
  );
}

/** Vista completa: totales, base cero y una línea por categoría. */
function PresupuestoCompleto({
  d,
  sinPlan,
  copiando,
  alCopiar,
  alEditar,
  alAgregar,
  alEditarIngreso,
  categorias,
}: {
  d: PresupuestoMes;
  sinPlan: boolean;
  copiando: boolean;
  /** Falta si el mes pasado no tuvo presupuesto. */
  alCopiar?: () => void;
  alEditar: (l: LineaPresupuesto) => void;
  alAgregar: () => void;
  alEditarIngreso: () => void;
  categorias: Categoria[];
}) {
  const t = useTema();
  const v = useVentana();
  const { moneda } = useEspacio();
  const baseCero = d.metodo === 'base_cero';
  const resto = porAsignar(d.ingreso_esperado, d.planificado, d.por_asignar);
  const cmp = comparar(resto, '0');
  const porId = useMemo(() => new Map(categorias.map((c) => [c.id, c])), [categorias]);

  return (
    <>
      <Tarjeta>
        <Reparto>
          <Kpi
            etiqueta="Entró"
            valor={
              <Monto
                valor={d.ingresos}
                moneda={moneda}
                tipo="entrada"
                signo={false}
                rol={v.amplia ? 'cifraGrande' : 'cifra'}
                decimales={false}
              />
            }
          />
          <Kpi
            etiqueta="Repartiste"
            valor={
              <Monto
                valor={d.planificado}
                moneda={moneda}
                rol={v.amplia ? 'cifraGrande' : 'cifra'}
                decimales={false}
              />
            }
          />
          <Kpi
            etiqueta="Gastaste"
            valor={
              <Monto
                valor={d.gastos}
                moneda={moneda}
                rol={v.amplia ? 'cifraGrande' : 'cifra'}
                decimales={false}
              />
            }
          />
        </Reparto>
      </Tarjeta>

      {baseCero ? (
        <Tarjeta tono="suave">
          <View style={{ gap: t.esp.sm }}>
            <Texto rol="apoyo" tono="suave">
              Por repartir
            </Texto>
            <Monto
              valor={resto}
              moneda={moneda}
              rol="cifraGrande"
              decimales={false}
              tipo={cmp < 0 ? 'peligro' : 'neutro'}
            />
            <Texto rol="apoyo" tono="suave">
              {cmp === 0
                ? 'Repartiste todo lo que entra.'
                : cmp > 0
                  ? 'Ponlo en una categoría o en una meta.'
                  : 'Repartiste más de lo que entra.'}
            </Texto>
            <Fila
              icono="briefcase"
              titulo={
                d.ingreso_esperado
                  ? `Esperas recibir: ${textoMonto(d.ingreso_esperado, moneda, { decimales: false })}`
                  : 'Escribe cuánto esperas recibir'
              }
              subtitulo={
                d.ingreso_esperado ? 'Toca para cambiarlo.' : 'Se usa lo que ya entró este mes.'
              }
              alPresionar={alEditarIngreso}
            />
          </View>
        </Tarjeta>
      ) : null}

      {d.lineas.length > 0 ? (
        <Acciones
          opciones={[
            {
              etiqueta: v.amplia ? 'Poner límite a una categoría' : 'Poner límite',
              icono: 'plus',
              alPresionar: alAgregar,
            },
            !!alCopiar && {
              etiqueta: v.amplia ? 'Copiar del mes anterior' : 'Copiar mes',
              icono: 'copy',
              cargando: copiando,
              alPresionar: alCopiar,
            },
          ]}
        />
      ) : null}

      {d.lineas.length === 0 ? (
        <Tarjeta>
          <EstadoVacio
            compacto
            ilustracion="vacio-plan"
            icono="chart-pie"
            titulo={sinPlan ? 'Este mes no tiene presupuesto' : 'Nada que mostrar'}
            texto="Ponle un límite a cada categoría."
            accion={{
              etiqueta: 'Poner límite a una categoría',
              icono: 'plus',
              alPresionar: alAgregar,
            }}
            secundaria={
              alCopiar
                ? {
                    etiqueta: copiando ? 'Copiando…' : 'Copiar del mes anterior',
                    alPresionar: alCopiar,
                  }
                : undefined
            }
          />
        </Tarjeta>
      ) : (
        <Seccion
          titulo="Por categoría"
          guia={GUIAS.porCategoria}
          pie="Toca una categoría para cambiarla."
        >
          <ListaPaginas
            items={d.lineas}
            porPagina={porPaginaDe(d.lineas.length, 14)}
            que="categorías"
            pintar={(l, primera) => (
              <View key={l.categoria_id}>
                {primera ? null : <Divisor />}
                <LineaFila
                  linea={l}
                  categoria={porId.get(l.categoria_id)}
                  padre={l.padre_id ? porId.get(l.padre_id) : undefined}
                  alPresionar={() => alEditar(l)}
                />
              </View>
            )}
          />
        </Seccion>
      )}
    </>
  );
}

function LineaFila({
  linea,
  categoria,
  padre,
  alPresionar,
}: {
  linea: LineaPresupuesto;
  categoria?: Categoria;
  padre?: Categoria;
  alPresionar: () => void;
}) {
  const t = useTema();
  const v = useVentana();
  const { moneda } = useEspacio();
  const nombre = categoria
    ? padre
      ? `${padre.nombre} › ${categoria.nombre}`
      : categoria.nombre
    : 'Categoría';
  const total = totalLinea(linea.planificado, linea.arrastre);
  const sinAsignar = esCero(total);
  // Gastar en una categoría sin presupuesto no es "pasarse": es un gasto sin asignar, y se
  // muestra neutro con su invitación a asignarle algo.
  const pasado = !sinAsignar && comparar(linea.disponible, '0') < 0;
  const p = sinAsignar ? 0 : proporcion(linea.gastado, total);
  const conProgramado = !!linea.programado && !esCero(linea.programado);
  const detalle = [
    `Límite ${textoMonto(linea.planificado, moneda, { decimales: false })}`,
    `gastado ${textoMonto(linea.gastado, moneda, { decimales: false })}`,
    linea.tiene_arrastre && !esCero(linea.arrastre)
      ? `del mes pasado ${textoMonto(linea.arrastre, moneda, { decimales: false, signo: true })}`
      : null,
    conProgramado
      ? `programado ${textoMonto(linea.programado!, moneda, { decimales: false })}`
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
  // A la vista, lo justo para una línea; el lector de pantalla oye el detalle completo.
  const corto = [
    sinAsignar
      ? null
      : `${textoMonto(linea.gastado, moneda, { decimales: false })} de ${textoMonto(total, moneda, { decimales: false })}`,
    conProgramado
      ? `${textoMonto(linea.programado!, moneda, { decimales: false })} programado`
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const estado = sinAsignar
    ? `Sin presupuesto, gastaste ${textoMonto(linea.gastado, moneda, { decimales: false })}`
    : pasado
      ? `Te pasaste por ${textoMonto(negar(linea.disponible), moneda, { decimales: false })}`
      : `Disponible ${textoMonto(linea.disponible, moneda, { decimales: false })}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${nombre}. ${detalle}. ${estado}. Toca para cambiar el límite.`}
      onPress={() => {
        hapticos.toque();
        alPresionar();
      }}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        { paddingHorizontal: t.esp.lg, paddingVertical: 10, gap: 6, minHeight: 64 },
        (pressed || hovered) && { backgroundColor: t.c.superficieAlt },
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.md }}>
        <FichaIcono nombre={categoria?.icono ?? 'tag'} />
        <View style={{ flex: 1, gap: 2 }}>
          <Texto rol="cuerpo" lineas={2}>
            {nombre}
          </Texto>
          <LineaMontos texto={corto || 'Ponle un límite'} />
        </View>
        <View style={{ alignItems: 'flex-end', gap: 2 }}>
          <Monto
            valor={sinAsignar ? linea.gastado : pasado ? negar(linea.disponible) : linea.disponible}
            moneda={moneda}
            decimales={false}
            corto={v.ancho < 360}
            tipo={pasado ? 'peligro' : 'neutro'}
          />
          <Texto rol="nota" tono={pasado ? 'peligro' : sinAsignar ? 'primario' : 'tenue'}>
            {sinAsignar ? 'Sin presupuesto' : pasado ? 'Te pasaste' : 'Disponible'}
          </Texto>
        </View>
      </View>
      {sinAsignar ? null : (
        <Barra
          valor={p}
          tono={pasado ? 'peligro' : p >= 0.9 ? 'aviso' : 'primario'}
          etiqueta={`${nombre}: gastaste el ${Math.round(p * 100)} % de lo disponible`}
          alto={6}
        />
      )}
    </Pressable>
  );
}

function HojaAsignar({
  periodo,
  edicion,
  lineas,
  categorias,
  moneda,
  alCerrar,
}: {
  periodo: string;
  edicion: Edicion;
  lineas: LineaPresupuesto[];
  categorias: Categoria[];
  moneda: string;
  alCerrar: () => void;
}) {
  const t = useTema();
  const emergente = useEmergente();
  const { espacio } = useEspacio();
  const [f, setF] = useState(edicion);
  const [error, setError] = useState<string | null>(null);
  const linea = lineas.find((l) => l.categoria_id === f.categoriaId);
  const cat = categorias.find((c) => c.id === f.categoriaId);
  const { ordenar } = useRecientes();
  const opciones = ordenar(
    categorias.filter(
      (c) =>
        c.tipo === 'gasto' &&
        !c.archivada_en &&
        c.sistema === null &&
        !lineas.some((l) => l.categoria_id === c.id && !esCero(l.planificado)),
    ),
  );

  const guardar = useAccion(
    async (x: { categoriaId: string; monto: string; arrastre: boolean }) => {
      const { error: e } = await supabase.from('presupuestos').upsert({
        espacio_id: espacio.id,
        periodo: inicioPeriodo(periodo),
        categoria_id: x.categoriaId,
        monto: x.monto,
        arrastre: x.arrastre,
      });
      if (e) throw e;
    },
  );
  const quitar = useAccion(async (categoriaId: string) => {
    const { error: e } = await supabase
      .from('presupuestos')
      .delete()
      .eq('espacio_id', espacio.id)
      .eq('periodo', inicioPeriodo(periodo))
      .eq('categoria_id', categoriaId);
    if (e) throw e;
  });

  const monto = f.monto.trim() === '' ? '0.00' : leerEntrada(f.monto);
  const errMonto =
    monto === null || comparar(monto, '0') < 0 ? 'Escribe un monto válido, sin signo.' : undefined;

  async function enviar() {
    if (!f.categoriaId) {
      setError('Elige una categoría.');
      return;
    }
    if (errMonto || monto === null) return;
    setError(null);
    try {
      await guardar.mutateAsync({ categoriaId: f.categoriaId, monto, arrastre: f.arrastre });
      hapticos.exito();
      emergente(
        `${corto(cat?.nombre ?? 'Categoría')}: ${textoMonto(monto, moneda, { decimales: false })} de límite`,
      );
      alCerrar();
    } catch (e) {
      setError(aMensaje(e));
    }
  }

  async function quitarLinea() {
    if (!f.categoriaId) return;
    const id = f.categoriaId;
    const antes = f.antes;
    try {
      await quitar.mutateAsync(id);
      alCerrar();
      emergente(`${corto(cat?.nombre ?? 'Categoría')} quitada del presupuesto`, {
        deshacer: antes
          ? async () => {
              try {
                const { error: e } = await supabase.from('presupuestos').upsert({
                  espacio_id: espacio.id,
                  periodo: inicioPeriodo(periodo),
                  categoria_id: id,
                  monto: antes.monto,
                  arrastre: antes.arrastre,
                });
                if (e) throw e;
                releerTodo();
              } catch (e) {
                emergente(aMensaje(e), { error: true });
              }
            }
          : undefined,
      });
    } catch (e) {
      setError(aMensaje(e));
    }
  }

  return (
    <Hoja
      visible
      alCerrar={alCerrar}
      titulo={
        f.nueva && !cat
          ? 'Poner límite a una categoría'
          : `Límite de ${corto(cat?.nombre ?? 'la categoría')}`
      }
      pie={
        <View style={{ gap: t.esp.sm }}>
          <MensajeError>{error}</MensajeError>
          <Boton
            etiqueta="Guardar"
            ancho
            tamano="lg"
            cargando={guardar.isPending}
            alPresionar={() => void enviar()}
          />
          {f.antes ? (
            <Boton
              etiqueta="Quitar del presupuesto"
              variante="borrar"
              ancho
              icono="trash"
              cargando={quitar.isPending}
              alPresionar={() => void quitarLinea()}
            />
          ) : null}
        </View>
      }
    >
      {f.nueva ? (
        <View style={{ gap: 8 }}>
          <Texto rol="etiqueta" tono="suave">
            Categoría
          </Texto>
          {opciones.length === 0 ? (
            <Texto rol="apoyo" tono="suave">
              Todas tus categorías ya tienen límite.
            </Texto>
          ) : (
            <Chips
              etiqueta="Categoría del límite"
              opciones={opciones.map((c) => ({
                valor: c.id,
                etiqueta: c.nombre,
                icono: esIcono(c.icono) ? c.icono : undefined,
              }))}
              activos={f.categoriaId ? [f.categoriaId] : []}
              alCambiar={(id) => setF((x) => ({ ...x, categoriaId: id }))}
            />
          )}
        </View>
      ) : null}
      <Campo
        etiqueta="Cuánto quieres gastar este mes"
        moneda={moneda}
        obligatorio
        guia={GUIAS.presupuesto}
        value={f.monto}
        onChangeText={(x) => setF((y) => ({ ...y, monto: x }))}
        placeholder="0.00"
        error={f.monto.trim() !== '' ? errMonto : undefined}
        ayuda={
          linea
            ? `En ${nombrePeriodo(periodo).toLowerCase()} llevas gastado ${textoMonto(linea.gastado, moneda)}.`
            : undefined
        }
        onSubmitEditing={() => void enviar()}
      />
      <FilaInterruptor
        icono="repeat"
        titulo="Pasar lo que sobre al otro mes"
        subtitulo="Si te pasas, se resta."
        guia={GUIAS.arrastre}
        valor={f.arrastre}
        alCambiar={(arrastre) => setF((x) => ({ ...x, arrastre }))}
      />
    </Hoja>
  );
}

function HojaIngreso({
  periodo,
  actual,
  alCerrar,
}: {
  periodo: string;
  actual: string | null;
  alCerrar: () => void;
}) {
  const t = useTema();
  const emergente = useEmergente();
  const { espacio, moneda } = useEspacio();
  const [valor, setValor] = useState(actual ?? '');
  const [error, setError] = useState<string | null>(null);
  const guardar = useAccion(async (monto: string | null) => {
    const { error: e } = await supabase
      .from('planes')
      .upsert({ espacio_id: espacio.id, periodo: inicioPeriodo(periodo), ingreso_esperado: monto });
    if (e) throw e;
  });
  const monto = valor.trim() === '' ? null : leerEntrada(valor);
  const invalido = valor.trim() !== '' && (monto === null || comparar(monto, '0') < 0);

  async function enviar() {
    if (invalido) return;
    try {
      await guardar.mutateAsync(monto);
      emergente(
        monto
          ? `Esperas recibir: ${textoMonto(monto, moneda, { decimales: false })}`
          : 'Lo que esperas recibir, borrado',
      );
      alCerrar();
    } catch (e) {
      setError(aMensaje(e));
    }
  }

  return (
    <Hoja
      corta
      visible
      alCerrar={alCerrar}
      titulo="Ingreso esperado"
      pie={
        <View style={{ gap: t.esp.sm }}>
          <MensajeError>{error}</MensajeError>
          <Boton
            etiqueta="Guardar"
            ancho
            tamano="lg"
            cargando={guardar.isPending}
            alPresionar={() => void enviar()}
          />
        </View>
      }
    >
      <Texto rol="apoyo" tono="suave">
        Cuánto esperas recibir en {nombrePeriodo(periodo).toLowerCase()}: tu sueldo y cualquier otro
        ingreso fijo. Con esto sabes cuánto te queda por repartir.
      </Texto>
      <Campo
        etiqueta="Ingreso del mes (opcional)"
        moneda={moneda}
        guia={GUIAS.ingresoMes}
        value={valor}
        onChangeText={setValor}
        placeholder="0.00"
        error={invalido ? 'Escribe un monto válido.' : undefined}
        ayuda="Si lo dejas vacío, usamos lo que ya entró."
        onSubmitEditing={() => void enviar()}
      />
    </Hoja>
  );
}

// ------------------------------------------------------------------ metas

function BloqueMetas({ columnas }: { columnas: number }) {
  const t = useTema();
  const { completa, moneda, hoy } = useEspacio();
  const q = useMetas();
  const serie = useSerie(4);
  const tipico = serie.data ? gastoMensualTipico(serie.data, hoy) : null;
  const sugerido = tipico ? fondoEmergenciaSugerido(tipico, 3) : null;
  const crearFondo = () =>
    router.push({
      pathname: '/meta/nueva',
      params: sugerido ? { tipo: 'emergencia', objetivo: sugerido } : { tipo: 'emergencia' },
    });
  const textoFondo = sugerido
    ? `Lo ideal: ${textoMonto(sugerido, moneda, { decimales: false })}, tres meses de tus gastos.`
    : 'Lo ideal: tres meses de tus gastos.';

  const accion = { etiqueta: 'Nueva meta', alPresionar: () => router.push('/meta/nueva') };
  if (q.isPending) {
    return (
      <Seccion titulo="Metas" sinCaja>
        <View style={{ gap: t.esp.md }}>
          <Esqueleto alto={120} radio={t.radio.lg} />
          <Esqueleto alto={120} radio={t.radio.lg} />
        </View>
      </Seccion>
    );
  }
  if (q.isError) {
    return (
      <Seccion titulo="Metas" sinCaja>
        <Tarjeta>
          <EstadoError error={q.error} alReintentar={() => void q.refetch()} />
        </Tarjeta>
      </Seccion>
    );
  }
  const metas = q.data;
  if (metas.length === 0) {
    return (
      <Seccion titulo="Metas" accion={accion} sinCaja>
        <Tarjeta>
          <EstadoVacio
            compacto
            ilustracion="vacio-metas"
            icono="target"
            titulo="Todavía no tienes metas"
            texto={`Empieza por tu fondo de emergencia. ${textoFondo}`}
            accion={{
              etiqueta: 'Crear fondo de emergencia',
              icono: 'shield-check',
              alPresionar: crearFondo,
            }}
            secundaria={{
              etiqueta: 'Crear otra meta',
              alPresionar: () => router.push('/meta/nueva'),
            }}
          />
        </Tarjeta>
      </Seccion>
    );
  }
  const tieneFondo = metas.some((m) => m.tipo === 'emergencia');
  const enColumnas = (lista: typeof metas | readonly (typeof metas)[number][]) => {
    const tarjetas = lista.map((m) => (
      <TarjetaMeta
        key={m.id}
        meta={m}
        moneda={moneda}
        hoy={hoy}
        completa={completa}
        alPresionar={() => router.push(`/meta/${m.id}`)}
      />
    ));
    return columnas === 1 ? (
      <View style={{ gap: t.esp.md }}>{tarjetas}</View>
    ) : (
      <Rejilla maximo={columnas} minimo={300}>
        {tarjetas}
      </Rejilla>
    );
  };
  return (
    <Seccion titulo="Metas" accion={accion} sinCaja>
      <Pila gap={t.esp.md}>
        {!tieneFondo ? (
          <Aviso
            titulo="Empieza tu fondo de emergencia"
            accion={{ etiqueta: 'Crear el fondo', alPresionar: crearFondo }}
          >
            {textoFondo}
          </Aviso>
        ) : null}
        {metas.length <= 6 ? (
          enColumnas(metas)
        ) : (
          <ListaPaginas
            items={metas}
            porPagina={4}
            que="metas"
            enCaja={false}
            juntos={enColumnas}
          />
        )}
      </Pila>
    </Seccion>
  );
}

// ------------------------------------------------------------------ SAN

function BloqueSanes() {
  const v = useVentana();
  const t = useTema();
  const { completa, moneda, hoy } = useEspacio();
  const q = useSanes();
  const accion = { etiqueta: 'Nuevo SAN', alPresionar: () => router.push('/san/nuevo') };
  if (q.isPending) {
    return (
      <Seccion titulo="SAN" sinCaja>
        <Esqueleto alto={72} radio={t.radio.lg} />
      </Seccion>
    );
  }
  if (q.isError) {
    return (
      <Seccion titulo="SAN" sinCaja>
        <Tarjeta>
          <EstadoError error={q.error} alReintentar={() => void q.refetch()} />
        </Tarjeta>
      </Seccion>
    );
  }
  const todos = q.data;
  const activos = todos.filter((s) => !s.terminado_en);
  const visibles = completa ? todos : activos;
  if (visibles.length === 0) {
    return (
      <Seccion titulo="SAN" guia={GUIAS.san} accion={accion} sinCaja>
        <Tarjeta>
          <EstadoVacio
            compacto
            ilustracion="vacio-san"
            icono="users-three"
            titulo={todos.length > 0 ? 'No tienes SAN activos' : 'Lleva la cuenta de tu SAN'}
            texto="Lleva las cuotas, los turnos y quién debe."
            accion={{
              etiqueta: 'Anotar un SAN',
              icono: 'plus',
              alPresionar: () => router.push('/san/nuevo'),
            }}
          />
        </Tarjeta>
      </Seccion>
    );
  }
  return (
    <Seccion titulo="SAN" guia={GUIAS.san} accion={accion}>
      <ListaPaginas
        items={visibles}
        porPagina={porPaginaDe(visibles.length, 6)}
        que="SAN"
        pintar={(s, primero) => {
          const miRonda = s.mi_turno
            ? calendarioSan(
                s.fecha_inicio,
                s.frecuencia,
                s.participantes,
                s.ronda_extra ?? null,
              ).find((r) => r.recibe === s.mi_turno)
            : undefined;
          const estado = s.terminado_en
            ? { texto: 'Terminado', tono: 'neutro' as const }
            : s.recibido_en
              ? { texto: 'Ya recibiste', tono: 'exito' as const }
              : miRonda && miRonda.fecha <= hoy
                ? { texto: 'Te toca recibir', tono: 'primario' as const }
                : null;
          const sub = [
            `${textoMonto(s.cuota, moneda, { decimales: false })} ${FRECUENCIA[s.frecuencia]}`,
            !s.mi_turno
              ? 'organizas'
              : miRonda && !s.recibido_en && !s.terminado_en && miRonda.fecha > hoy
                ? `recibes ${fechas.corta(miRonda.fecha, miRonda.fecha)}`
                : null,
          ].filter((x) => !!x);
          return (
            <View key={s.id}>
              {primero ? null : <Divisor sangria={70} />}
              <Fila
                icono="users-three"
                titulo={s.nombre}
                subtitulo={capital(v.amplia ? sub.join(' · ') : (sub.at(-1) ?? ''))}
                fin={estado ? <Insignia etiqueta={estado.texto} tono={estado.tono} /> : undefined}
                alPresionar={() => router.push(`/san/${s.id}`)}
              />
            </View>
          );
        }}
      />
    </Seccion>
  );
}

const capital = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
