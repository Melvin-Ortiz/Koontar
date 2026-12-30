// El lector de estados: de renglones a movimientos con signo, saldos y comprobación. Es uno
// solo para todos los bancos, porque todos imprimen lo mismo (fecha, descripción, montos y
// casi siempre el balance); lo que cambia es el orden, el nombre de las columnas y el signo.
// La prueba de que se leyó bien no es el nombre del banco sino la aritmética: el balance que
// el banco imprime en cada línea, o el inicial y el final.
import { deCentavos, fechas, type Fecha } from '@koontar/core';

import type { FormatoFecha } from '../../movimientos/csv';
import { reconocerBanco } from './bancos';
import {
  buscarEncabezados,
  esDeMonto,
  repartirMontos,
  type Columna,
  type Encabezado,
  type TipoColumna,
} from './columnas';
import { Etiquetas, RE_SALDO_FINAL, RE_SALDO_INICIAL, type Hallazgo } from './etiquetas';
import { mediana } from './renglones';
import type { Celda, Estado, LineaEstado, MonedaEstado, Producto, Renglon } from './tipos';
import {
  completarFecha,
  fechaAlInicio,
  leerMontoCelda,
  leerMontoImpreso,
  monedaDe,
  normal,
  separarMontoFinal,
  soloFecha,
  type FechaParcial,
  type MontoLeido,
} from './valores';

export type OpcionesLectura = {
  /** Viene de celdas (CSV, Excel): cada columna es exacta y "1250" es un monto. */
  hoja: boolean;
  deImagen?: boolean;
  hoy: Fecha;
};

type Cruda = {
  renglon: number;
  fecha: FechaParcial | null;
  posteo: FechaParcial | null;
  descripcion: string[];
  referencia: string | null;
  naturaleza: -1 | 0 | 1;
  montos: { tipo: TipoColumna; monto: MontoLeido; moneda: MonedaEstado | null }[];
  seccion: MonedaEstado | null;
  /** Está en la lista de un plan de cuotas: no suma en el balance de la tarjeta. */
  aparte: boolean;
};

const abs = (n: bigint) => (n < 0n ? -n : n);

// ------------------------------------------------------------------ palabras

const RE_ENTRA =
  /\b(deposito|nomina|credito (?:por|a)|transferencia recibida|recibid[oa]|abono|interes(?:es)? (?:ganad|pagad|capitaliz|devengad)|reverso|devolucion|reembolso|remesa|reintegro)/;
const RE_SALE =
  /\b(compra|retiro|debito|db|cargo|comision|com\.|pago|transferencia (?:a|enviada)|imp\.|impuesto|cheque|consumo|pin pesos|avance|cobro)/;
const RE_PAGO_TARJETA =
  /\b(pago|abono|gracias|credito|reverso|devolucion|reembolso|cashback|bonificacion|nota de credito)\b/;
const RE_CARGO_TARJETA =
  /\b(cargo|mora|interes(?:es)?|comision|tardio|avance|compra|consumo|seguro)\b/;

const RE_TARJETA =
  /\b(?:pago|monto|balance|cuota) minim[oa]\b|fecha (?:limite|maxima) de pago|limite (?:de credito|aprobado)|credito disponible|estado de cuenta de:? tarjeta|(?:tarjeta de credito|visa|mastercard|american express)$/;
const RE_CUENTA =
  /cuenta (?:de )?(?:ahorros?|corriente|nomina|digital)|cheques? en transito|depositos y (?:otros )?creditos|balance en transito|estado de cuenta (?:de )?(?:ahorro|corriente)/;
const RE_PIE =
  /^(?:<? ?continua|(?:pagina|pag\.?|hoja) ?\d)|^total(?:es)?\b|^\*\*|^cantidad (?:de )?(?:debitos|creditos)|^sub ?total|^\d+ (?:debitos|creditos)|^(?:ultima linea|fin del? )/;

/**
 * Las compras a cuotas (crédito diferido) van en una lista aparte del balance de la tarjeta: lo
 * manda el Reglamento de Tarjetas de Crédito de la Junta Monetaria (art. 13).
 */
const RE_CUOTAS =
  /^(?:detalle |resumen |movimientos |transacciones )?(?:de |del |en )?(?:tus? |las? |los? |sus? )?(?:linea de credito )?(?:cuotas?\b(?! minima)|creditos? diferidos?|extra ?creditos?|planes? de (?:cuotas|pagos?)|financiamientos? (?:diferido|especial|en cuotas))/;
const RE_TRANSACCIONES =
  /^(?:detalle (?:de )?)?(?:las? |tus |sus )?(?:transacciones|movimientos|consumos)\b/;
const RE_NO_APLICADO =
  /^(?:fallid|rechazad|en proceso|pendiente|incomplet|nuev[oa]|cancelad|anulad|declinad|devuelt)/;

// ------------------------------------------------------------------ filas

/** dd/mm o mm/dd: se mira si algún valor pasa de 12. */
function formatoDeFechas(renglones: readonly Renglon[]): FormatoFecha {
  let dma = 0;
  let mda = 0;
  for (const r of renglones) {
    for (const c of r.celdas) {
      // Con las tres partes o con barra: "2.25" es un monto, no el 25 de febrero.
      for (const g of c.texto.matchAll(
        /(?:^|[^\d/.,-])(\d{1,2})(?:[/.-](\d{1,2})[/.-]\d{2,4}|\/(\d{2}))(?![\d/])/g,
      )) {
        const a = Number(g[1]);
        const b = Number(g[2] ?? g[3]);
        if (a > 12 && b <= 12) dma++;
        if (b > 12 && a <= 12) mda++;
      }
    }
  }
  return mda > dma ? 'mda' : 'dma';
}

