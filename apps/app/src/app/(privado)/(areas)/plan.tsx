// Plan: el presupuesto del mes (sencillo: un total; completo: por categoría y base cero),
// las metas con su progreso y los SAN. Desde aquí se llega al cierre de mes y a la regalía.
import {
  aMensaje,
  calendarioSan,
  comparar,
  esCero,
  fondoEmergenciaSugerido,
  leerEntrada,
  negar,
  proporcion,
  restar,
} from '@koontar/core';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import {
  useAccion,
  useCategorias,
  useMetas,
  usePresupuesto,
  useSanes,
  useSerie,
} from '@/lib/datos';
import { clienteConsultas, invalidarDinero } from '@/lib/consultas';
import { useEspacio } from '@/lib/espacio';
import { rpc, supabase } from '@/lib/supabase';
import type { Categoria, LineaPresupuesto, PresupuestoMes, San } from '@/lib/tipos';
import {
  Aviso,
  Barra,
  Boton,
  BotonIcono,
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
} from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { Cabecera, EstadoError, EstadoVacio, Hoja, Pantalla, useEmergente } from '@/ui/estructura';
import { hapticos } from '@/ui/hapticos';
import { esIcono, Icono } from '@/ui/iconos';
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
import { fechaLarga, NavegadorMes, Rejilla, TarjetaMeta } from '@/features/plan/ui';

const FRECUENCIA: Record<San['frecuencia'], string> = {
  semanal: 'cada semana',
  quincenal: 'cada quincena',
  mensual: 'cada mes',
};

