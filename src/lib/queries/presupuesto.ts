"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { getEspacioId } from "./espacio";
import { parseMontoInput, dineroToNumericString } from "@/lib/money";

export interface PresupuestoDB {
  id: string;
  periodo: string;
  fecha_inicio: string;
  fecha_fin: string;
  cerrado: boolean;
}

export interface PresupuestoLineaEjecucionDB {
  presupuesto_linea_id: string;
  presupuesto_id: string;
  categoria_id: string | null;
  objetivo_ahorro_id: string | null;
  modo_asignacion: "monto_fijo" | "porcentaje";
  monto_presupuestado: string;
  monto_real: string;
  varianza: string;
  categoria: {
    id: string;
    nombre: string;
    icono: string | null;
    color: string | null;
  } | null;
}

/** Obtiene el presupuesto activo actual del espacio. */
export async function getPresupuestoActual(): Promise<PresupuestoDB | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("presupuestos")
    .select("id,periodo,fecha_inicio,fecha_fin,cerrado")
    .eq("estado", "activo")
    .eq("cerrado", false)
    .order("fecha_inicio", { ascending: false })
    .maybeSingle();

  if (error) throw new Error(`getPresupuestoActual: ${error.message}`);
  return data;
}

/** Obtiene las líneas de ejecución presupuestaria activas con su categoría. */
export async function getPresupuestoLineas(presupuestoId: string): Promise<PresupuestoLineaEjecucionDB[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("v_presupuesto_lineas_ejecucion")
    .select(
      "presupuesto_linea_id,presupuesto_id,categoria_id,objetivo_ahorro_id,modo_asignacion,monto_presupuestado::text,monto_real::text,varianza::text,categoria:categorias(id,nombre,icono,color)"
    )
    .eq("presupuesto_id", presupuestoId);

  if (error) throw new Error(`getPresupuestoLineas: ${error.message}`);
  return (data ?? []) as unknown as PresupuestoLineaEjecucionDB[];
}

// ── Server Actions ───────────────────────────────────────────────────────

interface NuevaLineaPayload {
  presupuestoId: string;
  categoriaId: string;
  modoAsignacion: "monto_fijo" | "porcentaje";
  montoFijo?: string;
  porcentaje?: string;
  /** Trazabilidad: nombre de la plantilla porcentual si la línea vino de "aplicar presupuesto". */
  origen?: string;
}

/** Crea o actualiza una línea de presupuesto por categoría (upsert semántico). */
export async function guardarPresupuestoReglaAction(
  payload: NuevaLineaPayload,
): Promise<{ ok: true } | { error: string }> {
  const supabase = await createClient();

  // Buscar si ya existe una línea para esta categoría en el presupuesto
  const { data: existente } = await supabase
    .from("presupuesto_lineas")
    .select("id")
    .eq("presupuesto_id", payload.presupuestoId)
    .eq("categoria_id", payload.categoriaId)
    .eq("estado", "activo")
    .maybeSingle();

  let montoFijoNumeric: string | null = null;
  if (payload.modoAsignacion === "monto_fijo" && payload.montoFijo) {
    try {
      montoFijoNumeric = dineroToNumericString(parseMontoInput(payload.montoFijo, "DOP"));
    } catch {
      return { error: "Monto fijo inválido." };
    }
  }
  // porcentaje es un número 0-100, no dinero -- Number() aquí es correcto.
  const porcentajeNumeric =
    payload.modoAsignacion === "porcentaje" && payload.porcentaje ? Number(payload.porcentaje) : null;

  if (existente) {
    // Actualizar
    const { error } = await supabase
      .from("presupuesto_lineas")
      .update({
        modo_asignacion: payload.modoAsignacion,
        monto_fijo: montoFijoNumeric,
        porcentaje: porcentajeNumeric,
        origen: payload.origen ?? null,
      })
      .eq("id", existente.id);

    if (error) return { error: error.message };
  } else {
    // Insertar
    const { error } = await supabase.from("presupuesto_lineas").insert({
      presupuesto_id: payload.presupuestoId,
      categoria_id: payload.categoriaId,
      modo_asignacion: payload.modoAsignacion,
      monto_fijo: montoFijoNumeric,
      porcentaje: porcentajeNumeric,
      origen: payload.origen ?? null,
    });

    if (error) return { error: error.message };
  }

  revalidatePath("/presupuesto");
  return { ok: true };
}

/** Crea un presupuesto mensual para el espacio si no existe uno activo. */
export async function crearPresupuestoMensual(
  plantillaPorcentualId?: string,
): Promise<{ id: string } | { error: string }> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return { error: "Sin espacio activo" };

  // Verificar que no haya uno activo
  const existente = await getPresupuestoActual();
  if (existente) return { id: existente.id };

  const ahora = new Date();
  const fechaInicio = new Date(ahora.getFullYear(), ahora.getMonth(), 1)
    .toISOString()
    .split("T")[0];
  const fechaFin = new Date(ahora.getFullYear(), ahora.getMonth() + 1, 0)
    .toISOString()
    .split("T")[0];

  const { data, error } = await supabase
    .from("presupuestos")
    .insert({
      espacio_id: espacioId,
      periodo: "mensual",
      fecha_inicio: fechaInicio,
      fecha_fin: fechaFin,
      plantilla_porcentual_id: plantillaPorcentualId ?? null,
    })
    .select("id")
    .single();

  if (error) return { error: error.message };
  revalidatePath("/presupuesto");
  return { id: data.id };
}
