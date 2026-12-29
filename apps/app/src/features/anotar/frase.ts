// "500 de comida en la tarjeta Popular y 200 de motoconcho" → dos gastos. Entiende lo que la
// persona escribe o dicta: varios movimientos por frase, montos en números o en palabras, la
// fecha y la cuenta. Lógica pura.
import { aCentavos, deCentavos, fechas, type Fecha, type TextoMonto } from '@koontar/core';

import type { CuentaConSaldo } from '@/lib/tipos';

import { normal } from '../importar/lectura/valores';

export type FraseLeida = {
  tipo: 'gasto' | 'ingreso' | 'transferencia' | 'pago_deuda';
  monto: TextoMonto;
  moneda: 'DOP' | 'USD' | 'EUR' | null;
  descripcion: string;
  fecha: Fecha;
  cuentaId: string | null;
  otraCuentaId: string | null;
};

// ------------------------------------------------------------------ números en palabras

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
  trescientos: 300,
  cuatrocientos: 400,
  quinientos: 500,
  seiscientos: 600,
  setecientos: 700,
  ochocientos: 800,
  novecientos: 900,
};

type Monto = { desde: number; hasta: number; centavos: bigint; moneda: FraseLeida['moneda'] };
type Palabra = { t: string; i: number; f: number };

const palabrasDe = (s: string): Palabra[] =>
  [...s.matchAll(/[^\s,;]+(?:[.,]\d+)*/g)].map((g) => ({
    t: g[0].replace(/[.:!?]+$/, ''),
    i: g.index,
    f: g.index + g[0].length,
  }));

const RE_NUM = /^(?:rd\$|us\$|\$|€)?(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)(k|mil)?$/;

function monedaPalabra(t: string | undefined): FraseLeida['moneda'] {
  if (!t) return null;
  if (/^(?:dolar(?:es)?|usd|us\$?)$/.test(t)) return 'USD';
  if (/^(?:pesos?|dop|rd\$?|tolas?)$/.test(t)) return 'DOP';
  if (/^(?:euros?|eur)$/.test(t)) return 'EUR';
  return null;
}

/** Todos los montos de la frase, con su lugar. `s` ya viene en minúsculas y sin acentos. */
function buscarMontos(s: string): Monto[] {
  const p = palabrasDe(s);
  const salida: Monto[] = [];
  for (let k = 0; k < p.length; k++) {
    const g = RE_NUM.exec(p[k]!.t);
    let centavos: bigint | null = null;
    let fin = k;
    let propia: FraseLeida['moneda'] = null;
    if (g) {
      // "el 15", "15/12", "a las 3", "2 cervezas": números que no son dinero.
      const antes = p[k - 1]?.t;
      if (antes && /^(?:el|dia|las|numero|no|ref|kilometro)$/.test(antes) && !g[2]) continue;
      centavos = aCentavos(g[1]!.replace(/,/g, ''));
      if (/^us\$/.test(p[k]!.t)) propia = 'USD';
      else if (/^rd\$/.test(p[k]!.t)) propia = 'DOP';
      else if (/^€/.test(p[k]!.t)) propia = 'EUR';
      if (g[2]) centavos *= 1000n;
      else if (p[k + 1]?.t === 'mil') {
        centavos *= 1000n;
        fin++;
        const resto = RE_NUM.exec(p[fin + 1]?.t ?? '');
        if (resto && !resto[2] && Number(resto[1]) < 1000 && !/[.,]/.test(resto[1]!)) {
          centavos += aCentavos(resto[1]!);
          fin++;
        }
      }
    } else if (p[k]!.t in UNIDADES || p[k]!.t === 'mil') {
      let total = 0;
      let grupo = 0;
      let j = k;
      let mayor = 0;
      for (; j < p.length; j++) {
        const t = p[j]!.t;
        if (t in UNIDADES) {
          grupo += UNIDADES[t]!;
          mayor = Math.max(mayor, UNIDADES[t]!);
        } else if (t === 'mil') {
          total += (grupo || 1) * 1000;
          grupo = 0;
          mayor = 1000;
        } else if (
          t === 'y' &&
          p[j + 1] &&
          p[j + 1]!.t in UNIDADES &&
          grupo % 100 >= 30 &&
          UNIDADES[p[j + 1]!.t]! < 10
        ) {
          continue;
        } else break;
      }
      const siguiente = p[j]?.t;
      // "un cafe" o "dos cervezas" no son dinero; "quinientos de comida" sí.
      if (mayor < 100 && !monedaPalabra(siguiente)) continue;
      centavos = BigInt(total + grupo) * 100n;
      fin = j - 1;
    }
    if (centavos === null || centavos <= 0n) continue;
    const m = monedaPalabra(p[fin + 1]?.t);
    if (m) fin++;
    const pegada = monedaPalabra(p[k - 1]?.t);
    salida.push({
      desde: pegada ? p[k - 1]!.i : p[k]!.i,
      hasta: p[fin]!.f,
      centavos,
      moneda: m ?? propia ?? pegada,
    });
    k = fin;
  }
  // "2 cafés 300": con un monto claro, los números chicos sueltos son cantidades.
  const claro = salida.some((x) => x.centavos >= 5000n || x.moneda);
  return claro ? salida.filter((x) => x.centavos >= 2000n || x.moneda) : salida;
}

