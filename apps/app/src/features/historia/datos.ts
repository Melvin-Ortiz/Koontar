// La historia de gastos e ingresos en filas livianas, para que la app encuentre sola lo que
// se repite, lo que cobra el banco y lo que se salió de lo normal. Se lee una vez y la usan
// Cobros fijos, Lo que te cobra el banco y Para ti.
import { fechas, type Fecha, type TextoMonto } from '@koontar/core';

import { useEspacio } from '@/lib/espacio';
import { supabase } from '@/lib/supabase';
import type { TipoMovimiento } from '@/lib/tipos';
import { useQuery } from '@/lib/lectura';

export type Hecho = {
  id: string;
  tipo: TipoMovimiento;
  fecha: Fecha;
  nombre: string;
  /** Con signo, en la moneda de la cuenta de donde sale. */
  importe: TextoMonto;
  /** Con signo, en la moneda principal. */
  base: TextoMonto;
  cuentaId: string;
  otraCuentaId: string | null;
  categorias: { id: string; base: TextoMonto }[];
  recurrenteId: string | null;
  /** Vino de un estado de cuenta: no lo escribió la persona. */
  delBanco?: boolean;
  /** Un ingreso que baja lo gastado en su categoría. */
  devolucion?: boolean;
};

type Fila = {
  id: string;
  tipo: TipoMovimiento;
  fecha: Fecha;
  descripcion: string | null;
  comercio: string | null;
  recurrente_id: string | null;
  importacion_id?: string | null;
  partidas: { cuenta_id: string; importe: string; importe_base: string }[];
  movimiento_categorias: { categoria_id: string; importe_base: string }[];
};

const PAGINA = 1000;
const MAXIMO = 8;

/** De la fila del servidor a un hecho. La primera partida es la de donde sale el dinero. */
export function aHecho(f: Fila): Hecho | null {
  const p = [...f.partidas].sort(
    (a, b) => Number(b.importe[0] === '-') - Number(a.importe[0] === '-'),
  );
  const origen = p[0];
  if (!origen) return null;
  return {
    id: f.id,
    tipo: f.tipo,
    fecha: f.fecha,
    nombre: f.comercio ?? f.descripcion ?? '',
    importe: origen.importe,
    base: origen.importe_base,
    cuentaId: origen.cuenta_id,
    otraCuentaId: p[1]?.cuenta_id ?? null,
    categorias: f.movimiento_categorias.map((c) => ({ id: c.categoria_id, base: c.importe_base })),
    recurrenteId: f.recurrente_id,
    ...(f.importacion_id ? { delBanco: true } : null),
    ...(f.tipo === 'ingreso' && f.movimiento_categorias.some((c) => c.importe_base.startsWith('-'))
      ? { devolucion: true }
      : null),
  };
}

/** Los últimos 13 meses de movimientos confirmados, del más nuevo al más viejo. */
export function useHistoria() {
  const { espacio, hoy } = useEspacio();
  const desde = fechas.inicioDeMes(fechas.sumarMeses(hoy, -13));
  return useQuery({
    queryKey: ['movimientos', espacio.id, 'historia', desde],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Hecho[]> => {
      const salida: Hecho[] = [];
      for (let i = 0; i < MAXIMO; i++) {
        const { data, error } = await supabase
          .from('movimientos')
          .select(
            'id, tipo, fecha, descripcion, comercio, recurrente_id, importacion_id, partidas(cuenta_id, importe::text, importe_base::text), movimiento_categorias(categoria_id, importe_base::text)',
          )
          .eq('espacio_id', espacio.id)
          .eq('estado', 'confirmado')
          .is('borrado_en', null)
          .neq('tipo', 'apertura')
          .gte('fecha', desde)
          .lte('fecha', hoy)
          .order('fecha', { ascending: false })
          .order('id')
          .range(i * PAGINA, (i + 1) * PAGINA - 1);
        if (error) throw error;
        const filas = data as unknown as Fila[];
        for (const f of filas) {
          const h = aHecho(f);
          if (h) salida.push(h);
        }
        if (filas.length < PAGINA) break;
      }
      return salida;
    },
  });
}
