// Revisar línea por línea: cuáles se guardan, qué es cada una y en qué categoría va.
import { fechas } from '@koontar/core';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { useRecientes } from '@/features/historia/recientes';
import { useEspacio } from '@/lib/espacio';
import { porPaginaDe } from '@/lib/paginas';
import type { Categoria, CuentaConSaldo, TipoCuenta } from '@/lib/tipos';
import { Boton, Divisor, Enlace, Insignia, Seccion, Segmentado, Texto } from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { Hoja } from '@/ui/estructura';
import { hapticos } from '@/ui/hapticos';
import { Icono, type NombreIcono } from '@/ui/iconos';
import { ListaPaginas } from '@/ui/paginas';
import { usePreferencias } from '@/ui/preferencias';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

import { Opcion } from './Entrada';
import type { LineaEstado } from './lectura/tipos';
import {
  abs,
  comercioDe,
  tipoCategoriaTrato,
  tratosPosibles,
  type Eleccion,
  type Trato,
} from './preparar';
import { ICONO_CUENTA } from './ResumenEstado';
import { NOMBRE_TRATO } from './textos';

export type FilaRevision = {
  linea: LineaEstado;
  eleccion: Eleccion;
  marcada: boolean;
  duplicada: boolean;
  error: string | null;
};

type Filtro = 'todas' | 'revisar' | 'sin_categoria';

const DE_A = 60;

const sinCategoria = (f: FilaRevision) =>
  tipoCategoriaTrato(f.eleccion.trato) !== null && f.eleccion.categoriaId === null;

const porRevisar = (f: FilaRevision) =>
  f.duplicada || f.linea.noCuadra || f.linea.signoDudoso || f.error !== null;

export function ListaLineas({
  filas,
  moneda,
  cuentaTipo,
  categorias,
  cuentas,
  otrasCuentas,
  alMarcar,
  alMarcarTodas,
  alElegir,
}: {
  filas: FilaRevision[];
  moneda: string;
  cuentaTipo: TipoCuenta;
  categorias: Map<string, Categoria>;
  cuentas: Map<string, CuentaConSaldo>;
  otrasCuentas: CuentaConSaldo[];
  alMarcar: (numero: number, marcada: boolean) => void;
  alMarcarTodas: (marcada: boolean) => void;
  /** Los números de línea a los que se aplica (la tocada y, si quiere, las parecidas). */
  alElegir: (numeros: number[], e: Eleccion) => void;
}) {
  const t = useTema();
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [cuantas, setCuantas] = useState(DE_A);
  const [abierta, setAbierta] = useState<number | null>(null);

  const revisar = filas.filter(porRevisar).length;
  const sueltas = filas.filter(sinCategoria).length;
  const real: Filtro =
    (filtro === 'revisar' && revisar === 0) || (filtro === 'sin_categoria' && sueltas === 0)
      ? 'todas'
      : filtro;
  const visibles =
    real === 'todas' ? filas : filas.filter(real === 'revisar' ? porRevisar : sinCategoria);
  const marcadas = filas.filter((f) => f.marcada).length;
  const fila = filas.find((f) => f.linea.numero === abierta) ?? null;

  const opciones: { valor: Filtro; etiqueta: string }[] = [
    { valor: 'todas', etiqueta: `Todos ${filas.length}` },
    ...(revisar > 0 ? [{ valor: 'revisar' as const, etiqueta: `Por revisar ${revisar}` }] : []),
    ...(sueltas > 0
      ? [{ valor: 'sin_categoria' as const, etiqueta: `Sin categoría ${sueltas}` }]
      : []),
  ];

  return (
    <View style={{ gap: t.esp.md }}>
      <View style={{ gap: t.esp.sm }}>
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: t.esp.sm,
          }}
        >
          <Texto rol="subtitulo" rolAccesible="header">
            Revisa y elige
          </Texto>
          <Enlace
            etiqueta={marcadas === filas.length ? 'Desmarcar todos' : 'Marcar todos'}
            alPresionar={() => alMarcarTodas(marcadas !== filas.length)}
          />
        </View>
        {opciones.length > 1 ? (
          <Segmentado
            etiqueta="Qué movimientos ver"
            ancho
            valor={real}
            alCambiar={(x) => {
              setFiltro(x);
              setCuantas(DE_A);
            }}
            opciones={opciones}
          />
        ) : null}
      </View>
      <Seccion>
        {visibles.slice(0, cuantas).map((f, k) => (
          <View key={f.linea.numero}>
            {k > 0 ? <Divisor sangria={t.esp.lg} /> : null}
            <FilaLinea
              f={f}
              moneda={moneda}
              categoria={
                f.eleccion.categoriaId ? categorias.get(f.eleccion.categoriaId) : undefined
              }
              otra={f.eleccion.otraCuentaId ? cuentas.get(f.eleccion.otraCuentaId) : undefined}
              alMarcar={() => alMarcar(f.linea.numero, !f.marcada)}
              alAbrir={() => setAbierta(f.linea.numero)}
            />
          </View>
        ))}
      </Seccion>
      {visibles.length > cuantas ? (
        <Boton
          variante="secundario"
          etiqueta={`Ver ${Math.min(DE_A * 2, visibles.length - cuantas)} más`}
          alPresionar={() => setCuantas((x) => x + DE_A * 2)}
        />
      ) : null}
      {fila ? (
        <EditarLinea
          key={fila.linea.numero}
          f={fila}
          filas={filas}
          moneda={moneda}
          cuentaTipo={cuentaTipo}
          categorias={categorias}
          otrasCuentas={otrasCuentas}
          alCerrar={() => setAbierta(null)}
          alGuardar={(numeros, e) => {
            alElegir(numeros, e);
            setAbierta(null);
          }}
        />
      ) : null}
    </View>
  );
}

