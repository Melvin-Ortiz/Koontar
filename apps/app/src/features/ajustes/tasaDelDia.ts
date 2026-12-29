/** De lo que responde /api/tasa, solo lo que tiene forma de tasa. Lógica pura. */
export function leerRespuestaTasa(r: unknown): Record<string, string> {
  const tasas = (r as { tasas?: unknown } | null)?.tasas;
  if (typeof tasas !== 'object' || tasas === null) return {};
  return Object.fromEntries(
    Object.entries(tasas).filter(
      ([m, t]) =>
        /^[A-Z]{3}$/.test(m) && typeof t === 'string' && /^\d{1,4}(?:\.\d{1,8})?$/.test(t),
    ),
  ) as Record<string, string>;
}
