// Movimientos: todo lo registrado, agrupado por día con su total, con búsqueda y filtros
// (tipo, cuenta, categoría, fechas y etiqueta) y carga continua. Pestañas: Todos, Por
// confirmar (pagos programados que llegaron), Programados y Papelera. Arriba, lo que se
// guardó sin conexión y aún no se envía. En escritorio, lista a la izquierda y detalle a la
// derecha; en teléfono, tocar abre el detalle.
//
// Parámetros de la ruta: buscar=1 (enfoca la búsqueda), texto, por_confirmar=1, cuenta, categoria.
import { aMensaje, esCero, fechas, type Fecha, type TextoMonto } from '@koontar/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import { FlatList, ScrollView, View } from 'react-native';

import { useRecientes } from '@/features/historia/recientes';
import { nombreConMoneda } from '@/features/patrimonio/logica';
import { Consejo } from '@/features/ayuda/Consejo';
import { useBorrar, useConfirmar, useRestaurar } from '@/features/movimientos/datos';
import { DetalleMovimiento, esEditable, paramsDuplicar } from '@/features/movimientos/Detalle';
import {
  FilaMovimiento,
  useCatalogos,
  type Catalogos,
} from '@/features/movimientos/FilaMovimiento';
import {
  aFiltros,
  agruparPorDia,
  contarFiltros,
  FILTROS_VACIOS,
  NOMBRE_FRECUENCIA,
  NOMBRE_TIPO,
  RANGOS,
  terminado,
  type Dia,
  type EstadoFiltros,
  type Rango,
} from '@/features/movimientos/logica';
import { descartarPendiente, usePendientes, vaciarCola, type Pendiente } from '@/lib/cola';
import { segundoPlano } from '@/lib/segundoPlano';
import { useMovimientos, useRecurrentes } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import type { MovimientoFila, TipoMovimiento } from '@/lib/tipos';
import {
  Aviso,
  Boton,
  BotonIcono,
  Campo,
  Cargando,
  Chips,
  Divisor,
  Esqueleto,
  Fila,
  Seccion,
  Segmentado,
  Tarjeta,
  Texto,
  CampoFecha,
} from '@/ui/componentes';
import { Deslizar } from '@/ui/deslizar';
import { Monto, textoMonto } from '@/ui/dinero';
import { Cabecera, EstadoError, EstadoVacio, Hoja, Pantalla, useEmergente } from '@/ui/estructura';
import type { NombreIcono } from '@/ui/iconos';
import { usePreferencias } from '@/ui/preferencias';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

type Vista = 'todos' | 'por_confirmar' | 'programados' | 'papelera';

const VISTAS: { valor: Vista; etiqueta: string }[] = [
  { valor: 'todos', etiqueta: 'Todos' },
  { valor: 'por_confirmar', etiqueta: 'Por confirmar' },
  { valor: 'programados', etiqueta: 'Programados' },
  { valor: 'papelera', etiqueta: 'Papelera' },
];

function textoDia(f: Fecha, hoy: Fecha, corto: boolean): string {
  const rel = fechas.relativa(f, hoy);
  if (corto) return rel;
  const larga = fechas.larga(f);
  const anio = f.slice(0, 4) !== hoy.slice(0, 4) ? ` de ${f.slice(0, 4)}` : '';
  if (rel === 'Hoy' || rel === 'Ayer' || rel === 'Mañana') return `${rel}, ${larga}${anio}`;
  return `${larga.replace(/^./, (c) => c.toUpperCase())}${anio}`;
}

/** Los días que pide la ruta ("Ver el detalle" de una semana), como filtro. */
function rangoDe(p: { desde?: string; hasta?: string }): Partial<EstadoFiltros> {
  return p.desde && p.hasta && fechas.esFecha(p.desde) && fechas.esFecha(p.hasta)
    ? { rango: 'otro', desde: p.desde, hasta: p.hasta }
    : {};
}