// ------------------------------------------------------------------ partes de la frase

/** Corta la frase en un pedazo por monto: en la última "y", coma o punto entre dos montos. */
function partir(s: string, montos: readonly Monto[]): { desde: number; hasta: number }[] {
  const cortes = [0];
  for (let i = 1; i < montos.length; i++) {
    const a = montos[i - 1]!.hasta;
    const b = montos[i]!.desde;
    const medio = s.slice(a, b);
    const uniones = [...medio.matchAll(/\s(?:y|e|mas|luego|despues|tambien)\s|[,;.\n]+\s*/g)];
    const u = uniones.at(-1);
    cortes.push(u ? a + u.index + u[0].length : b);
  }
  cortes.push(s.length);
  return montos.map((_, i) => ({ desde: cortes[i]!, hasta: cortes[i + 1]! }));
}

const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];

function buscarFecha(s: string, hoy: Fecha): { fecha: Fecha; texto: RegExp } | null {
  if (/\banteayer\b|\bantier\b/.test(s))
    return { fecha: fechas.sumarDias(hoy, -2), texto: /\b(?:anteayer|antier)\b/ };
  if (/\bayer\b/.test(s)) return { fecha: fechas.sumarDias(hoy, -1), texto: /\bayer\b/ };
  if (/\bhoy\b/.test(s)) return { fecha: hoy, texto: /\bhoy\b/ };
  const d = new RegExp(`\\b(?:el |este )?(${DIAS.join('|')})(?: pasado)?\\b`).exec(s);
  if (d) {
    const { anio, mes, dia } = fechas.partes(hoy);
    const de = new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay();
    const atras = (de - DIAS.indexOf(d[1]!) + 7) % 7 || 7;
    return { fecha: fechas.sumarDias(hoy, -atras), texto: new RegExp(d[0]) };
  }
  const n = /\bel (?:dia )?(\d{1,2})(?:\/(\d{1,2}))?\b(?! ?(?:mil|pesos|dolares))/.exec(s);
  if (n) {
    const { anio, mes } = fechas.partes(hoy);
    const m = n[2] ? Number(n[2]) : mes;
    const dia = Number(n[1]);
    if (dia >= 1 && dia <= 31 && m >= 1 && m <= 12) {
      let f = fechas.crear(anio, m, Math.min(dia, fechas.diasDelMes(anio, m)));
      if (f > hoy) f = n[2] ? fechas.sumarMeses(f, -12) : fechas.sumarMeses(f, -1);
      return { fecha: f, texto: new RegExp(n[0].replace('/', '\\/')) };
    }
  }
  return null;
}

const RE_INGRESO =
  /\b(?:(?:me |nos )?devolvieron|reembolso|me (?:pagaron|depositaron|dieron|entraron|enviaron|mandaron|transfirieron|cayeron|cayo|llego|llegaron)|cobre|recibi|gane|ingreso|ingresaron|sueldo|quincena|nomina|remesa|vendi|propina recibida)\b/;
