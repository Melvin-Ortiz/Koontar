// Texto copiado de la web, del PDF o de la app de un banco. Al copiar se pierden las columnas:
// queda todo con un espacio en medio, una casilla por renglón, o el nombre, la fecha y el monto en
// tres renglones. Aquí se rearman los movimientos por lo que cada pedazo es (fecha, monto o texto)
// y salen como filas de una tabla, que lee el mismo lector de siempre.
import { fechas, type Fecha } from '@koontar/core';

import { detectarSeparador } from '../../movimientos/csv';
import { tipoDeEncabezado } from './columnas';
import { RE_SALDO_FINAL, RE_SALDO_INICIAL } from './etiquetas';
import { fechaAlInicio, leerMontoCelda, leerMontoImpreso, normal } from './valores';

type Ficha = {
  renglon: number;
  /** Los renglones separados por una línea en blanco son bloques distintos. */
  bloque: number;
} & (
  | { es: 'fecha'; fechas: string[] }
  | { es: 'monto'; texto: string; saldo: boolean }
  | { es: 'texto'; texto: string }
);
type Texto = Extract<Ficha, { es: 'texto' }>;
type Monto = Extract<Ficha, { es: 'monto' }>;
type Movimiento = { fechas: string[]; textos: string[]; montos: Monto[]; renglon: number };

const MONEDA = String.raw`(?:RD\$|US\$|U\$S|DOP|USD|EUR|€|\$)`;
const CIFRA = String.raw`\d{1,3}(?:,\d{3})+(?:\.\d{2})?|\d{1,3}(?:\.\d{3})+,\d{2}|\d+(?:[.,]\d{2})?|\.\d{2}`;
/** El último monto de un renglón. Sin decimales solo vale con su moneda delante. */
const RE_AL_FINAL = new RegExp(
  String.raw`(?:^|\s)((?:[+-]\s?)?(?:${MONEDA}\s?[+-]?(?:${CIFRA})|[+-]?(?:\d{1,3}(?:,\d{3})+|\d{1,3}(?:\.\d{3})+|\d*)[.,]\d{2})(?:\s?(?:CR|DB|DR|[+-])(?!\S))?(?:\s?(?:RD\$|US\$|DOP|USD)(?!\S))?)$`,
  'i',
);
const RE_HORA = /[\s,]*(?:\ba las )?[•·|-]?\s*\b\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]\.?\s?m\b\.?)?/i;
const RE_DIA =
  /^(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|lun|mar|mi[eé]|jue|vie|s[aá]b|dom)\b\.?,?\s+(?=\d)/i;
const RE_MES =
  /^(?:ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)[a-z]*\.?(?:\s+(?:de\s+)?\d{4})?$/i;
const RE_ORILLA = /^[\s•·|–—›>-]+|[\s•·|–—›>]+$/g;
const RE_BOTON =
  /^(?:ver (?:mas|menos|detalles?|todos?|todas?)|detalles?|mostrar mas|cargar mas|descargar|compartir|imprimir|buscar|filtrar|filtros?|siguiente|anterior)$/;
const RE_NATURALEZA = /^(?:debitos?|creditos?|cargo|abono|db|dr|cr)$/;
const RE_ESTATUS =
  /^(?:aplicad[oa]|completad[oa]|procesad[oa]|aprobad[oa]|exitos[oa]|confirmad[oa]|pendiente|en proceso|en transito|rechazad[oa]|fallid[oa]|declinad[oa]|cancelad[oa]|anulad[oa])$/;