export default function Movimientos() {
  const t = useTema();
  const v = useVentana();
  const emergente = useEmergente();
  const { hoy } = useEspacio();
  const params = useLocalSearchParams<{
    buscar?: string;
    texto?: string;
    por_confirmar?: string;
    cuenta?: string;
    categoria?: string;
    desde?: string;
    hasta?: string;
  }>();

  const [vista, setVista] = useState<Vista>(
    params.por_confirmar === '1' ? 'por_confirmar' : 'todos',
  );
  const [campo, setCampo] = useState(params.texto ?? '');
  const [texto, setTexto] = useState(params.texto ?? '');
  const [filtros, setFiltros] = useState<EstadoFiltros>({
    ...FILTROS_VACIOS,
    cuenta: params.cuenta ?? null,
    categoria: params.categoria ?? null,
    ...rangoDe(params),
  });
  const [verFiltros, setVerFiltros] = useState(false);
  const [foco, setFoco] = useState(params.buscar === '1' ? 1 : 0);
  const [sel, setSel] = useState<string | null>(null);

  // Lo que llega por la ruta (atajo "/", Inicio, el detalle de una cuenta o categoría) se
  // aplica cuando cambia, durante el render, sin efectos en cascada.
  const [previos, setPrevios] = useState(params);
  if (
    previos.por_confirmar !== params.por_confirmar ||
    previos.cuenta !== params.cuenta ||
    previos.categoria !== params.categoria ||
    previos.desde !== params.desde ||
    previos.hasta !== params.hasta ||
    previos.texto !== params.texto ||
    previos.buscar !== params.buscar
  ) {
    setPrevios(params);
    if (params.por_confirmar !== previos.por_confirmar && params.por_confirmar === '1')
      setVista('por_confirmar');
    if (params.cuenta !== previos.cuenta && params.cuenta !== undefined)
      setFiltros((f) => ({ ...f, cuenta: params.cuenta ?? null }));
    if (params.categoria !== previos.categoria && params.categoria !== undefined)
      setFiltros((f) => ({ ...f, categoria: params.categoria ?? null }));
    if (params.desde !== previos.desde || params.hasta !== previos.hasta)
      setFiltros((f) => ({ ...f, ...rangoDe(params) }));
    if (params.texto !== previos.texto && params.texto !== undefined) {
      setCampo(params.texto);
      setTexto(params.texto);
    }
    if (params.buscar !== previos.buscar && params.buscar === '1') {
      setFoco((n) => n + 1);
      setVista((x) => (x === 'programados' ? 'todos' : x));
    }
  }
  // Se limpia buscar=1 para que el atajo vuelva a enfocar la próxima vez.
  useEffect(() => {
    if (params.buscar === '1') router.setParams({ buscar: undefined } as never);
  }, [params.buscar]);

  // La búsqueda espera a que se deje de escribir.
  useEffect(() => {
    const h = setTimeout(() => setTexto(campo), 300);
    return () => clearTimeout(h);
  }, [campo]);

  const vistaLista = vista === 'programados' ? 'todos' : vista;
  const consulta = useMemo(
    () => aFiltros(filtros, texto, hoy, vistaLista),
    [filtros, texto, hoy, vistaLista],
  );
  const q = useMovimientos(consulta);
  const cat = useCatalogos();
  const filas = useMemo(() => q.data?.pages.flatMap((p) => p.filas) ?? [], [q.data]);
  const dias = useMemo(
    () =>
      Object.assign({}, ...(q.data?.pages.map((p) => p.dias) ?? [])) as Record<
        Fecha,
        { ingresos: TextoMonto; gastos: TextoMonto }
      >,
    [q.data],
  );
  const grupos = useMemo(() => agruparPorDia(filas), [filas]);
  const conFiltros = contarFiltros(filtros) > 0 || texto.trim() !== '';

  const dosColumnas = v.grande && vista !== 'programados';
  // En escritorio siempre hay uno elegido: el que tocaste o, si ya no está, el primero.
  const elegido = dosColumnas
    ? sel && filas.some((f) => f.id === sel)
      ? sel
      : (filas[0]?.id ?? null)
    : null;

  const confirmar = useConfirmar();
  const restaurar = useRestaurar();
  const borrar = useBorrar();
  const [confirmandoTodos, setConfirmandoTodos] = useState(false);

  const abrir = (id: string) =>
    dosColumnas ? setSel(id) : router.push(`/movimiento/${id}` as never);

  async function alConfirmar(id: string) {
    try {
      await confirmar.mutateAsync(id);
      emergente('Movimiento confirmado. Ya cuenta en tus saldos.');
    } catch (e) {
      emergente(aMensaje(e), { error: true });
    }
  }

  async function confirmarTodos() {
    setConfirmandoTodos(true);
    let hechos = 0;
    try {
      for (const f of filas) {
        await confirmar.mutateAsync(f.id);
        hechos++;
      }
      emergente(
        hechos === 1 ? 'Se confirmó 1 movimiento.' : `Se confirmaron ${hechos} movimientos.`,
      );
    } catch (e) {
      emergente(`${hechos > 0 ? `Se confirmaron ${hechos}. ` : ''}${aMensaje(e)}`, { error: true });
    } finally {
      setConfirmandoTodos(false);
    }
  }

  async function alRestaurar(id: string) {
    try {
      await restaurar.mutateAsync(id);
      emergente('Movimiento restaurado', {
        deshacer: async () => {
          try {
            await borrar.mutateAsync(id);
          } catch (e) {
            emergente(aMensaje(e), { error: true });
          }
        },
      });
    } catch (e) {
      emergente(aMensaje(e), { error: true });
    }
  }

  async function alBorrar(id: string) {
    try {
      await borrar.mutateAsync(id);
      emergente('Movimiento enviado a la papelera', {
        deshacer: async () => {
          try {
            await restaurar.mutateAsync(id);
          } catch (e) {
            emergente(aMensaje(e), { error: true });
          }
        },
      });
    } catch (e) {
      emergente(aMensaje(e), { error: true });
    }
  }

  // Con el dedo: a la izquierda va a la papelera, a la derecha se repite.
  const deslizarDe = (
    m: MovimientoFila,
  ): Pick<ComponentProps<typeof Deslizar>, 'izquierda' | 'derecha'> =>
    v.grande || vista !== 'todos'
      ? {}
      : {
          izquierda: {
            etiqueta: 'Borrar',
            icono: 'trash',
            tono: 'peligro',
            alSoltar: () => void alBorrar(m.id),
          },
          derecha: esEditable(m)
            ? {
                etiqueta: 'Duplicar',
                icono: 'copy',
                tono: 'primario',
                alSoltar: () =>
                  router.push({ pathname: '/registrar', params: paramsDuplicar(m) } as never),
              }
            : undefined,
        };

  const accionDe = (m: MovimientoFila) => {
    if (vista === 'por_confirmar') {
      return {
        etiqueta: 'Confirmar',
        icono: 'check' as NombreIcono,
        cargando: confirmar.isPending && confirmar.variables === m.id,
        alPresionar: () => void alConfirmar(m.id),
      };
    }
    if (vista === 'papelera') {
      return {
        etiqueta: 'Restaurar',
        icono: 'undo' as NombreIcono,
        cargando: restaurar.isPending && restaurar.variables === m.id,
        alPresionar: () => void alRestaurar(m.id),
      };
    }
    return undefined;
  };

  const cabecera = (
    <Cabecera
      titulo={vista === 'papelera' && !v.amplia ? 'Papelera' : 'Movimientos'}
      acciones={
        v.amplia ? (
          <>
            <Boton
              variante="secundario"
              etiqueta="Traer del banco"
              icono="upload"
              alPresionar={() => router.push('/importar' as never)}
            />
            <Boton
              etiqueta="Registrar"
              icono="plus"
              alPresionar={() => router.push('/registrar' as never)}
            />
          </>
        ) : (
          <>
            <BotonIcono
              icono="chart-bar"
              etiqueta="Análisis"
              alPresionar={() => router.push('/analisis' as never)}
            />
            <BotonIcono
              icono="trash"
              etiqueta="Papelera"
              alPresionar={() => {
                setVista('papelera');
                setSel(null);
              }}
            />
            <BotonIcono
              icono="upload"
              etiqueta="Traer movimientos del banco"
              alPresionar={() => router.push('/importar' as never)}
            />
          </>
        )
      }
    />
  );

  const pestanas = (
    <Segmentado
      etiqueta="Qué movimientos ver"
      // En el teléfono la papelera va arriba, como icono, para que las pestañas quepan.
      opciones={v.amplia ? VISTAS : VISTAS.filter((x) => x.valor !== 'papelera')}
      valor={vista}
      alCambiar={(x) => {
        setVista(x);
        setSel(null);
      }}
      ancho
    />
  );

  if (vista === 'programados') {
    return (
      <Pantalla>
        {cabecera}
        {pestanas}
        <Programados />
      </Pantalla>
    );
  }

  const encabezadoLista = (
    <View style={{ gap: t.esp.lg, paddingBottom: t.esp.xs }}>
      <Busqueda
        foco={foco}
        valor={campo}
        alCambiar={setCampo}
        filtros={filtros}
        setFiltros={setFiltros}
        abrirFiltros={() => setVerFiltros(true)}
        cat={cat}
      />
      {vista === 'todos' ? <Pendientes /> : null}
      {vista === 'por_confirmar' && filas.length > 0 ? (
        <Aviso
          tono="info"
          titulo={
            filas.length === 1
              ? '1 movimiento por confirmar'
              : `${filas.length}${q.hasNextPage ? ' o más' : ''} movimientos por confirmar`
          }
        >
          {filas.length === 1
            ? 'No cuenta hasta que lo confirmes.'
            : 'No cuentan hasta que los confirmes.'}
        </Aviso>
      ) : null}
      {vista === 'por_confirmar' && filas.length > 1 ? (
        <Boton
          variante="secundario"
          etiqueta="Confirmar todos los cargados"
          icono="check-circle"
          cargando={confirmandoTodos}
          alPresionar={() => void confirmarTodos()}
        />
      ) : null}
      {vista === 'papelera' && filas.length > 0 ? (
        <Texto rol="nota" tono="suave">
          Se borra a los 30 días.
        </Texto>
      ) : null}
      {q.isRefetchError && filas.length > 0 ? (
        <EstadoError enLinea error={q.error} alReintentar={() => void q.refetch()} />
      ) : null}
    </View>
  );

  const vacio = q.isPending ? (
    <View style={{ gap: t.esp.md }} accessibilityLabel="Cargando movimientos">
      <Esqueleto alto={20} ancho="40%" />
      <Esqueleto alto={168} radio={t.radio.lg} />
      <Esqueleto alto={20} ancho="35%" />
      <Esqueleto alto={112} radio={t.radio.lg} />
    </View>
  ) : q.isError ? (
    <EstadoError error={q.error} alReintentar={() => void q.refetch()} />
  ) : vista === 'por_confirmar' ? (
    <EstadoVacio
      icono="check-circle"
      titulo={conFiltros ? 'Nada por confirmar aquí' : 'No tienes nada por confirmar'}

      accion={
        conFiltros
          ? { etiqueta: 'Quitar filtros', alPresionar: () => limpiar() }
          : { etiqueta: 'Ver pagos programados', alPresionar: () => setVista('programados') }
      }
    />
  ) : vista === 'papelera' ? (
    <EstadoVacio
      icono="trash"
      titulo={conFiltros ? 'Nada en la papelera aquí' : 'La papelera está vacía'}
      texto="Lo que borres queda aquí 30 días."
      accion={
        conFiltros
          ? { etiqueta: 'Quitar filtros', alPresionar: () => limpiar() }
          : { etiqueta: 'Ver todos los movimientos', alPresionar: () => setVista('todos') }
      }
    />
  ) : conFiltros ? (
    <EstadoVacio
      icono="search"
      titulo="No encontramos movimientos"
      texto="Prueba con otras palabras."
      accion={{ etiqueta: 'Quitar filtros y búsqueda', alPresionar: () => limpiar() }}
    />
  ) : (
    <EstadoVacio
      ilustracion="vacio-movimientos"
      titulo="Aún no tienes movimientos"
      texto="Anota el primero o trae los de tu banco."
      accion={{
        etiqueta: 'Registrar un movimiento',
        icono: 'plus',
        alPresionar: () => router.push('/registrar' as never),
      }}
      secundaria={{
        etiqueta: 'Traer los del banco',
        alPresionar: () => router.push('/importar' as never),
      }}
    />
  );

  function limpiar() {
    setFiltros(FILTROS_VACIOS);
    setCampo('');
    setTexto('');
  }

  const pie = q.isFetchingNextPage ? (
    <Cargando etiqueta="Cargando más movimientos" />
  ) : q.hasNextPage ? (
    <View style={{ alignItems: 'center', paddingVertical: t.esp.md }}>
      <Boton
        variante="secundario"
        etiqueta="Cargar más"
        alPresionar={() => void q.fetchNextPage()}
      />
    </View>
  ) : filas.length > 0 ? (
    <Texto rol="nota" tono="tenue" alinear="center" estilo={{ paddingVertical: t.esp.md }}>
      {filas.length === 1 ? 'Es el único movimiento.' : `Son todos: ${filas.length} movimientos.`}
    </Texto>
  ) : undefined;

  const lista = (
    <View style={{ flex: 1, marginHorizontal: v.amplia ? -4 : -t.esp.lg }}>
      <FlatList
        testID="lista"
        style={{ flex: 1 }}
        data={q.isPending ? [] : grupos}
        keyExtractor={(d) => d.fecha}
        ListHeaderComponent={encabezadoLista}
        ListEmptyComponent={vacio}
        ListFooterComponent={pie}
        contentContainerStyle={{
          gap: t.esp.lg,
          paddingBottom: v.amplia ? t.esp.xl : 128,
          // La sombra de las tarjetas necesita aire a los lados.
          paddingHorizontal: v.amplia ? 4 : t.esp.lg,
        }}
        keyboardShouldPersistTaps="handled"
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage();
        }}
        refreshing={q.isRefetching && !q.isFetchingNextPage}
        onRefresh={() => void q.refetch()}
        renderItem={({ item }) => (
          <GrupoDia
            dia={item}
            total={vista === 'todos' ? dias[item.fecha] : undefined}
            cat={cat}
            sel={elegido}
            abrir={abrir}
            accionDe={accionDe}
            deslizarDe={deslizarDe}
          />
        )}
      />
    </View>
  );

  return (
    <Pantalla
      desplazar={false}
      respira={!v.amplia}
      estilo={v.amplia ? undefined : { paddingBottom: 0 }}
    >
      {cabecera}
      <Consejo de={v.grande ? 'movimientosPc' : 'movimientos'} />
      {pestanas}
      {dosColumnas ? (
        <View style={{ flex: 1, flexDirection: 'row', gap: t.esp.xl, minHeight: 0 }}>
          <View style={{ flex: 7, minWidth: 0 }}>{lista}</View>
          {/* Sin nada que elegir, el panel de al lado sería un hueco. */}
          {filas.length > 0 || q.isPending ? (
            <Tarjeta relleno={false} estilo={{ flex: 5, minWidth: 0, overflow: 'hidden' }}>
              <ScrollView contentContainerStyle={{ padding: t.esp.xl }}>
                {elegido ? (
                  <DetalleMovimiento
                    key={elegido}
                    id={elegido}
                    enPanel
                    alSalir={() => setSel(null)}
                  />
                ) : (
                  <EstadoVacio compacto icono="receipt" titulo="Elige un movimiento" />
                )}
              </ScrollView>
            </Tarjeta>
          ) : null}
        </View>
      ) : (
        <View style={{ flex: 1, minHeight: 0 }}>{lista}</View>
      )}
      <PanelFiltros
        visible={verFiltros}
        alCerrar={() => setVerFiltros(false)}
        filtros={filtros}
        setFiltros={setFiltros}
      />
    </Pantalla>
  );
}

