import { createClient } from "@/lib/supabase/server";

/**
 * Movimiento real del espacio. `monto` llega como string (PostgREST serializa
 * NUMERIC como texto) — se pasa tal cual a `money.ts` para mostrar/calcular,
 * nunca por `Number()` intermedio.
 */
export interface MovimientoDB {
  id: string;
  tipo: string;
  fecha: string;
  monto: string;
  descripcion: string | null;
  notas: string | null;
  categoria_id: string | null;
  cuenta_origen_id: string | null;
  cuenta_destino_id: string | null;
  tarjeta_id: string | null;
  es_hormiga: boolean;
  es_extraordinario: boolean;
  conciliado: boolean;
}

/**
 * Movimientos activos del espacio, más recientes primero. La forma se compone
 * con `categorias`/`cuentas` en el cliente (o en una vista) para mostrar
 * nombre/ícono; aquí devolvemos las claves crudas + campos base.
 */
export async function getMovimientos(limite = 100): Promise<MovimientoDB[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("movimientos")
    // monto::text — ver nota en cuentas.ts: NUMERIC se mantiene string exacto
    // para money.ts en vez de volverse float JS.
    .select(
      "id,tipo,fecha,monto::text,descripcion,notas,categoria_id,cuenta_origen_id,cuenta_destino_id,tarjeta_id,es_hormiga,es_extraordinario,conciliado",
    )
    .eq("estado", "activo")
    .order("fecha", { ascending: false })
    .limit(limite);
  if (error) throw new Error(`getMovimientos: ${error.message}`);
  return data ?? [];
}
