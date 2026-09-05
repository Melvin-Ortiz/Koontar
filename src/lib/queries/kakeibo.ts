"use server";

import { createClient } from "@/lib/supabase/server";
import { getEspacioId, getZonaHorariaEspacio } from "./espacio";
import { limitesUtcDelRango } from "@/lib/zona-horaria";
import { revalidatePath } from "next/cache";
import {
  numericStringToDinero,
  sumarMontos,
  restarMontos,
  dineroToNumericString,
  ceroMonto,
} from "@/lib/money";
import type { RangoFechas } from "@/lib/reportes";
import type { GrupoKakeibo } from "@/lib/kakeibo";

/**
 * Vista Kakeibo (§5.2): una lente sobre los mismos movimientos.
 *
 * No hay presupuesto kakeibo ni línea kakeibo. Hay un mapeo categoría→grupo y
 * una suma. Si algún día aparece aquí una asignación, un objetivo o un cierre
 * propios, es que se está construyendo el segundo motor de presupuesto que el
 * proyecto prohíbe.
 */

export interface GrupoKakeiboTotal {
  grupo: GrupoKakeibo;
  total: string;
  movimientos: number;
  porcentaje: number;
}

export interface ResumenKakeibo {
  grupos: GrupoKakeiboTotal[];
  totalGasto: string;
  /** Respuesta a la pregunta 1: cuánto hay. */
  disponible: string;
  /** Respuesta a la pregunta 3, ya en `totalGasto`; aquí el ingreso del rango. */
  ingresos: string;
  /** Respuesta a la pregunta 2: ingresos − gastos del rango. */
  ahorro: string;
  /**
   * Si NINGUNA categoría está clasificada como "cultura".
   *
   * Es un booleano y se llama como tal. Antes era `categoriasSinRevisar: number`
   * que solo valía 0 o 1: un nombre en plural y un tipo numérico prometiendo un
   * conteo que nunca existió.
   */
  faltaClasificarCultura: boolean;
}

export async function getResumenKakeibo(rango: RangoFechas): Promise<ResumenKakeibo | null> {
  const espacioId = await getEspacioId();
  if (!espacioId) return null;

  const supabase = await createClient();

  // Sembrar antes de leer: la vista tiene que funcionar el primer día que
  // alguien entre, sin pedirle que configure nada. Es idempotente y nunca pisa
  // una reclasificación hecha a mano.
  await supabase.rpc("fn_sembrar_kakeibo", { p_espacio_id: espacioId });

  // En la zona del espacio, no en UTC: ver el comentario de `movimientosDelRango`.
  const limites = limitesUtcDelRango(rango.desde, rango.hasta, await getZonaHorariaEspacio());

  const [gruposRes, movimientosRes, cuentasRes] = await Promise.all([
    supabase.rpc("fn_kakeibo_por_grupo", {
      p_espacio_id: espacioId,
      p_desde: rango.desde,
      p_hasta: rango.hasta,
    }),
    supabase
      .from("movimientos")
      .select("tipo, monto::text")
      .eq("espacio_id", espacioId)
      .eq("estado", "activo")
      .eq("tipo", "ingreso")
      .gte("fecha", limites.desde)
      .lte("fecha", limites.hasta),
    supabase
      .from("cuentas")
      .select("saldo_actual::text")
      .eq("espacio_id", espacioId)
      .eq("estado", "activo")
      .in("tipo", ["bancaria", "efectivo", "billetera_digital"]),
  ]);

  const filas = (gruposRes.data ?? []) as unknown as {
    grupo: GrupoKakeibo;
    total: number | string;
    movimientos: number;
  }[];

  const normalizar = (v: number | string) => (typeof v === "string" ? v : v.toFixed(2));

  const totalD = filas.length
    ? sumarMontos(filas.map((f) => numericStringToDinero(normalizar(f.total), "DOP")))
    : ceroMonto("DOP");
  const centavosTotal = totalD.toJSON().amount;

  const grupos: GrupoKakeiboTotal[] = filas.map((f) => {
    const d = numericStringToDinero(normalizar(f.total), "DOP");
    return {
      grupo: f.grupo,
      total: dineroToNumericString(d),
      movimientos: f.movimientos,
      // Porcentaje sobre centavos enteros: con cuatro grupos, los redondeos de
      // coma flotante hacen que la suma dé 99 o 101.
      porcentaje: centavosTotal === 0 ? 0 : Math.round((d.toJSON().amount / centavosTotal) * 100),
    };
  });

  const ingresosFilas = (movimientosRes.data ?? []) as unknown as { monto: string }[];
  const cuentasFilas = (cuentasRes.data ?? []) as unknown as { saldo_actual: string }[];

  const sumaExacta = (montos: string[]) =>
    montos.length
      ? dineroToNumericString(sumarMontos(montos.map((m) => numericStringToDinero(m, "DOP"))))
      : "0.00";

  // Cuántas categorías de gasto siguen con el default. `cultura` nace vacío a
  // propósito (ver la migración): reclasificar es el método, no un trámite.
  const { count } = await supabase
    .from("kakeibo_grupo_por_categoria")
    .select("id", { count: "exact", head: true })
    .eq("espacio_id", espacioId)
    .eq("estado", "activo")
    .eq("grupo", "cultura");

  const ingresos = sumaExacta(ingresosFilas.map((m) => m.monto));

  return {
    grupos,
    totalGasto: dineroToNumericString(totalD),
    ingresos,
    // Con Dinero.js y no con `Number(a) - Number(b)`: es la respuesta a la
    // pregunta 2 del método y se muestra como importe, así que es dinero.
    ahorro: dineroToNumericString(
      restarMontos(numericStringToDinero(ingresos, "DOP"), totalD),
    ),
    disponible: sumaExacta(cuentasFilas.map((c) => c.saldo_actual)),
    faltaClasificarCultura: (count ?? 0) === 0,
  };
}