// ------------------------------------------------------------------ día

function GrupoDia({
  dia,
  total,
  cat,
  sel,
  abrir,
  accionDe,
  deslizarDe,
}: {
  dia: Dia<MovimientoFila>;
  total?: { ingresos: TextoMonto; gastos: TextoMonto };
  cat: Catalogos;
  sel: string | null;
  abrir: (id: string) => void;
  accionDe: (m: MovimientoFila) => Parameters<typeof FilaMovimiento>[0]['accion'];
  deslizarDe: (m: MovimientoFila) => Pick<ComponentProps<typeof Deslizar>, 'izquierda' | 'derecha'>;
}) {
  const t = useTema();
  const v = useVentana();
  const { hoy, moneda } = useEspacio();
  const { ocultarMontos } = usePreferencias();
  const gastos = total && !esCero(total.gastos) ? total.gastos : null;
  const ingresos = total && !esCero(total.ingresos) ? total.ingresos : null;
  const etiquetaTotal = ocultarMontos
    ? 'Totales del día ocultos'
    : [
        'Total del día',
        gastos ? `gastos ${textoMonto(gastos, moneda)}` : null,
        ingresos ? `ingresos ${textoMonto(ingresos, moneda)}` : null,
      ]
        .filter(Boolean)
        .join(', ');
  return (
    <View style={{ gap: t.esp.sm }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: t.esp.sm,
          minHeight: 32,
          flexWrap: 'wrap',
        }}
      >
        <Texto rol="subtitulo" rolAccesible="header">
          {textoDia(dia.fecha, hoy, !v.amplia)}
        </Texto>
        {gastos || ingresos ? (
          <View
            accessible
            accessibilityLabel={etiquetaTotal}
            style={{ flexDirection: 'row', gap: t.esp.md }}
          >
            {gastos ? <Monto valor={gastos} moneda={moneda} tipo="salida" rol="etiqueta" /> : null}
            {ingresos ? (
              <Monto valor={ingresos} moneda={moneda} tipo="entrada" rol="etiqueta" />
            ) : null}
          </View>
        ) : null}
      </View>
      <Seccion>
        {dia.filas.map((m, k) => (
          <View key={m.id}>
            {k > 0 ? <Divisor sangria={70} /> : null}
            <Deslizar {...deslizarDe(m)}>
              <FilaMovimiento
                m={m}
                cat={cat}
                seleccionada={sel === m.id}
                alPresionar={() => abrir(m.id)}
                accion={accionDe(m)}
              />
            </Deslizar>
          </View>
        ))}
      </Seccion>
    </View>
  );
}

