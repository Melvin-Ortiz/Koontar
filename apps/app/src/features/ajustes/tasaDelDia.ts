/** De qué monedas la tasa es la oficial del Banco Central. */
export function leerOficiales(r: unknown): string[] {
  const o = (r as { oficiales?: unknown } | null)?.oficiales;
  return Array.isArray(o) ? o.filter((m): m is string => typeof m === 'string') : [];
}

/** De lo que responde /api/tasa, solo lo que tiene forma de tasa. Lógica pura. */
export function leerRespuestaTasa(r: unknown): Record<string, string> {
  const tasas = (r as { tasas?: unknown } | null)?.tasas;
  if (typeof tasas !== 'object' || tasas === null) return {};
  return Object.fromEntries(
    Object.entries(tasas).filter(
      ([m, t]) =>
        /^[A-Z]{3}$/.test(m) && typeof t === 'string' && /^\d{1,6}(?:\.\d{1,8})?$/.test(t),
    ),
  ) as Record<string, string>;
}