type Partida = { fechas: FechaParcial[]; celdas: Celda[]; previas: Celda[] };

/** Separa las fechas del comienzo del renglón de lo demás. */
function partirFechas(r: Renglon, columnas: Columna[] | null, f: FormatoFecha): Partida {
  let celdas = r.celdas;
  let previas: Celda[] = [];
  const colFecha = columnas?.find((c) => c.tipo === 'fecha');
  if (!fechaAlInicio(celdas[0]!.texto, f)) {
    // La fecha no siempre es la primera columna (Banreservas pone antes el producto).
    const k = colFecha
      ? celdas.findIndex(
          (c, i) =>
            i < 4 && c.x < colFecha.fin + 4 && colFecha.x < c.fin + 4 && soloFecha(c.texto, f),
        )
      : -1;
    if (k < 0) return { fechas: [], celdas, previas: [] };
    previas = celdas.slice(0, k);
    celdas = celdas.slice(k);
  }
  const halladas: FechaParcial[] = [];
  const pendientes = [...celdas];
  while (pendientes.length > 0 && halladas.length < 2) {
    const c = pendientes[0]!;
    const g = fechaAlInicio(c.texto, f);
    if (!g) break;
    halladas.push(g.fecha);
    if (g.resto === '') pendientes.shift();
    else {
      const usado = c.texto.length - g.resto.length;
      const porLetra = (c.fin - c.x) / c.texto.length;
      pendientes[0] = { x: c.x + usado * porLetra, fin: c.fin, texto: g.resto };
    }
  }
  return { fechas: halladas, celdas: pendientes, previas };
}

type Lugar = { x: number; fin: number; n: number };

/** Agrupa celdas que comparten borde (derecho si están alineadas a la derecha). */
function agruparLugares(celdas: readonly Celda[], borde: 'x' | 'fin', tolerancia: number): Lugar[] {
  const orden = [...celdas].sort((a, b) => a[borde] - b[borde]);
  const grupos: Celda[][] = [];
  for (const c of orden) {
    const g = grupos.at(-1);
    if (g && c[borde] - g.at(-1)![borde] <= tolerancia) g.push(c);
    else grupos.push([c]);
  }
  const media = (g: Celda[], k: 'x' | 'fin') => g.reduce((s, c) => s + c[k], 0) / g.length;
  return grupos.map((g) => ({ x: media(g, 'x'), fin: media(g, 'fin'), n: g.length }));
}

/** Los lugares de los montos de una tabla: prueba por la derecha, por la izquierda y por el centro. */
function lugaresDeMontos(filas: readonly Celda[][], em: number) {
  const todas = filas.flat();
  const porFila = Math.max(1, ...filas.map((f) => f.length));
  const opciones = (['fin', 'x'] as const).map((borde) => ({
    borde,
    lugares: agruparLugares(todas, borde, em * 1.4).sort((a, b) => a.x - b.x),
  }));
  opciones.sort(
    (a, b) =>
      Math.abs(a.lugares.length - porFila) - Math.abs(b.lugares.length - porFila) ||
      a.lugares.length - b.lugares.length,
  );
  return opciones[0]!;
}

// ------------------------------------------------------------------ sin encabezado

type Neta = { neto: bigint | null; saldo: bigint | null };

/** Cuántas filas seguidas explican el balance de la siguiente, hacia abajo y hacia arriba. */
function encadenadas(filas: readonly Neta[]) {
  let baja = 0;
  let sube = 0;
  let bajaSinSigno = 0;
  let subeSinSigno = 0;
  for (let i = 1; i < filas.length; i++) {
    const a = filas[i - 1]!;
    const b = filas[i]!;
    if (a.saldo === null || b.saldo === null) continue;
    const d = b.saldo - a.saldo;
    if (b.neto !== null && b.neto !== 0n) {
      if (d === b.neto) baja++;
      if (abs(d) === abs(b.neto)) bajaSinSigno++;
    }
    if (a.neto !== null && a.neto !== 0n) {
      if (-d === a.neto) sube++;
      if (abs(d) === abs(a.neto)) subeSinSigno++;
    }
  }
  return { baja, sube, bajaSinSigno, subeSinSigno };
}

/**
 * Una tabla sin títulos: se prueban las combinaciones de columnas con montos y gana la que
 * hace que cada balance salga del anterior. Es más seguro que adivinar por el orden.
 */