// ------------------------------------------------------------------ búsqueda y filtros

function Busqueda({
  foco,
  valor,
  alCambiar,
  filtros,
  setFiltros,
  abrirFiltros,
  cat,
}: {
  foco: number;
  valor: string;
  alCambiar: (x: string) => void;
  filtros: EstadoFiltros;
  setFiltros: (f: EstadoFiltros) => void;
  abrirFiltros: () => void;
  cat: Catalogos;
}) {
  const t = useTema();
  const n = contarFiltros(filtros);
  const activos: { valor: string; etiqueta: string; quitar: EstadoFiltros }[] = [];
  if (filtros.tipos.length > 0)
    activos.push({
      valor: 'tipos',
      etiqueta: filtros.tipos.map((x) => NOMBRE_TIPO[x as TipoMovimiento] ?? x).join(', '),
      quitar: { ...filtros, tipos: [] },
    });
  if (filtros.cuenta)
    activos.push({
      valor: 'cuenta',
      etiqueta: cat.cuentas.get(filtros.cuenta)?.nombre ?? 'Una cuenta',
      quitar: { ...filtros, cuenta: null },
    });
  if (filtros.categoria)
    activos.push({
      valor: 'categoria',
      etiqueta: cat.categorias.get(filtros.categoria)?.nombre ?? 'Una categoría',
      quitar: { ...filtros, categoria: null },
    });
  if (filtros.etiqueta)
    activos.push({
      valor: 'etiqueta',
      etiqueta: `#${cat.etiquetas.get(filtros.etiqueta)?.nombre ?? 'etiqueta'}`,
      quitar: { ...filtros, etiqueta: null },
    });
  if (filtros.rango !== 'todo') {
    const r =
      filtros.rango === 'otro'
        ? [filtros.desde, filtros.hasta].filter(Boolean).join(' a ') || 'Otras fechas'
        : (RANGOS.find((x) => x.valor === filtros.rango)?.etiqueta ?? '');
    activos.push({
      valor: 'rango',
      etiqueta: r,
      quitar: { ...filtros, rango: 'todo', desde: '', hasta: '' },
    });
  }
  return (
    <View style={{ gap: t.esp.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: t.esp.sm }}>
        <View style={{ flex: 1 }}>
          <Campo
            key={foco}
            autoFocus={foco > 0}
            etiqueta="Buscar"
            sinEtiqueta
            icono="search"
            value={valor}
            onChangeText={alCambiar}
            placeholder="Buscar"
            returnKeyType="search"
            autoCorrect={false}
            sufijo={
              valor ? (
                <BotonIcono
                  icono="x"
                  etiqueta="Borrar la búsqueda"
                  alPresionar={() => alCambiar('')}
                />
              ) : undefined
            }
          />
        </View>
        <Boton
          variante={n > 0 ? 'tinta' : 'secundario'}
          tamano="lg"
          etiqueta={n > 0 ? `Filtros (${n})` : 'Filtros'}
          icono="funnel"
          etiquetaAccesible={n > 0 ? `Filtros, ${n} activos` : 'Filtros'}
          alPresionar={abrirFiltros}
        />
      </View>
      {activos.length > 0 ? (
        <Chips
          etiqueta="Filtros activos. Toca uno para quitarlo."
          opciones={activos.map((a) => ({
            valor: a.valor,
            etiqueta: a.etiqueta,
            icono: 'x' as const,
          }))}
          activos={activos.map((a) => a.valor)}
          alCambiar={(x) => {
            const a = activos.find((y) => y.valor === x);
            if (a) setFiltros(a.quitar);
          }}
        />
      ) : null}
    </View>
  );
}