export default function Plan() {
  const t = useTema();
  const v = useVentana();
  const { hoy } = useEspacio();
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

  const cabecera = (
    <Cabecera
      titulo="Plan"
      subtitulo="Tu presupuesto, tus metas y tus SAN"
      acciones={
        v.amplia ? (
          <Boton
            variante="secundario"
            tamano="md"
            icono="seal-check"
            etiqueta="Cierre de mes"
            alPresionar={() => router.push('/cierre')}
          />
        ) : (
          <BotonIcono
            icono="seal-check"
            etiqueta="Cierre de mes"
            alPresionar={() => router.push('/cierre')}
          />
        )
      }
    />
  );

  const presupuesto = (
    <BloquePresupuesto
      periodo={periodo}
      alCambiarPeriodo={(d) => setPeriodo((p) => moverPeriodo(p, d))}
    />
  );
  const herramientas = (
    <Seccion titulo="Herramientas">
      <Fila
        icono="seal-check"
        titulo="Cierre de mes"
        subtitulo="Revisa cómo te fue y cierra el mes para que no cambie."
        alPresionar={() => router.push('/cierre')}
      />
      <Divisor sangria={52} />
      <Fila
        icono="gift"
        titulo="Calcula tu regalía pascual"
        subtitulo="Cuánto te toca de salario de Navidad según la ley."
        alPresionar={() => router.push('/herramientas/regalia')}
      />
    </Seccion>
  );

  return (
    <Pantalla alRefrescar={() => void refrescar()} refrescando={refrescando}>
      {cabecera}
      {v.grande ? (
        <View style={{ flexDirection: 'row', gap: t.esp.xl, alignItems: 'flex-start' }}>
          <View style={{ flex: 7, gap: t.esp.xl, minWidth: 0 }}>{presupuesto}</View>
          <View style={{ flex: 5, gap: t.esp.xl, minWidth: 320 }}>
            <BloqueMetas columnas={1} />
            <BloqueSanes />
            {herramientas}
          </View>
        </View>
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

function BloquePresupuesto({
  periodo,
  alCambiarPeriodo,
}: {
  periodo: string;
  alCambiarPeriodo: (delta: number) => void;
}) {
  const t = useTema();
  const emergente = useEmergente();
  const { espacio, completa, moneda, hoy, cambiarVista } = useEspacio();
  const q = usePresupuesto(inicioPeriodo(periodo));
  const cats = useCategorias();
  const [edicion, setEdicion] = useState<Edicion | null>(null);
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
        flexWrap: 'wrap',
        gap: t.esp.sm,
      }}
    >
      <Texto rol="subtitulo" rolAccesible="header">
        Presupuesto del mes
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
          alCopiar={() => void copiarAnterior()}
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
          alAgregar={() =>
            setEdicion({ categoriaId: null, monto: '', arrastre: false, nueva: true, antes: null })
          }
          alEditarIngreso={() => setIngresoAbierto(true)}
          categorias={cats.data ?? []}
        />
      ) : (
        <PresupuestoSencillo
          d={d}
          sinPlan={sinPlan}
          copiando={copiar.isPending}
          alCopiar={() => void copiarAnterior()}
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
  alVerCategorias,
}: {
  d: PresupuestoMes;
  sinPlan: boolean;
  copiando: boolean;
  alCopiar: () => void;
  alVerCategorias: () => void;
}) {
  const t = useTema();
  const { moneda } = useEspacio();
  const queda = restar(d.planificado, d.gastos);
  const pasado = comparar(queda, '0') < 0;
  const p = proporcion(d.gastos, d.planificado);
  return (
    <Tarjeta>
      <View style={{ gap: t.esp.md }}>
        {/* Kpi crece a lo ancho (flexBasis 0): dentro de una columna va en su propia fila. */}
        <View style={{ flexDirection: 'row' }}>
          <Kpi
            etiqueta="Gastaste este mes"
            valor={<Monto valor={d.gastos} moneda={moneda} rol="cifraGrande" decimales={false} />}
          />
        </View>
        {sinPlan ? (
          <>
            <Texto rol="etiqueta" tono="suave">
              Aún no tienes un presupuesto para este mes. Si lo hiciste el mes pasado, puedes
              copiarlo.
            </Texto>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.sm }}>
              <Boton
                variante="secundario"
                icono="copy"
                etiqueta="Copiar del mes anterior"
                cargando={copiando}
                alPresionar={alCopiar}
              />
            </View>
          </>
        ) : (
          <>
            <Barra
              valor={p}
              tono={pasado ? 'peligro' : p >= 0.9 ? 'aviso' : 'primario'}
              etiqueta={`Gastaste el ${Math.round(p * 100)} % de lo planificado`}
            />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.xl }}>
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
                nota={pasado ? 'Gastaste más de lo que planificaste.' : undefined}
                tonoNota="peligro"
              />
            </View>
          </>
        )}
        <Enlace
          etiqueta="Planificar por categorías (vista completa)"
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
  alCopiar: () => void;
  alEditar: (l: LineaPresupuesto) => void;
  alAgregar: () => void;
  alEditarIngreso: () => void;
  categorias: Categoria[];
}) {
  const t = useTema();
  const { moneda } = useEspacio();
  const baseCero = d.metodo === 'base_cero';
  const resto = porAsignar(d.ingreso_esperado, d.planificado, d.por_asignar);
  const cmp = comparar(resto, '0');
  const porId = useMemo(() => new Map(categorias.map((c) => [c.id, c])), [categorias]);

  return (
    <>
      <Tarjeta>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.xl }}>
          <Kpi
            etiqueta="Entró"
            valor={
              <Monto
                valor={d.ingresos}
                moneda={moneda}
                tipo="entrada"
                signo={false}
                rol="cifraGrande"
                decimales={false}
              />
            }
          />
          <Kpi
            etiqueta="Asignaste"
            valor={
              <Monto valor={d.planificado} moneda={moneda} rol="cifraGrande" decimales={false} />
            }
          />
          <Kpi
            etiqueta="Gastaste"
            valor={<Monto valor={d.gastos} moneda={moneda} rol="cifraGrande" decimales={false} />}
          />
        </View>
      </Tarjeta>

      {baseCero ? (
        <Tarjeta tono="suave">
          <View style={{ gap: t.esp.sm }}>
            <Texto rol="etiqueta" tono="suave">
              Por asignar (base cero)
            </Texto>
            <Monto
              valor={resto}
              moneda={moneda}
              rol="cifraGrande"
              decimales={false}
              tipo={cmp < 0 ? 'peligro' : 'neutro'}
            />
            <Texto rol="etiqueta" tono="suave">
              {cmp === 0
                ? 'Cada peso tiene un trabajo. Así se hace un presupuesto base cero.'
                : cmp > 0
                  ? 'Te falta darle un destino a este dinero: asígnalo a una categoría o a tus metas.'
                  : 'Asignaste más de lo que esperas recibir. Baja alguna categoría.'}
            </Texto>
            <Fila
              icono="briefcase"
              titulo={
                d.ingreso_esperado
                  ? `Ingreso esperado: ${textoMonto(d.ingreso_esperado, moneda, { decimales: false })}`
                  : 'Escribe cuánto esperas recibir'
              }
              subtitulo={
                d.ingreso_esperado
                  ? 'Toca para cambiarlo.'
                  : 'Sin este dato se usa lo que ya entró este mes.'
              }
              alPresionar={alEditarIngreso}
            />
          </View>
        </Tarjeta>
      ) : null}

      {d.lineas.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.sm }}>
          <Boton icono="plus" etiqueta="Asignar a una categoría" alPresionar={alAgregar} />
          <Boton
            variante="secundario"
            icono="copy"
            etiqueta="Copiar del mes anterior"
            cargando={copiando}
            alPresionar={alCopiar}
          />
        </View>
      ) : null}

      {d.lineas.length === 0 ? (
        <Tarjeta>
          <EstadoVacio
            compacto
            ilustracion="vacio-plan"
            icono="chart-pie"
            titulo={sinPlan ? 'Este mes no tiene presupuesto' : 'Nada que mostrar'}
            texto="Decide cuánto quieres gastar en cada categoría. Así ves a tiempo si te estás pasando."
            accion={{ etiqueta: 'Asignar a una categoría', icono: 'plus', alPresionar: alAgregar }}
            secundaria={{
              etiqueta: copiando ? 'Copiando…' : 'Copiar del mes anterior',
              alPresionar: alCopiar,
            }}
          />
        </Tarjeta>
      ) : (
        <Seccion
          titulo="Por categoría"
          pie="Toca una categoría para cambiar lo asignado. El arrastre pasa lo que sobra o falta al mes siguiente."
        >
          {d.lineas.map((l, i) => (
            <View key={l.categoria_id}>
              {i > 0 ? <Divisor /> : null}
              <LineaFila
                linea={l}
                categoria={porId.get(l.categoria_id)}
                padre={l.padre_id ? porId.get(l.padre_id) : undefined}
                alPresionar={() => alEditar(l)}
              />
            </View>
          ))}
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
  const detalle = [
    `Asignado ${textoMonto(linea.planificado, moneda, { decimales: false })}`,
    `gastado ${textoMonto(linea.gastado, moneda, { decimales: false })}`,
    linea.tiene_arrastre && !esCero(linea.arrastre)
      ? `arrastre ${textoMonto(linea.arrastre, moneda, { decimales: false, signo: true })}`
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
      accessibilityLabel={`${nombre}. ${detalle}. ${estado}. Toca para cambiar lo asignado.`}
      onPress={() => {
        hapticos.toque();
        alPresionar();
      }}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        { paddingHorizontal: t.esp.lg, paddingVertical: t.esp.md, gap: t.esp.sm, minHeight: 64 },
        (pressed || hovered) && { backgroundColor: t.c.superficieAlt },
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.md }}>
        <Icono nombre={categoria?.icono ?? 'tag'} tamano={22} color={t.c.textoSuave} />
        <View style={{ flex: 1, gap: 2 }}>
          <Texto rol="cuerpo" lineas={1}>
            {nombre}
          </Texto>
          <Texto rol="nota" tono="tenue" lineas={2}>
            {detalle}
          </Texto>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 2 }}>
          <Monto
            valor={sinAsignar ? linea.gastado : pasado ? negar(linea.disponible) : linea.disponible}
            moneda={moneda}
            decimales={false}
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
  const opciones = categorias.filter(
    (c) =>
      c.tipo === 'gasto' &&
      !c.archivada_en &&
      c.sistema === null &&
      !lineas.some((l) => l.categoria_id === c.id && !esCero(l.planificado)),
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
        `${cat?.nombre ?? 'Categoría'}: ${textoMonto(monto, moneda, { decimales: false })} asignados`,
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
      emergente(`${cat?.nombre ?? 'Categoría'} quitada del presupuesto`, {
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
                invalidarDinero(espacio.id);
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
        f.nueva && !cat ? 'Asignar a una categoría' : `Asignar a ${cat?.nombre ?? 'la categoría'}`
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
              variante="fantasma"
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
            <Texto rol="etiqueta" tono="suave">
              Todas tus categorías de gasto ya tienen un monto asignado. Toca una en la lista para
              cambiarla.
            </Texto>
          ) : (
            <Chips
              etiqueta="Categoría a asignar"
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
        etiqueta={`Cuánto quieres gastar este mes (${moneda})`}
        value={f.monto}
        onChangeText={(x) => setF((y) => ({ ...y, monto: x }))}
        keyboardType="decimal-pad"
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
        titulo="Arrastrar al mes siguiente"
        subtitulo="Lo que sobre se suma al próximo mes; si te pasas, se resta."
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
          ? `Ingreso esperado: ${textoMonto(monto, moneda, { decimales: false })}`
          : 'Ingreso esperado borrado',
      );
      alCerrar();
    } catch (e) {
      setError(aMensaje(e));
    }
  }

  return (
    <Hoja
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
      <Texto rol="etiqueta" tono="suave">
        Cuánto esperas recibir en {nombrePeriodo(periodo).toLowerCase()}: tu sueldo y cualquier otro
        ingreso fijo. Con esto sabes cuánto te queda por asignar.
      </Texto>
      <Campo
        etiqueta={`Ingreso del mes (${moneda})`}
        value={valor}
        onChangeText={setValor}
        keyboardType="decimal-pad"
        placeholder="0.00"
        error={invalido ? 'Escribe un monto válido.' : undefined}
        ayuda="Déjalo vacío para usar lo que ya entró este mes."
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
    ? `Con lo que sueles gastar, lo recomendable es tener unos ${textoMonto(sugerido, moneda, { decimales: false })} guardados: tres meses de gastos.`
    : 'Lo recomendable es tener guardados al menos tres meses de tus gastos para un imprevisto.';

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
            texto={`Una meta te ayuda a apartar dinero para algo que quieres. Empieza por tu fondo de emergencia. ${textoFondo}`}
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
  return (
    <Seccion titulo="Metas" accion={accion} sinCaja>
      <View style={{ gap: t.esp.md }}>
        {!tieneFondo ? (
          <Aviso
            titulo="Empieza tu fondo de emergencia"
            accion={{ etiqueta: 'Crear el fondo', alPresionar: crearFondo }}
          >
            {textoFondo}
          </Aviso>
        ) : null}
        <Rejilla maximo={columnas} minimo={300}>
          {metas.map((m) => (
            <TarjetaMeta
              key={m.id}
              meta={m}
              moneda={moneda}
              hoy={hoy}
              completa={completa}
              alPresionar={() => router.push(`/meta/${m.id}`)}
            />
          ))}
        </Rejilla>
      </View>
    </Seccion>
  );
}

