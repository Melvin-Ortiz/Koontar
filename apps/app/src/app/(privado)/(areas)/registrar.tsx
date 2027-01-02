// Registrar en tres toques: monto (teclado numérico primero), categoría sugerida y cuenta
// por defecto. Gasto, ingreso, transferencia y pago de deuda desde el mismo lugar. La vista
// completa añade nota, etiquetas, división en categorías y tasa. Sin conexión se guarda y
// se envía al volver la red, sin duplicar.
import {
  aMensaje,
  comparar,
  convertir,
  fechas,
  leerEntrada,
  repartoPago,
  restar,
} from '@koontar/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Platform, Pressable, TextInput, View, type TextStyle } from 'react-native';

import { useRecientes } from '@/features/historia/recientes';
import { esPasivo, nombreConMoneda } from '@/features/patrimonio/logica';
import { comoDictar } from '@/features/anotar/voz';
import { GUIAS } from '@/features/ayuda/guias';
import { categoriaPara } from '@/features/anotar/borrador';
import { useContextoAnotar } from '@/features/anotar/datos';
import {
  aCuerpo,
  cobroEnCuenta,
  partesGuardadas,
  teclear,
  fraseRegistro,
  saldoDespues,
  tipoCategoriaDe,
  validar,
  type Formulario,
  type TipoRegistro,
} from '@/features/registrar/logica';
import {
  BuscarCuenta,
  ElegirCuenta,
  hallar,
  MUCHAS,
  NadaHallado,
  PARA_BUSCAR,
} from '@/features/patrimonio/ElegirCuenta';
import { corto } from '@/lib/nombres';
import { Apartados, DosColumnas, PanelMonto, PieFormulario } from '@/ui/formulario';
import { useCambio } from '@/features/ajustes/tasa';
import { ElegirMoneda } from '@/features/monedas/ElegirMoneda';
import { registrar, siEspera } from '@/lib/cola';
import {
  useCategorias,
  useCuentas,
  useEtiquetas,
  useFavoritos,
  useMovimiento,
  useViajes,
} from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { nuevaSolicitud } from '@/lib/ids';
import { releerTodo } from '@/lib/consultas';
import { rpc } from '@/lib/supabase';
import type { CuentaConSaldo, MovimientoFila, Viaje } from '@/lib/tipos';
import {
  Boton,
  BotonIcono,
  Campo,
  Chips,
  Enlace,
  Esqueleto,
  MensajeError,
  Segmentado,
  Tarjeta,
  Texto,
  CampoFecha,
  IconoCategoria,
  Etiqueta,
  Divisor,
  Seccion,
} from '@/ui/componentes';
import { limpiar } from '@/ui/entrada';
import { simbolo, textoMonto } from '@/ui/dinero';
import { Pantalla, useEmergente } from '@/ui/estructura';
import { TecladoNumerico } from '@/ui/teclado';
import { hapticos } from '@/ui/hapticos';
import { Icono, type NombreIcono } from '@/ui/iconos';
import { RejillaPaginas } from '@/ui/paginas';
import { usePrimeraVista } from '@/ui/primeraVista';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

const NOMBRES: Record<TipoRegistro, string> = {
  gasto: 'Gasto',
  ingreso: 'Ingreso',
  transferencia: 'Transferencia',
  pago_deuda: 'Pago de deuda',
};

/** Qué es cada clase de movimiento, para no tener que adivinarlo por el nombre. */
const QUE_ES: Record<TipoRegistro, string> = {
  gasto: 'Dinero que sale de tus cuentas',
  ingreso: 'Dinero que te entra',
  transferencia: 'Dinero que pasas de una cuenta a otra',
  pago_deuda: 'Dinero que baja lo que debes',
};

/** El dibujo del monto cambia de postura con la clase de movimiento. */
const GIRO: Record<TipoRegistro, number> = {
  gasto: 0,
  ingreso: -14,
  transferencia: 10,
  pago_deuda: 20,
};

const DEL: Record<TipoRegistro, string> = {
  gasto: 'del gasto',
  ingreso: 'del ingreso',
  transferencia: 'de la transferencia',
  pago_deuda: 'del pago',
};

function iconoCuenta(c: CuentaConSaldo): NombreIcono {
  return (
    {
      efectivo: 'money',
      banco: 'bank',
      ahorro: 'piggy-bank',
      tarjeta: 'credit-card',
      prestamo: 'bank',
      certificado: 'vault',
      inversion: 'chart-line-up',
      bien: 'house',
      otra_deuda: 'handshake',
      san: 'users-three',
      por_cobrar: 'hand-coins',
    } as const
  )[c.tipo];
}

type Params = {
  id?: string;
  tipo?: TipoRegistro;
  favorito?: string;
  cuenta?: string;
  destino?: string;
  monto?: string;
  categoria?: string;
  descripcion?: string;
  moneda?: string;
  viaje?: string;
  devolucion?: string;
};

/** El formulario con que abre la pantalla: parámetros, favorito o el movimiento que se edita. */
function formularioInicial(
  params: Params,
  hoy: string,
  cuentas: CuentaConSaldo[],
  favoritos: {
    id: string;
    tipo: TipoRegistro;
    categoria_id: string | null;
    nombre: string;
    monto: string | null;
    cuenta_id: string | null;
  }[],
  edicion: MovimientoFila | null,
  viajes: Viaje[],
): Formulario {
  const operables = cuentas.filter(
    (c) => !['prestamo', 'bien', 'san', 'certificado', 'por_cobrar'].includes(c.tipo),
  );
  const principal = operables.find((c) => c.principal) ?? operables[0];
  const f: Formulario = {
    tipo: params.tipo ?? 'gasto',
    monto: params.monto ? (leerEntrada(params.monto)?.replace('-', '') ?? '') : '',
    cuentaId: params.cuenta ?? principal?.id ?? null,
    destinoId: params.destino ?? null,
    montoDestino: '',
    categoriaId: params.categoria ?? null,
    fecha: hoy,
    descripcion: params.descripcion ?? '',
    nota: '',
    interes: '',
    tasa: '',
    etiquetas: [],
    divisiones: [],
    moneda: params.moneda ?? null,
    montoCuenta: '',
    viajeId: params.viaje ?? null,
    devolucion: params.devolucion === '1',
  };
  // De viaje, lo normal es pagar en la moneda del destino: se abre así, y se cambia de un toque.
  const enCurso = viajes.find((v) =>
    params.viaje ? v.id === params.viaje : v.desde <= hoy && hoy <= v.hasta,
  );
  if (enCurso && f.tipo === 'gasto' && !params.favorito && !edicion) {
    f.viajeId = enCurso.id;
    f.moneda ??= enCurso.moneda;
  }
  const fav = params.favorito ? favoritos.find((x) => x.id === params.favorito) : undefined;
  if (fav) {
    Object.assign(f, {
      tipo: fav.tipo,
      categoriaId: fav.categoria_id,
      descripcion: fav.nombre,
      monto: fav.monto ?? '',
    });
    if (fav.cuenta_id) f.cuentaId = fav.cuenta_id;
  }
  if (edicion) {
    const origen = [...edicion.partidas].sort((x, y) => comparar(x.importe, y.importe))[0];
    const destino = edicion.partidas.find((p) => p !== origen);
    const tipo = (
      ['gasto', 'ingreso', 'transferencia', 'pago_deuda'].includes(edicion.tipo)
        ? edicion.tipo
        : 'gasto'
    ) as TipoRegistro;
    const cuentaOrigen = tipo === 'ingreso' ? edicion.partidas[0] : origen;
    const abs = (x?: string) => String(x ?? '').replace('-', '');
    Object.assign(f, {
      tipo,
      monto: abs(cuentaOrigen?.importe),
      cuentaId: cuentaOrigen?.cuenta_id ?? null,
      destinoId: destino?.cuenta_id ?? null,
      montoDestino: destino ? abs(destino.importe) : '',
      categoriaId: edicion.categorias.length === 1 ? edicion.categorias[0]!.categoria_id : null,
      fecha: edicion.fecha,
      descripcion: edicion.descripcion ?? '',
      nota: edicion.nota ?? '',
      etiquetas: edicion.etiquetas,
      viajeId: edicion.viaje_id ?? null,
    });
    if (edicion.moneda_original && edicion.monto_original) {
      f.moneda = edicion.moneda_original;
      f.montoCuenta = f.monto;
      f.monto = edicion.monto_original;
    }
    Object.assign(f, partesGuardadas(edicion, edicion.categorias, f.monto));
  }
  return f;
}

