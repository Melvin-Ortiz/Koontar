import { createClient } from "@/lib/supabase/server";

/** Categoría real del espacio (fila de `categorias`, no del catálogo global). */
export interface CategoriaDB {
  id: string;
  nombre: string;
  tipo: string; // tipo_categoria: 'ingreso' | 'gasto'
  // 'necesidad' | 'deseo' | 'ahorro_deuda' | null -- el motor de "aplicar
  // presupuesto" (src/lib/presupuesto-plantillas.ts, PLAN-PRODUCTO-V1.md
  // Fase F) reparte por este campo. Si el futuro CRUD de categorías permite
  // cambiarlo, lee esa sección antes de tocarlo: reasignar el macro-grupo de
  // una categoría con líneas de presupuesto ya aplicadas no las recalcula sola.
  macro_categoria: string | null;
  categoria_padre_id: string | null; // subcategoría = fila con padre
  icono: string | null;
  color: string | null;
  orden: number;
  estado: string; // 'activo' | 'archivado' -- solo presente cuando incluirArchivadas=true trae ambos
}

/**
 * Categorías del espacio del usuario, ordenadas. Incluye padres e hijas
 * (subcategorías): la jerarquía se arma en el cliente vía
 * `categoria_padre_id`. Vacío si el espacio aún no tiene su catálogo sembrado
 * (ver `sembrarCategoriasIniciales`).
 *
 * Por defecto solo trae activas (selectores de movimiento nuevo, RegistrarSheet,
 * motor de presupuesto -- nunca deben ofrecer una categoría archivada).
 * `incluirArchivadas: true` es para contextos de solo-lectura/histórico donde
 * un movimiento viejo puede apuntar a una categoría ya archivada y debe poder
 * seguir mostrando su nombre real (Transacciones, libro de movimientos, la
 * propia pantalla de gestión de categorías).
 */
export async function getCategorias(opts?: { incluirArchivadas?: boolean }): Promise<CategoriaDB[]> {
  const supabase = await createClient();
  let query = supabase
    .from("categorias")
    .select("id,nombre,tipo,macro_categoria,categoria_padre_id,icono,color,orden,estado");
  if (!opts?.incluirArchivadas) {
    query = query.eq("estado", "activo");
  } else {
    query = query.in("estado", ["activo", "archivado"]);
  }
  const { data, error } = await query.order("orden", { ascending: true });
  if (error) throw new Error(`getCategorias: ${error.message}`);
  return data ?? [];
}
