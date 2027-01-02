// Los montos de una frase: "RD$1,500.50", "1.500,50", "3 mil 500", "un millón doscientos mil",
// "20 dólares", "300 pesos mexicanos". Todo se cuenta en centavos enteros. Lógica pura.

const UNIDADES: Record<string, number> = {
  un: 1,
  uno: 1,
  una: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
  once: 11,
  doce: 12,
  trece: 13,
  catorce: 14,
  quince: 15,
  dieciseis: 16,
  diecisiete: 17,
  dieciocho: 18,
  diecinueve: 19,
  veinte: 20,
  veintiun: 21,
  veintiuno: 21,
  veintiuna: 21,
  veintidos: 22,
  veintitres: 23,
  veinticuatro: 24,
  veinticinco: 25,
  veintiseis: 26,
  veintisiete: 27,
  veintiocho: 28,
  veintinueve: 29,
  treinta: 30,
  cuarenta: 40,
  cincuenta: 50,
  sesenta: 60,
  setenta: 70,
  ochenta: 80,
  noventa: 90,
  cien: 100,
  ciento: 100,
  doscientos: 200,
  doscientas: 200,
  trescientos: 300,
  trescientas: 300,
  cuatrocientos: 400,
  cuatrocientas: 400,
  quinientos: 500,
  quinientas: 500,
  seiscientos: 600,
  seiscientas: 600,
  setecientos: 700,
  setecientas: 700,
  ochocientos: 800,
  ochocientas: 800,
  novecientos: 900,
  novecientas: 900,
};

export type MontoLeido = {
  desde: number;
  hasta: number;
  centavos: bigint;
  /** Código de la moneda que se dijo; null si no se dijo ninguna. */
  moneda: string | null;
};
type Palabra = { t: string; i: number; f: number };