const RE_PAGO_DEUDA = /\b(?:pague|pago|abone|abono)\b.*\b(?:tarjeta|prestamo|deuda)\b/;
const RE_TRANSFERIR =
  /\b(?:pase|transferi|movi|mande|guarde|ahorre|aparte|saque|retire|deposite)\b/;

const GENERICAS = new Set([
  'cuenta',
  'tarjeta',
  'banco',
  'de',
  'la',
  'el',
  'mi',
  'credito',
  'debito',
  'us',
  'rd',
  'en',
]);
const POR_TIPO: [CuentaConSaldo['tipo'], RegExp][] = [
  ['efectivo', /\befectivo\b|\bcash\b|\bcartera\b|\bbilletera\b/],
  ['tarjeta', /\btarjeta\b|\bcredito\b/],
  ['ahorro', /\bahorros?\b/],
  ['prestamo', /\bprestamo\b/],
  ['banco', /\bnomina\b|\bbanco\b|\bcuenta\b|\bdebito\b/],
];

/** La cuenta que nombra un pedazo de texto, si solo puede ser una. */
export function cuentaNombrada(
  s: string,
  cuentas: readonly CuentaConSaldo[],
): CuentaConSaldo | null {
  const vivas = cuentas.filter((c) => !c.archivada_en);
  const puntos = vivas.map((c) => {
    const nombre = normal(c.nombre);
    const propias = nombre.split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !GENERICAS.has(w));
    const dichas = propias.filter((w) => new RegExp(`\\b${w}\\b`).test(s)).length;
    const tipo = POR_TIPO.some(([tp, re]) => tp === c.tipo && re.test(s)) ? 1 : 0;
    return dichas > 0 ? dichas * 2 + tipo : tipo;
  });
  const mejor = Math.max(0, ...puntos);
  if (mejor === 0) return null;
  const cuales = vivas.filter((_, i) => puntos[i] === mejor);
  if (cuales.length === 1) return cuales[0]!;
  return cuales.find((c) => c.principal) ?? null;
}

const RELLENO =
  /^(?:(?:hoy|ayer|gaste|pague|compre|me gaste|anota|registra|agrega|puse|eche|di|son|fueron|fue|un|una|unos|unas|de|del|en|por|para|la|el|los|las|a|al|con|y|e|que|me|se)\s+)+/;
const COLA = /(?:\s+(?:de|del|en|por|para|la|el|los|las|a|al|con|y|e|mi|desde))+$/;

const mayuscula = (t: string) => t.replace(/^./, (c) => c.toUpperCase());

