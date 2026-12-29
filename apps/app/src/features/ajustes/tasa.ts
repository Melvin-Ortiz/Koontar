// La tasa del día: la app la pide a su propio servidor (api/tasa.mjs, que la toma del Banco
// Central) y la guarda si la persona no apagó la automática.
import { useQuery } from '@tanstack/react-query';
import { Platform } from 'react-native';

import { clienteConsultas, invalidarDinero, claves } from '@/lib/consultas';
import { useCuentas } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { rpc, supabase } from '@/lib/supabase';

import { leerRespuestaTasa } from './tasaDelDia';

/** Las que publica el Banco Central contra el peso y Koontar trae. */
export const MONEDAS_DEL_DIA = ['USD', 'EUR'];

const SITIO = 'https://koontar.vercel.app';

export async function ponerAutomatica(espacioId: string, si: boolean) {
  const { error } = await supabase
    .from('espacios')
    .update({ tasa_automatica: si })
    .eq('id', espacioId);
  if (error) throw error;
}

/** true si alguna cambió. */
export async function actualizarTasas(
  espacioId: string,
  monedas: readonly string[],
): Promise<boolean> {
  const r = await fetch(`${Platform.OS === 'web' ? '' : SITIO}/api/tasa`, {
    headers: { accept: 'application/json' },
  });
  if (!r.ok) throw new Error('tasa_no_disponible');
  const tasas = leerRespuestaTasa(await r.json());
  let cambio = false;
  for (const m of monedas) {
    const tasa = tasas[m];
    if (!tasa) continue;
    cambio =
      (await rpc<boolean>('poner_tasa_del_dia', {
        p_espacio: espacioId,
        p_moneda: m,
        p_tasa: tasa,
      })) || cambio;
  }
  return cambio;
}

/** Al abrir la app, una vez al día y sin estorbar: si falla, sigue la tasa que había. */
export function useTasaDelDia() {
  const { espacio, hoy, moneda } = useEspacio();
  const cuentas = useCuentas();
  const usa = MONEDAS_DEL_DIA.filter((m) =>
    (cuentas.data ?? []).some((c) => c.moneda === m && !c.archivada_en),
  );
  useQuery({
    queryKey: ['tasa-del-dia', espacio.id, hoy, usa.join()],
    enabled: espacio.tasa_automatica === true && moneda === 'DOP' && usa.length > 0,
    staleTime: 6 * 60 * 60_000,
    retry: false,
    queryFn: async () => {
      const cambio = await actualizarTasas(espacio.id, usa).catch(() => false);
      if (cambio) {
        invalidarDinero(espacio.id);
        void clienteConsultas.invalidateQueries({ queryKey: claves.tasas(espacio.id) });
        void clienteConsultas.invalidateQueries({ queryKey: claves.cuentas(espacio.id) });
      }
      return cambio;
    },
  });
}
