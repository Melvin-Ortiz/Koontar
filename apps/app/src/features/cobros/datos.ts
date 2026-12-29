// Los cobros que se repiten, calculados en el equipo con la historia, y los que la persona
// quitó de la lista.
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useAccion, useCuentas, useRecurrentes } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { supabase } from '@/lib/supabase';

import { useHistoria } from '../historia/datos';
import { nombreComercio } from '../historia/nombre';
import { faltaEnServidor } from '../importar/datos';
import { comercioDe } from '../importar/preparar';

import { buscarCobros, type CobroFijo } from './logica';

const CLAVE = 'cobros-ignorados';

export function useIgnorados() {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: [CLAVE, espacio.id],
    queryFn: async (): Promise<string[] | null> => {
      const { data, error } = await supabase
        .from('cobros_ignorados')
        .select('clave')
        .eq('espacio_id', espacio.id);
      if (error) {
        if (faltaEnServidor(error)) return null;
        throw error;
      }
      return (data as { clave: string }[]).map((x) => x.clave);
    },
  });
}

export function useCobros() {
  const { hoy, moneda } = useEspacio();
  const historia = useHistoria();
  const cuentas = useCuentas(true);
  const recurrentes = useRecurrentes();
  const ignorados = useIgnorados();
  const listo = !!historia.data && !!cuentas.data && !recurrentes.isPending && !ignorados.isPending;
  const cobros = useMemo((): CobroFijo[] => {
    if (!listo) return [];
    const monedas = new Map((cuentas.data ?? []).map((c) => [c.id, c.moneda]));
    return buscarCobros(historia.data ?? [], (id) => monedas.get(id) ?? moneda, hoy, {
      ignorados: new Set(ignorados.data ?? []),
      programados: new Set(
        (recurrentes.data ?? [])
          .filter((r) => r.activo && r.tipo === 'gasto')
          .map((r) => comercioDe(nombreComercio(r.descripcion))),
      ),
    });
  }, [listo, historia.data, cuentas.data, ignorados.data, recurrentes.data, moneda, hoy]);
  return {
    cobros,
    cargando: !listo && !historia.isError && !cuentas.isError,
    error: historia.error ?? cuentas.error,
    reintentar: () => {
      void historia.refetch();
      void cuentas.refetch();
    },
    /** El servidor todavía no guarda los que se quitan. */
    sePuedeQuitar: ignorados.data !== null,
    quitados: ignorados.data?.length ?? 0,
  };
}

export function useQuitarCobro() {
  const { espacio } = useEspacio();
  return useAccion(
    async ({ clave, quitar }: { clave: string; quitar: boolean }) => {
      const t = supabase.from('cobros_ignorados');
      const { error } = quitar
        ? await t.upsert({ espacio_id: espacio.id, clave }, { ignoreDuplicates: true })
        : await t.delete().eq('espacio_id', espacio.id).eq('clave', clave);
      if (error) throw error;
    },
    { soloConfig: [CLAVE] },
  );
}

/** Vuelven todos los que la persona había quitado. */
export function useRecuperarCobros() {
  const { espacio } = useEspacio();
  return useAccion(
    async () => {
      const { error } = await supabase
        .from('cobros_ignorados')
        .delete()
        .eq('espacio_id', espacio.id);
      if (error) throw error;
    },
    { soloConfig: [CLAVE] },
  );
}