export default function Registrar() {
  const { hoy } = useEspacio();
  const params = useLocalSearchParams<Params>();
  const cuentas = useCuentas();
  const favoritos = useFavoritos();
  const editando = useMovimiento(params.id ?? '');
  const viajes = useViajes();
  // Sin esto, las categorías saldrían en un orden y cambiarían de sitio al llegar lo último usado.
  const recientes = useRecientes();
  const listo =
    cuentas.data &&
    (!params.favorito || favoritos.data) &&
    (!params.id || editando.data !== undefined) &&
    !viajes.isLoading &&
    !recientes.cargando;
  if (!listo) {
    return (
      <Pantalla ancho="formulario">
        <Esqueleto alto={40} />
        <Esqueleto alto={80} />
        <Esqueleto alto={200} />
      </Pantalla>
    );
  }
  const inicial = formularioInicial(
    params,
    hoy,
    cuentas.data ?? [],
    (favoritos.data ?? []) as never,
    params.id ? (editando.data ?? null) : null,
    viajes.data ?? [],
  );
  return (
    <FormularioRegistro
      key={`${params.id ?? ''}|${params.favorito ?? ''}`}
      inicial={inicial}
      params={params}
    />
  );
}

function FormularioRegistro({ inicial, params }: { inicial: Formulario; params: Params }) {
  const t = useTema();
  const v = useVentana();
  const emergente = useEmergente();
  const { espacio, completa, hoy, moneda } = useEspacio();
  const cuentas = useCuentas();
  const categorias = useCategorias();
  const etiquetas = useEtiquetas();
  const solicitud = useRef(nuevaSolicitud());
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mostrarErrores, setMostrarErrores] = useState(false);
  const [mas, setMas] = useState(false);
  const [altoPrimero, setAltoPrimero] = useState(ALTO_MONTO);
  const [verFecha, setVerFecha] = useState(false);
  const [eligiendoMoneda, setEligiendoMoneda] = useState(false);
  const [corrigiendo, setCorrigiendo] = useState(!!inicial.montoCuenta);
  const viajes = useViajes();
  const { ordenar } = useRecientes();
  const [f, setF] = useState<Formulario>(inicial);
  const cambiar = (c: Partial<Formulario>) => setF((x) => ({ ...x, ...c }));
  // Sin categoría elegida, la que la persona suele ponerle a ese comercio.
  const ctx = useContextoAnotar();
  const sugerida =
    ctx &&
    !params.id &&
    !f.categoriaId &&
    f.divisiones.length === 0 &&
    (f.tipo === 'gasto' || f.tipo === 'ingreso') &&
    f.descripcion.trim().length >= 3
      ? categoriaPara(f.descripcion, tipoCategoriaDe(f), ctx)
      : null;
  // Una fecha que no es hoy, ayer ni anteayer se muestra en su propio campo.
  const fechaPropia = ![hoy, fechas.sumarDias(hoy, -1), fechas.sumarDias(hoy, -2)].includes(
    f.fecha,
  );

  const cuenta = cuentas.data?.find((c) => c.id === f.cuentaId);
  const destino = cuentas.data?.find((c) => c.id === f.destinoId);
  const tipoCat = tipoCategoriaDe(f);
  const cats = useMemo(() => {
    const lista = (categorias.data ?? []).filter(
      (c) => c.tipo === tipoCat && !c.archivada_en && !c.padre_id && c.sistema !== 'intereses',
    );
    const orden = ordenar(lista);
    // La sugerida va de primera para que se vea sin buscarla.
    return sugerida
      ? [...orden.filter((c) => c.id === sugerida), ...orden.filter((c) => c.id !== sugerida)]
      : orden;
  }, [categorias.data, tipoCat, sugerida, ordenar]);

  // Dos filas con las últimas que usó; el resto, con un toque. La elegida siempre queda a la vista.
  const elegidaCat = f.categoriaId ?? sugerida;

  // Pago de préstamo: el interés del mes con la tasa de la cuenta, como sugerencia.
  const montoLeido = leerEntrada(f.monto);
  const { tasaDe } = useCambio();
  // Lo que cobró el banco era de otro monto: al cambiarlo se vuelve a calcular.
  const ponerMonto = (monto: string) => {
    setCorrigiendo(false);
    cambiar({ monto, montoCuenta: '' });
  };
  const conMoneda = f.tipo === 'gasto' || f.tipo === 'ingreso';
  // En el teléfono, el teclado y las categorías se reparten el alto: al entrar nada sale cortado.
  const {
    reparto,
    apretada,
    refInicio,
    refTeclado,
    refRejilla,
    refFin,
    refCuenta,
    refFecha,
    refPie,
  } = usePrimeraVista(
    conMoneda && f.divisiones.length === 0 ? cats.length : 0,
    [f.tipo, f.divisiones.length > 0, corrigiendo, !!sugerida, !!cuentas.data].join(),
  );
  const columnasCats = v.clase === 'telefono' ? 3 : 4;
  const cortas = (v.clase === 'telefono' ? (reparto?.filas ?? 2) : 2) * columnasCats;
  const monedaCuenta = cuenta?.moneda ?? moneda;
  const monedaMonto = (conMoneda ? f.moneda : null) ?? monedaCuenta;
  const cobro = cobroEnCuenta(f, cuenta?.moneda, tasaDe);
  // Lo que se mueve de verdad en la cuenta.
  const montoReal = cobro ? cobro.monto : montoLeido;
  const interesSugerido =
    f.tipo === 'pago_deuda' && destino?.tipo === 'prestamo' && destino.tasa_anual && montoLeido
      ? repartoPago(destino.saldo, Number(destino.tasa_anual), montoLeido).interes
      : null;

  // Aviso, sin bloquear, cuando el efectivo o una cuenta quedaría en negativo.
  const quedaria =
    !params.id &&
    f.tipo !== 'ingreso' &&
    f.fecha <= hoy &&
    cuenta &&
    ['efectivo', 'banco', 'ahorro'].includes(cuenta.tipo) &&
    montoReal &&
    comparar(restar(cuenta.saldo, montoReal), '0') < 0
      ? restar(cuenta.saldo, montoReal)
      : null;

  // Entre monedas, lo que llega se estima con las tasas guardadas; la persona puede corregirlo.
  const estimadoDestino = (() => {
    if (!cuenta || !destino || cuenta.moneda === destino.moneda || !montoLeido) return null;
    const a = tasaDe(cuenta.moneda);
    const b = tasaDe(destino.moneda);
    if (!a || !b) return null;
    return convertir(montoLeido, a, b);
  })();
  const conCategoria: Formulario = sugerida ? { ...f, categoriaId: sugerida } : f;
  const fEnvio: Formulario =
    estimadoDestino && !f.montoDestino.trim()
      ? { ...conCategoria, montoDestino: estimadoDestino }
      : conCategoria;

  const interesMes =
    f.tipo === 'pago_deuda' && destino?.tipo === 'prestamo' && destino.tasa_anual
      ? repartoPago(destino.saldo, Number(destino.tasa_anual), '999999999999').interes
      : null;

  const errores = validar(fEnvio, cuenta?.moneda, destino?.moneda, cobro);
  const listo = Object.keys(errores).length === 0;

  async function guardar() {
    setMostrarErrores(true);
    if (!listo) {
      hapticos.aviso();
      return;
    }
    setEnviando(true);
    setError(null);
    try {
      const cuerpo = aCuerpo(fEnvio, espacio.id, solicitud.current, cobro);
      if (params.id) {
        await rpc('editar_movimiento', { p_id: params.id, p: cuerpo });
        releerTodo();
        emergente('Cambios guardados');
      } else {
        const r = await registrar(cuerpo as Parameters<typeof registrar>[0]);
        const texto = `${f.devolucion ? 'Devolución' : NOMBRES[f.tipo]} de ${textoMonto(leerEntrada(f.monto) ?? '0', monedaMonto)}`;
        if (r.estado === 'en_cola') {
          emergente(`${texto} guardado${siEspera(r)}`);
        } else {
          emergente(`${texto} guardado`, {
            deshacer: async () => {
              try {
                await rpc('borrar_movimiento', { p_id: r.id });
                releerTodo();
              } catch (e) {
                emergente(aMensaje(e), { error: true });
              }
            },
          });
        }
      }
      hapticos.exito();
      if (router.canGoBack()) router.back();
      else router.replace('/');
    } catch (e) {
      setError(aMensaje(e));
      hapticos.aviso();
    } finally {
      setEnviando(false);
    }
  }

  const viajesDeEseDia = (viajes.data ?? []).filter(
    (x) => x.id === f.viajeId || (x.desde <= f.fecha && f.fecha <= x.hasta),
  );
  const origenes = ordenar(
    (cuentas.data ?? []).filter(
      (c) =>
        !['prestamo', 'bien', 'san', 'certificado', 'por_cobrar'].includes(c.tipo) &&
        // Se puede comprar fiado en la tienda, pero de esa deuda no sale dinero.
        (conMoneda || c.tipo !== 'otra_deuda'),
    ),
    f.tipo === 'ingreso' ? 'entra' : 'sale',
  );
  const destinos = ordenar(
    f.tipo === 'pago_deuda'
      ? (cuentas.data ?? []).filter((c) => ['tarjeta', 'prestamo', 'otra_deuda'].includes(c.tipo))
      : (cuentas.data ?? []).filter((c) => c.id !== f.cuentaId && !['bien'].includes(c.tipo)),
    'entra',
  );
  // En PC, a dónde puede ir el dinero va separado: no es lo mismo tu ahorro que lo que te deben.
  const gruposDestino =
    f.tipo === 'pago_deuda'
      ? [{ nombre: '', cuentas: destinos }]
      : [
          {
            nombre: 'Tus cuentas',
            cuentas: destinos.filter((c) => !esPasivo(c.tipo) && c.tipo !== 'por_cobrar'),
          },
          { nombre: 'Lo que debes', cuentas: destinos.filter((c) => esPasivo(c.tipo)) },
          { nombre: 'Personas', cuentas: destinos.filter((c) => c.tipo === 'por_cobrar') },
        ].filter((g) => g.cuentas.length > 0);
  const tecladoPropio = Platform.OS !== 'web' || v.clase === 'telefono';
  const montoMostrado = conMiles(f.monto);
  const err = mostrarErrores ? errores : {};

  // Con sitio, cada paso va en su tarjeta. En PC son dos: el dinero a la izquierda y en qué fue a
  // la derecha, todo sin bajar. En tableta van en fila, con el monto encima.
  const enPc = v.amplia && !tecladoPropio;
  const dosLados = enPc && v.grande;
  const rotulo = (texto: string) => (
    <Texto rol={enPc ? 'cuerpoFuerte' : 'etiqueta'} tono={enPc ? 'normal' : 'suave'}>
      {texto}
    </Texto>
  );
  const quedara =
    cuenta && montoReal && !params.id && f.fecha <= hoy
      ? saldoDespues(cuenta.saldo, montoReal, f.tipo)
      : null;
  const efecto = !cuenta
    ? null
    : quedara && cuenta.tipo === 'tarjeta' && comparar(quedara, '0') < 0
      ? `Deberás ${textoMonto(quedara.replace('-', ''), cuenta.moneda)} en ${corto(cuenta.nombre)}`
      : quedara
        ? `${corto(cuenta.nombre)} queda en ${textoMonto(quedara, cuenta.moneda)}`
        : cuenta.tipo === 'tarjeta' && comparar(cuenta.saldo, '0') < 0
          ? `Debes ${textoMonto(cuenta.saldo.replace('-', ''), cuenta.moneda)} en ${corto(cuenta.nombre)}`
          : `Tienes ${textoMonto(cuenta.saldo, cuenta.moneda)} en ${corto(cuenta.nombre)}`;
  // Al pasar dinero o pagar, también se ve cómo queda el otro lado.
  const llega = destino && quedara ? (leerEntrada(fEnvio.montoDestino) ?? montoReal) : null;
  const delOtroLado =
    destino && llega
      ? (() => {
          const x = saldoDespues(destino.saldo, llega, 'ingreso');
          const debe = comparar(x, '0') < 0;
          return destino.tipo === 'por_cobrar'
            ? ` · ${corto(destino.nombre)} te deberá ${textoMonto(x, destino.moneda)}`
            : debe
              ? ` · Deberás ${textoMonto(x.replace('-', ''), destino.moneda)} en ${corto(destino.nombre)}`
              : ` · ${corto(destino.nombre)} queda en ${textoMonto(x, destino.moneda)}`;
        })()
      : '';
  const corregirCobro = () => {
    setCorrigiendo(true);
    cambiar({ montoCuenta: cobro?.estimado ?? '' });
  };
  const campoCobro =
    cobro && montoLeido && (corrigiendo || !cobro.estimado) ? (
      <Campo
        etiqueta={
          f.tipo === 'ingreso'
            ? `Cuánto entró en ${monedaCuenta}`
            : `Cuánto te cobraron en ${monedaCuenta}`
        }
        moneda={monedaCuenta}
        value={f.montoCuenta}
        onChangeText={(x) => cambiar({ montoCuenta: x })}
        keyboardType="decimal-pad"
        placeholder={cobro.estimado ?? '0.00'}
        error={err.montoCuenta}
      />
    ) : null;
  const montoPc = (
    <PanelMonto
      suelto={!dosLados}
      giro={GIRO[f.tipo]}
      alto={dosLados ? altoPrimero : undefined}
      titulo={`Monto ${f.devolucion ? 'de la devolución' : DEL[f.tipo]}`}
      valor={f.monto}
      alEscribir={ponerMonto}
      alEnviar={() => void guardar()}
      moneda={monedaMonto}
      alCambiarMoneda={conMoneda ? () => setEligiendoMoneda(true) : undefined}
      entrada={f.tipo === 'ingreso'}
      error={err.monto}
      cobro={
        cobro?.estimado && !corrigiendo
          ? {
              texto: `${textoMonto(cobro.estimado, monedaCuenta)} en ${corto(cuenta?.nombre ?? '')}`,
              lectura: `En ${corto(cuenta?.nombre ?? '')}: ${textoMonto(cobro.estimado, monedaCuenta)}. Corregir`,
              alCorregir: corregirCobro,
            }
          : undefined
      }
      efecto={efecto ? { texto: `${efecto}${delOtroLado}`, alerta: !!quedaria } : null}
    />
  );
  const bloqueMonto = (
    <>
      {/* Monto */}
      <View
        style={{
          alignItems: 'center',
          gap: 4,
          paddingVertical: (apretada ? 0 : 8) + (reparto?.aire ?? 0) / 2,
          marginVertical: apretada ? -6 : 0,
        }}
      >
        {tecladoPropio && apretada && conMoneda ? (
          // En un teléfono bajito la moneda se cambia en el símbolo, sin un botón aparte.
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Moneda del monto: ${monedaMonto}. Cambiar`}
              hitSlop={8}
              onPress={() => setEligiendoMoneda(true)}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 10,
                minHeight: 38,
                borderRadius: t.radio.md,
                backgroundColor: pressed ? t.c.controlPresionado : t.c.control,
              })}
            >
              <Texto rol="subtitulo">{simbolo(monedaMonto)}</Texto>
              <Icono nombre="caret-down" tamano={14} color={t.c.textoSuave} />
            </Pressable>
            <Texto
              rol="cifraHeroe"
              tono={f.tipo === 'ingreso' ? 'entrada' : 'normal'}
              rolAccesible="summary"
              estilo={tamCifra(`${simbolo(monedaMonto)} ${montoMostrado}`)}
            >
              {montoMostrado}
            </Texto>
          </View>
        ) : tecladoPropio ? (
          <Texto
            rol="cifraHeroe"
            tono={f.tipo === 'ingreso' ? 'entrada' : 'normal'}
            rolAccesible="summary"
            estilo={tamCifra(`${simbolo(monedaMonto)} ${montoMostrado}`)}
          >
            {simbolo(monedaMonto)} {montoMostrado}
          </Texto>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Texto rol="cifraGrande" tono="suave">
              {simbolo(monedaMonto)}
            </Texto>
            <TextInput
              autoFocus
              value={f.monto ? montoMostrado : ''}
              onChangeText={(x) => ponerMonto(limpiar('dinero', x).valor)}
              keyboardType="decimal-pad"
              placeholder="0.00"
              placeholderTextColor={t.c.textoTenue}
              accessibilityLabel="Monto"
              onSubmitEditing={() => void guardar()}
              style={[
                t.texto('cifraHeroe'),
                {
                  color: f.tipo === 'ingreso' ? t.c.entrada : t.c.texto,
                  // El ancho sigue a la cifra para que el símbolo quede pegado a ella.
                  width: Math.max(4, (f.monto ? montoMostrado : '0.00').length + 1) * 27,
                  maxWidth: '80%',
                  textAlign: 'left',
                  ...(Platform.OS === 'web'
                    ? ({ outlineStyle: 'none' } as unknown as object)
                    : null),
                },
              ]}
            />
          </View>
        )}
        {err.monto ? (
          <Texto rol="nota" tono="peligro">
            {err.monto}
          </Texto>
        ) : null}
        {conMoneda && !(tecladoPropio && apretada) ? (
          <View style={{ alignSelf: 'center', marginTop: 8 }}>
            <Boton
              variante="secundario"
              tamano="sm"
              icono="coins"
              etiqueta={monedaMonto}
              etiquetaAccesible={`Moneda del monto: ${monedaMonto}. Cambiar`}
              alPresionar={() => setEligiendoMoneda(true)}
            />
          </View>
        ) : null}
        {cobro && !corrigiendo && cobro.estimado ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`En ${corto(cuenta?.nombre ?? '')}: ${textoMonto(cobro.estimado, monedaCuenta)}. Corregir`}
            onPress={corregirCobro}
            style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 }}
          >
            <Texto rol="cuerpo" tono="suave">
              {`${textoMonto(cobro.estimado, monedaCuenta)} en ${corto(cuenta?.nombre ?? '')}`}
            </Texto>
            <Icono nombre="pencil" tamano={16} color={t.c.textoTenue} />
          </Pressable>
        ) : null}
      </View>
      {campoCobro}
      {tecladoPropio ? (
        <View ref={refTeclado}>
          <TecladoNumerico
            alto={reparto?.tecla}
            alTeclear={(k) => ponerMonto(teclear(f.monto, k))}
          />
        </View>
      ) : null}
    </>
  );
  const devolucion = (
    <Chips
      etiqueta="Qué clase de ingreso"
      opciones={[
        {
          valor: 'devolucion',
          etiqueta: 'Es la devolución de una compra',
        },
      ]}
      activos={f.devolucion ? ['devolucion'] : []}
      alCambiar={() => cambiar({ devolucion: !f.devolucion, categoriaId: null })}
    />
  );
  const bloqueCategoria = (
    <>
      {/* Categoría (gasto e ingreso) */}
      {(f.tipo === 'gasto' || f.tipo === 'ingreso') && f.divisiones.length === 0 ? (
        <View style={{ gap: 8 }}>
          {f.tipo === 'ingreso' && !enPc ? devolucion : null}
          <RejillaPaginas
            que="categorías"
            etiqueta="Categoría"
            refCaja={refRejilla}
            items={cats}
            columnas={columnasCats}
            filas={cortas / columnasCats}
            elegido={cats.findIndex((c) => c.id === elegidaCat)}
            encabezar={(pasador) => (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36 }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  {rotulo(sugerida ? 'Categoría, elegida por el nombre' : 'Categoría')}
                </View>
                {f.tipo === 'ingreso' && enPc ? devolucion : null}
                {pasador}
              </View>
            )}
            pintar={(c, lado) => {
              const activa = (f.categoriaId ?? sugerida) === c.id;
              const nombre = nombreEnFicha(c.nombre, lado - 4, t.texto('nota'));
              return (
                <Pressable
                  key={c.id}
                  accessibilityRole="radio"
                  aria-checked={activa}
                  onPress={() => {
                    hapticos.toque();
                    cambiar({ categoriaId: f.categoriaId === c.id ? null : c.id });
                  }}
                  style={({ hovered }: { pressed: boolean; hovered?: boolean }) => ({
                    width: lado,
                    minHeight: reparto?.ficha ?? 88,
                    paddingVertical: 4,
                    gap: 2,
                    borderRadius: t.radio.md,
                    borderWidth: 2,
                    borderColor: activa ? t.c.primario : 'transparent',
                    // Dentro de su tarjeta van hundidas; sueltas sobre el fondo, levantadas.
                    boxShadow: activa || enPc ? undefined : t.sombra.control,
                    backgroundColor: activa
                      ? t.c.primarioSuave
                      : !enPc
                        ? t.c.elevada
                        : hovered
                          ? t.c.superficieAlt
                          : t.c.fondo,
                    alignItems: 'center',
                    justifyContent: 'center',
                  })}
                >
                  <IconoCategoria nombre={c.icono} tamano={26} />
                  <View
                    style={{
                      minHeight: 2 * Number(t.texto('nota').lineHeight),
                      alignSelf: 'stretch',
                      justifyContent: 'center',
                      paddingHorizontal: nombre.aire,
                    }}
                  >
                    <Texto
                      rol="nota"
                      alinear="center"
                      lineas={nombre.lineas}
                      tono={activa ? 'primario' : 'normal'}
                      estilo={nombre.estilo}
                    >
                      {c.nombre}
                    </Texto>
                  </View>
                </Pressable>
              );
            }}
          />
        </View>
      ) : null}
    </>
  );
  const [buscaDestino, setBuscaDestino] = useState('');
  const buscaDestinos = enPc && gruposDestino.length > 1 && destinos.length > PARA_BUSCAR;
  const gruposVisibles = buscaDestinos
    ? gruposDestino
        .map((g) => ({ ...g, cuentas: [...hallar(g.cuentas, buscaDestino)] }))
        .filter((g) => g.cuentas.length > 0)
    : gruposDestino;
  const elegirCuenta = (
    etiqueta: string,
    lista: CuentaConSaldo[],
    elegida: string | null,
    alElegir: (id: string) => void,
    // Con varios grupos, el buscador es uno solo, arriba.
    porGrupos = false,
  ) =>
    enPc || lista.length > MUCHAS ? (
      <ElegirCuenta
        // En el teléfono, muchas cuentas no se buscan deslizando: un renglón abre la lista.
        fila={!enPc}
        caja="hoja"
        etiqueta={enPc ? etiqueta : 'Cuenta'}
        cuentas={lista}
        elegida={elegida}
        alElegir={alElegir}
        monedaBase={moneda}
        porPagina={porGrupos && destinos.length > 12 ? 4 : 8}
        sinBuscar={porGrupos}
      />
    ) : (
      <Chips
        etiqueta={etiqueta}
        opciones={lista.map((c) => ({
          valor: c.id,
          etiqueta: nombreConMoneda(c, moneda),
          icono: iconoCuenta(c),
        }))}
        activos={elegida ? [elegida] : []}
        alCambiar={alElegir}
      />
    );
  // En el teléfono, pasar dinero es un recorrido: de dónde sale y a dónde va, uno debajo del otro.
  const recorrido = v.clase === 'telefono' && !conMoneda && destinos.length > 0;
  const deDondeADonde = recorrido ? (
    <Seccion>
      <ElegirCuenta
        fila
        etiqueta="Sale de"
        cuentas={origenes}
        elegida={f.cuentaId}
        alElegir={(id) => cambiar({ cuentaId: id })}
        monedaBase={moneda}
      />
      <Divisor sangria={50} />
      <ElegirCuenta
        fila
        etiqueta={f.tipo === 'pago_deuda' ? 'Qué pagas' : 'Va a'}
        cuentas={gruposDestino.flatMap((g) => g.cuentas)}
        elegida={f.destinoId}
        alElegir={(id) => cambiar({ destinoId: id })}
        monedaBase={moneda}
      />
    </Seccion>
  ) : null;
  const bloqueOrigen = (
    <View ref={refCuenta} style={{ gap: enPc ? 12 : 8 }}>
      {deDondeADonde ?? rotulo(f.tipo === 'ingreso' ? 'Entra a' : 'Sale de')}
      {recorrido
        ? null
        : elegirCuenta(
            f.tipo === 'ingreso' ? 'Cuenta donde entra' : 'Cuenta de donde sale',
            origenes,
            f.cuentaId,
            (id) => cambiar({ cuentaId: id }),
          )}
      {err.cuenta ? (
        <Texto rol="nota" tono="peligro">
          {err.cuenta}
        </Texto>
      ) : quedaria && !enPc ? (
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}>
          <Icono nombre="warning" tamano={16} color={t.c.aviso} />
          <Texto rol="nota" tono="aviso">
            {`${corto(cuenta?.nombre ?? '')} quedaría en ${textoMonto(quedaria, cuenta?.moneda ?? moneda)}.`}
          </Texto>
        </View>
      ) : null}
    </View>
  );
  const bloqueDestino =
    f.tipo === 'transferencia' || f.tipo === 'pago_deuda' ? (
      <View style={{ gap: 8 }}>
        {recorrido ? null : (
          <Etiqueta
            apartado={enPc}
            guia={f.tipo === 'pago_deuda' ? GUIAS.pagarDeuda : GUIAS.transferir}
          >
            {f.tipo === 'pago_deuda' ? 'Qué pagas' : 'Va a'}
          </Etiqueta>
        )}
        {recorrido ? null : destinos.length === 0 ? (
          <View ref={refFin} style={{ gap: t.esp.md, alignItems: 'flex-start' }}>
            <Texto rol="apoyo" tono="suave">
              {f.tipo === 'pago_deuda'
                ? 'Todavía no tienes deudas anotadas.'
                : 'Para pasar dinero necesitas otra cuenta.'}
            </Texto>
            <Boton
              variante="secundario"
              icono="plus"
              etiqueta={f.tipo === 'pago_deuda' ? 'Agregar una deuda' : 'Agregar otra cuenta'}
              alPresionar={() => router.push('/cuenta/nueva')}
            />
          </View>
        ) : (
          <View ref={refFin} style={{ gap: t.esp.lg }}>
            {buscaDestinos ? (
              <BuscarCuenta value={buscaDestino} onChangeText={setBuscaDestino} />
            ) : null}
            {buscaDestinos && gruposVisibles.length === 0 ? <NadaHallado /> : null}
            {(enPc ? gruposVisibles : [{ nombre: '', cuentas: destinos }]).map((g) => (
              <View key={g.nombre + buscaDestino} style={{ gap: 8 }}>
                {g.nombre ? (
                  <Texto rol="nota" tono="suave">
                    {g.nombre}
                  </Texto>
                ) : null}
                {elegirCuenta(
                  f.tipo === 'pago_deuda' ? 'Deuda que pagas' : g.nombre || 'Cuenta destino',
                  g.cuentas,
                  f.destinoId,
                  (id) => cambiar({ destinoId: id }),
                  enPc && gruposDestino.length > 1,
                )}
              </View>
            ))}
          </View>
        )}
        {err.destino ? (
          <Texto rol="nota" tono="peligro">
            {err.destino}
          </Texto>
        ) : null}
        {cuenta && destino && cuenta.moneda !== destino.moneda ? (
          <Campo
            etiqueta="Cuánto llega"
            moneda={destino.moneda}
            obligatorio
            value={f.montoDestino}
            onChangeText={(x) => cambiar({ montoDestino: x })}
            placeholder={estimadoDestino ?? '0.00'}
            error={err.montoDestino}
            ayuda={
              estimadoDestino
                ? `Con tu tasa llegan ${textoMonto(estimadoDestino, destino.moneda)}.`
                : 'Lo que dice tu banco.'
            }
          />
        ) : null}
        {f.tipo === 'pago_deuda' && destinos.length > 0 ? (
          <View style={{ marginTop: 8 }}>
            <Campo
              etiqueta="De eso, intereses y cargos (opcional)"
              moneda={moneda}
              guia={GUIAS.intereses}
              value={f.interes}
              onChangeText={(x) => cambiar({ interes: x })}
              error={err.interes}
              ayuda={
                interesSugerido && !f.interes
                  ? interesMes && montoLeido && comparar(montoLeido, interesMes) <= 0
                    ? `No cubre los intereses del mes: ${textoMonto(interesMes, destino?.moneda ?? moneda)}.`
                    : `Unos ${textoMonto(interesSugerido, destino?.moneda ?? moneda)} según la tasa.`
                  : 'El resto baja lo que debes.'
              }
            />
          </View>
        ) : null}
      </View>
    ) : null;
  const bloqueViaje =
    viajesDeEseDia.length > 0 && tipoCategoriaDe(f) === 'gasto' && conMoneda ? (
      <View style={{ gap: 8 }}>
        {rotulo('Viaje')}
        <Chips
          etiqueta="Viaje"
          opciones={viajesDeEseDia.map((x) => ({
            valor: x.id,
            etiqueta: x.nombre,
            icono: 'airplane' as const,
          }))}
          activos={f.viajeId ? [f.viajeId] : []}
          alCambiar={(id) => cambiar({ viajeId: f.viajeId === id ? null : id })}
        />
      </View>
    ) : null;
  const dias = [
    { valor: hoy, etiqueta: 'Hoy' },
    { valor: fechas.sumarDias(hoy, -1), etiqueta: 'Ayer' },
    { valor: fechas.sumarDias(hoy, -2), etiqueta: fechas.corta(fechas.sumarDias(hoy, -2)) },
    {
      valor: OTRA_FECHA,
      etiqueta: fechaPropia ? fechas.corta(f.fecha, hoy) : 'Otra fecha',
      icono: enPc ? undefined : ('calendar' as NombreIcono),
    },
  ];
  const diaElegido = fechaPropia || verFecha ? OTRA_FECHA : f.fecha;
  const elegirDia = (x: string) => {
    if (x === OTRA_FECHA) setVerFecha(true);
    else {
      setVerFecha(false);
      cambiar({ fecha: x });
    }
  };
  const bloqueFecha = (
    <>
      {/* Fecha */}
      <View ref={refFecha} style={{ gap: enPc ? 12 : 8 }}>
        {rotulo('Fecha')}
        {enPc ? (
          <Segmentado
            etiqueta="Fecha"
            ancho
            opciones={dias}
            valor={diaElegido}
            alCambiar={elegirDia}
          />
        ) : (
          <Chips etiqueta="Fecha" opciones={dias} activos={[diaElegido]} alCambiar={elegirDia} />
        )}
        {verFecha || fechaPropia ? (
          <CampoFecha
            etiqueta="¿Qué día fue?"
            value={f.fecha}
            onChangeText={(x) => cambiar({ fecha: x })}
          />
        ) : null}
      </View>
    </>
  );
  const enlaces = [
    completa || mas ? null : (
      <Enlace
        key="mas"
        etiqueta="Más opciones"
        alPresionar={() => setMas(true)}
        icono="caret-down"
      />
    ),
    f.tipo === 'gasto' && !params.id ? (
      <Enlace
        key="varios"
        etiqueta="Pagué por varios"
        icono="users-three"
        alPresionar={() =>
          router.push({
            pathname: '/me-deben/nuevo',
            params: {
              modo: 'dividir',
              monto: montoReal ?? '',
              cuenta: f.cuentaId ?? '',
              categoria: conCategoria.categoriaId ?? '',
              descripcion: f.descripcion,
            },
          } as never)
        }
      />
    ) : null,
  ].filter(Boolean);
  const bloqueResto = (
    <>
      <Campo
        etiqueta="Descripción o comercio (opcional)"
        tipo="titulo"
        guia={GUIAS.descripcion}
        value={f.descripcion}
        onChangeText={(x) => cambiar({ descripcion: x })}
        placeholder={
          f.tipo === 'gasto' ? 'Colmado Don Pedro' : f.tipo === 'ingreso' ? 'Quincena' : ''
        }
        maxLength={80}
      />

      {completa || mas ? (
        <View style={{ gap: 16 }}>
          <Campo
            etiqueta="Nota (opcional)"
            guia={GUIAS.nota}
            value={f.nota}
            onChangeText={(x) => cambiar({ nota: x })}
            multiline
            maxLength={500}
          />
          {(etiquetas.data ?? []).length > 0 ? (
            <View style={{ gap: 8 }}>
              <Texto rol="etiqueta" tono="suave">
                Etiquetas
              </Texto>
              <Chips
                etiqueta="Etiquetas"
                opciones={ordenar(etiquetas.data ?? []).map((e) => ({
                  valor: e.id,
                  etiqueta: e.nombre,
                  icono: 'hash' as const,
                }))}
                varias
                activos={f.etiquetas}
                alCambiar={(id) =>
                  cambiar({
                    etiquetas: f.etiquetas.includes(id)
                      ? f.etiquetas.filter((x) => x !== id)
                      : [...f.etiquetas, id],
                  })
                }
              />
            </View>
          ) : null}
          {cuenta && cuenta.moneda !== moneda && f.tipo !== 'transferencia' ? (
            <Campo
              etiqueta={`Cuántos ${simbolo(moneda)} por 1 ${cuenta.moneda} (opcional)`}
              tipo="tasa"
              guia={GUIAS.tasaCambio}
              value={f.tasa}
              onChangeText={(x) => cambiar({ tasa: x })}
              ayuda="Si la dejas vacía, usamos la de Ajustes."
            />
          ) : null}
          {f.tipo === 'gasto' || f.tipo === 'ingreso' ? (
            <Division f={f} moneda={monedaMonto} cambiar={cambiar} error={err.division} />
          ) : null}
        </View>
      ) : null}
      {enlaces.length > 0 && enPc ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>{enlaces}</View>
      ) : (
        enlaces
      )}
    </>
  );

  const lugar = `${f.tipo === 'ingreso' ? 'Entra a' : 'Sale de'} ${corto(cuenta?.nombre ?? '')} · ${
    f.fecha === hoy
      ? 'Hoy'
      : f.fecha === fechas.sumarDias(hoy, -1)
        ? 'Ayer'
        : fechas.corta(f.fecha, hoy)
  }`;

  const tipos = (
    <Segmentado
      etiqueta="Tipo de movimiento"
      valor={f.tipo}
      ancho
      alCambiar={(tipo) =>
        cambiar({
          tipo,
          categoriaId: null,
          destinoId: null,
          divisiones: [],
          interes: '',
          montoCuenta: '',
          devolucion: false,
        })
      }
      opciones={[
        { valor: 'gasto', etiqueta: 'Gasto' },
        { valor: 'ingreso', etiqueta: 'Ingreso' },
        { valor: 'transferencia', etiqueta: 'Transferir' },
        { valor: 'pago_deuda', etiqueta: 'Pagar deuda' },
      ]}
    />
  );
  const etiquetaGuardar = params.id
    ? 'Guardar cambios'
    : `Guardar ${f.devolucion ? 'devolución' : NOMBRES[f.tipo].toLowerCase()}`;
  const botonGuardar = (
    <Boton
      etiqueta={etiquetaGuardar}
      ancho
      tamano="lg"
      cargando={enviando}
      alPresionar={() => void guardar()}
    />
  );
  const titulo = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <BotonIcono
        icono="x"
        etiqueta="Cerrar"
        alPresionar={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Texto rol="encabezado" rolAccesible="header">
          {params.id ? 'Editar movimiento' : 'Registrar'}
        </Texto>
        {enPc ? (
          <Texto rol="nota" tono="suave">
            {f.devolucion ? 'Te devolvieron una compra' : QUE_ES[f.tipo]}
          </Texto>
        ) : null}
      </View>
    </View>
  );
  const anotalo = params.id ? null : (
    <Boton
      variante="secundario"
      tamano="sm"
      icono={comoDictar() ? 'microphone' : 'note-pencil'}
      etiqueta={comoDictar() ? 'Dictarlo' : 'Anótalo'}
      alPresionar={() => router.replace((comoDictar() ? '/anotar?con=voz' : '/anotar') as never)}
    />
  );
  // Con muchas cuentas a donde transferir, la fecha pasa al otro lado y las dos quedan parejas.
  const fechaConElDinero = !conMoneda && destinos.length > 4;
  const frase = fraseRegistro({
    tipo: f.tipo,
    devolucion: f.devolucion,
    monto: montoLeido && comparar(montoLeido, '0') > 0 ? textoMonto(montoLeido, monedaMonto) : null,
    cuenta: cuenta?.nombre ?? null,
    destino: destino?.nombre ?? null,
    categoria: f.divisiones.length
      ? 'varias categorías'
      : (cats.find((c) => c.id === elegidaCat)?.nombre ?? null),
    dia:
      f.fecha === hoy
        ? 'Hoy'
        : f.fecha === fechas.sumarDias(hoy, -1)
          ? 'Ayer'
          : fechas.corta(f.fecha, hoy),
  });

  return (
    <Pantalla
      ancho={dosLados ? 'completo' : 'formulario'}
      refPie={refPie}
      junta={apretada}
      pie={
        <View style={{ gap: 8 }}>
          <MensajeError>{error}</MensajeError>
          {/* Lo que no se ve al entrar ya va puesto: aquí se lee y, al tocarlo, se cambia. */}
          {v.clase === 'telefono' && conMoneda && cuenta ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${lugar}. Cambiar la cuenta o la fecha`}
              hitSlop={8}
              onPress={() =>
                (refCuenta.current as unknown as HTMLElement | null)?.scrollIntoView?.({
                  block: 'center',
                  behavior: 'smooth',
                })
              }
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
              }}
            >
              <Texto rol="nota" tono="suave" lineas={1}>
                {lugar}
              </Texto>
              <Icono nombre="caret-down" tamano={14} color={t.c.textoSuave} />
            </Pressable>
          ) : null}
          {enPc ? (
            <PieFormulario
              {...frase}
              boton={etiquetaGuardar}
              alGuardar={() => void guardar()}
              cargando={enviando}
            />
          ) : (
            botonGuardar
          )}
        </View>
      }
    >
      {dosLados ? (
        <DosColumnas
          centradas
          izquierda={titulo}
          derecha={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.md }}>
              <View style={{ flex: 1, minWidth: 0 }}>{tipos}</View>
              <View>{anotalo}</View>
            </View>
          }
        />
      ) : (
        <View ref={refInicio} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1, minWidth: 0 }}>{titulo}</View>
          {anotalo}
        </View>
      )}

      {dosLados ? null : tipos}

      {dosLados ? (
        <DosColumnas
          izquierda={
            <Tarjeta relleno={false} estilo={{ flexGrow: 1 }}>
              {montoPc}
              <Apartados>
                {[campoCobro, bloqueOrigen, bloqueViaje, fechaConElDinero ? bloqueFecha : null]}
              </Apartados>
            </Tarjeta>
          }
          derecha={
            <Tarjeta relleno={false} estilo={{ flexGrow: 1 }}>
              <Apartados
                alMedirPrimero={(alto) => {
                  if (alto >= 200 && alto <= 360) setAltoPrimero(Math.round(alto));
                }}
              >
                {[
                  conMoneda && f.divisiones.length === 0 ? bloqueCategoria : null,
                  bloqueDestino,
                  <View key="cuando" style={{ gap: 20 }}>
                    {fechaConElDinero ? null : bloqueFecha}
                    {bloqueResto}
                  </View>,
                ]}
              </Apartados>
            </Tarjeta>
          }
        />
      ) : enPc ? (
        <>
          {montoPc}
          {[
            conMoneda && f.divisiones.length === 0 ? [bloqueCategoria] : null,
            [campoCobro, bloqueOrigen, bloqueViaje],
            bloqueDestino ? [bloqueDestino] : null,
            [
              <View key="cuando" style={{ gap: 20 }}>
                {bloqueFecha}
                {bloqueResto}
              </View>,
            ],
          ].map((grupo, k) =>
            grupo ? (
              <Tarjeta key={k} relleno={false}>
                <Apartados>{grupo}</Apartados>
              </Tarjeta>
            ) : null,
          )}
        </>
      ) : (
        <>
          {bloqueMonto}
          {bloqueCategoria}
          {bloqueOrigen}
          {bloqueDestino}
          {bloqueViaje}
          {bloqueFecha}
          {bloqueResto}
        </>
      )}
      <ElegirMoneda
        visible={eligiendoMoneda}
        alCerrar={() => setEligiendoMoneda(false)}
        elegida={monedaMonto}
        primero={[monedaCuenta, moneda]}
        alElegir={(m) => {
          setEligiendoMoneda(false);
          setCorrigiendo(false);
          cambiar({ moneda: m === monedaCuenta ? null : m, montoCuenta: '' });
        }}
      />
    </Pantalla>
  );
}