function PanelFiltros({
  visible,
  alCerrar,
  filtros,
  setFiltros,
}: {
  visible: boolean;
  alCerrar: () => void;
  filtros: EstadoFiltros;
  setFiltros: (f: EstadoFiltros) => void;
}) {
  const t = useTema();
  const { completa, moneda } = useEspacio();
  const cat = useCatalogos();
  const cambiar = (c: Partial<EstadoFiltros>) => setFiltros({ ...filtros, ...c });
  const { ordenar } = useRecientes();
  const cuentas = ordenar(
    [...cat.cuentas.values()].filter((c) => !c.archivada_en || c.id === filtros.cuenta),
  );
  const categorias = ordenar(
    [...cat.categorias.values()]
      .filter((c) => (!c.archivada_en && !c.padre_id) || c.id === filtros.categoria)
      .sort((a, b) => (a.tipo === b.tipo ? a.orden - b.orden : a.tipo === 'gasto' ? -1 : 1)),
  );
  const etiquetas = ordenar([...cat.etiquetas.values()]);
  const tipos: { valor: string; etiqueta: string; icono: NombreIcono }[] = [
    { valor: 'gasto', etiqueta: 'Gastos', icono: 'arrow-up' },
    { valor: 'ingreso', etiqueta: 'Ingresos', icono: 'arrow-down' },
    { valor: 'transferencia', etiqueta: 'Transferencias', icono: 'transfer' },
    { valor: 'pago_deuda', etiqueta: 'Pagos de deuda', icono: 'hand-coins' },
    ...(completa
      ? [{ valor: 'ajuste', etiqueta: 'Ajustes', icono: 'sliders' as NombreIcono }]
      : []),
  ];
  const errDesde =
    filtros.desde && !fechas.esFecha(filtros.desde) ? 'Elige una fecha válida.' : undefined;
  const errHasta =
    filtros.hasta && !fechas.esFecha(filtros.hasta) ? 'Elige una fecha válida.' : undefined;
  return (
    <Hoja
      visible={visible}
      alCerrar={alCerrar}
      titulo="Filtros"
      pie={
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap-reverse',
            gap: t.esp.sm,
            justifyContent: 'space-between',
          }}
        >
          <Boton
            variante="fantasma"
            etiqueta="Quitar filtros"
            deshabilitado={contarFiltros(filtros) === 0}
            alPresionar={() => setFiltros(FILTROS_VACIOS)}
          />
          <Boton etiqueta="Ver resultados" alPresionar={alCerrar} />
        </View>
      }
    >
      <Grupo titulo="Tipo">
        <Chips
          etiqueta="Tipo de movimiento"
          opciones={tipos}
          activos={filtros.tipos}
          alCambiar={(x) =>
            cambiar({
              tipos: filtros.tipos.includes(x)
                ? filtros.tipos.filter((y) => y !== x)
                : [...filtros.tipos, x],
            })
          }
        />
      </Grupo>
      <Grupo titulo="Cuenta">
        <Chips
          etiqueta="Cuenta"
          opciones={[
            { valor: '', etiqueta: 'Todas' },
            ...cuentas.map((c) => ({
              valor: c.id,
              etiqueta: nombreConMoneda(c, moneda),
            })),
          ]}
          activos={[filtros.cuenta ?? '']}
          alCambiar={(x) => cambiar({ cuenta: x || null })}
        />
      </Grupo>
      <Grupo titulo="Categoría">
        <Chips
          etiqueta="Categoría"
          opciones={[
            { valor: '', etiqueta: 'Todas' },
            ...categorias.map((c) => ({ valor: c.id, etiqueta: c.nombre })),
          ]}
          activos={[filtros.categoria ?? '']}
          alCambiar={(x) => cambiar({ categoria: x || null })}
        />
      </Grupo>
      <Grupo titulo="Fechas">
        <Chips
          etiqueta="Rango de fechas"
          opciones={RANGOS}
          activos={[filtros.rango]}
          alCambiar={(x: Rango) => cambiar({ rango: x })}
        />
        {filtros.rango === 'otro' ? (
          <View style={{ flexDirection: 'row', gap: t.esp.sm }}>
            <View style={{ flex: 1 }}>
              <CampoFecha
                etiqueta="Desde"
                value={filtros.desde}
                onChangeText={(x) => cambiar({ desde: x })}
                placeholder="2027-01-01"
                error={errDesde}
              />
            </View>
            <View style={{ flex: 1 }}>
              <CampoFecha
                etiqueta="Hasta"
                value={filtros.hasta}
                onChangeText={(x) => cambiar({ hasta: x })}
                placeholder="2027-01-31"
                error={errHasta}
              />
            </View>
          </View>
        ) : null}
      </Grupo>
      {etiquetas.length > 0 ? (
        <Grupo titulo="Etiqueta">
          <Chips
            etiqueta="Etiqueta"
            opciones={[
              { valor: '', etiqueta: 'Todas' },
              ...etiquetas.map((e) => ({
                valor: e.id,
                etiqueta: e.nombre,
                icono: 'hash' as const,
              })),
            ]}
            activos={[filtros.etiqueta ?? '']}
            alCambiar={(x) => cambiar({ etiqueta: x || null })}
          />
        </Grupo>
      ) : null}
    </Hoja>
  );
}

