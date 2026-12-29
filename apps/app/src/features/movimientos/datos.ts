// Lecturas y escrituras propias del área Movimientos. Las claves empiezan por 'movimiento'
// o 'movimientos' para que invalidarDinero las vuelva a leer tras cualquier escritura.
import { useQuery } from '@tanstack/react-query';

import { useAccion } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { claves, clienteConsultas } from '@/lib/consultas';
import { rpc, supabase } from '@/lib/supabase';
import type { Recurrente } from '@/lib/tipos';

/** Partidas con su tasa (buscar_movimientos no la trae). Importes y tasa como texto. */
export function usePartidas(id: string) {
  return useQuery({
    queryKey: ['movimiento', id, 'partidas'],
    enabled: id !== '',
    queryFn: async () => {
      const { data, error } = await supabase
        .from('partidas')
        .select('cuenta_id, importe::text, importe_base::text, tasa::text')
        .eq('movimiento_id', id)
        .order('importe');
      if (error) throw error;
      return (data ?? []) as unknown as {
        cuenta_id: string;
        importe: string;
        importe_base: string;
        tasa: string;
      }[];
    },
  });
}

export type DatosFactura = {
  comercio: string | null;
  rnc: string | null;
  ncf: string | null;
  itbis: string | null;
};

/** Los datos de la factura con la que se anotó, si hubo. */
export function useFactura(id: string) {
  return useQuery({
    queryKey: ['movimiento', id, 'factura'],
    enabled: id !== '',
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: async (): Promise<DatosFactura | null> => {
      const { data, error } = await supabase
        .from('facturas')
        .select('comercio, rnc, ncf, itbis::text')
        .eq('movimiento_id', id)
        .maybeSingle();
      // Es un dato de más: si el servidor no lo tiene, el movimiento se ve igual.
      if (error) return null;
      return data as unknown as DatosFactura | null;
    },
  });
}

export type EntradaHistorial = { id: number; accion: string; creado_en: string };

/** Lo que se hizo con un movimiento (editar, borrar, restaurar), de la bitácora. */
export function useHistorial(id: string, activo: boolean) {
  return useQuery({
    queryKey: ['movimiento', id, 'historial'],
    enabled: activo && id !== '',
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bitacora')
        .select('id, accion, creado_en')
        .eq('entidad', 'movimiento')
        .eq('entidad_id', id)
        .order('creado_en', { ascending: false })
        .limit(20);
      if (error) throw error;
      return (data ?? []) as EntradaHistorial[];
    },
  });
}

// ------------------------------------------------------------------ escrituras

export function useConfirmar() {
  return useAccion((id: string) => rpc('confirmar_movimiento', { p_id: id, p: {} }));
}

export function useBorrar() {
  return useAccion((id: string) => rpc('borrar_movimiento', { p_id: id }));
}

export function useRestaurar() {
  return useAccion((id: string) => rpc('restaurar_movimiento', { p_id: id }));
}

type FilaRecurrente = Omit<Recurrente, 'id' | 'activo'> & { activo?: boolean };

/** Crea o cambia un pago programado (tabla recurrentes: insert y update directos). */
export function useGuardarRecurrente() {
  const { espacio } = useEspacio();
  return useAccion(
    async ({ id, fila }: { id?: string; fila: Partial<FilaRecurrente> }) => {
      if (id) {
        const { error } = await supabase.from('recurrentes').update(fila).eq('id', id);
        if (error) throw error;
        return id;
      }
      const { data, error } = await supabase
        .from('recurrentes')
        .insert({ ...fila, espacio_id: espacio.id })
        .select('id')
        .single();
      if (error) throw error;
      return (data as { id: string }).id;
    },
    { soloConfig: [claves.recurrentes(espacio.id)] },
  );
}

export function invalidarRecurrentes(espacioId: string) {
  void clienteConsultas.invalidateQueries({ queryKey: claves.recurrentes(espacioId) });
}
