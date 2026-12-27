// Lecturas propias del área Plan (meta con sus aportes y cierres de mes). Las sumas de dinero
// salen del servidor (apartado_meta, resumen_periodo); aquí no se suma nada.
import { useQuery } from '@tanstack/react-query';

import { clienteConsultas } from '@/lib/consultas';
import { useEspacio } from '@/lib/espacio';
import { rpc, supabase } from '@/lib/supabase';
import type { Meta } from '@/lib/tipos';

export const clavesPlan = {
  meta: (id: string) => ['metas', 'detalle', id] as const,
  cierre: (e: string, periodo: string) => ['cierre', e, periodo] as const,
  cierres: (e: string) => ['cierre', e, 'lista'] as const,
};

export type Aporte = {
  id: string;
  fecha: string;
  monto: string;
  nota: string | null;
  creado_en: string;
};

export type DetalleMeta = {
  meta: Omit<Meta, 'apartado'> | null;
  apartado: string;
  aportes: Aporte[];
};

/** Una meta (aunque esté archivada), lo apartado según el servidor y sus aportes, del más reciente al más viejo. */
export function useMeta(id: string) {
  return useQuery({
    // Empieza con 'metas' para que invalidarDinero la vuelva a leer al mover dinero.
    queryKey: clavesPlan.meta(id),
    enabled: id !== '',
    queryFn: async (): Promise<DetalleMeta> => {
      const [m, apartado, a] = await Promise.all([
        supabase.from('metas').select('*').eq('id', id).maybeSingle(),
        rpc<string | number>('apartado_meta', { p_meta: id }),
        supabase
          .from('meta_aportes')
          .select('id, fecha, monto, nota, creado_en')
          .eq('meta_id', id)
          .order('fecha', { ascending: false })
          .order('creado_en', { ascending: false })
          .limit(200),
      ]);
      if (m.error) throw m.error;
      if (a.error) throw a.error;
      return {
        meta: (m.data as Omit<Meta, 'apartado'> | null) ?? null,
        apartado: String(apartado ?? '0'),
        aportes: (a.data as Aporte[] | null) ?? [],
      };
    },
  });
}

export type Cierre = { periodo: string; cerrado_en: string; reflexion: { nota?: string } | null };

export function useCierre(periodo: string) {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: clavesPlan.cierre(espacio.id, periodo),
    queryFn: async (): Promise<Cierre | null> => {
      const { data, error } = await supabase
        .from('cierres')
        .select('periodo, cerrado_en, reflexion')
        .eq('espacio_id', espacio.id)
        .eq('periodo', `${periodo}-01`)
        .maybeSingle();
      if (error) throw error;
      return (data as Cierre | null) ?? null;
    },
  });
}

export function useCierres() {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: clavesPlan.cierres(espacio.id),
    queryFn: async (): Promise<Cierre[]> => {
      const { data, error } = await supabase
        .from('cierres')
        .select('periodo, cerrado_en, reflexion')
        .eq('espacio_id', espacio.id)
        .order('periodo', { ascending: false })
        .limit(24);
      if (error) throw error;
      return (data as Cierre[] | null) ?? [];
    },
  });
}

export function invalidarCierres() {
  void clienteConsultas.invalidateQueries({ queryKey: ['cierre'] });
}
