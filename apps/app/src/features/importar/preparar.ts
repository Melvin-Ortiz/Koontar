// De una línea del banco a un movimiento de Koontar: qué es (gasto, pago de tarjeta, retiro),
// en qué categoría va y con qué identificador se envía. Lógica pura, probada aparte.
import { aCentavos, deCentavos, fechas, negar, type TextoMonto } from '@koontar/core';

import type {
  Categoria,
  CuentaConSaldo,
  MovimientoFila,
  TipoCuenta,
  TipoMovimiento,
} from '@/lib/tipos';

import { RE_IMPUESTO_TRANSFERENCIA } from '../costos/impuesto';

import type { Estado, LineaEstado } from './lectura/tipos';
import { normal } from './lectura/valores';

export type Trato =
  | Extract<TipoMovimiento, 'gasto' | 'ingreso' | 'transferencia' | 'pago_deuda' | 'ajuste'>
  /** Una compra devuelta: entra, pero baja lo gastado. */
  | 'devolucion';

export type Eleccion = {
  trato: Trato;
  categoriaId: string | null;
  /** La otra cuenta de una transferencia o un pago. */
  otraCuentaId: string | null;
  /** El movimiento de la otra cuenta que es este mismo pase, visto desde el otro banco. */
  unirA?: string | null;
};

export const esDeuda = (t: TipoCuenta) => t === 'tarjeta' || t === 'prestamo' || t === 'otra_deuda';

export const abs = (m: TextoMonto): TextoMonto => {
  const c = aCentavos(m);
  return deCentavos(c < 0n ? -c : c);
};

// ------------------------------------------------------------------ identificador

/** Resumen de 128 bits de un texto (cyrb128). No protege nada: solo tiene que repetirse igual. */
function resumen(texto: string): string {
  let a = 1779033703;
  let b = 3144134277;
  let c = 1013904242;
  let d = 2773480762;
  for (let i = 0; i < texto.length; i++) {
    const k = texto.charCodeAt(i);
    a = b ^ Math.imul(a ^ k, 597399067);
    b = c ^ Math.imul(b ^ k, 2869860233);
    c = d ^ Math.imul(c ^ k, 951274213);
    d = a ^ Math.imul(d ^ k, 2716044179);
  }
  a = Math.imul(c ^ (a >>> 18), 597399067);
  b = Math.imul(d ^ (b >>> 22), 2869860233);
  c = Math.imul(a ^ (c >>> 17), 951274213);
  d = Math.imul(b ^ (d >>> 19), 2716044179);
  a ^= b ^ c ^ d;
  return [a, b ^ a, c ^ a, d ^ a].map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('');
}

