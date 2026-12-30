// La tasa del día: la app la pide a su propio servidor (api/tasa.mjs) y la guarda para las
// monedas que la persona usa, si no apagó la automática. Las demás sirven para convertir.
import { fechas } from '@koontar/core';
import { useCallback } from 'react';
import { Platform } from 'react-native';

import { almacen } from '@/lib/almacen';
import { releerTodo } from '@/lib/consultas';
import { useCuentas, useTasas, useViajes } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { rpc, supabase } from '@/lib/supabase';

import { leerOficiales, leerRespuestaTasa } from './tasaDelDia';
import { useQuery } from '@/lib/lectura';

const SITIO = 'https://koontar.vercel.app';
const ULTIMAS = 'koontar.tasas.v1';

type Publicadas = { tasas: Record<string, string>; oficiales: string[] };

export async function ponerAutomatica(espacioId: string, si: boolean) {
  const { error } = await supabase
    .from('espacios')
    .update({ tasa_automatica: si })
    .eq('id', espacioId);
  if (error) throw error;
}

/** Las tasas publicadas hoy: cuánta moneda principal vale una unidad de cada moneda. */
async function pedirTasas(base: string): Promise<Publicadas> {
  const r = await fetch(`${Platform.OS === 'web' ? '' : SITIO}/api/tasa?base=${base}`, {
    headers: { accept: 'application/json' },
  });
  if (!r.ok) throw new Error('tasa_no_disponible');
  const cuerpo: unknown = await r.json();
  const publicadas = { tasas: leerRespuestaTasa(cuerpo), oficiales: leerOficiales(cuerpo) };
  try {
    almacen.setItem(ULTIMAS, JSON.stringify({ base, ...publicadas }));
  } catch {
    // sin almacenamiento: sin red no habrá tasa para monedas nuevas
  }
  return publicadas;
}

/** Las últimas que se vieron en este dispositivo, para convertir sin conexión. */
function ultimasVistas(base: string): Record<string, string> {
  try {
    const x = JSON.parse(almacen.getItem(ULTIMAS) ?? '{}') as { base?: string; tasas?: unknown };
    return x.base === base ? leerRespuestaTasa(x) : {};
  } catch {
    return {};
  }
}

/** true si alguna cambió. */
export async function actualizarTasas(
  espacioId: string,
  base: string,
  monedas: readonly string[],
): Promise<boolean> {
  const { tasas, oficiales } = await pedirTasas(base);
  let cambio = false;
  for (const m of monedas) {
    const tasa = tasas[m];
    if (!tasa || m === base) continue;
    // El dólar y el euro en pesos se cuentan con la tasa oficial o con la que había.
    if (base === 'DOP' && (m === 'USD' || m === 'EUR') && !oficiales.includes(m)) continue;
    cambio =
      (await rpc<boolean>('poner_tasa_del_dia', {
        p_espacio: espacioId,
        p_moneda: m,
        p_tasa: tasa,
      })) || cambio;
  }
  return cambio;
}

/** Las monedas que la persona usa además de la principal: de sus cuentas y sus viajes. */
export function useMonedasEnUso(): string[] {
  const { moneda, hoy } = useEspacio();
  const cuentas = useCuentas();
  const viajes = useViajes();
  const usa = new Set((cuentas.data ?? []).map((c) => c.moneda));
  for (const v of viajes.data ?? []) if (v.hasta >= hoy) usa.add(v.moneda);
  usa.delete(moneda);
  return [...usa].sort();
}

/** Al abrir la app, una vez al día y sin estorbar: si falla, sigue la tasa que había. */
export function useTasaDelDia() {
  const { espacio, hoy, moneda } = useEspacio();
  const usa = useMonedasEnUso();
  useQuery({
    queryKey: ['tasa-del-dia', espacio.id, hoy, moneda, usa.join()],
    enabled: espacio.tasa_automatica === true && usa.length > 0,
    staleTime: 6 * 60 * 60_000,
    retry: false,
    queryFn: async () => {
      const cambio = await actualizarTasas(espacio.id, moneda, usa).catch(() => false);
      if (cambio) releerTodo();
      return cambio;
    },
  });
}

/**
 * Cuánta moneda principal vale una unidad de cualquier moneda. Manda la tasa que la persona
 * tiene guardada (es con la que se cuentan sus totales); para las que no usa, la del día.
 */
export function useCambio(): {
  tasaDe: (m: string) => string | null;
  /** De dónde sale y de cuándo es: "Tasa del Banco Central del 30 dic". */
  origenDe: (m: string) => string | null;
  cargando: boolean;
} {
  const { moneda, hoy } = useEspacio();
  const guardadas = useTasas();
  const publicadas = useQuery({
    queryKey: ['tasas-publicadas', moneda],
    staleTime: 6 * 60 * 60_000,
    retry: false,
    queryFn: () => pedirTasas(moneda),
  });
  const tasaDe = useCallback(
    (m: string): string | null => {
      if (m === moneda) return '1';
      const mia = guardadas.data?.find((x) => x.moneda === m)?.tasa;
      if (mia) return String(mia);
      return (publicadas.data?.tasas ?? ultimasVistas(moneda))[m] ?? null;
    },
    [moneda, guardadas.data, publicadas.data],
  );
  const origenDe = useCallback(
    (m: string): string | null => {
      if (m === moneda) return null;
      const mia = guardadas.data?.find((x) => x.moneda === m);
      const oficial = mia
        ? mia.origen === 'banco_central'
        : !!publicadas.data?.oficiales.includes(m);
      if (!mia && !publicadas.data?.tasas[m]) return null;
      const quien =
        mia?.origen === 'persona'
          ? 'La tasa que pusiste'
          : oficial
            ? 'Tasa del Banco Central'
            : 'Tasa de referencia del mercado';
      if (!mia) return `${quien}, la última publicada`;
      return mia.fecha === hoy ? `${quien} de hoy` : `${quien} del ${fechas.corta(mia.fecha, hoy)}`;
    },
    [moneda, hoy, guardadas.data, publicadas.data],
  );
  return { tasaDe, origenDe, cargando: guardadas.isPending || publicadas.isPending };
}