const palabrasDe = (s: string): Palabra[] =>
  [...s.matchAll(/[^\s,;]+(?:[.,]\d+)*/g)].map((g) => ({
    t: g[0].replace(/^[("“¿¡]+/, '').replace(/[.:!?)"”]+$/, ''),
    i: g.index,
    f: g.index + g[0].length,
  }));

const RE_NUM =
  /^(rd\$|us\$|\$|€|£)?(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(k|mil|\$|€)?$/;

/**
 * El número de una palabra, en centavos. Con dos separadores, el último es el de los centavos;
 * con uno solo seguido de tres cifras, es de miles: ningún monto tiene tres decimales.
 */
function aNumero(t: string): { centavos: bigint; moneda: string | null } | null {
  const g = RE_NUM.exec(t);
  if (!g) return null;
  const n = /^\d{1,3}(?:\.\d{3})+(?:,|$)/.test(g[2]!)
    ? g[2]!.replace(/\./g, '').replace(',', '.')
    : /^\d+,\d{1,2}$/.test(g[2]!)
      ? g[2]!.replace(',', '.')
      : g[2]!.replace(/,/g, '');
  const [entero = '0', dec = ''] = n.split('.');
  // Un teléfono o una cédula no es dinero.
  if (entero.length > 9) return null;
  const c = BigInt(entero) * 100n + BigInt(dec.padEnd(2, '0'));
  const s = g[1] ?? (g[3] === '€' ? '€' : null);
  return {
    centavos: g[3] === 'k' || g[3] === 'mil' ? c * 1000n : c,
    moneda:
      s === 'us$' ? 'USD' : s === 'rd$' ? 'DOP' : s === '€' ? 'EUR' : s === '£' ? 'GBP' : null,
  };
}

const APELLIDO: Record<string, [RegExp, string][]> = {
  pesos: [
    [/^dominicanos?$/, 'DOP'],
    [/^mexicanos?$/, 'MXN'],
    [/^colombianos?$/, 'COP'],
    [/^argentinos?$/, 'ARS'],
    [/^chilenos?$/, 'CLP'],
    // Koontar no las maneja: con su código propio nunca pasan por pesos dominicanos.
    [/^cubanos?$/, 'CUP'],
    [/^uruguayos?$/, 'UYU'],
    [/^filipinos?$/, 'PHP'],
  ],
  dolares: [
    [/^canadienses?$/, 'CAD'],
    [/^australianos?$/, 'AUD'],
    [/^(?:americanos?|estadounidenses?|gringos?)$/, 'USD'],
  ],
  libras: [[/^esterlinas?$/, 'GBP']],
};
const DIRECTAS: [RegExp, string][] = [
  [/^(?:euros?)$/, 'EUR'],
  [/^(?:quetzal(?:es)?)$/, 'GTQ'],
  [/^(?:lempiras?)$/, 'HNL'],
  [/^(?:balboas?)$/, 'PAB'],
  [/^(?:soles)$/, 'PEN'],
  [/^(?:colones)$/, 'CRC'],
  [/^(?:reales)$/, 'BRL'],
  [/^(?:gourdes?|gurdas?)$/, 'HTG'],
];
const RE_CODIGO = /^(?:usd|dop|eur|mxn|cop|ars|clp|cad|gbp|crc|gtq|hnl|pab|pen)$/;

/** La moneda que se dice desde la palabra k, y cuántas palabras ocupa. */
function monedaEn(p: readonly Palabra[], k: number): { moneda: string; largo: number } | null {
  const t = p[k]?.t;
  if (!t) return null;
  if (RE_CODIGO.test(t)) return { moneda: t.toUpperCase(), largo: 1 };
  const base = /^(?:pesos?|pesitos?|tolas?)$/.test(t)
    ? 'pesos'
    : /^dolar(?:es|itos)?$/.test(t)
      ? 'dolares'
      : /^libras?$/.test(t)
        ? 'libras'
        : null;
  if (base) {
    for (const [re, moneda] of APELLIDO[base]!)
      if (re.test(p[k + 1]?.t ?? '')) return { moneda, largo: 2 };
    if (base === 'libras') return null; // de arroz
    return { moneda: base === 'pesos' ? 'DOP' : 'USD', largo: 1 };
  }
  if (/^(?:us\$?)$/.test(t)) return { moneda: 'USD', largo: 1 };
  if (/^(?:rd\$?)$/.test(t)) return { moneda: 'DOP', largo: 1 };
  const d = DIRECTAS.find(([re]) => re.test(t));
  return d ? { moneda: d[1], largo: 1 } : null;
}

const RE_ANTES_DE_OTRA_COSA =
  /^(?:el|dia|las|numero|num|ref|referencia|kilometro|km|modelo|version|serie|iphone|galaxy|windows|placa|turno|codigo)$/;
/** Estos se numeran, pero también cuestan: "casa 12" es la dirección; "la casa 12,000", el pago. */
const RE_ANTES_SI_ES_POCO =
  /^(?:cuota|talla|size|pagina|piso|apto|apartamento|casa|calle|mesa|ruta)$/;
const RE_DOCUMENTO = /^(?:factura|recibo|cheque|ticket|orden|cuenta|contrato|pedido)$/;
/** Lo que se cuenta y no es dinero: "10 galones", "2 libras", "3 días". */
const RE_MEDIDA =
  /^(?:galones|litros|libras|lbs?|kilos|kgs?|gramos|onzas|unidades|docenas|cajas|sacos|fundas|paquetes|pares|personas|veces|dias|semanas|quincenas|meses|anos|horas|minutos|metros|pies|km|kilometros|gigas|gb|am|pm|%)$/;
const MESES =
  /^(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)$/;

/** Lee un número que puede ocupar varias palabras: cifras, letras, mil y millones. */
function numeroEn(
  p: readonly Palabra[],
  k: number,
): { centavos: bigint; fin: number; moneda: string | null; claro: boolean } | null {
  let total = 0n;
  let grupo: bigint | null = null;
  let letras = false; // el grupo viene en palabras
  let escala = 0n;
  let moneda: string | null = null;
  let claro = false;
  let j = k;
  for (; j < p.length; j++) {
    const t = p[j]!.t;
    const n = aNumero(t);
    if (n) {
      // "3 mil 500" es uno; "500 300" son dos.
      if (grupo !== null) break;
      if (escala > 0n && (n.moneda || n.centavos >= escala || n.centavos % 100n !== 0n)) break;
      moneda ??= n.moneda;
      grupo = n.centavos;
      letras = false;
      claro = true;
      if (/(?:k|mil)$/.test(t)) {
        total += grupo;
        grupo = null;
        escala = 100_000n;
      }
    } else if (t in UNIDADES) {
      const u: number = UNIDADES[t]!;
      const g: number = grupo === null ? 0 : Number(grupo / 100n);
      if (grupo !== null && !letras) break;
      // Cada palabra cabe en el hueco que dejó la anterior: "ciento veinte" sí, "veinte cien" no.
      const cabe: boolean =
        g === 0 ||
        (u >= 10 ? g % 100 === 0 && u < 100 : g % 10 === 0 && (g % 100 === 0 || g % 100 >= 20));
      if (!cabe) break;
      grupo = BigInt(g + u) * 100n;
      letras = true;
      if (u >= 100) claro = true;
    } else if (t === 'mil' || /^millon(?:es)?$/.test(t)) {
      const x = t === 'mil' ? 1000n : 1_000_000n;
      if (grupo === null && (total > 0n ? x <= escala / 100n : t === 'millones')) break;
      if (escala > 0n && x > escala / 100n) {
        // "dos mil millones", "un millón" ya cerrado no vuelve a crecer.
        total = (total + (grupo ?? 0n)) * x;
      } else total += (grupo ?? 100n) * x;
      grupo = null;
      escala = x * 100n;
      claro = true;
    } else if (t === 'medio' && p[j + 1]?.t === 'millon' && j === k) {
      total = 50_000_000n;
      escala = 100_000_000n;
      claro = true;
      j++;
    } else if (t === 'y' && /^medi[oa]$/.test(p[j + 1]?.t ?? '') && escala > 0n && !grupo) {
      total += escala / 2n;
      escala = 0n;
      j += 2;
      break;
    } else if (
      t === 'y' &&
      grupo !== null &&
      letras &&
      Number(grupo / 100n) % 100 >= 20 &&
      Number(grupo / 100n) % 10 === 0 &&
      (UNIDADES[p[j + 1]?.t ?? ''] ?? 99) < 10
    ) {
      continue;
    } else break;
  }
  if (j === k) return null;
  return { centavos: total + (grupo ?? 0n), fin: j - 1, moneda, claro };
}

/** Todos los montos de la frase, con su lugar. `s` ya viene en minúsculas y sin acentos. */
export function buscarMontos(s: string): MontoLeido[] {
  const p = palabrasDe(s);
  const salida: (MontoLeido & { anio: boolean })[] = [];
  for (let k = 0; k < p.length; k++) {
    const n = numeroEn(p, k);
    if (!n) continue;
    let fin = n.fin;
    const cifras = aNumero(p[k]!.t) !== null;
    const antes = p[k - 1]?.t ?? '';
    // "un millón de pesos"
    const salto =
      p[fin + 1]?.t === 'de' && /^millon(?:es)?$/.test(p[fin]!.t) && monedaEn(p, fin + 2) ? 1 : 0;
    const m = monedaEn(p, fin + 1 + salto);
    const siguiente = p[fin + 1]?.t ?? '';
    const suelta = !m && !n.moneda;
    // "el 15", "15/12", "a las 3", "10 galones", "cuota 24 de 36": números que no son dinero.
    const deOtraCosa =
      suelta &&
      (((RE_ANTES_DE_OTRA_COSA.test(antes) ||
        (RE_ANTES_SI_ES_POCO.test(antes) && n.centavos <= 10_000n) ||
        // "factura no. 4521" es un número; "500, no, 600" es una corrección.
        (antes === 'no' && (s[p[k - 1]!.f - 1] === '.' || RE_DOCUMENTO.test(p[k - 2]?.t ?? ''))) ||
        // "teléfono 809 555 1234" se marca; "el teléfono 1,500" se paga.
        (/^tel(?:efono)?$/.test(antes) && /^\d/.test(siguiente))) &&
        fin === k &&
        n.centavos < 1_000_000n) ||
        RE_MEDIDA.test(siguiente) ||
        (siguiente === 'por' && p[fin + 2]?.t === 'ciento') ||
        (antes === 'de' && p[k - 3]?.t === 'cuota') ||
        (MESES.test(p[fin + 2]?.t ?? '') && siguiente === 'de' && n.centavos <= 3100n));
    // "un café" o "dos cervezas" no son dinero; "quinientos de comida" sí.
    if (deOtraCosa || (!n.claro && !m) || n.centavos <= 0n) {
      k = Math.max(k, n.claro ? fin : k);
      continue;
    }
    let centavos = n.centavos;
    if (m) fin += m.largo + salto;
    // "2 mil y pico": el pico no se sabe, y no es en qué se gastó.
    if (p[fin + 1]?.t === 'y' && p[fin + 2]?.t === 'pico') fin += 2;
    // "500 pesos con 50 centavos"
    const c = /^(?:con|y)$/.test(p[fin + 1]?.t ?? '') ? numeroEn(p, fin + 2) : null;
    if (c && /^centavos?$/.test(p[c.fin + 1]?.t ?? '') && c.centavos < 10_000n) {
      centavos += c.centavos / 100n;
      fin = c.fin + 1;
    }
    const pegada = k > 0 ? monedaEn(p, k - 1) : null;
    const conSigno = pegada && /^(?:rd\$?|us\$?|usd|dop|eur)$/.test(antes) ? pegada : null;
    salida.push({
      desde: conSigno ? p[k - 1]!.i : p[k]!.i,
      hasta: p[fin]!.f,
      centavos,
      moneda: m?.moneda ?? n.moneda ?? conSigno?.moneda ?? null,
      anio:
        suelta &&
        !conSigno &&
        cifras &&
        /^20[2-3]\d$/.test(p[k]!.t) &&
        (MESES.test(antes) || /^(?:de|del|ano|matricula)$/.test(antes)),
    });
    k = fin;
  }
  const montos = salida.filter((x) => !x.anio || salida.every((y) => y.anio));
  // "2 cafés 300": con un monto claro, los números chicos sueltos son cantidades.
  const claro = montos.some((x) => x.centavos >= 5000n || x.moneda);
  return (claro ? montos.filter((x) => x.centavos >= 2000n || x.moneda) : montos).map(
    ({ desde, hasta, centavos, moneda }) => ({ desde, hasta, centavos, moneda }),
  );
}

/** Una cantidad de cosas: "3", "tres", "una docena". Null si no se entiende. */
export function leerCantidad(t: string): number | null {
  if (/^\d{1,3}$/.test(t)) return Number(t);
  if (t === 'docena') return 12;
  return UNIDADES[t] ?? null;
}