/** El mismo texto da siempre el mismo identificador, con forma de UUID versión 8. */
export function solicitudDe(clave: string): string {
  const h = resumen(clave);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/**
 * Un identificador por línea que sale igual cada vez que se lee el mismo estado para la misma
 * cuenta. Dos líneas idénticas el mismo día (dos cafés) se distinguen por su turno.
 */
export function solicitudes(cuentaId: string, lineas: readonly LineaEstado[]): string[] {
  const vistas = new Map<string, number>();
  return lineas.map((l) => {
    const clave = [cuentaId, l.fecha, l.monto, normal(l.descripcion), l.referencia, l.saldo].join(
      '|',
    );
    const turno = (vistas.get(clave) ?? 0) + 1;
    vistas.set(clave, turno);
    return solicitudDe(`${clave}|${turno}`);
  });
}

// ------------------------------------------------------------------ categorías

const RUIDO =
  /\b(compras?|pagos?|consumo|pos|debito|credito|tarjeta|visa|mastercard|rd|do|dom|dominican|republic|santo domingo|sto dgo|santiago|srl|sas|sa|eirl|cxa|suc|sucursal|ref|no|en|de|del|la|el|los|las|por|a)\b/g;

/** El comercio de una descripción, sin números, sucursal ni palabras del banco. */
export function comercioDe(descripcion: string): string {
  // "FACEBK *X9K2" y "PEDIDOSYA*PIZZERIA": lo de después del asterisco cambia en cada cobro.
  const antes = descripcion.split('*')[0]!;
  const limpio = normal(antes.replace(/[^a-z]/gi, '').length >= 4 ? antes : descripcion)
    .replace(/[^a-z\s]/g, ' ')
    .replace(RUIDO, ' ')
    .replace(/\b[a-z]\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return limpio.split(' ').slice(0, 3).join(' ');
}

/** Nombre de categoría por defecto → comercios y textos que se ven en estados dominicanos. */
const COMERCIOS: [string, RegExp][] = [
  ['Intereses y cargos', RE_IMPUESTO_TRANSFERENCIA],
  [
    'Intereses y cargos',
    /impuesto art|imp\.? art|reten\.? ?ley|ley 30-26|comision|cargo (?:mes|mensual|por|servicio|serv)|com\.? servicio|\bmora\b|sobregiro|interes(?:es)? (?:corriente|mora|financ)|imp\.? transf|impuesto.*(?:cheque|transf)|cobro art|avance de efectivo/,
  ],
  [
    'Marbete e impuestos',
    /\bdgii\b|marbete|impuestos internos|\bintrant\b|procuraduria|\bamet\b|digesett/,
  ],
  [
    'Suscripciones',
    /anthropic|claude|midjourney|dropbox|notion|godaddy|github|hosting|netflix|spotify|disney|hbo|\bmax\.com|prime video|amazon prime|youtube|icloud|apple\.com|google (?:one|storage|play)|openai|chatgpt|microsoft|adobe|canva|crunchyroll|paramount|playstation|xbox|nintendo/,
  ],
  [
    'Salidas',
    /\bbar\b|lounge|\bcine|caribbean cinemas|palacio del cine|drink|discoteca|uepa ?ticket/,
  ],
  [
    'Comer fuera',
    /uber ?eats|pedidos ?ya|restaurant|pizz|burger|mcdonald|\bkfc\b|wendy|domino|taco bell|chili|sushi|sazon|comedor|\bcafe\b|cafeteria|starbucks|heladeria|helados bon|parrilla|pollo|krispy|subway|little caesars/,
  ],
  [
    'Viajes',
    /\bhotel|resort|airbnb|booking|expedia|despegar|jet ?blue|arajet|copa air|american air|avianca|iberia lin|aerolinea|spirit air/,
  ],
  [
    'Transporte',
    /\buber\b|\bdidi\b|indrive|\bcabify\b|metro de santo|\bopret\b|caribe tours|expreso|peaje|paso rapido|parqueo|parking|taxi/,
  ],
  [
    'Combustible',
    /\bshell\b|texaco|\besso\b|\bmobil\b|\bgulf\b|total ?energies|^total\b|estacion|combustible|gasolin|\bsunix\b|nativa|petronan|next /,
  ],
  [
    'Supermercado',
    /supermercado|\bjumbo\b|\bbravo\b|\bnacional\b|la sirena|\bsirena\b|\bole\b|pricesmart|carrefour|plaza lama|la cadena|aprezio|zaglul|iberia|merca/,
  ],
  ['Colmado y comida', /colmado|panaderia|reposteria|mini ?market|bodega/],
  [
    'Salud y farmacia',
    /farmacia|\bcarol\b|hidalgos|\bgbc\b|medicar|laboratorio|referencia lab|clinica|hospital|cedimat|homs|centro medico|odonto|dental|optica/,
  ],
  ['Luz', /\bedesur\b|\bedenorte\b|\bedeeste\b|\bcepm\b|electric/],
  ['Agua', /\bcaasd\b|\bcoraasan\b|\binapa\b|\bcoraa/],
  // "CLARO RECAR": una recarga, no la factura. El PIN Pesos del BHD es efectivo para alguien.
  ['Recargas', /\brecar(?:ga|gas)?\b|\btopup\b/],
  ['Internet y teléfono', /\bclaro\b|\baltice\b|\bviva\b|\btricom\b|wind telecom|starlink|liberty/],
  [
    'Colegio y estudios',
    /colegio|universidad|\butesa\b|\bunibe\b|\bintec\b|\bpucmm\b|\bapec\b|\binfotep\b|liceo|escuela|libreria|\blib\b|udemy|coursera|platzi/,
  ],
  ['Seguros', /seguros?\b|\bars\b|humano|mapfre|\buniversal\b|sura|palic|senasa/],
  ['Alquiler o hipoteca', /alquiler|hipoteca|condominio|mantenimiento (?:apto|residenc)/],
  [
    'Gimnasio y deporte',
    /smart ?fit|planet fitness|body ?shop athletic|\bgym\b|gimnasio|decathlon|crossfit/,
  ],
  ['Cuidado personal', /salon|barber|\bspa\b|peluquer|sephora|bath ?& ?body|estetica/],
  [
    'Ropa y zapatos',
    /\bzara\b|bershka|pull ?& ?bear|\bshein\b|forever|h ?& ?m|\baldo\b|payless|\bnike\b|adidas|stradivarius|mango|tommy|levis|calzado|zapater|boutique/,
  ],
  [
    'Vehículo',
    /\btaller|auto ?partes|auto ?repuesto|repuestos|gomera|gomas\b|car ?wash|lubricant|magna motors|viamar/,
  ],
  ['Tecnología', /best ?buy|apple store|cecomsa|omega tech|electronic|computo|computer|celulares/],
  ['Niños y bebé', /juguet|toys|baby|carters|guarderia/],
  ['Iglesia y donaciones', /iglesia|parroquia|ministerio|fundacion/],
  [
    'Hogar',
    /ferreteria|americana|\bikea\b|ilumel|casa cuesta|\bcuesta\b|bellon|ochoa|muebl|corripio/,
  ],
  ['Mascotas', /veterinari|mascota|pet ?shop|\bvet\b/],
];

const INGRESOS: [string, RegExp][] = [
  ['Regalía', /regalia|salario 13|sueldo 13/],
  ['Sueldo', /nomina|sueldo|salario|payroll/],
  [
    'Remesas recibidas',
    /remesa|western union|moneygram|\bria\b|vimenca|remitly|xoom|caribe express/,
  ],
  ['Intereses ganados', /interes(?:es)?\b|rendimiento/],
];

/** Lo que la persona ya hizo: comercio → categoría que más le puso. */
export type Historial = Map<string, string>;

export function hacerHistorial(
  usados: readonly { descripcion: string | null; categoriaId: string }[],
  sinCategoria: string | null,
): Historial {
  const cuentas = new Map<string, Map<string, number>>();
  for (const u of usados) {
    if (u.categoriaId === sinCategoria || !u.descripcion) continue;
    const k = comercioDe(u.descripcion);
    if (k.length < 3) continue;
    const m = cuentas.get(k) ?? new Map<string, number>();
    m.set(u.categoriaId, (m.get(u.categoriaId) ?? 0) + 1);
    cuentas.set(k, m);
  }
  return new Map([...cuentas].map(([k, m]) => [k, [...m].sort((a, b) => b[1] - a[1])[0]![0]]));
}

export type Contexto = {
  cuenta: Pick<CuentaConSaldo, 'id' | 'tipo' | 'moneda' | 'institucion_id'>;
  cuentas: readonly CuentaConSaldo[];
  categorias: readonly Categoria[];
  historial: Historial;
};

/** Si no está esa categoría (un espacio de antes, o la quitó), la que mejor le queda. */
const PARECIDAS: Record<string, readonly string[]> = {
  'Comer fuera': ['Restaurantes', 'Salidas', 'Colmado y comida'],
  Salidas: ['Comer fuera'],
  'Ropa y zapatos': ['Ropa', 'Ropa y cuidado personal'],
  'Cuidado personal': ['Belleza', 'Ropa y cuidado personal'],
  Vehículo: ['Carro', 'Transporte'],
  Tecnología: ['Electrónica', 'Otros gastos'],
  'Niños y bebé': ['Hijos', 'Otros gastos'],
  'Gimnasio y deporte': ['Deporte', 'Suscripciones'],
  Viajes: ['Salidas'],
  'Iglesia y donaciones': ['Donaciones', 'Regalos'],
  'Trabajos extra': ['Negocio y ventas'],
  'Alquiler que cobras': ['Otros ingresos'],
  'Regalos y ayuda': ['Otros ingresos'],
};

/** La categoría viva con ese nombre, o la más parecida. */
export function categoriaLlamada(nombre: string, vivas: readonly Categoria[]): string | null {
  const nombres = [nombre, ...(PARECIDAS[nombre] ?? [])].map(normal);
  const primera = (x: string) => x.split(' ')[0];
  const mias = vivas.filter((c) => !c.sistema || normal(c.nombre) === nombres[0]);
  const igual = (n: string) => mias.find((c) => normal(c.nombre) === n);
  return (
    (
      igual(nombres[0]!) ??
      // «Mascota» o «Regalos de Navidad»: la persona le cambió un poco el nombre.
      mias.find((c) => primera(normal(c.nombre)) === primera(nombres[0]!)) ??
      nombres.slice(1).map(igual).find(Boolean)
    )?.id ?? null
  );
}

type Conocido = Pick<Contexto, 'categorias' | 'historial'>;

/** La que la persona ya le puso a ese comercio. */
export function aprendida(
  descripcion: string,
  tipo: 'gasto' | 'ingreso',
  ctx: Conocido,
): string | null {
  const previa = ctx.historial.get(comercioDe(descripcion));
  return ctx.categorias.some((c) => c.id === previa && c.tipo === tipo && !c.archivada_en)
    ? previa!
    : null;
}

export function porComercio(
  descripcion: string,
  tipo: 'gasto' | 'ingreso',
  vivas: readonly Categoria[],
): string | null {
  const t = normal(descripcion);
  for (const [nombre, re] of tipo === 'gasto' ? COMERCIOS : INGRESOS) {
    const id = re.test(t) ? categoriaLlamada(nombre, vivas) : null;
    if (id) return id;
  }
  return null;
}

export function sugerirCategoria(
  descripcion: string,
  tipo: 'gasto' | 'ingreso',
  ctx: Conocido,
): string | null {
  const vivas = ctx.categorias.filter((c) => c.tipo === tipo && !c.archivada_en);
  return aprendida(descripcion, tipo, ctx) ?? porComercio(descripcion, tipo, vivas);
}

// ------------------------------------------------------------------ qué es cada línea

const RE_CAJERO =
  /\bret\.? ?visa|retiro visa debito|retiro.*(?:cajero|atm|ath|efectivo)|\bath\b|\batm\b|cajero automatico|retiro (?:de )?efectivo|avance de efectivo/;
const RE_PAGO_TC =
  /pago.*(?:tarjeta|\btc\b|t\/c|tcr|visa|mastercard|\bmc\b)|(?:tarjeta|\btc\b).*pago/;
const RE_PAGO_RECIBIDO = /\b(?:pago|abono|gracias)\b/;
const RE_DEVUELVE = /\brevers|\bdevol|\bdevuelt|\breembols|\breintegr|\banulaci|nota de credito/;
const RE_NO_ES_PAGO = /mora|tardio|cargo|comision|seguro|interes/;

export function sugerir(l: Pick<LineaEstado, 'descripcion' | 'monto'>, ctx: Contexto): Eleccion {
  const t = normal(l.descripcion);
  const sale = l.monto.startsWith('-');
  const otras = ctx.cuentas.filter(
    (c) => c.id !== ctx.cuenta.id && !c.archivada_en && c.moneda === ctx.cuenta.moneda,
  );
  const simple = (tipo: 'gasto' | 'ingreso'): Eleccion => ({
    // "Reverso de compra" entra, pero no es un ingreso: baja lo gastado.
    trato: tipo === 'ingreso' && RE_DEVUELVE.test(t) ? 'devolucion' : tipo,
    categoriaId: sugerirCategoria(
      l.descripcion,
      tipo === 'ingreso' && RE_DEVUELVE.test(t) ? 'gasto' : tipo,
      ctx,
    ),
    otraCuentaId: null,
  });

  if (ctx.cuenta.tipo === 'tarjeta') {
    if (sale) return simple('gasto');
    if (RE_PAGO_RECIBIDO.test(t) && !RE_NO_ES_PAGO.test(t)) {
      // Pagar la tarjeta no es un ingreso: sale de una cuenta y baja la deuda.
      const bancos = otras.filter((c) => c.tipo === 'banco' || c.tipo === 'ahorro');
      const origen =
        bancos.find((c) => c.institucion_id && c.institucion_id === ctx.cuenta.institucion_id) ??
        bancos.find((c) => c.principal) ??
        bancos[0];
      return origen
        ? { trato: 'pago_deuda', categoriaId: null, otraCuentaId: origen.id }
        : { trato: 'ajuste', categoriaId: null, otraCuentaId: null };
    }
    return simple('ingreso');
  }

  // Un cajero saca dinero al efectivo; el reverso de un retiro lo devuelve.
  if (RE_CAJERO.test(t) && !RE_NO_ES_PAGO.test(t)) {
    const efectivo = otras.find((c) => c.tipo === 'efectivo');
    if (efectivo) return { trato: 'transferencia', categoriaId: null, otraCuentaId: efectivo.id };
  }
  if (sale && RE_PAGO_TC.test(t)) {
    const tarjetas = otras.filter((c) => c.tipo === 'tarjeta');
    const mismo = tarjetas.filter((c) => c.institucion_id === ctx.cuenta.institucion_id);
    const cual = mismo.length === 1 ? mismo[0] : tarjetas.length === 1 ? tarjetas[0] : undefined;
    if (cual) return { trato: 'pago_deuda', categoriaId: null, otraCuentaId: cual.id };
  }
  return simple(sale ? 'gasto' : 'ingreso');
}

/** De qué tipo es la categoría de ese trato; null si no lleva. */
export const tipoCategoriaTrato = (trato: Trato): 'gasto' | 'ingreso' | null =>
  trato === 'ingreso' ? 'ingreso' : trato === 'gasto' || trato === 'devolucion' ? 'gasto' : null;

/** Los tratos que se pueden elegir para una línea, según la cuenta y si entra o sale. */
export function tratosPosibles(cuentaTipo: TipoCuenta, monto: TextoMonto): Trato[] {
  const sale = monto.startsWith('-');
  if (cuentaTipo === 'tarjeta')
    return sale ? ['gasto', 'ajuste'] : ['pago_deuda', 'devolucion', 'ingreso', 'ajuste'];
  return sale
    ? ['gasto', 'transferencia', 'pago_deuda', 'ajuste']
    : ['ingreso', 'devolucion', 'transferencia', 'ajuste'];
}

/** La fila que recibe el servidor (importar_movimientos o registrar_movimiento). */
export function filaParaEnviar(
  l: LineaEstado,
  e: Eleccion,
  cuentaId: string,
  solicitud: string,
): Record<string, unknown> {
  const sale = l.monto.startsWith('-');
  const doble = e.trato === 'transferencia' || e.trato === 'pago_deuda';
  return {
    solicitud_id: solicitud,
    tipo: e.trato === 'devolucion' ? 'ingreso' : e.trato,
    ...(e.trato === 'devolucion' ? { devolucion: true } : {}),
    fecha: l.fecha,
    monto: e.trato === 'ajuste' ? l.monto : abs(l.monto),
    cuenta_id: doble && !sale ? e.otraCuentaId : cuentaId,
    ...(doble ? { cuenta_destino_id: sale ? e.otraCuentaId : cuentaId } : {}),
    ...(doble && e.unirA ? { unir_a: e.unirA } : {}),
    descripcion: l.descripcion.slice(0, 80) || null,
    ...(l.referencia ? { nota: `Referencia ${l.referencia}`.slice(0, 500) } : {}),
    ...(tipoCategoriaTrato(e.trato) ? { categoria_id: e.categoriaId } : {}),
  };
}

// ------------------------------------------------------------------ pases entre cuentas

const RE_PASE = /transf|traspaso|\bach\b|lbtr|\bpago\b|abono|envio|deposito|movimiento entre/;

/**
 * Pasar dinero de la nómina al ahorro sale en los dos estados. Al importar el segundo, busca
 * en las otras cuentas el movimiento contrario: mismo monto, a lo más un día de diferencia y
 * con texto de transferencia o pago. Cada uno se usa una sola vez.
 */
export function buscarPases(
  lineas: readonly LineaEstado[],
  saltar: ReadonlySet<number>,
  movimientos: readonly MovimientoFila[],
  cuenta: Pick<CuentaConSaldo, 'id' | 'tipo' | 'moneda'>,
  cuentas: ReadonlyMap<string, CuentaConSaldo>,
): Map<number, Eleccion> {
  const libres = movimientos.flatMap((m) => {
    const p = m.partidas[0];
    const otra = p && cuentas.get(p.cuenta_id);
    if (
      !otra ||
      m.partidas.length !== 1 ||
      m.estado !== 'confirmado' ||
      (m.tipo !== 'gasto' && m.tipo !== 'ingreso') ||
      otra.id === cuenta.id ||
      otra.archivada_en ||
      otra.moneda !== cuenta.moneda ||
      !RE_PASE.test(normal(m.descripcion ?? m.comercio ?? ''))
    ) {
      return [];
    }
    return [{ id: m.id, fecha: m.fecha, c: aCentavos(p.importe), otra }];
  });
  const usados = new Set<string>();
  const pases = new Map<number, Eleccion>();
  // Primero los del mismo día, para no gastar el correcto en uno del día anterior.
  for (const dias of [0, 1]) {
    lineas.forEach((l, i) => {
      if (saltar.has(i) || pases.has(l.numero) || !RE_PASE.test(normal(l.descripcion))) return;
      const c = aCentavos(l.monto);
      const x = libres.find(
        (y) =>
          !usados.has(y.id) &&
          y.c === -c &&
          Math.abs(fechas.diasEntre(y.fecha, l.fecha)) === dias &&
          // De una deuda no sale dinero hacia el banco.
          !(c > 0n && esDeuda(y.otra.tipo)),
      );
      if (!x) return;
      usados.add(x.id);
      const destino = c < 0n ? x.otra.tipo : cuenta.tipo;
      pases.set(l.numero, {
        trato: esDeuda(destino) ? 'pago_deuda' : 'transferencia',
        categoriaId: null,
        otraCuentaId: x.otra.id,
        unirA: x.id,
      });
    });
  }
  return pases;
}

// ------------------------------------------------------------------ a qué cuenta va

export type CuentaConocida = {
  cuenta_id: string;
  institucion_id: string | null;
  ultimos4: string | null;
};

/**
 * Las cuentas donde puede caer este estado, con la más probable de primera. Solo sugiere una
 * si se sabe cuál es: por una importación anterior, por los últimos cuatro en el nombre, o
 * porque es la única de ese banco y nada dice lo contrario. Dos cuentas del mismo banco no se
 * adivinan: meter la nómina en el ahorro es peor que preguntar.
 */
export function cuentasPosibles(
  e: Estado,
  cuentas: readonly CuentaConSaldo[],
  conocidas: readonly CuentaConocida[] = [],
) {
  const sirven = cuentas.filter(
    (c) =>
      !c.archivada_en &&
      (['banco', 'ahorro', 'tarjeta', 'inversion'].includes(c.tipo) ||
        // Un estado de banco nunca es de la billetera; un texto sin nombre podría serlo.
        (c.tipo === 'efectivo' && !e.banco && !e.producto)) &&
      (e.moneda === null || c.moneda === e.moneda),
  );
  const mismoTipo = (c: CuentaConSaldo) =>
    !e.producto || (c.tipo === 'tarjeta') === (e.producto === 'tarjeta');
  /** Los cuatro que se le conocen a una cuenta, por su nombre o por lo que se le importó. */
  const cuatroDe = (c: CuentaConSaldo) =>
    new Set([
      ...(c.nombre.match(/\d+/g) ?? []).filter((x) => x.length === 4),
      ...conocidas.filter((x) => x.cuenta_id === c.id).flatMap((x) => x.ultimos4 ?? []),
    ]);
  const puntos = (c: CuentaConSaldo): number => {
    if (!mismoTipo(c)) return 0;
    const cuatro = cuatroDe(c);
    const suyo = e.ultimos4 !== null && cuatro.has(e.ultimos4);
    const deOtro = e.ultimos4 !== null && cuatro.size > 0 && !suyo;
    const delBanco = e.banco !== null && c.institucion_id === e.banco;
    const otroBanco = e.banco !== null && c.institucion_id !== null && !delBanco;
    if (otroBanco) return 1;
    if (suyo) return 10;
    if (deOtro) return 2;
    return delBanco ? 6 : 3;
  };
  const orden = [...sirven].sort((a, b) => puntos(b) - puntos(a));
  const mejor = orden[0];
  const segura =
    mejor && puntos(mejor) >= 6 && (orden.length === 1 || puntos(orden[1]!) < puntos(mejor));
  return {
    cuentas: orden,
    sugerida: segura ? mejor : null,
    /** Ninguna parece ser la de este estado: lo natural es crearla. */
    esNueva: e.banco !== null && (!mejor || puntos(mejor) < 3),
  };
}

/** Da vuelta a los signos, para los archivos que los traen al revés. */
export function invertir(e: Estado): Estado {
  return {
    ...e,
    lineas: e.lineas.map((l) => ({
      ...l,
      monto: negar(l.monto),
      saldo: l.saldo && negar(l.saldo),
    })),
    saldoInicial: e.saldoInicial && negar(e.saldoInicial),
    saldoFinal: e.saldoFinal && negar(e.saldoFinal),
  };
}

/** Un archivo de tarjeta sin más datos trae las compras en positivo: van al revés. */
export function vieneAlReves(e: Estado, tipoDeCuenta: TipoCuenta | null): boolean {
  if (tipoDeCuenta !== 'tarjeta' || e.producto === 'tarjeta') return false;
  const suben = e.lineas.filter((l) => !l.monto.startsWith('-')).length;
  return suben > e.lineas.length / 2;
}
