// La dirección de correo del espacio para reenviar los avisos del banco.
import { useQuery } from '@tanstack/react-query';

import { useAccion } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { rpc, supabase } from '@/lib/supabase';

import { faltaEnServidor } from '../importar/datos';

/** El dominio que recibe los correos. Vacío mientras no esté encendido: la opción no sale. */
export const DOMINIO_BUZON = (process.env.EXPO_PUBLIC_BUZON_DOMINIO ?? '').trim();

export type Buzon = { token: string; codigo_reenvio: string | null };

export const direccionDe = (b: Pick<Buzon, 'token'>) => `${b.token}@${DOMINIO_BUZON}`;

/** `esperando`: se está configurando el reenvío y el código llega de un momento a otro. */
export function useBuzon(esperando = false) {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: ['buzon', espacio.id],
    enabled: DOMINIO_BUZON !== '',
    refetchInterval: esperando ? 8000 : false,
    queryFn: async (): Promise<Buzon | null> => {
      const { data, error } = await supabase
        .from('buzones')
        .select('token, codigo_reenvio')
        .eq('espacio_id', espacio.id)
        .maybeSingle();
      if (error) {
        if (faltaEnServidor(error)) return null;
        throw error;
      }
      return data as Buzon | null;
    },
  });
}

export function useAbrirBuzon() {
  const { espacio } = useEspacio();
  return useAccion(
    (nueva: boolean) => rpc<string>('abrir_buzon', { p_espacio: espacio.id, p_nueva: nueva }),
    { soloConfig: ['buzon'] },
  );
}

export function useCerrarBuzon() {
  const { espacio } = useEspacio();
  return useAccion(() => rpc<void>('cerrar_buzon', { p_espacio: espacio.id }), {
    soloConfig: ['buzon', 'correos'],
  });
}