export function leerFrase(
  texto: string,
  cuentas: readonly CuentaConSaldo[],
  hoy: Fecha,
): FraseLeida[] {
  // Mismo largo que el original para poder recortar con sus acentos y mayúsculas.
  const original = texto.replace(/\s+/g, ' ').trim();
  const s = [...original].map((c) => c.normalize('NFD')[0]!.toLowerCase()).join('');
  const o = [...original].join('');
  if (s.length !== o.length) return [];
  const montos = buscarMontos(s);
  if (montos.length === 0) return [];
  const partes = partir(s, montos);
  const global = buscarFecha(s.slice(0, montos[0]!.desde), hoy);
  return montos.map((m, i): FraseLeida => {
    const { desde, hasta } = partes[i]!;
    const pedazo = s.slice(desde, hasta);
    const cuando =
      buscarFecha(`${s.slice(desde, m.desde)} ${s.slice(m.hasta, hasta)}`, hoy) ?? global;
    const pago = RE_PAGO_DEUDA.test(pedazo);
    const pase = !pago && RE_TRANSFERIR.test(pedazo);
    const entra = !pago && RE_INGRESO.test(pedazo);

    let tipo: FraseLeida['tipo'] = entra ? 'ingreso' : 'gasto';
    let cuenta: CuentaConSaldo | null = null;
    let otra: CuentaConSaldo | null = null;
    const de = /\b(?:de|del|desde)\s+(?:la |el |mi )?(.+?)(?=\s+(?:a|al|para|hacia)\s|$)/.exec(
      s.slice(m.hasta, hasta),
    );
    const a =
      /\b(?:a|al|para|hacia|en)\s+(?:la |el |mi )?(.+?)(?=\s+(?:de|del|desde|con)\s|$)/.exec(
        s.slice(m.hasta, hasta),
      );
    if (pago) {
      const deudas = cuentas.filter((c) => ['tarjeta', 'prestamo', 'otra_deuda'].includes(c.tipo));
      otra = cuentaNombrada(pedazo, deudas);
      cuenta = de
        ? cuentaNombrada(
            de[1]!,
            cuentas.filter((c) => !deudas.includes(c)),
          )
        : null;
      if (otra) tipo = 'pago_deuda';
    } else if (pase) {
      const origen = de && cuentaNombrada(de[1]!, cuentas);
      const destino = a && cuentaNombrada(a[1]!, cuentas);
      const cajero = /\b(?:saque|retire)\b/.test(pedazo);
      const efectivo = cuentas.find((c) => c.tipo === 'efectivo' && !c.archivada_en);
      otra = destino ?? (cajero ? (efectivo ?? null) : null);
      cuenta = origen ?? (/\bdeposite\b/.test(pedazo) && !origen ? (efectivo ?? null) : null);
      if (otra && otra.id !== cuenta?.id) tipo = 'transferencia';
      else {
        otra = null;
        // "Le mandé 500 a María" es un gasto; "saqué 1000" sin efectivo, también.
        tipo = 'gasto';
      }
    } else {
      const con =
        /\b(?:con|en|a|del|de|por)\s+(?:la |el |mi )?((?:tarjeta|cuenta|efectivo|cash|banco|nomina|ahorros?|credito|debito)\b.*)$/.exec(
          pedazo,
        );
      cuenta = con ? cuentaNombrada(con[1]!, cuentas) : null;
      if (!cuenta) {
        // "…con la Popular": el nombre propio de la cuenta, sin decir tarjeta.
        const g = /\bcon\s+(?:la |el |mi )?(.+)$/.exec(pedazo);
        cuenta = g ? cuentaNombrada(g[1]!, cuentas) : null;
      }
    }

    // La descripción: lo que queda sin el monto, la fecha ni la cuenta.
    let d = `${o.slice(desde, m.desde)} ${o.slice(m.hasta, hasta)}`;
    const quitar = (re: RegExp) => {
      const n = [...d].map((c) => c.normalize('NFD')[0]!.toLowerCase()).join('');
      const g = re.exec(n);
      if (g) d = `${d.slice(0, g.index)} ${d.slice(g.index + g[0].length)}`;
    };
    if (cuando) quitar(cuando.texto);
    if (cuenta) {
      quitar(
        /\s(?:con|en|por|de|del)\s+(?:la |el |mi )?(?:tarjeta|cuenta|efectivo|cash|banco|nomina|ahorros?|credito|debito)\b.*$/,
      );
      const nombre = normal(cuenta.nombre)
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length > 1 && !GENERICAS.has(w));
      for (const w of nombre) quitar(new RegExp(`\\s(?:con|en)\\s+(?:la |el |mi )?${w}\\b`));
    }
    d = d.replace(/[,;.\s]+/g, ' ').trim();
    const nd = () => [...d].map((c) => c.normalize('NFD')[0]!.toLowerCase()).join('');
    const ini = RELLENO.exec(`${nd()} `);
    if (ini) d = d.slice(ini[0].length).trim();
    const fin = COLA.exec(` ${nd()}`);
    if (fin) d = d.slice(0, Math.max(0, fin.index - 1)).trim();
    if (entra) {
      d = d.replace(
        /^(?:me )?(?:pagaron|depositaron|dieron|entraron|enviaron|mandaron|transfirieron|cayeron|cobr[eé]|recib[ií]|gan[eé]|vend[ií])\s*(?:de |por |del |la |el )*/i,
        '',
      );
      d = d.replace(/^(?:me |nos )?devolvieron\b/i, 'Devolución');
    }
    if (tipo === 'pago_deuda') d = otra ? `Pago de ${otra.nombre}` : d;
    if (tipo === 'transferencia') d = otra ? `A ${otra.nombre}` : d;
    return {
      tipo,
      monto: deCentavos(m.centavos),
      moneda: m.moneda,
      descripcion: mayuscula(d).slice(0, 80),
      fecha: cuando?.fecha ?? hoy,
      cuentaId: cuenta?.id ?? null,
      otraCuentaId: otra?.id ?? null,
    };
  });
}
