"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { getEspacioId } from "./espacio";

// ── Tipos de lectura ─────────────────────────────────────────────────────

export interface PosicionInversion {
  activo_inversion_id: string;
  espacio_id: string;
  nombre: string;
  clase: string;
  cantidad_actual: string;
  costo_promedio_ponderado: string | null;
  ultimo_precio: string | null;
  ultimo_precio_fecha: string | null;
  /** `YYYY-MM-DD` de la primera compra activa. Sin ella no hay CAGR. */
  primera_compra_fecha: string | null;
  valor_mercado: string | null;
  ganancia_perdida_no_realizada: string | null;
}

export interface ActivoInversion {
  id: string;
  nombre: string;
  clase: string;
  simbolo: string | null;
  moneda_id: string;
  riesgo_manual: number | null;
}

// ── Queries ──────────────────────────────────────────────────────────────

/** Obtiene posiciones activas desde la vista v_inversion_posiciones. */
export async function getPosicionesInversion(): Promise<PosicionInversion[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("v_inversion_posiciones")
    .select("*")
    .gt("cantidad_actual", 0);

  if (error) throw new Error(`getPosicionesInversion: ${error.message}`);
  return (data ?? []) as unknown as PosicionInversion[];
}

/** Obtiene la lista de activos registrados (con o sin posición abierta). */
export async function getActivosInversion(): Promise<ActivoInversion[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("activos_inversion")
    .select("id,nombre,clase,simbolo,moneda_id,riesgo_manual")
    .eq("estado", "activo")
    .order("nombre");

  if (error) throw new Error(`getActivosInversion: ${error.message}`);
  return (data ?? []) as ActivoInversion[];
}

// ── Server Actions — registro manual (§5.9.2 MVP) ───────────────────────

interface NuevoActivoPayload {
  nombre: string;
  clase: string;
  simbolo?: string;
  monedaId: string;
  riesgoManual?: number;
}

/** Crea un activo de inversión nuevo en el espacio. */
export async function crearActivoInversion(
  payload: NuevoActivoPayload,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "Sin espacio activo" };

  const { data, error } = await supabase
    .from("activos_inversion")
    .insert({
      espacio_id: espacioId,
      nombre: payload.nombre,
      clase: payload.clase,
      simbolo: payload.simbolo || null,
      moneda_id: payload.monedaId,
      riesgo_manual: payload.riesgoManual ?? null,
    })
    .select("id")
    .single();

  if (error) return { ok: false, error: error.message };
  revalidatePath("/inversiones");
  return { ok: true, id: data.id };
}

interface NuevaOperacionPayload {
  activoInversionId: string;
  tipo: "compra" | "venta" | "dividendo" | "interes";
  cantidad: string;
  precioUnitario?: string;
  comision?: string;
}

/** Registra una operación (compra, venta, dividendo, interés). */
export async function registrarOperacionInversion(payload: NuevaOperacionPayload) {
  const supabase = await createClient();

  const { error } = await supabase.from("inversion_operaciones").insert({
    activo_inversion_id: payload.activoInversionId,
    tipo: payload.tipo,
    cantidad: payload.cantidad,
    precio_unitario: payload.precioUnitario || null,
    comision: payload.comision || "0",
  });

  if (error) return { error: error.message };
  revalidatePath("/inversiones");
  return { ok: true };
}

interface ActualizarPrecioPayload {
  activoInversionId: string;
  precio: string;
  fecha?: string; // ISO date
}

/** Captura manual de precio (§5.9.2). */
export async function actualizarPrecioInversion(payload: ActualizarPrecioPayload) {
  const supabase = await createClient();
  const fecha = payload.fecha || new Date().toISOString().split("T")[0];

  const { error } = await supabase.from("inversion_precios_historicos").upsert(
    {
      activo_inversion_id: payload.activoInversionId,
      fecha,
      precio: payload.precio,
      fuente: "manual",
    },
    { onConflict: "activo_inversion_id,fecha" }
  );

  if (error) return { error: error.message };
  revalidatePath("/inversiones");
  return { ok: true };
}
