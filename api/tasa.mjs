// Las tasas del día en la moneda principal de cada quien.
// GET /api/tasa?base=DOP → {"fecha":"2026-12-24","fuente":"…","oficiales":["USD","EUR"],
//                           "tasas":{"USD":"60.9553","EUR":"…","MXN":"…"}}
//
// Para el peso dominicano, el dólar y el euro son los del Banco Central (los "oficiales"); las
// demás son la referencia del mercado. Las trae Frankfurter (código abierto), que publica las
// tasas de cada banco central. Pasa por aquí para que el teléfono de nadie hable con un tercero
// y para pedirlas pocas veces.
const ORIGEN = 'https://api.frankfurter.dev/v2/rates';
const OFICIALES = ['USD', 'EUR'];
/** Las del catálogo de Koontar (tabla `monedas`). */
export const MONEDAS = [
  ...['DOP', 'USD', 'EUR', 'MXN', 'COP', 'PEN', 'CLP'],
  ...['ARS', 'GTQ', 'HNL', 'CRC', 'PAB', 'CAD', 'GBP'],
];

/** De la respuesta de Frankfurter a texto decimal, o null si no parece una tasa. */
export function leerTasa(respuesta, moneda) {
  const x = Array.isArray(respuesta) ? respuesta[0] : null;
  if (!x || x.base !== moneda || x.quote !== 'DOP' || typeof x.rate !== 'number') return null;
  // Fuera de esto, algo cambió en la fuente: vale más dejar la tasa que había.
  if (!(x.rate > 20 && x.rate < 500) || !/^\d{4}-\d{2}-\d{2}$/.test(x.date)) return null;
  return { fecha: x.date, tasa: x.rate.toFixed(4) };
}

/** Cuántas unidades de `base` vale una de cada moneda, cruzando todas contra el dólar. */
export function cruzar(respuesta, base) {
  if (!Array.isArray(respuesta)) return null;
  const porDolar = { USD: 1 };
  let fecha = '';
  for (const x of respuesta) {
    if (x?.base !== 'USD' || !MONEDAS.includes(x.quote)) continue;
    if (typeof x.rate !== 'number' || !(x.rate > 0) || !Number.isFinite(x.rate)) continue;
    porDolar[x.quote] = x.rate;
    if (/^\d{4}-\d{2}-\d{2}$/.test(x.date) && x.date > fecha) fecha = x.date;
  }
  // El balboa vale un dólar por ley.
  porDolar.PAB ??= 1;
  if (!porDolar[base] || !fecha) return null;
  const tasas = {};
  for (const m of MONEDAS) {
    if (m === base || !porDolar[m]) continue;
    const t = porDolar[base] / porDolar[m];
    tasas[m] = t.toFixed(t >= 10 ? 4 : 8);
  }
  return { fecha, tasas };
}

async function traer(pedir, url, leer) {
  try {
    const r = await pedir(url, { signal: AbortSignal.timeout(8000) });
    return r.ok ? leer(await r.json()) : null;
  } catch {
    return null;
  }
}

export async function pedirTasas(pedir, base = 'DOP') {
  const [mercado, ...oficiales] = await Promise.all([
    traer(pedir, `${ORIGEN}?base=USD&quotes=${MONEDAS.filter((m) => m !== 'USD').join(',')}`, (j) =>
      cruzar(j, base),
    ),
    ...(base === 'DOP' ? OFICIALES : []).map(async (m) => [
      m,
      await traer(pedir, `${ORIGEN}?base=${m}&quotes=DOP&providers=BCRD`, (j) => leerTasa(j, m)),
    ]),
  ]);
  const buenas = oficiales.filter(([, t]) => t !== null);
  if (!mercado && buenas.length === 0) return null;
  const banco = Object.fromEntries(buenas.map(([m, t]) => [m, t.tasa]));
  return {
    fecha: buenas.map(([, t]) => t.fecha).sort()[0] ?? mercado.fecha,
    fuente: buenas.length ? 'Banco Central de la República Dominicana' : 'Referencia del mercado',
    oficiales: buenas.map(([m]) => m),
    // El balboa va a la par del dólar, también con la tasa oficial.
    tasas: { ...mercado?.tasas, ...banco, ...(banco.USD && mercado ? { PAB: banco.USD } : null) },
  };
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'metodo' });
  }
  const pedida = new URL(req.url ?? '/', 'http://koontar').searchParams.get('base') ?? 'DOP';
  if (!MONEDAS.includes(pedida)) return res.status(400).json({ error: 'moneda' });
  const r = await pedirTasas(fetch, pedida);
  if (!r) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ error: 'sin_tasa' });
  }
  // Cambia una vez al día: seis horas en la red de Vercel, y hasta un día mientras se renueva.
  res.setHeader('Cache-Control', 'public, s-maxage=21600, stale-while-revalidate=86400');
  return res.status(200).json(r);
}