function descripcionDeEleccion(
  e: Eleccion,
  categoria: Categoria | undefined,
  otra: CuentaConSaldo | undefined,
  sale: boolean,
): { texto: string; icono: NombreIcono | string } {
  if (tipoCategoriaTrato(e.trato)) {
    return categoria
      ? {
          texto: e.trato === 'devolucion' ? `Devolución · ${categoria.nombre}` : categoria.nombre,
          icono: categoria.icono,
        }
      : { texto: 'Sin categoría', icono: 'question' };
  }
  if (e.trato === 'ajuste') return { texto: NOMBRE_TRATO.ajuste, icono: 'sliders' };
  const cual = otra?.nombre ?? 'otra cuenta';
  if (e.trato === 'pago_deuda') {
    return { texto: sale ? `Pago de ${cual}` : `Pago desde ${cual}`, icono: 'hand-coins' };
  }
  return { texto: sale ? `Pasa a ${cual}` : `Viene de ${cual}`, icono: 'transfer' };
}

function FilaLinea({
  f,
  moneda,
  categoria,
  otra,
  alMarcar,
  alAbrir,
}: {
  f: FilaRevision;
  moneda: string;
  categoria?: Categoria;
  otra?: CuentaConSaldo;
  alMarcar: () => void;
  alAbrir: () => void;
}) {
  const t = useTema();
  const v = useVentana();
  const { hoy } = useEspacio();
  const { ocultarMontos } = usePreferencias();
  const l = f.linea;
  const sale = l.monto.startsWith('-');
  const que = descripcionDeEleccion(f.eleccion, categoria, otra, sale);
  const nombre = l.descripcion || 'Sin descripción';
  const etiqueta = [
    nombre,
    fechas.corta(l.fecha, hoy),
    ocultarMontos
      ? 'monto oculto'
      : `${sale ? 'sale' : 'entra'} ${textoMonto(abs(l.monto), moneda)}`,
    que.texto,
    f.duplicada ? 'parece que ya está' : null,
    l.noCuadra ? 'no coincide con el balance' : null,
    f.error,
  ]
    .filter(Boolean)
    .join(', ');
  // En un teléfono la descripción necesita todo el ancho: el monto baja al segundo renglón.
  const telefono = v.clase === 'telefono';
  const monto = (
    <Monto
      valor={abs(l.monto)}
      moneda={moneda}
      rol="cuerpoFuerte"
      tipo={sale ? 'salida' : 'entrada'}
      estilo={f.marcada ? undefined : { opacity: 0.6 }}
    />
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Pressable
        accessibilityRole="checkbox"
        aria-checked={f.marcada}
        accessibilityLabel={`Guardar ${nombre}`}
        onPress={() => {
          hapticos.toque();
          alMarcar();
        }}
        style={{
          width: 56,
          minHeight: 64,
          alignSelf: 'stretch',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: t.radio.sm,
            borderWidth: 2,
            borderColor: f.marcada ? t.c.primario : t.c.bordeFuerte,
            backgroundColor: f.marcada ? t.c.primario : 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {f.marcada ? (
            <Icono nombre="check" tamano={16} color={t.c.sobrePrimario} peso="bold" />
          ) : null}
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={etiqueta}
        accessibilityHint="Cambia qué es o su categoría"
        onPress={alAbrir}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
          {
            flex: 1,
            minWidth: 0,
            flexDirection: 'row',
            alignItems: 'center',
            gap: t.esp.md,
            minHeight: 64,
            paddingRight: t.esp.lg,
            paddingVertical: t.esp.sm,
          },
          pressed || hovered ? { backgroundColor: t.c.superficieAlt } : null,
        ]}
      >
        <View style={{ flex: 1, minWidth: 0, gap: t.esp.xs }}>
          <Texto lineas={telefono ? 2 : 1} tono={f.marcada ? 'normal' : 'suave'}>
            {nombre}
          </Texto>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.sm }}>
            <View
              style={{
                flex: 1,
                minWidth: 0,
                flexDirection: 'row',
                alignItems: 'center',
                columnGap: t.esp.sm,
                rowGap: t.esp.xs,
                flexWrap: 'wrap',
              }}
            >
              <Texto rol="nota" tono="tenue">
                {fechas.corta(l.fecha, hoy)}
              </Texto>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: t.esp.xs,
                  maxWidth: '100%',
                }}
              >
                <Icono nombre={que.icono as NombreIcono} tamano={14} color={t.c.textoSuave} />
                <View style={{ flexShrink: 1 }}>
                  <Texto rol="nota" tono="suave" lineas={1}>
                    {que.texto}
                  </Texto>
                </View>
              </View>
              {f.duplicada ? <Insignia etiqueta="Ya está" tono="aviso" /> : null}
              {l.noCuadra ? <Insignia etiqueta="No coincide" tono="aviso" /> : null}
              {l.signoDudoso ? <Insignia etiqueta="¿Entra o sale?" tono="aviso" /> : null}
            </View>
            {telefono ? monto : null}
          </View>
          {f.error ? (
            <Texto rol="nota" tono="peligro">
              {f.error}
            </Texto>
          ) : null}
        </View>
        {telefono ? null : monto}
      </Pressable>
    </View>
  );
}