function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  const t = useTema();
  return (
    <View style={{ gap: t.esp.sm }}>
      <Texto rol="etiqueta" tono="suave" rolAccesible="header">
        {titulo}
      </Texto>
      {children}
    </View>
  );
}

// ------------------------------------------------------------------ sin conexión

function Pendientes() {
  const { espacio, hoy, moneda } = useEspacio();
  const cat = useCatalogos();
  const todos = usePendientes();
  const pendientes = todos.filter((p) => p.espacio_id === espacio.id);
  const [descartando, setDescartando] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  if (pendientes.length === 0) return null;
  const conError = pendientes.filter((p) => p.error).length;
  return (
    <Seccion
      titulo={
        pendientes.length === 1
          ? '1 movimiento sin enviar'
          : `${pendientes.length} movimientos sin enviar`
      }
      pie={
        conError > 0
          ? 'Los que dieron error no se envían solos.'
          : segundoPlano.enviaCerrada()
            ? 'Se envían solos al volver el internet, aunque cierres Koontar.'
            : 'Se envían al abrir Koontar con internet.'
      }
      accion={{
        etiqueta: enviando ? 'Enviando' : 'Enviar ahora',
        alPresionar: async () => {
          setEnviando(true);
          try {
            await vaciarCola();
          } finally {
            setEnviando(false);
          }
        },
      }}
    >
      {pendientes.map((p, k) => (
        <View key={p.solicitud_id}>
          {k > 0 ? <Divisor sangria={70} /> : null}
          <FilaPendiente
            p={p}
            moneda={
              (p.cuerpo.moneda as string | undefined) ??
              cat.cuentas.get(String(p.cuerpo.cuenta_id ?? ''))?.moneda ??
              moneda
            }
            cuenta={cat.cuentas.get(String(p.cuerpo.cuenta_id ?? ''))?.nombre}
            hoy={hoy}
            confirmando={descartando === p.solicitud_id}
            alPedirDescartar={() => setDescartando(p.solicitud_id)}
            alCancelar={() => setDescartando(null)}
            alDescartar={() => {
              descartarPendiente(p.solicitud_id);
              setDescartando(null);
            }}
          />
        </View>
      ))}
    </Seccion>
  );
}

