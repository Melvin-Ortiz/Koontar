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
}

/**
 * Categorías activas del espacio del usuario, ordenadas. Incluye padres e
 * hijas (subcategorías): la jerarquía se arma en el cliente vía
 * `categoria_padre_id`. Vacío si el espacio aún no tiene su catálogo sembrado
 * (ver `sembrarCategoriasIniciales`).
 */
export async function getCategorias(): Promise<CategoriaDB[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("categorias")
    .select("id,nombre,tipo,macro_categoria,categoria_padre_id,icono,color,orden")
    .eq("estado", "activo")
    .order("orden", { ascending: true });
  if (error) throw new Error(`getCategorias: ${error.message}`);
  return data ?? [];
}
