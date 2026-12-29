// La tasa de referencia del Banco Central de la República Dominicana para el dólar y el euro.
// GET /api/tasa → {"fecha":"2026-12-24","fuente":"…","tasas":{"USD":"60.9553","EUR":"…"}}
//
// La trae Frankfurter (código abierto), que publica las tasas oficiales de cada banco central.
// Pasa por aquí para que el teléfono de nadie hable con un tercero y para pedirla pocas veces.
const ORIGEN = 'https://api.frankfurter.dev/v2/rates';
const MONEDAS = ['USD', 'EUR'];

/** De la respuesta de Frankfurter a texto decimal, o null si no parece una tasa. */
export function leerTasa(respuesta, moneda) {
  const x = Array.isArray(respuesta) ? respuesta[0] : null;
  if (!x || x.base !== moneda || x.quote !== 'DOP' || typeof x.rate !== 'number') return null;
  // Fuera de esto, algo cambió en la fuente: vale más dejar la tasa que había.
  if (!(x.rate > 20 && x.rate < 500) || !/^\d{4}-\d{2}-\d{2}$/.test(x.date)) return null;
  return { fecha: x.date, tasa: x.rate.toFixed(4) };
}

export async function pedirTasas(pedir) {
  const lista = await Promise.all(
    MONEDAS.map(async (m) => {
      try {
        const r = await pedir(`${ORIGEN}?base=${m}&quotes=DOP&providers=BCRD`, {
          signal: AbortSignal.timeout(8000),
        });
        return r.ok ? [m, leerTasa(await r.json(), m)] : [m, null];
      } catch {
        return [m, null];
      }
    }),
  );
  const buenas = lista.filter(([, t]) => t !== null);
  if (buenas.length === 0) return null;
  return {
    fecha: buenas.map(([, t]) => t.fecha).sort()[0],
    fuente: 'Banco Central de la República Dominicana',
    tasas: Object.fromEntries(buenas.map(([m, t]) => [m, t.tasa])),
  };
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'metodo' });
  }
  const r = await pedirTasas(fetch);
  if (!r) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ error: 'sin_tasa' });
  }
  // Cambia una vez al día: seis horas en la red de Vercel, y hasta un día mientras se renueva.
  res.setHeader('Cache-Control', 'public, s-maxage=21600, stale-while-revalidate=86400');
  return res.status(200).json(r);
}