function FilaPendiente({
  p,
  moneda,
  cuenta,
  hoy,
  confirmando,
  alPedirDescartar,
  alCancelar,
  alDescartar,
}: {
  p: Pendiente;
  moneda: string;
  cuenta?: string;
  hoy: Fecha;
  confirmando: boolean;
  alPedirDescartar: () => void;
  alCancelar: () => void;
  alDescartar: () => void;
}) {
  const t = useTema();
  const tipo = String(p.cuerpo.tipo ?? 'gasto') as TipoMovimiento;
  const monto = String(p.cuerpo.monto ?? '0');
  const fecha = String(p.cuerpo.fecha ?? '');
  const titulo =
    (typeof p.cuerpo.descripcion === 'string' && p.cuerpo.descripcion) ||
    NOMBRE_TIPO[tipo] ||
    'Movimiento';
  const subtitulo = [
    p.error ? `No se pudo enviar: ${aMensaje({ message: p.error })}` : 'Sin enviar',
    fechas.esFecha(fecha) ? fechas.relativa(fecha, hoy) : null,
    cuenta ?? null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <View>
      <Fila
        icono={p.error ? 'warning-circle' : 'wifi-slash'}
        titulo={titulo}
        subtitulo={subtitulo}
        valor={
          <Monto
            valor={monto}
            moneda={moneda}
            tipo={tipo === 'ingreso' ? 'entrada' : tipo === 'gasto' ? 'salida' : 'neutro'}
          />
        }
        fin={
          confirmando ? undefined : (
            <BotonIcono
              icono="trash"
              etiqueta={`Descartar ${titulo}`}
              alPresionar={alPedirDescartar}
            />
          )
        }
      />
      {confirmando ? (
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: t.esp.sm,
            paddingHorizontal: t.esp.lg,
            paddingBottom: t.esp.md,
          }}
        >
          <View style={{ flex: 1, minWidth: 180 }}>
            <Texto rol="apoyo" tono="suave">
              No se podrá recuperar.
            </Texto>
          </View>
          <Boton variante="fantasma" etiqueta="Cancelar" alPresionar={alCancelar} />
          <Boton variante="peligro" etiqueta="Descartar" alPresionar={alDescartar} />
        </View>
      ) : null}
    </View>
  );
}