export type ResultadoKakeibo = { ok: true } | { ok: false; error: string };

/** Reclasifica una categoría en otro grupo. Es la acción central del método. */
export async function reclasificarCategoriaKakeibo(
  categoriaId: string,
  grupo: GrupoKakeibo,
): Promise<ResultadoKakeibo> {
  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "No hay un espacio activo." };

  const supabase = await createClient();

  // La categoría tiene que ser del espacio del usuario ANTES de escribir nada.
  //
  // Sin esto, un `categoriaId` ajeno crearía una fila de mapeo con el
  // `espacio_id` propio apuntando a una categoría de otro. Hoy no filtra datos
  // —`getCategoriasKakeibo` lee la categoría como recurso embebido y la RLS
  // devuelve `null` para una ajena, así que la fila se descarta al leerla— pero
  // deja basura referencial y depende de que la lectura siga escrita así. Se
  // valida en el borde de escritura, que es donde toca.
  const { data: categoria } = await supabase
    .from("categorias")
    .select("id")
    .eq("id", categoriaId)
    .eq("espacio_id", espacioId)
    .eq("estado", "activo")
    .maybeSingle();

  if (!categoria) return { ok: false, error: "Esa categoría no existe en tu espacio." };

  // Upsert manual sobre el índice único parcial: `upsert()` de PostgREST no
  // sabe apuntar a un índice `where estado = 'activo'`.
  const { data: existente } = await supabase
    .from("kakeibo_grupo_por_categoria")
    .select("id")
    .eq("espacio_id", espacioId)
    .eq("categoria_id", categoriaId)
    .eq("estado", "activo")
    .maybeSingle();

  const { error } = existente
    ? await supabase
        .from("kakeibo_grupo_por_categoria")
        .update({ grupo })
        .eq("id", existente.id)
    : await supabase
        .from("kakeibo_grupo_por_categoria")
        .insert({ espacio_id: espacioId, categoria_id: categoriaId, grupo });

  if (error) return { ok: false, error: error.message };

  revalidatePath("/presupuesto/kakeibo");
  return { ok: true };
}

export interface CategoriaKakeibo {
  id: string;
  nombre: string;
  grupo: GrupoKakeibo;
}

export async function getCategoriasKakeibo(): Promise<CategoriaKakeibo[]> {
  const espacioId = await getEspacioId();
  if (!espacioId) return [];

  const supabase = await createClient();
  const { data } = await supabase
    .from("kakeibo_grupo_por_categoria")
    .select("grupo, categoria:categorias(id, nombre)")
    .eq("espacio_id", espacioId)
    .eq("estado", "activo");

  const filas = (data ?? []) as unknown as {
    grupo: GrupoKakeibo;
    categoria: { id: string; nombre: string } | null;
  }[];

  return filas
    .filter((f) => f.categoria !== null)
    .map((f) => ({ id: f.categoria!.id, nombre: f.categoria!.nombre, grupo: f.grupo }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}