function inferirTipos(filas: readonly (bigint | null)[][], columnas: number): TipoColumna[] {
  const tipos: TipoColumna[] = Array.from({ length: columnas }, () => 'otra');
  let mejor = { puntos: 0, d: -1, c: -1, m: -1, s: -1 };
  const pares = Math.max(1, filas.length - 1);
  const probar = (d: number, c: number, m: number, s: number, bono: number) => {
    const h = encadenadas(
      filas.map((f) => {
        const saldo = f[s] ?? null;
        if (m >= 0) return { neto: f[m] ?? null, saldo };
        if (f[d] == null && f[c] == null) return { neto: null, saldo };
        return { neto: abs(f[c] ?? 0n) - abs(f[d] ?? 0n), saldo };
      }),
    );
    const aciertos =
      m >= 0
        ? Math.max(h.baja, h.sube, h.bajaSinSigno - 0.5, h.subeSinSigno - 0.5)
        : Math.max(h.baja, h.sube);
    const puntos = aciertos / pares + bono;
    if (puntos > mejor.puntos) mejor = { puntos, d, c, m, s };
  };
  for (let s = 0; s < columnas; s++) {
    for (let a = 0; a < columnas; a++) {
      if (a === s) continue;
      probar(-1, -1, a, s, 0);
      for (let b = 0; b < columnas; b++) {
        if (b !== a && b !== s) probar(a, b, -1, s, 0.001);
      }
    }
  }
  if (mejor.puntos >= 0.6) {
    if (mejor.m >= 0) tipos[mejor.m] = 'monto';
    else {
      tipos[mejor.d] = 'debito';
      tipos[mejor.c] = 'credito';
    }
    tipos[mejor.s] = 'saldo';
    return tipos;
  }
  // Nada encadena: se va por la forma más común.
  const unoPorFila = filas.every((f) => f.filter((x) => x !== null).length === 1);
  if (columnas === 1) tipos[0] = 'monto';
  else if (columnas === 2 && unoPorFila) [tipos[0], tipos[1]] = ['debito', 'credito'];
  else if (columnas === 2) [tipos[0], tipos[1]] = ['monto', 'saldo'];
  else {
    [tipos[columnas - 3], tipos[columnas - 2], tipos[columnas - 1]] = [
      'debito',
      'credito',
      'saldo',
    ];
  }
  return tipos;
}

function columnasSinEncabezado(
  renglones: readonly Renglon[],
  op: OpcionesLectura,
  em: number,
  f: FormatoFecha,
): Columna[] | null {
  const filas = renglones
    .map((r) => partirFechas(r, null, f))
    .filter((p) => p.fechas.length > 0 && p.celdas.length > 0);
  const leer = op.hoja ? leerMontoCelda : leerMontoImpreso;
  const conMonto = filas
    .map((p) => {
      if (op.hoja) return p.celdas.filter((c) => leer(c.texto) !== null);
      const cola: Celda[] = [];
      for (let i = p.celdas.length - 1; i >= 0 && leer(p.celdas[i]!.texto); i--) {
        cola.unshift(p.celdas[i]!);
      }
      return cola;
    })
    .filter((x) => x.length > 0);
  if (conMonto.length === 0) return null;
  const { borde, lugares } = op.hoja
    ? { borde: 'x' as const, lugares: agruparLugares(conMonto.flat(), 'x', 1) }
    : lugaresDeMontos(conMonto, em);
  const utiles = lugares.filter(
    (l) => l.n >= Math.max(1, conMonto.length * (op.hoja ? 0.5 : 0.04)),
  );
  if (utiles.length === 0) return null;
  const enLugar = (celdas: Celda[]) =>
    utiles.map((l) => {
      const c = celdas.find((x) => Math.abs(x[borde] - l[borde]) <= em * 1.6);
      const m = c ? leer(c.texto) : null;
      return m ? (m.signo < 0 ? -m.centavos : m.centavos) : null;
    });
  const tipos = inferirTipos(conMonto.map(enLugar), utiles.length);
  const columnas: Columna[] = utiles.map((l, i) => ({
    tipo: tipos[i]!,
    x: l.x,
    fin: l.fin,
    moneda: null,
  }));
  // La descripción: en una hoja, la columna con más letras; en papel, lo que quede en medio.
  if (op.hoja) {
    const letras = new Map<number, number>();
    for (const p of filas) {
      for (const c of p.celdas) {
        const n = c.texto.replace(/[^a-zñáéíóú]/gi, '').length;
        letras.set(c.x, (letras.get(c.x) ?? 0) + n);
      }
    }
    const [x] = [...letras].sort((a, b) => b[1] - a[1])[0] ?? [null];
    if (x !== null) columnas.push({ tipo: 'descripcion', x, fin: x + 80, moneda: null });
  } else {
    const izq = Math.min(...utiles.map((l) => l.x));
    columnas.push({ tipo: 'descripcion', x: 0, fin: izq - em, moneda: null });
  }
  return columnas.sort((a, b) => a.x - b.x);
}

// ------------------------------------------------------------------ tabla