// ------------------------------------------------------------------ programados

function Programados() {
  const t = useTema();
  const { hoy, moneda } = useEspacio();
  const q = useRecurrentes();
  const cat = useCatalogos();
  if (q.isPending) {
    return (
      <View style={{ gap: t.esp.md }} accessibilityLabel="Cargando pagos programados">
        <Esqueleto alto={56} radio={t.radio.lg} />
        <Esqueleto alto={168} radio={t.radio.lg} />
      </View>
    );
  }
  if (q.isError) return <EstadoError error={q.error} alReintentar={() => void q.refetch()} />;
  const activos = q.data.filter((r) => r.activo);
  const pausados = q.data.filter((r) => !r.activo && !terminado(r)).length;
  if (activos.length === 0 && pausados === 0) {
    return (
      <EstadoVacio
        icono="repeat"
        titulo="No tienes pagos programados"
        texto="La luz, el alquiler, tu quincena. Llegan listos para confirmar."
        accion={{
          etiqueta: 'Agregar un pago programado',
          icono: 'plus',
          alPresionar: () =>
            router.push({ pathname: '/recurrentes', params: { nuevo: '1' } } as never),
        }}
      />
    );
  }
  return (
    <View style={{ gap: t.esp.lg }}>
      <Aviso tono="info" titulo="Llegan para que los confirmes">
        En su fecha pasan a Por confirmar.
      </Aviso>
      <Seccion
        titulo="Próximos"
        accion={{
          etiqueta: 'Administrar',
          alPresionar: () => router.push('/recurrentes' as never),
        }}
        pie={
          pausados > 0
            ? pausados === 1
              ? 'Tienes 1 pausado.'
              : `Tienes ${pausados} pausados.`
            : undefined
        }
      >
        {activos.map((r, k) => {
          const c = cat.cuentas.get(r.cuenta_id);
          return (
            <View key={r.id}>
              {k > 0 ? <Divisor sangria={70} /> : null}
              <Fila
                icono={
                  r.categoria_id
                    ? (cat.categorias.get(r.categoria_id)?.icono ?? 'repeat')
                    : 'repeat'
                }
                titulo={r.descripcion}
                subtitulo={`${NOMBRE_FRECUENCIA[r.frecuencia]} · ${fechas.relativa(r.proxima_fecha, hoy)}`}
                valor={
                  <Monto
                    valor={r.monto}
                    moneda={c?.moneda ?? moneda}
                    tipo={
                      r.tipo === 'ingreso' ? 'entrada' : r.tipo === 'gasto' ? 'salida' : 'neutro'
                    }
                  />
                }
                alPresionar={() =>
                  router.push({ pathname: '/recurrentes', params: { id: r.id } } as never)
                }
              />
            </View>
          );
        })}
      </Seccion>
      <Boton
        variante="secundario"
        etiqueta="Administrar pagos programados"
        icono="repeat"
        alPresionar={() => router.push('/recurrentes' as never)}
      />
    </View>
  );
}