function Division({
  f,
  moneda,
  cambiar,
  error,
}: {
  f: Formulario;
  moneda: string;
  cambiar: (c: Partial<Formulario>) => void;
  error?: string;
}) {
  const categorias = useCategorias();
  const { ordenar } = useRecientes();
  const opciones = ordenar(
    (categorias.data ?? []).filter(
      (c) => c.tipo === tipoCategoriaDe(f) && !c.archivada_en && c.sistema !== 'intereses',
    ),
  );
  if (f.divisiones.length === 0) {
    return (
      <Enlace
        etiqueta="Dividir en varias categorías"
        icono="squares"
        alPresionar={() =>
          cambiar({
            divisiones: [
              {
                categoriaId: f.categoriaId ?? opciones[0]?.id ?? '',
                monto: leerEntrada(f.monto) ?? '',
              },
              { categoriaId: opciones[1]?.id ?? '', monto: '' },
            ],
          })
        }
      />
    );
  }
  return (
    <View style={{ gap: 12 }}>
      <Texto rol="etiqueta" tono="suave">
        División
      </Texto>
      {f.divisiones.map((d, k) => (
        <View key={k} style={{ gap: 8 }}>
          <Chips
            etiqueta={`Categoría de la parte ${k + 1}`}
            opciones={opciones.map((c) => ({ valor: c.id, etiqueta: c.nombre }))}
            activos={[d.categoriaId]}
            alCambiar={(id) =>
              cambiar({
                divisiones: f.divisiones.map((x, j) => (j === k ? { ...x, categoriaId: id } : x)),
              })
            }
          />
          <Campo
            etiqueta={`Monto de la parte ${k + 1}`}
            moneda={moneda}
            value={d.monto}
            onChangeText={(x) =>
              cambiar({
                divisiones: f.divisiones.map((y, j) => (j === k ? { ...y, monto: x } : y)),
              })
            }
          />
        </View>
      ))}
      {error ? (
        <Texto rol="nota" tono="peligro">
          {error}
        </Texto>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 16 }}>
        <Enlace
          etiqueta="Agregar parte"
          alPresionar={() =>
            cambiar({
              divisiones: [...f.divisiones, { categoriaId: opciones[0]?.id ?? '', monto: '' }],
            })
          }
        />
        <Enlace etiqueta="Quitar división" alPresionar={() => cambiar({ divisiones: [] })} />
      </View>
    </View>
  );
}

