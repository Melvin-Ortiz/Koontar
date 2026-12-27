export type EntornoPublico = { supabaseUrl: string; supabaseKey: string };

/** Valida el entorno público. Pura, para probarla; `leerEntorno` usa process.env literal para que Expo lo incruste. */
export function validarEntorno(raw: { supabaseUrl?: string; supabaseKey?: string }):
  | { ok: true; entorno: EntornoPublico }
  | { ok: false; faltan: string[] } {
  const faltan: string[] = [];
  const supabaseUrl = raw.supabaseUrl?.trim() ?? '';
  const supabaseKey = raw.supabaseKey?.trim() ?? '';
  if (!supabaseUrl) faltan.push('EXPO_PUBLIC_SUPABASE_URL');
  if (!supabaseKey) faltan.push('EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
  if (faltan.length) return { ok: false, faltan };
  return { ok: true, entorno: { supabaseUrl, supabaseKey } };
}

export function leerEntorno() {
  return validarEntorno({
    supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
    supabaseKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
}

