// Lecturas y escrituras propias del área Movimientos. Las claves empiezan por 'movimiento'
// o 'movimientos' para que invalidarDinero las vuelva a leer tras cualquier escritura.
import { useQuery } from '@tanstack/react-query';

import { useAccion } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { claves, clienteConsultas } from '@/lib/consultas';
import { rpc, supabase } from '@/lib/supabase';
import type { PaginaMovimientos, Recurrente } from '@/lib/tipos';

import type { Existente } from './csv';
import { montoEnCuenta } from './logica';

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

/**
 * Movimientos de una cuenta entre dos fechas, con su monto en esa cuenta, para marcar
 * duplicados al importar. Lee hasta 2,000.
 */
export function useExistentes(cuentaId: string | null, desde: string | null, hasta: string | null) {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: ['movimientos', espacio.id, 'existentes', cuentaId, desde, hasta],
    enabled: !!cuentaId && !!desde && !!hasta,
    queryFn: async (): Promise<Existente[]> => {
      const salida: Existente[] = [];
      let cursor: { fecha: string; creado_en: string; id: string } | undefined;
      for (let i = 0; i < 10; i++) {
        const r = await rpc<PaginaMovimientos>('buscar_movimientos', {
          p_espacio: espacio.id,
          p: { cuenta_id: cuentaId, desde, hasta, limite: 200, cursor },
        });
        for (const f of r.filas) {
          const m = montoEnCuenta(f, cuentaId!);
          if (m)
            salida.push({ fecha: f.fecha, monto: m, descripcion: f.descripcion ?? f.comercio });
        }
        const ultima = r.filas[r.filas.length - 1];
        if (!r.hay_mas || !ultima) break;
        cursor = { fecha: ultima.fecha, creado_en: ultima.creado_en, id: ultima.id };
      }
      return salida;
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