const OTRA_FECHA = 'otra';

/** En PC, lo que mide el monto; con dos filas de categorías al lado, ellas miden casi igual. */
const ALTO_MONTO = 264;

/** Lo que ocupa cada letra, en proporción a su tamaño. */
const ANCHO_LETRA = 0.56;

/**
 * El nombre va en dos renglones; si la ficha es estrecha baja a la letra mínima, y a tres. A una
 * palabra que por un pelo no cabe se le juntan las letras: «Supermercad-o» no se lee.
 */
function nombreEnFicha(nombre: string, interior: number, base: TextStyle) {
  const palabras = nombre.split(' ');
  const larga = Math.max(...palabras.map((x) => x.length));
  const pide = (tam: number) => larga * tam * ANCHO_LETRA;
  // Con aire a los lados; solo la palabra que lo necesita llega casi hasta el borde.
  const ancho = pide(13) > interior - 8 ? interior - 2 : interior - 8;
  const renglones = (tam: number) => {
    const caben = ancho / (tam * ANCHO_LETRA);
    let n = 1;
    let largo = 0;
    for (const p of palabras) {
      if (largo > 0 && largo + 1 + p.length > caben) {
        n++;
        largo = p.length;
      } else largo += (largo > 0 ? 1 : 0) + p.length;
    }
    return n;
  };
  const normal = Number(base.fontSize);
  const tam = Math.max(
    13,
    Math.min(normal, ancho / (larga * ANCHO_LETRA), renglones(normal) > 2 ? 13 : normal),
  );
  const lineas = Math.max(2, Math.min(3, renglones(tam)));
  const falta = (pide(tam) - ancho) / larga;
  return {
    lineas,
    aire: (interior - ancho) / 2,
    estilo:
      tam < normal
        ? {
            fontSize: tam,
            lineHeight: lineas > 2 ? 15 : 18,
            letterSpacing: falta > 0 && falta <= 0.6 ? -falta : undefined,
          }
        : undefined,
  };
}

/** "6050" -> "6,050" y "1234.5" -> "1,234.5", mientras se escribe con el teclado propio. */
function conMiles(x: string): string {
  if (x === '') return '0';
  const [entero = '', ...resto] = x.split('.');
  const conComas = entero.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return resto.length ? `${conComas || '0'}.${resto.join('')}` : conComas;
}

/** Con montos largos la cifra se achica para no partirse en dos líneas. */
function tamCifra(texto: string) {
  const largo = texto.length;
  if (largo <= 12) return undefined;
  const tam = Math.max(Math.round((44 * 12) / largo), 26);
  return { fontSize: tam, lineHeight: Math.round(tam * 1.14) };
}