// ------------------------------------------------------------------ cambiar una línea

function EditarLinea({
  f,
  filas,
  moneda,
  cuentaTipo,
  categorias,
  otrasCuentas,
  alCerrar,
  alGuardar,
}: {
  f: FilaRevision;
  filas: FilaRevision[];
  moneda: string;
  cuentaTipo: TipoCuenta;
  categorias: Map<string, Categoria>;
  otrasCuentas: CuentaConSaldo[];
  alCerrar: () => void;
  alGuardar: (numeros: number[], e: Eleccion) => void;
}) {
  const t = useTema();
  const { hoy } = useEspacio();
  const { ordenar } = useRecientes();
  const [e, setE] = useState<Eleccion>(f.eleccion);
  const l = f.linea;
  const sale = l.monto.startsWith('-');

  const parecidas = useMemo(() => {
    const k = comercioDe(l.descripcion);
    if (k.length < 3) return [];
    return filas
      .filter(
        (x) =>
          x.linea.numero !== l.numero &&
          !x.eleccion.unirA &&
          x.linea.monto.startsWith('-') === sale &&
          comercioDe(x.linea.descripcion) === k,
      )
      .map((x) => x.linea.numero);
  }, [filas, l, sale]);
  const [todas, setTodas] = useState(!f.eleccion.unirA);

  const sirven = otrasCuentas.filter(
    (c) =>
      e.trato !== 'pago_deuda' ||
      (sale
        ? ['tarjeta', 'prestamo', 'otra_deuda'].includes(c.tipo)
        : ['banco', 'ahorro', 'efectivo'].includes(c.tipo)),
  );
  const pideCuenta = e.trato === 'transferencia' || e.trato === 'pago_deuda';
  const lista = ordenar(
    [...categorias.values()]
      .filter(
        (c) =>
          c.tipo === tipoCategoriaTrato(e.trato) &&
          !c.archivada_en &&
          c.sistema !== 'sin_categoria',
      )
      .sort((a, b) => a.orden - b.orden),
  );
  const elegirTrato = (trato: Trato) =>
    setE({
      trato,
      categoriaId: trato === f.eleccion.trato ? f.eleccion.categoriaId : null,
      otraCuentaId: trato === f.eleccion.trato ? f.eleccion.otraCuentaId : null,
      unirA: trato === f.eleccion.trato ? f.eleccion.unirA : null,
    });

  return (
    <Hoja
      visible
      alCerrar={alCerrar}
      titulo="Qué es este movimiento"
      pie={
        <Boton
          etiqueta={todas && parecidas.length > 0 ? `Aplicar a ${parecidas.length + 1}` : 'Aplicar'}
          ancho
          tamano="lg"
          deshabilitado={pideCuenta && !e.otraCuentaId}
          alPresionar={() => alGuardar(todas ? [l.numero, ...parecidas] : [l.numero], e)}
        />
      }
    >
      <View style={{ gap: t.esp.xs }}>
        <Texto rol="cuerpoFuerte">{l.descripcion || 'Sin descripción'}</Texto>
        <Texto tono="suave">
          {[
            fechas.larga(l.fecha),
            l.posteo ? `en el banco el ${fechas.corta(l.posteo, hoy)}` : null,
            l.referencia ? `ref. ${l.referencia}` : null,
          ]
            .filter(Boolean)
            .join(', ')}
        </Texto>
        <Monto
          valor={abs(l.monto)}
          moneda={moneda}
          rol="cifra"
          tipo={sale ? 'salida' : 'entrada'}
        />
      </View>
      <Seccion titulo="Qué es" sinCaja>
        <Pildoras
          etiqueta="Qué es este movimiento"
          opciones={tratosPosibles(cuentaTipo, l.monto).map((x) => ({
            valor: x,
            etiqueta: NOMBRE_TRATO[x],
          }))}
          activos={[e.trato]}
          alCambiar={elegirTrato}
        />
      </Seccion>
      {tipoCategoriaTrato(e.trato) ? (
        <Seccion titulo="Categoría" sinCaja>
          <Pildoras
            etiqueta="Categoría"
            opciones={lista.map((c) => ({
              valor: c.id,
              etiqueta: c.nombre,
              icono: c.icono as NombreIcono,
            }))}
            activos={e.categoriaId ? [e.categoriaId] : []}
            alCambiar={(id) =>
              setE((x) => ({ ...x, categoriaId: x.categoriaId === id ? null : id }))
            }
          />
        </Seccion>
      ) : null}
      {pideCuenta ? (
        <Seccion titulo={sale ? 'A cuál cuenta va' : 'De cuál cuenta viene'} sinCaja>
          {sirven.length === 0 ? (
            <Texto tono="suave">No tienes otra cuenta en esta moneda.</Texto>
          ) : (
            <ListaPaginas
              items={ordenar(sirven, sale ? 'entra' : 'sale')}
              porPagina={porPaginaDe(sirven.length, 6)}
              que="cuentas"
              enCaja={false}
              estilo={{ gap: t.esp.sm }}
              pintar={(c) => (
                <Opcion
                  key={c.id}
                  titulo={c.nombre}
                  icono={ICONO_CUENTA[c.tipo]}
                  activa={e.otraCuentaId === c.id}
                  alPresionar={() =>
                    setE((x) => ({
                      ...x,
                      otraCuentaId: c.id,
                      unirA: c.id === f.eleccion.otraCuentaId ? f.eleccion.unirA : null,
                    }))
                  }
                />
              )}
            />
          )}
        </Seccion>
      ) : null}
      {parecidas.length > 0 ? (
        <Pressable
          accessibilityRole="checkbox"
          aria-checked={todas}
          onPress={() => setTodas((x) => !x)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.md, minHeight: 48 }}
        >
          <Icono
            nombre={todas ? 'check-circle' : 'plus-circle'}
            tamano={24}
            color={todas ? t.c.primario : t.c.textoSuave}
          />
          <View style={{ flex: 1 }}>
            <Texto>
              {parecidas.length === 1
                ? 'También al otro movimiento parecido'
                : `También a los otros ${parecidas.length} parecidos`}
            </Texto>
          </View>
        </Pressable>
      ) : null}
    </Hoja>
  );
}