const RE_CODIGO = /^[#A-Z]{0,4}[-\d*]*\d[-\d*A-Z/]*$/i;

type Tabla = { columnas: Columna[]; filas: number[] };

/** Todos los renglones que comparten las mismas columnas, aunque el título se repita por página. */
function armarTablas(
  renglones: readonly Renglon[],
  encabezados: readonly Encabezado[],
  sueltas: Columna[] | null,
  em: number,
): { tablas: Tabla[]; deRenglon: (number | null)[] } {
  const tablas: Tabla[] = [];
  const deRenglon: (number | null)[] = renglones.map(() => null);
  const claves = new Map<string, number>();
  let actual = -1;
  if (encabezados.length === 0 && sueltas) {
    tablas.push({ columnas: sueltas, filas: [] });
    actual = 0;
  }
  let e = 0;
  for (let i = 0; i < renglones.length; i++) {
    const h = encabezados[e];
    if (h && i === h.desde) {
      const clave = h.columnas
        .map((c) => `${c.tipo}${c.moneda ?? ''}${Math.round(c.x / (em * 2))}`)
        .join('|');
      const ya = claves.get(clave);
      if (ya === undefined) {
        actual = tablas.push({ columnas: h.columnas, filas: [] }) - 1;
        claves.set(clave, actual);
      } else actual = ya;
      i += h.alto - 1;
      e++;
      continue;
    }
    if (actual >= 0) {
      deRenglon[i] = actual;
      tablas[actual]!.filas.push(i);
    }
  }
  return { tablas, deRenglon };
}

function monedaDeSeccion(r: Renglon): MonedaEstado | null {
  if (r.celdas.length > 2) return null;
  const t = normal(r.celdas.map((c) => c.texto).join(' '));
  if (t.length > 60 || /\d/.test(t)) return null;
  if (
    !/^(?:(?:transacciones|movimientos|consumos|detalle|estado|cuenta|balance)\b.*|en )?\W*(?:rd\$|us\$|pesos|dolares|dop|usd)\W*(?:rd\$|us\$|dominicanos|estadounidenses)?\W*$/.test(
      t,
    )
  ) {
    return null;
  }
  return monedaDe(t);
}

type Lectura = {
  crudas: Cruda[];
  usados: Set<number>;
  omitidas: { texto: string; motivo: string }[];
  aperturas: Hallazgo<MontoLeido>[];
  cierres: Hallazgo<MontoLeido>[];
};

function leerFilas(
  renglones: readonly Renglon[],
  tabla: Tabla,
  op: OpcionesLectura,
  em: number,
  f: FormatoFecha,
  salida: Lectura,
  secciones: (MonedaEstado | null)[],
  aparte: readonly boolean[],
) {
  const { columnas, filas } = tabla;
  const deMonto = columnas.filter((c) => esDeMonto(c.tipo));
  const deTexto = columnas.filter((c) =>
    ['referencia', 'descripcion', 'tipo', 'moneda', 'estatus', 'otra'].includes(c.tipo),
  );
  const primerMonto = Math.min(...deMonto.map((c) => c.x));
  const leer = op.hoja ? leerMontoCelda : leerMontoImpreso;
  const mismaColumna = (c: Celda, k: Columna) => Math.abs(c.x - k.x) < 50;

  const partes = filas.map((i) => {
    const p = partirFechas(renglones[i]!, columnas, f);
    let celdas = p.celdas;
    const esMonto = (c: Celda) =>
      leer(c.texto) !== null &&
      (op.hoja ? deMonto.some((k) => mismaColumna(c, k)) : c.fin > primerMonto - em * 4);
    let montos = celdas.filter(esMonto);
    if (montos.length === 0 && !op.hoja && celdas.length > 0) {
      // Descripción y monto pegados en una sola celda.
      const c = celdas.at(-1)!;
      const g = separarMontoFinal(c.texto);
      if (g && leer(g.monto)) {
        const corte = c.fin - ((c.fin - c.x) * g.monto.length) / c.texto.length;
        const monto = { x: corte, fin: c.fin, texto: g.monto };
        celdas = [...celdas.slice(0, -1), { ...c, fin: corte - em, texto: g.antes }, monto];
        montos = [monto];
      }
    }
    return { i, ...p, celdas, montos, textos: celdas.filter((c) => !montos.includes(c)) };
  });

  const conFecha = partes.filter((p) => p.fechas.length > 0 && p.montos.length > 0);
  if (conFecha.length === 0) return;

  // Dónde caen los montos y los textos, aprendido de todas las filas.
  const lug = op.hoja
    ? null
    : lugaresDeMontos(
        conFecha.map((p) => p.montos),
        em,
      );
  const colDeLugar = lug ? repartirMontos(lug.lugares, deMonto) : [];
  const columnaDeMonto = (c: Celda): Columna | null => {
    if (op.hoja) return deMonto.find((k) => mismaColumna(c, k)) ?? null;
    let mejor = 0;
    lug!.lugares.forEach((l, k) => {
      const d = (x: Lugar) => Math.abs(x[lug!.borde] - c[lug!.borde]);
      if (d(l) < d(lug!.lugares[mejor]!)) mejor = k;
    });
    return colDeLugar[mejor] ?? null;
  };
  const lugTexto = op.hoja
    ? []
    : agruparLugares(
        conFecha.flatMap((p) => p.textos),
        'x',
        em * 0.8,
      ).filter((l) => l.n >= conFecha.length * 0.12);
  const colDeTexto = repartirMontos(lugTexto, deTexto);
  const columnaDeTexto = (c: Celda): Columna | null => {
    if (op.hoja) return deTexto.find((k) => mismaColumna(c, k)) ?? null;
    let mejor = -1;
    lugTexto.forEach((l, k) => {
      if (c.x >= l.x - em * 1.5 && (mejor < 0 || l.x > lugTexto[mejor]!.x)) mejor = k;
    });
    return mejor >= 0 ? colDeTexto[mejor]! : null;
  };
  const inicioTexto = op.hoja
    ? 0
    : mediana(conFecha.filter((p) => p.textos.length > 0).map((p) => p.textos.at(-1)!.x));

  let ultima: Cruda | null = null;
  let ultimoRenglon: Renglon | null = null;
  let pendiente: (typeof partes)[number] | null = null;
  const colgados: { r: Renglon; texto: string }[] = [];

  const crear = (p: (typeof partes)[number], fechasDe: FechaParcial[]): Cruda => {
    const descripcion: string[] = [];
    let referencia: string | null = null;
    let naturaleza: -1 | 0 | 1 = 0;
    let seccion = secciones[p.i] ?? null;
    for (const c of [...p.previas, ...p.textos]) {
      const col = columnaDeTexto(c);
      if (p.previas.includes(c) && col?.tipo !== 'referencia') continue;
      if (col?.tipo === 'estatus') continue;
      if (col?.tipo === 'moneda') {
        seccion = monedaDe(c.texto) ?? seccion;
        continue;
      }
      if (col?.tipo === 'tipo' || /^(?:db|dr|cr|d|c)$/i.test(c.texto)) {
        const t = normal(c.texto);
        if (/^(?:d|db|dr|deb|debito|cargo|retiro|-)\b|^-$/.test(t)) naturaleza = -1;
        else if (/^(?:pago de |transferencia (?:a|enviada)\b|envio )/.test(t)) {
          // "Pago de nómina" en el histórico de una empresa sale; en una cuenta personal entra.
          naturaleza = -1;
          descripcion.push(c.texto);
        } else if (/^(?:c|cr|cred|credito|abono|deposito|\+)\b|^\+$/.test(t)) naturaleza = 1;
        else descripcion.push(c.texto);
      } else if (col?.tipo === 'referencia' && (op.hoja || RE_CODIGO.test(c.texto))) {
        if (c.texto !== '0' && /\d/.test(c.texto)) referencia ??= c.texto;
      } else if (col?.tipo === 'otra' && op.hoja) continue;
      else descripcion.push(c.texto);
    }
    return {
      renglon: p.i,
      fecha: fechasDe[0] ?? null,
      posteo: fechasDe[1] ?? null,
      descripcion,
      referencia,
      naturaleza,
      seccion,
      aparte: aparte[p.i] ?? false,
      montos: p.montos.flatMap((c) => {
        const col = columnaDeMonto(c);
        const monto = leer(c.texto)!;
        return col ? [{ tipo: col.tipo, monto, moneda: monto.moneda ?? col.moneda }] : [];
      }),
    };
  };

  const sinMonto = (q: (typeof partes)[number]) =>
    salida.omitidas.push({
      texto: renglones[q.i]!.celdas.map((c) => c.texto).join(' '),
      motivo: 'No trae monto',
    });

  for (const p of partes) {
    const r = renglones[p.i]!;
    const texto = p.textos.map((c) => c.texto).join(' ');
    const n = normal(texto);
    const esApertura = RE_SALDO_INICIAL.test(n);
    if (p.montos.length > 0 && (esApertura || RE_SALDO_FINAL.test(n))) {
      const m = leer(p.montos.at(-1)!.texto)!;
      (esApertura ? salida.aperturas : salida.cierres).push({
        valor: m,
        moneda: m.moneda ?? secciones[p.i] ?? null,
      });
      salida.usados.add(p.i);
      ultima = null;
      continue;
    }
    if (RE_PIE.test(n)) {
      ultima = null;
      pendiente = null;
      continue;
    }
    if (p.fechas.length > 0 && p.montos.length > 0) {
      const estatus = p.textos.find((c) => columnaDeTexto(c)?.tipo === 'estatus');
      if (estatus && RE_NO_APLICADO.test(normal(estatus.texto))) {
        salida.omitidas.push({ texto, motivo: 'El banco dice que no se aplicó' });
        salida.usados.add(p.i);
        ultima = null;
        continue;
      }
      ultima = crear(p, p.fechas);
      // Texto que quedó encima, más cerca de este movimiento que del anterior.
      for (const c of colgados)
        if (c.r.pagina === r.pagina && r.y - c.r.y < em * 1.3) ultima.descripcion.unshift(c.texto);
      colgados.length = 0;
      salida.crudas.push(ultima);
      salida.usados.add(p.i);
      ultimoRenglon = r;
      if (pendiente && op.hoja) sinMonto(pendiente);
      pendiente = null;
      continue;
    }
    if (p.fechas.length > 0 && p.textos.length > 0) {
      // Fecha y descripción sin monto: el monto puede venir en el renglón de abajo.
      if (pendiente) sinMonto(pendiente);
      pendiente = p;
      ultima = null;
      continue;
    }
    if (op.hoja) continue;
    if (p.montos.length > 0) {
      if (pendiente && r.pagina === renglones[pendiente.i]!.pagina) {
        const q: (typeof partes)[number] = pendiente;
        ultima = crear({ ...p, textos: [...q.textos, ...p.textos] }, q.fechas);
        salida.crudas.push(ultima);
        salida.usados.add(p.i).add(q.i);
        pendiente = null;
      } else if (p.textos.length > 0) {
        // Sin fecha: algunos bancos la escriben una sola vez por día. Se decide después, según
        // si el balance encadena; si no, es un total u otra cosa.
        const c = crear(p, []);
        if (c.montos.some((m) => m.tipo === 'saldo') && c.montos.length > 1) salida.crudas.push(c);
        ultima = null;
      }
      ultimoRenglon = r;
      continue;
    }
    // Descripción que sigue en otro renglón.
    if (p.textos.length === 1 && Math.abs(p.textos[0]!.x - inicioTexto) < em * 2.5) {
      const cerca = ultima && ultimoRenglon?.pagina === r.pagina && r.y - ultimoRenglon.y < em * 2;
      if (cerca && r.y - ultimoRenglon!.y < em * 1.6) {
        ultima!.descripcion.push(texto);
        salida.usados.add(p.i);
        ultimoRenglon = r;
      } else colgados.push({ r, texto });
    } else ultima = null;
  }
}

// ------------------------------------------------------------------ signos

type Firmada = {
  cruda: Cruda;
  fecha: Fecha;
  posteo: Fecha | null;
  monto: bigint;
  saldo: bigint | null;
  dudoso: boolean;
  noCuadra: boolean;
};

function firmar(
  crudas: readonly { c: Cruda; fecha: Fecha | null; posteo: Fecha | null }[],
  tarjeta: boolean,
  inicial: bigint | null,
  omitidas: Lectura['omitidas'],
): { filas: Firmada[]; encadena: boolean | null } {
  const de = (c: Cruda, t: TipoColumna) => c.montos.filter((m) => m.tipo === t).map((m) => m.monto);
  const base = crudas.map((x) => {
    const deb = de(x.c, 'debito').reduce((s, m) => s + m.centavos, 0n);
    const cre = de(x.c, 'credito').reduce(
      (s, m) => s + (m.signo < 0 ? -m.centavos : m.centavos),
      0n,
    );
    const montos = de(x.c, 'monto');
    const suelto = montos.find((m) => m.centavos !== 0n) ?? montos[0] ?? null;
    const s = de(x.c, 'saldo').at(-1) ?? null;
    const separado = deb !== 0n || cre !== 0n;
    return {
      ...x,
      neto: separado ? cre - deb : null,
      suelto: separado ? null : suelto,
      // En una tarjeta el balance es deuda: aquí va en negativo.
      saldo: s ? (s.signo < 0 !== tarjeta ? -s.centavos : s.centavos) : null,
    };
  });

  // Orden: del más viejo al más nuevo.
  const conSaldo = base.filter((b) => b.saldo !== null).length;
  const h = encadenadas(
    base.map((b) => ({ neto: b.neto ?? b.suelto?.centavos ?? null, saldo: b.saldo })),
  );
  const primera = base.find((b) => b.fecha)?.fecha;
  const postrera = base.findLast((b) => b.fecha)?.fecha;
  const alReves =
    h.subeSinSigno !== h.bajaSinSigno
      ? h.subeSinSigno > h.bajaSinSigno
      : !!primera && !!postrera && primera > postrera;
  if (alReves) base.reverse();

  const sueltos = base.filter((b) => b.suelto);
  const conSigno = sueltos.some((b) => b.suelto!.signo !== 0);
  // ¿Con qué signo imprime esta tarjeta los pagos? Casi siempre con menos; se confirma
  // mirando los que dicen "pago".
  const pagos = sueltos.filter((b) => {
    const t = normal(b.c.descripcion.join(' '));
    return RE_PAGO_TARJETA.test(t) && !RE_CARGO_TARJETA.test(t);
  });
  const pagoPositivo = pagos.length > 0 && pagos.every((b) => b.suelto!.signo >= 0) && conSigno;

  const filas: Firmada[] = [];
  let previo: bigint | null = inicial;
  let malas = 0;
  let revisadas = 0;
  for (const b of base) {
    const t = normal(b.c.descripcion.join(' '));
    let monto: bigint;
    let dudoso = false;
    const delta = previo !== null && b.saldo !== null ? b.saldo - previo : null;
    if (b.neto !== null) monto = b.neto;
    else if (b.suelto) {
      const m = b.suelto;
      const porDelta = delta !== null && abs(delta) === m.centavos ? delta : null;
      if (porDelta !== null) monto = porDelta;
      else if (b.c.naturaleza !== 0) monto = b.c.naturaleza < 0 ? -m.centavos : m.centavos;
      else if (conSigno) {
        const positivo = m.signo >= 0;
        monto = positivo !== (tarjeta && !pagoPositivo) ? m.centavos : -m.centavos;
      } else if (tarjeta) {
        const pago = RE_PAGO_TARJETA.test(t) && !RE_CARGO_TARJETA.test(t);
        monto = pago ? m.centavos : -m.centavos;
        dudoso = pago;
      } else {
        const entra = RE_ENTRA.test(t);
        monto = entra ? m.centavos : -m.centavos;
        dudoso = entra === RE_SALE.test(t);
      }
    } else monto = 0n;

    if (b.fecha === null) {
      // Renglón sin fecha: solo cuenta si el balance lo confirma.
      const anterior = filas.at(-1);
      if (!anterior || delta === null || delta !== monto || monto === 0n) continue;
      b.fecha = anterior.fecha;
    }
    if (monto === 0n) {
      if (delta !== null && delta !== 0n) malas++;
      omitidas.push({ texto: b.c.descripcion.join(' ') || b.fecha, motivo: 'El monto es cero' });
      continue;
    }
    if (delta !== null) {
      revisadas++;
      if (delta !== monto) malas++;
    }
    if (b.saldo !== null) previo = b.saldo;
    filas.push({
      cruda: b.c,
      fecha: b.fecha,
      posteo: b.posteo,
      monto,
      saldo: b.saldo,
      dudoso,
      noCuadra: delta !== null && delta !== monto,
    });
  }
  const encadena = revisadas > 0 && conSaldo >= filas.length * 0.9 ? malas === 0 : null;
  return { filas, encadena };
}

// ------------------------------------------------------------------ el documento

export function leerRenglones(renglones: readonly Renglon[], op: OpcionesLectura): Estado[] {
  if (renglones.length === 0) return [];
  // Alto de letra: en el papel, la distancia típica entre renglones es algo más de uno.
  const saltos = renglones
    .slice(1)
    .map((r, i) => (r.pagina === renglones[i]!.pagina ? r.y - renglones[i]!.y : 0))
    .filter((d) => d > 0);
  const em = op.hoja ? 10 : Math.max(5, Math.min(24, mediana(saltos) * 0.72 || 8));
  const f = formatoDeFechas(renglones);
  const encabezados = buscarEncabezados(renglones, em);
  const { tablas } = armarTablas(
    renglones,
    encabezados,
    encabezados.length === 0 ? columnasSinEncabezado(renglones, op, em, f) : null,
    em,
  );

  // Pesos o dólares, según el título de sección que tengan encima.
  let seccion: MonedaEstado | null = null;
  const secciones = renglones.map((r) => (seccion = monedaDeSeccion(r) ?? seccion));

  // ¿Es la lista de la tarjeta o la de un plan de cuotas? Lo dice el título que tengan encima.
  let enCuotas = false;
  const aparte = renglones.map((r) => {
    const t = normal(r.celdas.map((c) => c.texto).join(' '));
    if (t.length < 60 && !/\d{2}/.test(t)) {
      if (RE_CUOTAS.test(t)) enCuotas = true;
      else if (RE_TRANSACCIONES.test(t)) enCuotas = false;
    }
    return enCuotas;
  });

  const lectura: Lectura = {
    crudas: [],
    usados: new Set(),
    omitidas: [],
    aperturas: [],
    cierres: [],
  };
  for (const t of tablas) leerFilas(renglones, t, op, em, f, lectura, secciones, aparte);
  lectura.crudas.sort((a, b) => a.renglon - b.renglon);

  const resto = renglones.filter((_, i) => !lectura.usados.has(i));
  const etiquetas = new Etiquetas(resto, em, f);
  const textoResto = resto.map((r) => normal(r.celdas.map((c) => c.texto).join('  '))).join('\n');
  const textoFilas = lectura.crudas.map((c) => normal(c.descripcion.join(' '))).join('\n');

  const banco = reconocerBanco(textoResto, textoFilas);
  const lineasResto = textoResto.split('\n');
  const esTarjeta = lineasResto.some((l) => l.length < 160 && RE_TARJETA.test(l));
  const esCuenta = lineasResto.some((l) => l.length < 160 && RE_CUENTA.test(l));
  const traeSaldo = lectura.crudas.some((c) => c.montos.some((m) => m.tipo === 'saldo'));
  const producto: Producto | null =
    esTarjeta && !(esCuenta && traeSaldo) ? 'tarjeta' : esCuenta || traeSaldo ? 'cuenta' : null;
  const tarjeta = producto === 'tarjeta';
  // Lo de las cuotas se deja fuera de la tarjeta, y se dice.
  if (tarjeta && lectura.crudas.some((c) => c.aparte) && lectura.crudas.some((c) => !c.aparte)) {
    for (const c of lectura.crudas.filter((x) => x.aparte)) {
      lectura.omitidas.push({
        texto: juntar(c.descripcion),
        motivo: 'Es de un plan de cuotas: no entra en el balance de la tarjeta',
      });
    }
    lectura.crudas = lectura.crudas.filter((c) => !c.aparte);
  }

  const periodo = etiquetas.periodo();
  const corte = etiquetas.corte();
  const hastaDicho = periodo?.hasta ?? corte;
  const referencia = hastaDicho ?? etiquetas.emision() ?? op.hoy;

  // Moneda de cada movimiento.
  const monedaDoc = etiquetas.moneda();
  const vistas = new Set<MonedaEstado>();
  const conMoneda = lectura.crudas.map((c) => {
    const util =
      c.montos.find((m) => m.tipo !== 'saldo' && m.monto.centavos !== 0n) ??
      c.montos.find((m) => m.tipo !== 'saldo') ??
      c.montos[0];
    const moneda = util?.moneda ?? c.seccion ?? monedaDoc;
    if (moneda) vistas.add(moneda);
    // Con columnas RD$ y US$ a la vez, solo cuentan las de la moneda del movimiento.
    const montos = c.montos.filter((m) => !m.moneda || !moneda || m.moneda === moneda);
    return { c: { ...c, montos }, moneda };
  });
  const porOmision: MonedaEstado | null =
    monedaDoc ??
    (vistas.size === 1 ? [...vistas][0]! : null) ??
    (/us\$|dolares/.test(textoResto) && !/rd\$|pesos/.test(textoResto)
      ? 'USD'
      : /rd\$|pesos|\bdop\b/.test(textoResto)
        ? 'DOP'
        : null);

  const grupos = new Map<MonedaEstado | null, Cruda[]>();
  for (const { c, moneda } of conMoneda) {
    const m = moneda ?? porOmision;
    grupos.set(m, [...(grupos.get(m) ?? []), c]);
  }

  const elegir = <T>(h: Hallazgo<T>[], m: MonedaEstado | null): T | null => {
    const exacto = h.find((x) => x.moneda === m && m !== null);
    if (exacto) return exacto.valor;
    const sinMoneda = h.filter((x) => x.moneda === null);
    if (sinMoneda.length === 0) return null;
    // Dos valores sin moneda en un estado de tarjeta: primero pesos, después dólares.
    if (sinMoneda.length === 2 && tarjeta) return sinMoneda[m === 'USD' ? 1 : 0]!.valor;
    return grupos.size === 1 || m === 'DOP' ? sinMoneda[0]!.valor : null;
  };
  const conSignoDeSaldo = (m: MontoLeido | null): bigint | null =>
    m === null ? null : m.signo < 0 !== tarjeta ? -m.centavos : m.centavos;

  const iniciales = [...lectura.aperturas, ...etiquetas.saldoInicial()];
  const finales = [...lectura.cierres, ...etiquetas.saldoFinal()];
  const otrosIniciales = [...lectura.aperturas, ...etiquetas.todos(RE_SALDO_INICIAL)];
  const otrosFinales = [...lectura.cierres, ...etiquetas.todos(RE_SALDO_FINAL)];
  const limites = etiquetas.limite();
  const minimos = etiquetas.pagoMinimo();
  const fechaLimite = etiquetas.fechaLimite();
  const ultimos4 = etiquetas.ultimos4();
  const totales = etiquetas.totales();
  const texto = (n: bigint | null) => (n === null ? null : deCentavos(n));

  return [...grupos].map(([moneda, crudas]): Estado => {
    const omitidas = [...(grupos.size === 1 || moneda === 'DOP' ? lectura.omitidas : [])];
    const inicialDicho = conSignoDeSaldo(elegir(iniciales, moneda));
    const finalDicho = conSignoDeSaldo(elegir(finales, moneda));
    const { filas, encadena } = firmar(
      crudas.map((c) => ({
        c,
        fecha: c.fecha ? completarFecha(c.fecha, referencia) : null,
        posteo: c.posteo ? completarFecha(c.posteo, referencia) : null,
      })),
      tarjeta,
      inicialDicho,
      omitidas,
    );
    const suma = filas.reduce((s, x) => s + x.monto, 0n);
    const primera = filas[0];
    const ultima = filas.at(-1);
    let inicial = inicialDicho;
    let final = finalDicho;
    if (inicial === null || final === null || final - inicial !== suma) {
      // Hay más de un "balance anterior" o "balance al corte": vale el par que explica lo leído.
      const de = (h: Hallazgo<MontoLeido>[]) =>
        h
          .filter((x) => x.moneda === null || moneda === null || x.moneda === moneda)
          .map((x) => conSignoDeSaldo(x.valor)!);
      const pares = de(otrosIniciales).flatMap((a) => de(otrosFinales).map((b) => [a, b] as const));
      const par = pares.find(([a, b]) => b - a === suma);
      if (par) [inicial, final] = par;
      else if (tarjeta) {
        inicial ??= de(otrosIniciales).at(-1) ?? null;
        final ??= de(otrosFinales).at(-1) ?? null;
      }
    }
    if (inicial === null && primera && primera.saldo !== null)
      inicial = primera.saldo - primera.monto;
    if (ultima && ultima.saldo !== null) {
      // El BHD imprime "Balance final 0.00" en estados que cierran con dinero. Si cada balance
      // sale del anterior, manda el último renglón.
      if (final === null || (final === 0n && encadena === true)) final = ultima.saldo;
    }
    if (inicial === null && final !== null && encadena === true) inicial = final - suma;

    const diferencia = inicial !== null && final !== null ? final - (inicial + suma) : null;
    const cuadra =
      encadena === false ||
      (grupos.size === 1 && !cumpleTotales(filas, totales)) ||
      (diferencia !== null && diferencia !== 0n)
        ? false
        : encadena === true || (diferencia === 0n && filas.length > 0)
          ? true
          : null;
    const dias = filas.map((x) => x.fecha).sort();
    return {
      banco,
      producto,
      ultimos4,
      moneda,
      desde: periodo?.desde ?? dias[0] ?? null,
      hasta: hastaDicho ?? dias.at(-1) ?? null,
      saldoInicial: texto(inicial),
      saldoFinal: texto(final),
      tarjeta: tarjeta
        ? {
            limite: texto(elegir(limites, moneda)?.centavos ?? null),
            pagoMinimo: texto(elegir(minimos, moneda)?.centavos ?? null),
            fechaLimite,
          }
        : null,
      lineas: filas.map((x, i): LineaEstado => {
        const [dia, posteo] = ordenarFechas(x.fecha, x.posteo);
        return {
          numero: i + 1,
          fecha: dia,
          posteo,
          descripcion: juntar(x.cruda.descripcion),
          referencia: x.cruda.referencia,
          monto: deCentavos(x.monto),
          saldo: texto(x.saldo),
          signoDudoso: x.dudoso,
          noCuadra: x.noCuadra,
        };
      }),
      omitidas,
      comprobacion: { cuadra, diferencia: texto(diferencia) },
      deImagen: op.deImagen ?? false,
    };
  });
}

/** ¿Están todos los débitos y créditos que el banco dice al pie? Sin totales, no hay queja. */
function cumpleTotales(
  filas: readonly Pick<Firmada, 'monto'>[],
  totales: ReturnType<Etiquetas['totales']>,
): boolean {
  return (['debitos', 'creditos'] as const).every((cual) => {
    const suyas = filas.filter((x) => x.monto < 0n === (cual === 'debitos'));
    const { cantidad, suma } = totales[cual];
    if (cantidad !== null && cantidad !== suyas.length) return false;
    return suma === null || suma === abs(suyas.reduce((s, x) => s + x.monto, 0n));
  });
}

/** El movimiento va con la fecha en que se hizo: la menor de las dos. */
function ordenarFechas(a: Fecha, b: Fecha | null): [Fecha, Fecha | null] {
  if (b === null || a === b) return [a, null];
  const [menor, mayor] = a < b ? [a, b] : [b, a];
  // Más de dos meses entre las dos no es fecha de posteo: algo se leyó mal.
  return fechas.diasEntre(menor, mayor) > 62 ? [a, null] : [menor, mayor];
}

/** Une los pedazos de la descripción sin repetir (dos columnas suelen decir lo mismo). */
function juntar(partes: readonly string[]): string {
  let salida = '';
  for (const p of partes.map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean)) {
    const a = normal(salida);
    const b = normal(p);
    if (a.includes(b)) continue;
    salida = b.includes(a) ? p : `${salida} ${p}`;
  }
  return limpiar(salida).slice(0, 200);
}

/** Quita lo que el banco le pega a la descripción y arregla acentos mal guardados. */
function limpiar(texto: string): string {
  return texto
    .replace(/[-\s]*\bFEC\.? ?ORIG\.?:? ?\d{0,8}$/i, '')
    .replace(/Ã[¿\u0091‘]/g, 'Ñ')
    .replace(/[\s-]+$/, '')
    .trim();
}