const RE_REFERENCIA = /^(?:(?:ref(?:erencia)?|no|num(?:ero)?)\b[.:#\s]*)?#?\s*(\d{4,})$/i;
/** Fechas que no son de un movimiento. */
const RE_OTRA_FECHA =
  /^(?:fecha (?:de |del |al |limite|maxima)|ultima fecha|corte|periodo|desde|hasta|del|al|generado|emitido|pague antes|vence)/;
const RE_SALDO = /^(?:balance|saldo)(?: (?:disponible|despues|resultante))?:?$/;
const RE_RESUMEN =
  /^(?:(?:balance|saldo|monto|total) (?:disponible|en transito|congelado|retenido|pendiente|minimo|a pagar)|disponible|(?:sub ?)?total(?:es)?(?: (?:de |en )?(?:transacciones|debitos?|creditos?|cargos?|abonos?|general|consumos?|pagos?))?|limite(?: de credito)?|credito disponible(?: al corte)?|pago (?:minimo|total)(?: del? corte)?)\b:?$/;

/** Los espacios raros, el menos tipográfico y las letras invisibles que trae lo copiado. */
export function limpiarPegado(texto: string): string {
  return texto
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '')
    .replace(/[\u00a0\u2000-\u200a\u202f\u205f\u3000]/g, ' ')
    .replace(/(^|[\s(])[\u2212\u2013\u2014](?=\s?(?:RD\$|US\$|\$|\d))/gm, '$1-')
    .replace(/\u2212/g, '-');
}

const leerFecha = (s: string) => fechaAlInicio(s) ?? fechaAlInicio(s, 'mda');

/** Una fecha al final del renglón ("Compra • 20 dic 2026"). Sin año, solo tras un separador. */
function fechaAlFinal(s: string): { antes: string; fecha: string } | null {
  for (const g of [...s.matchAll(/\s(?=[\da-z])/gi)].slice(-6)) {
    const cola = s.slice(g.index + 1);
    const f = leerFecha(cola);
    if (!f || f.resto !== '') continue;
    const antes = s.slice(0, g.index + 1);
    if (f.fecha.a !== null || /[•·|]\s*$/.test(antes)) return { antes, fecha: cola };
  }
  return null;
}

/** Separa un renglón en fechas, texto y montos. */
function partirRenglon(linea: string, renglon: number, bloque: number, hoy: Fecha): Ficha[] {
  const donde = { renglon, bloque };
  const n = normal(linea).replace(/[:.,]$/, '');
  if (n === 'hoy') return [{ ...donde, es: 'fecha', fechas: [hoy] }];
  if (n === 'ayer') return [{ ...donde, es: 'fecha', fechas: [fechas.sumarDias(hoy, -1)] }];
  // Una casilla vacía que el banco escribe con una raya.
  if (/^[-–—]+$/.test(linea)) return [{ ...donde, es: 'monto', texto: '0.00', saldo: false }];

  // Una casilla de Excel sin el segundo decimal.
  if (/^[+-]?\d+[.,]\d$/.test(linea))
    return [{ ...donde, es: 'monto', texto: `${linea}0`, saldo: false }];

  let s = linea.replace(/^(?:hoy|ayer),?\s+(?=\d)/i, '').replace(RE_DIA, '');
  const sinHora = s.replace(RE_HORA, ' ').trim();
  if (sinHora === '') return [];
  if (leerFecha(sinHora) || fechaAlFinal(sinHora)) s = sinHora;

  const dias: string[] = [];
  while (dias.length < 2) {
    const f = leerFecha(s);
    if (!f) break;
    dias.push(s.slice(0, s.length - f.resto.length).trim());
    s = f.resto.replace(RE_ORILLA, '');
  }
  // "1,234.50 - 8,765.50": la raya es una casilla vacía, salvo que el signo vaya detrás del monto.
  if (!/\d ?[+-]$/.test(s))
    s = s.replace(/(\d[.,]\d{2}) [-–—] (?=(?:RD\$ ?|US\$ ?|\$ ?)?\d)/g, '$1 0.00 ');
  const montos: string[] = [];
  for (let g = RE_AL_FINAL.exec(s); g && montos.length < 4; g = RE_AL_FINAL.exec(s)) {
    if (!(leerMontoImpreso(g[1]!) ?? leerMontoCelda(g[1]!))) break;
    // "3,000.00 - RD$ 370.50 -": cada signo va detrás de su monto, no delante del siguiente.
    const ajeno = /^[+-]\s/.test(g[1]!) && /\s?[+-]$/.test(g[1]!) ? g[1]![0]! : '';
    montos.unshift(g[1]!.slice(ajeno.length).trim());
    s = `${s.slice(0, g.index)} ${ajeno}`.trimEnd();
  }
  const fin = dias.length === 0 ? fechaAlFinal(s) : null;
  if (fin) {
    dias.push(fin.fecha);
    s = fin.antes;
  }
  s = s.replace(RE_ORILLA, '');

  const salida: Ficha[] = [];
  const texto: Ficha | null = s === '' ? null : { ...donde, es: 'texto', texto: s };
  if (texto && fin) salida.push(texto);
  if (dias.length > 0) salida.push({ ...donde, es: 'fecha', fechas: dias });
  if (texto && !fin) salida.push(texto);
  for (const m of montos) salida.push({ ...donde, es: 'monto', texto: m, saldo: false });
  return salida;
}

/** Los títulos de los montos, en su orden, si lo copiado los trae. */
function titulosDeMonto(textos: readonly string[]): string[] {
  const vistos: string[] = [];
  const t = normal(textos.join(' '));
  for (const g of t.matchAll(
    /\b(?:(debitos?|cargos?|retiros?)|(creditos?|abonos?|depositos?)|(monto|importe|valor)|(balance|saldo))\b/g,
  )) {
    const cual = g[1] ? 'Débito' : g[2] ? 'Crédito' : g[3] ? 'Monto' : 'Balance';
    if (!vistos.includes(cual)) vistos.push(cual);
  }
  return vistos;
}

/** Lo que más se repite; con empate, lo menor. */
function comun(n: readonly number[], si: number): number {
  const veces = new Map<number, number>();
  for (const x of n) veces.set(x, (veces.get(x) ?? 0) + 1);
  return [...veces].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? si;
}

type Grupo = { desde: number; hasta: number; montos: Monto[] };

/** Montos seguidos: el del movimiento y, si viene, el balance. */
function gruposDeMontos(f: readonly Ficha[]): Grupo[] {
  const salida: Grupo[] = [];
  f.forEach((x, i) => {
    if (x.es !== 'monto') return;
    const u = salida.at(-1);
    if (u && u.hasta === i - 1) {
      u.hasta = i;
      u.montos.push(x);
    } else salida.push({ desde: i, hasta: i, montos: [x] });
  });
  return salida;
}

/**
 * ¿La fecha va antes o después de su monto? Lo dicen los renglones que traen los dos, después
 * los bloques separados por una línea en blanco y, si no, con qué empieza y termina la lista.
 * Cuando no se puede saber, no se adivina: un movimiento con la fecha de otro no se nota.
 */
function dondeVaLaFecha(f: readonly Ficha[], grupos: readonly Grupo[]): 'antes' | 'despues' | null {
  for (const clave of ['renglon', 'bloque'] as const) {
    let antes = 0;
    let despues = 0;
    let otros = 0;
    const porClave = new Map<number, Ficha[]>();
    for (const x of f) porClave.set(x[clave], [...(porClave.get(x[clave]) ?? []), x]);
    for (const lista of porClave.values()) {
      const dia = lista.findIndex((x) => x.es === 'fecha');
      const monto = lista.findIndex((x) => x.es === 'monto');
      if (dia < 0 && monto < 0) continue;
      const uno =
        lista.filter((x) => x.es === 'fecha').length === 1 && gruposDeMontos(lista).length === 1;
      if (dia < 0 || monto < 0 || (clave === 'bloque' && !uno)) otros++;
      else if (dia < monto) antes++;
      else despues++;
    }
    if (antes + despues > otros && antes !== despues) return antes > despues ? 'antes' : 'despues';
  }
  const dias = f.flatMap((x, i) => (x.es === 'fecha' ? [i] : []));
  const montoAntes = grupos[0]!.desde < dias[0]!;
  const montoDespues = grupos.at(-1)!.hasta > dias.at(-1)!;
  if (montoAntes === montoDespues) return null;
  return montoDespues ? 'antes' : 'despues';
}

function armarMovimientos(f: readonly Ficha[]): Movimiento[] | null {
  const grupos = gruposDeMontos(f);
  const dias = f.flatMap((x, i) => (x.es === 'fecha' ? [i] : []));
  if (grupos.length === 0 || dias.length === 0) return null;
  const donde = dondeVaLaFecha(f, grupos);
  if (!donde) return null;
  const textos = (desde: number, hasta: number) =>
    f.slice(Math.max(0, desde), hasta).filter((x): x is Texto => x.es === 'texto');
  const crear = (g: Grupo, dia: number, t: readonly Texto[]): Movimiento => ({
    fechas: (f[dia] as Extract<Ficha, { es: 'fecha' }>).fechas,
    textos: t.map((x) => x.texto),
    montos: g.montos,
    renglon: Math.min(f[dia]!.renglon, g.montos[0]!.renglon, ...t.map((x) => x.renglon)),
  });

  if (donde === 'despues') {
    // Nombre, monto y fecha. Al primero se le puede pegar el título de la pantalla.
    const lista = grupos.flatMap((g, k) => {
      const dia = dias.find((d) => d > g.hasta);
      if (dia === undefined) return [];
      const previo = Math.max(grupos[k - 1]?.hasta ?? -1, dias.findLast((d) => d < g.desde) ?? -1);
      return [{ g, dia, t: textos(previo + 1, dia) }];
    });
    const tope = comun(
      lista.slice(1).map((x) => x.t.length),
      1,
    );
    return lista.map((x, k) => crear(x.g, x.dia, k === 0 ? x.t.slice(-Math.max(1, tope)) : x.t));
  }

  const conDia = grupos.flatMap((g) => {
    const dia = dias.findLast((d) => d < g.desde);
    return dia === undefined ? [] : [{ g, dia }];
  });
  const solos = conDia.every((x, k) => conDia[k - 1]?.dia !== x.dia);
  const sinNombre = conDia.filter((x) => textos(x.dia + 1, x.g.desde).length === 0).length;
  if (solos && sinNombre > conDia.length / 2 && textos(0, conDia[0]!.dia).length > 0) {
    // Nombre, fecha y monto: el nombre está encima de su fecha.
    const lista = conDia.map((x, k) => ({
      ...x,
      t: textos((conDia[k - 1]?.g.hasta ?? -1) + 1, x.g.desde),
    }));
    const tope = comun(
      lista.slice(1).map((x) => x.t.length),
      1,
    );
    return lista.map((x, k) => crear(x.g, x.dia, k === 0 ? x.t.slice(-Math.max(1, tope)) : x.t));
  }
  // La fecha encabeza. Lo que siga al monto es suyo solo si pasa siempre (la categoría, el estado).
  const colas = conDia.flatMap((x, k) => {
    const sigue = conDia[k + 1];
    if (sigue && sigue.dia === x.dia) return [];
    return [textos(x.g.hasta + 1, sigue?.dia ?? f.length).length];
  });
  const cola = colas.length > 1 ? Math.min(...colas) : 0;
  return conDia.map((x, k) => {
    const anterior = conDia[k - 1];
    const sigue = conDia[k + 1];
    const mismoDia = anterior?.dia === x.dia;
    const antes = textos(mismoDia ? anterior.g.hasta + 1 : x.dia + 1, x.g.desde).slice(
      mismoDia ? cola : 0,
    );
    const despues = textos(x.g.hasta + 1, sigue?.g.desde ?? f.length);
    const suyos = solos && sigue ? textos(x.g.hasta + 1, sigue.dia) : despues.slice(0, cola);
    return crear(x.g, x.dia, [...antes, ...suyos]);
  });
}

const TITULOS = [
  'Fecha',
  'Fecha de posteo',
  'Referencia',
  'Descripción',
  'Tipo',
  'Estatus',
  'Moneda',
  'Monto',
  'Débito',
  'Crédito',
  'Balance',
] as const;
type Titulo = (typeof TITULOS)[number];
/** Con dos filas vacías encima, para que ningún renglón de arriba se lea como parte del título. */
const CABEZA: string[][] = [[], [], [...TITULOS]];

/** Los nombres posibles de los montos de una fila, del más probable al menos. */
function repartos(movs: readonly Movimiento[], dichos: readonly string[]): Titulo[][] {
  const n = Math.max(...movs.map((m) => m.montos.filter((x) => !x.saldo).length));
  const ceros = movs.every(
    (m) => m.montos.filter((x) => /^\D*0*[.,]00\D*$/.test(x.texto)).length === 1,
  );
  const posibles: Titulo[][] =
    n === 1
      ? [['Monto']]
      : n === 2
        ? ceros
          ? [
              ['Débito', 'Crédito'],
              ['Crédito', 'Débito'],
            ]
          : [['Monto', 'Balance']]
        : n === 3
          ? [
              ['Débito', 'Crédito', 'Balance'],
              ['Crédito', 'Débito', 'Balance'],
            ]
          : [];
  const dicho = posibles.findIndex((p) => p.join() === dichos.join());
  // Si el banco dice el orden, es ese y no se prueba otro.
  return dicho >= 0 ? [posibles[dicho]!] : posibles;
}

/**
 * Un renglón de encima de la tabla: "Scotiabank Período: 1 al 30 nov" son dos datos. Si trae varias
 * etiquetas seguidas, sus valores van debajo y ya no se sabe cuál es de cuál: se deja entero.
 */
function enCeldas(l: string): string[] {
  const celdas = l.trim().split(/\t+|\s{2,}/);
  const partes = l
    .trim()
    .split(
      /\s(?=(?:per[ií]odo|fecha (?:de|l[ií]mite)|(?:balance|saldo) (?:anterior|inicial|final|al corte)|n[uú]mero de|l[ií]mite de)\b)/i,
    );
  return celdas.length === 1 && partes.length === 2 ? partes : celdas;
}

const fila = (de: Partial<Record<Titulo, string>>) => TITULOS.map((t) => de[t] ?? '');

/** Un movimiento en su fila, con cada texto en la columna que le toca. */
function filaDe(m: Movimiento, nombres: readonly Titulo[]): string[] {
  const de: Partial<Record<Titulo, string>> = {
    Fecha: m.fechas[0]!,
    'Fecha de posteo': m.fechas[1] ?? '',
  };
  const descripcion: string[] = [];
  for (const t of m.textos) {
    const n = normal(t);
    const ref = RE_REFERENCIA.exec(t);
    if (RE_NATURALEZA.test(n) && !de.Tipo) de.Tipo = t;
    else if (RE_ESTATUS.test(n)) de.Estatus = t;
    else if (/^(?:dop|usd|eur|rd\$|us\$)$/.test(n)) de.Moneda = t;
    else if (ref) de.Referencia ??= ref[1]!;
    else descripcion.push(t);
  }
  let texto = descripcion.join(' ');
  // "100234 SUPERMERCADO": la referencia pegada delante de la descripción.
  const pegada = /^((?=\S*\d{5})[\dA-Z]{5,})\s+(?=\p{L})/u.exec(texto);
  if (pegada && !de.Referencia) {
    de.Referencia = pegada[1]!;
    texto = texto.slice(pegada[0].length);
  }
  const estatus = /\s(\S+|en proceso|en transito)$/i.exec(texto);
  if (estatus && !de.Estatus && RE_ESTATUS.test(normal(estatus[1]!))) {
    de.Estatus = estatus[1]!;
    texto = texto.slice(0, estatus.index);
  }
  de.Descripción = texto;
  const propios = m.montos.filter((x) => !x.saldo);
  const suyos: readonly Titulo[] =
    propios.length === nombres.length
      ? nombres
      : propios.length === 2
        ? ['Monto', 'Balance']
        : ['Monto'];
  propios.forEach((x, i) => {
    if (suyos[i]) de[suyos[i]] = x.texto;
  });
  const saldo = m.montos.find((x) => x.saldo);
  if (saldo) de.Balance = saldo.texto;
  return fila(de);
}

/** "Transacciones en dólares US$": de ahí en adelante todo va en esa moneda. */
function monedaDeSeccion(linea: string): string | null {
  const n = normal(linea);
  if (
    !/^(?:transacciones|movimientos|consumos|detalle)\b[^\d]*(?:us\$|rd\$|dolares|pesos)\W*$/.test(
      n,
    )
  ) {
    return null;
  }
  if (traeDosMonedas(linea)) return null;
  return /us\$|dolares/.test(n) ? 'USD' : 'DOP';
}

const traeDosMonedas = (titulo: string) =>
  /RD\$|\bDOP\b|pesos/i.test(titulo) && /US\$|\bUSD\b|d[oó]lares/i.test(titulo);

/** Con una columna de pesos y otra de dólares, un monto suelto no dice de cuál es. */
function dosMonedas(encima: readonly string[], movs: readonly Movimiento[]): boolean {
  const titulo = encima.findLast((l) => esTituloDeTabla(l)) ?? encima.slice(-6).join(' ');
  return (
    traeDosMonedas(titulo) &&
    movs.some((m) => m.montos.length === 1 && !leerMontoCelda(m.montos[0]!.texto)?.moneda)
  );
}

/** Un balance o un total que quedó sin decimales, entre otros que sí los tienen. */
function completarMontos(f: readonly Ficha[]): Ficha[] {
  const grupos = gruposDeMontos(f);
  const n = comun(
    grupos.map((g) => g.montos.length),
    1,
  );
  const faltan = new Set(
    grupos
      .filter((g) => g.montos.length < n)
      .map((g) => g.desde - 1)
      .filter((i) => {
        const x = f[i];
        return x?.es === 'texto' && /^[+-]?(?:\d{1,6}|\d{1,3}(?:,\d{3})+)$/.test(x.texto);
      }),
  );
  return f.map((x, i) =>
    faltan.has(i) && x.es === 'texto' ? { ...x, es: 'monto', texto: x.texto, saldo: false } : x,
  );
}

const esTituloDeTabla = (linea: string) => titulosDeFila(linea) >= 3;

/** El renglón que sigue a los títulos de la tabla; antes solo hay datos de la cuenta. */
function dondeEmpieza(lineas: readonly string[]): number {
  const enUna = lineas.findIndex(esTituloDeTabla);
  if (enUna >= 0) return enUna + 1;
  for (let i = 0; i + 2 < lineas.length; i++) {
    const seguidos = lineas
      .slice(i, i + 3)
      .every((l) => l.trim() !== '' && tipoDeEncabezado(l) !== null);
    if (seguidos && tipoDeEncabezado(lineas[i]!) === 'fecha') return i;
  }
  return 0;
}

/**
 * Cada movimiento en su renglón, con un espacio entre todo: así sale al copiar de un PDF. Los
 * demás renglones quedan en su lugar, porque dicen el banco, los saldos y las secciones.
 */
function porRenglones(lineas: readonly string[], hoy: Fecha): string[][][] {
  const inicio = dondeEmpieza(lineas);
  const movs = new Map<number, Movimiento>();
  const enMedio = new Map<number, Movimiento>();
  const dichos = new Set<number>();
  const sinMonto = new Map<number, { fecha: string; texto: string }>();
  lineas.forEach((cruda, i) => {
    if (i < inicio) return;
    // Algunos bancos ponen el número de cuenta antes de la fecha.
    const linea = cruda
      .trim()
      .replace(/\s+/g, ' ')
      .replace(/^\d{8,}\s+(?=\d{1,2}[/-]\d)/, '');
    if (!leerFecha(linea.replace(RE_DIA, ''))) return;
    let f = partirRenglon(linea, i, 0, hoy);
    if (!f.some((x) => x.es === 'texto' && /\p{L}{2}/u.test(x.texto))) return;
    if (!f.some((x) => x.es === 'monto')) {
      // La descripción siguió en los renglones de abajo, y el monto quedó al final.
      const abajo: Ficha[] = [];
      let hasta = i;
      while (hasta < i + 3 && !abajo.some((x) => x.es === 'monto')) {
        hasta++;
        const partes = partirRenglon(lineas[hasta]?.trim() ?? '', i, 0, hoy);
        if (partes.length === 0 || partes.some((x) => x.es === 'fecha')) break;
        abajo.push(...partes);
      }
      if (!abajo.some((x) => x.es === 'monto')) {
        const g = montosEnMedio(linea);
        if (g) enMedio.set(i, { ...g, renglon: i });
        const x = leerFecha(linea);
        if (x) {
          const fecha = linea.slice(0, linea.length - x.resto.length).trim();
          sinMonto.set(i, { fecha, texto: x.resto });
        }
        return;
      }
      f = [...f, ...abajo];
      for (let k = i + 1; k <= hasta; k++) dichos.add(k);
    }
    const dia = f.find((x) => x.es === 'fecha')!;
    movs.set(i, {
      fechas: (dia as Extract<Ficha, { es: 'fecha' }>).fechas,
      textos: f.flatMap((x) => (x.es === 'texto' ? [x.texto] : [])),
      montos: f.filter((x): x is Monto => x.es === 'monto'),
      renglon: i,
    });
    const g = montosEnMedio(linea);
    if (g && g.montos.length > movs.get(i)!.montos.length) enMedio.set(i, { ...g, renglon: i });
  });
  const salida: string[][][] = [];
  if (movs.size > 0) {
    const lista = [...movs.values()];
    // Un monto sin decimales se queda pegado al texto; lo delata que a ese renglón le falta uno.
    const n = comun(
      lista.map((m) => m.montos.length),
      1,
    );
    for (const m of lista) {
      // "Cargo por retiro RD$25.00 100.00 0.00 900.00": lo que sobra es de la descripción.
      while (m.montos.length > n && lista.length > 1) {
        m.textos.push(m.montos.shift()!.texto);
      }
      const g = /^(.*\p{L}.*)\s([+-]?(?:\d{1,6}|\d{1,3}(?:,\d{3})+))$/u.exec(m.textos.at(-1) ?? '');
      if (m.montos.length !== n - 1 || !g) continue;
      m.textos[m.textos.length - 1] = g[1]!;
      m.montos.unshift({ ...m.montos[0]!, texto: g[2]! });
    }
    const encima = lineas.slice(0, lista[0]!.renglon).filter((l) => l.trim() !== '');
    // Un solo renglón de texto entre dos movimientos es lo que faltaba de la descripción.
    for (const m of lista) {
      let i = m.renglon + 1;
      while (dichos.has(i)) i++;
      const l = lineas[i]?.trim() ?? '';
      if (movs.has(i) || !movs.has(i + 1) || !/\p{L}{2}/u.test(l) || esTituloDeTabla(l)) continue;
      if (partirRenglon(l, i, 0, hoy).some((x) => x.es !== 'texto')) continue;
      m.textos.push(l);
      dichos.add(i);
    }
    if (!dosMonedas(encima, lista)) {
      for (const nombres of repartos(lista, titulosDeMonto(encima.slice(-4)))) {
        const tabla: string[][] = [];
        lineas.forEach((l, i) => {
          const m = movs.get(i);
          if (i === (inicio > 0 ? inicio : lista[0]!.renglon)) tabla.push(...CABEZA);
          if (m) tabla.push(filaDe(m, nombres));
          else if (l.trim() !== '' && !dichos.has(i) && !esTituloDeTabla(l)) {
            const montos = partirRenglon(l.trim(), i, 0, hoy).filter(
              (x): x is Monto => x.es === 'monto',
            );
            const nota = montos.reduceRight(
              (t, x) => t.slice(0, t.lastIndexOf(x.texto)).trim(),
              l.trim(),
            );
            const dia = sinMonto.get(i);
            if (dia) tabla.push(fila({ Fecha: dia.fecha, Descripción: dia.texto }));
            else if (i < inicio) tabla.push([...enCeldas(nota), ...montos.map((x) => x.texto)]);
            else tabla.push(fila({ Descripción: nota, Balance: montos.at(-1)?.texto ?? '' }));
          }
        });
        salida.push(tabla);
      }
    }
  }
  // Montos regados por el renglón: qué es cada uno lo dice el balance.
  const regados = [...enMedio.values()];
  const n = comun(
    regados.map((m) => m.montos.length),
    0,
  );
  if (n === 1) salida.push([[...TITULOS], ...regados.map((m) => filaDe(m, ['Monto']))]);
  else if (regados.length > 1 && n > 1) {
    salida.push(
      regados
        .filter((m) => m.montos.length === n)
        .map((m) => [...m.fechas.slice(0, 1), m.textos.join(' '), ...m.montos.map((x) => x.texto)]),
    );
  }
  return salida;
}

/** Todos los montos de un renglón, estén donde estén. */
function montosEnMedio(linea: string): Omit<Movimiento, 'renglon'> | null {
  const dia = leerFecha(linea);
  if (!dia) return null;
  const montos: Monto[] = [];
  const texto = dia.resto.replace(
    /(^|\s)([+-]?(?:(?:RD|US)?\$ ?)?[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2})(?=\s|$)/g,
    (_, antes: string, m: string) => {
      montos.push({ es: 'monto', texto: m, saldo: false, renglon: 0, bloque: 0 });
      return `${antes} `;
    },
  );
  if (montos.length === 0) return null;
  return {
    fechas: [linea.slice(0, linea.length - dia.resto.length).trim()],
    textos: [texto.replace(/\s+/g, ' ').trim()],
    montos,
  };
}

/**
 * Una casilla por renglón, siempre la misma cantidad por movimiento: se vuelve a armar la tabla
 * contando. Es lo más seguro cuando se puede, porque cada casilla cae en su propia columna.
 */
function porCasillas(lineas: readonly string[]): string[][] | null {
  const esDia = lineas.map((l) => {
    const f = leerFecha(l.trim());
    return f !== null && f.resto === '';
  });
  const dias = esDia.flatMap((x, i) => (x ? [i] : []));
  if (dias.length < 3) return null;
  let k = 0;
  for (let n = 3; n <= 16 && k === 0; n++) {
    const siguen = dias.filter((d) => esDia[d + n]).length;
    if (siguen >= (dias.length - Math.max(1, dias.length / 20)) * 0.75) k = n;
  }
  if (k === 0) return null;
  const inicio = dias.find((d) => esDia[d + k])!;
  // Los títulos, si están, son las k casillas de encima; la fecha puede no ser la primera.
  let mejor = { antes: 0, titulos: 0 };
  for (let antes = 0; antes < Math.min(4, k); antes++) {
    const desde = inicio - antes - k;
    if (desde < 0) break;
    const titulos = lineas.slice(desde, desde + k);
    if (tipoDeEncabezado(titulos[antes] ?? '') !== 'fecha') continue;
    const n = titulos.filter((t) => tipoDeEncabezado(t) !== null).length;
    if (n >= 3 && n > mejor.titulos) mejor = { antes, titulos: n };
  }
  const primera = inicio - mejor.antes;
  const cabeza = mejor.titulos > 0 ? primera - k : primera;
  const filas = lineas
    .slice(0, cabeza)
    .filter((l) => l.trim() !== '')
    .map((l) => enCeldas(l));
  if (mejor.titulos > 0) filas.push(lineas.slice(cabeza, primera));
  let i = primera;
  for (; esDia[i + mejor.antes]; i += k) filas.push(lineas.slice(i, i + k));
  // Si se queda a medias, algún movimiento tenía más o menos casillas: no sirve.
  if (dias.some((d) => d >= i)) return null;
  if (mejor.titulos > 0) return filas;
  // Sin títulos y terminando en texto, ese texto puede ser el nombre del movimiento siguiente.
  const fin = lineas
    .slice(primera, primera + k)
    .findLast((c) => c.trim() !== '' && !/^\d{1,2}:\d{2}/.test(c.trim()));
  if (leerMontoCelda((fin ?? '').trim()) === null) return null;
  if (traeDosMonedas(lineas.slice(Math.max(0, cabeza - 6), cabeza).join(' '))) return null;
  // Una columna de números largos sin decimales es la referencia, no el monto.
  const cuerpo = filas.slice(filas.length - (i - primera) / k);
  for (let c = 0; c < k; c++) {
    if (cuerpo.every((x) => /^\d{4,}$/.test((x[c] ?? '').trim()))) {
      for (const x of cuerpo) x[c] = `#${x[c]!.trim()}`;
    }
  }
  return filas;
}

/** El nombre, la fecha y el monto en renglones distintos, en cualquier orden. */
function porPedazos(lineas: readonly string[], hoy: Fecha): string[][][] {
  const f: Ficha[] = [];
  const saldos: string[][] = [];
  const secciones: { renglon: number; moneda: string }[] = [];
  let bloque = 0;
  for (let i = dondeEmpieza(lineas); i < lineas.length; i++) {
    let linea = lineas[i]!.trim();
    if (linea === '') {
      bloque++;
      continue;
    }
    // El día y el mes en dos renglones, como en un almanaque.
    if (/^\d{1,2}$/.test(linea) && RE_MES.test(lineas[i + 1]?.trim() ?? '')) {
      linea = `${linea} ${lineas[++i]!.trim()}`;
    }
    const partes = linea
      .split(/\t+|\s{2,}/)
      .flatMap((p) => partirRenglon(p.trim(), i, bloque, hoy));
    // Títulos de columna, también los que se repiten en cada página.
    if (esTituloDeTabla(linea)) continue;
    const seccion = monedaDeSeccion(linea);
    if (seccion) {
      secciones.push({ renglon: i, moneda: seccion });
      continue;
    }
    f.push(...partes);
  }

  // Los saldos y totales sueltos no son movimientos.
  const fichas: Ficha[] = [];
  for (let i = 0; i < f.length; i++) {
    const x = f[i]!;
    const sigue = f[i + 1];
    if (x.es === 'texto') {
      const n = normal(x.texto).replace(/^\W+|[:.]$/g, '');
      const luego = f[i + 2];
      if (sigue?.es === 'fecha' && luego?.es === 'monto' && RE_SALDO_INICIAL.test(n)) {
        // "Balance inicial: 01/11/2026 12,400.10".
        saldos.push([x.texto, luego.texto]);
        i += 2;
        continue;
      }
      if (sigue?.es === 'fecha' && RE_OTRA_FECHA.test(n)) {
        i++;
        continue;
      }
      if (sigue?.es === 'monto') {
        if (RE_SALDO_INICIAL.test(n) || RE_SALDO_FINAL.test(n)) {
          saldos.push([x.texto, sigue.texto]);
          if (fichas.at(-1)?.es === 'fecha' && fichas.at(-1)!.renglon === x.renglon) fichas.pop();
          i++;
          continue;
        }
        const previa = fichas.at(-1);
        if (RE_SALDO.test(n) && previa && fichas.some((y) => y.es === 'fecha')) {
          fichas.push({ ...sigue, saldo: true });
          i++;
          continue;
        }
        if (RE_RESUMEN.test(n) || RE_SALDO.test(n)) {
          while (f[i + 1]?.es === 'monto') i++;
          continue;
        }
      }
      if (RE_BOTON.test(n) || !/[\p{L}\d]{2}/u.test(x.texto)) continue;
    }
    const previa = fichas.at(-1);
    if (x.es === 'fecha' && previa?.es === 'fecha') {
      // Dos fechas seguidas: la del movimiento y la de posteo.
      fichas[fichas.length - 1] = {
        ...previa,
        fechas: [...previa.fechas, ...x.fechas].slice(0, 2),
      };
      continue;
    }
    fichas.push(x);
  }
  // Una tabla copiada casilla por casilla: sus títulos van seguidos, uno por renglón.
  const cuerpo = fichas.filter((x, i) => {
    if (x.es !== 'texto' || tipoDeEncabezado(x.texto) === null) return true;
    let a = i;
    let b = i;
    const esTitulo = (y: Ficha | undefined) =>
      y?.es === 'texto' && tipoDeEncabezado(y.texto) !== null;
    while (esTitulo(fichas[a - 1])) a--;
    while (esTitulo(fichas[b + 1])) b++;
    return b - a < 2;
  });

  const movs = armarMovimientos(completarMontos(cuerpo));
  if (!movs || movs.length === 0) return [];
  const primero = Math.min(...movs.map((m) => m.renglon));
  const encima = lineas.slice(0, primero).filter((l) => l.trim() !== '');
  const titulos = titulosDeMonto(encima);
  if (dosMonedas(encima, movs)) return [];
  return repartos(movs, titulos).map((nombres) => [
    ...encima.map((l) => enCeldas(l)),
    ...CABEZA,
    ...saldos.map(([t, m]) => fila({ Descripción: t!, Balance: m! })),
    ...movs.map((m) => {
      const s = secciones.findLast((x) => x.renglon < m.renglon);
      return filaDe(s ? { ...m, textos: [...m.textos, s.moneda] } : m, nombres);
    }),
  ]);
}

/**
 * Las tablas que puede ser un texto pegado, de la forma más segura a la menos. Gana la que trae
 * más movimientos y cuadra con los balances.
 */
export function tablasPegadas(texto: string, hoy: Fecha): string[][][] {
  const lineas = texto.split(/\r\n|\n|\r|\f/);
  const llenas = lineas.filter((l) => l.trim() !== '');
  return [
    ...[porCasillas(lineas), porCasillas(llenas)].filter((x) => x !== null),
    ...porRenglones(llenas, hoy),
    ...porPedazos(lineas, hoy),
  ];
}

/** Cuántos títulos de columna trae un renglón. */
function titulosDeFila(linea: string): number {
  if (/\d/.test(linea)) return 0;
  const n = normal(linea);
  if (!/\bfechas?\b/.test(n) || /minimo|limite|fecha de corte/.test(n)) return 0;
  const palabras = n.match(
    /\bfechas?\b|\b(?:descripcion|concepto|detalles?|referencia|debitos?|creditos?|cargos?|abonos?|monto|cantidad|importe|balance|saldo|moneda|estatus)\b|rd\$|us\$/g,
  );
  return new Set(palabras).size;
}

/**
 * ¿El texto trae casillas separadas con tabulación, punto y coma o coma? La coma no cuenta si solo
 * está dentro de los montos ("1,234.50").
 */
export function tieneCasillas(texto: string): boolean {
  if (detectarSeparador(texto) !== ',') return true;
  const lineas = texto.split(/\r\n|\n|\r/).filter((l) => /\d[.,]\d{2}\b/.test(l));
  const con = lineas.filter((l) =>
    l.replace(/(^|[^\d,])\d{1,3}(?:,\d{3})+\.\d{2}/g, '$1').includes(','),
  );
  return con.length > lineas.length / 2;
}

/** ¿Los renglones conservan sus columnas, separadas con tabulaciones o varios espacios? */
export function tieneColumnas(texto: string): boolean {
  const lineas = texto.split(/\r\n|\n|\r|\f/).filter((l) => leerFecha(l.trim()) !== null);
  return lineas.filter((l) => /\t|\S\s{2,}\S/.test(l)).length > lineas.length / 2;
}