// ------------------------------------------------------------------ SAN

function BloqueSanes() {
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
      <Seccion titulo="SAN" accion={accion} sinCaja>
        <Tarjeta>
          <EstadoVacio
            compacto
            ilustracion="vacio-san"
            icono="users-three"
            titulo={todos.length > 0 ? 'No tienes SAN activos' : 'Lleva la cuenta de tu SAN'}
            texto="Anota las cuotas, los turnos y quién debe. Antes de tu turno el SAN es ahorro; después, lo que falta pagar es deuda."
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
    <Seccion titulo="SAN" accion={accion}>
      {visibles.map((s, i) => {
        const miRonda = s.mi_turno
          ? calendarioSan(s.fecha_inicio, s.frecuencia, s.participantes)[s.mi_turno - 1]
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
          s.mi_turno
            ? `turno ${s.mi_turno} de ${s.participantes}`
            : `${s.participantes} participantes, organizas`,
          miRonda && !s.recibido_en && !s.terminado_en && miRonda.fecha > hoy
            ? `recibes el ${fechaLarga(miRonda.fecha)}`
            : null,
        ]
          .filter(Boolean)
          .join(' · ');
        return (
          <View key={s.id}>
            {i > 0 ? <Divisor sangria={52} /> : null}
            <Fila
              icono="users-three"
              titulo={s.nombre}
              subtitulo={sub.charAt(0).toUpperCase() + sub.slice(1)}
              fin={estado ? <Insignia etiqueta={estado.texto} tono={estado.tono} /> : undefined}
              alPresionar={() => router.push(`/san/${s.id}`)}
            />
          </View>
        );
      })}
    </Seccion>
  );
}