/** Opciones que ocupan los renglones que hagan falta: aquí se compara, no se desliza. */
export function Pildoras<T extends string>({
  opciones,
  activos,
  alCambiar,
  etiqueta,
}: {
  opciones: readonly { valor: T; etiqueta: string; icono?: NombreIcono }[];
  activos: readonly T[];
  alCambiar: (x: T) => void;
  etiqueta: string;
}) {
  const t = useTema();
  // Abre en la página de lo elegido, y no cambia al tocar otra.
  const [puesta] = useState(() => opciones.findIndex((o) => activos.includes(o.valor)));
  const pildoras = (suyas: typeof opciones) => (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={etiqueta}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.sm }}
    >
      {suyas.map((o) => {
        const activa = activos.includes(o.valor);
        return (
          <Pressable
            key={o.valor}
            accessibilityRole="radio"
            aria-checked={activa}
            accessibilityLabel={o.etiqueta}
            onPress={() => {
              hapticos.toque();
              alCambiar(o.valor);
            }}
            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: t.esp.sm,
              minHeight: 44,
              paddingHorizontal: t.esp.md,
              borderRadius: t.radio.pildora,
              borderWidth: 1,
              borderColor: activa ? t.c.primario : t.c.borde,
              backgroundColor: activa
                ? t.c.primarioSuave
                : pressed || hovered
                  ? t.c.superficieAlt
                  : t.c.superficie,
            })}
          >
            {o.icono ? (
              <Icono nombre={o.icono} tamano={18} color={activa ? t.c.primario : t.c.textoSuave} />
            ) : null}
            <Texto rol="etiqueta" tono={activa ? 'primario' : 'normal'}>
              {o.etiqueta}
            </Texto>
          </Pressable>
        );
      })}
    </View>
  );
  return opciones.length <= 14 ? (
    pildoras(opciones)
  ) : (
    <ListaPaginas
      items={opciones}
      porPagina={12}
      inicial={Math.floor(Math.max(0, puesta) / 12) * 12}
      que="opciones"
      enCaja={false}
      juntos={pildoras}
    />
  );
}
