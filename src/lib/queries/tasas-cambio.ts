"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { getEspacioId } from "./espacio";

/**
 * Tipos de cambio del espacio (§5.8.2).
 *
 * Captura MANUAL, con histórico: cada tasa es una fila nueva con su fecha y
 * nunca se sobrescribe una anterior. Es deliberado por dos motivos:
 *
 *  1. El proyecto no consume APIs de precios en tiempo real (§7.5). La tasa la
 *     fija el usuario, que es quien sabe a cuánto cambió de verdad — el "dólar
 *     del banco" y el de la casa de cambio de la esquina no son el mismo
 *     número, y ninguna API acierta cuál usó él.
 *  2. Un movimiento en USD registrado en marzo debe seguir valorándose con la
 *     tasa de marzo cuando se consulte en diciembre. Sobrescribir la tasa
 *     reescribiría el pasado.
 */

export interface TasaCambioDB {
  id: string;
  tasa: string; // NUMERIC como string exacto
  fecha: string; // YYYY-MM-DD
  fuente: string;
  moneda_origen: { id: string; codigo_iso: string; simbolo: string } | null;
  moneda_destino: { id: string; codigo_iso: string; simbolo: string } | null;
}

export async function getTasasCambio(): Promise<TasaCambioDB[]> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return [];

  const { data, error } = await supabase
    .from("tasas_cambio")
    .select(
      `id,tasa::text,fecha,fuente,
       moneda_origen:moneda_origen_id(id,codigo_iso,simbolo),
       moneda_destino:moneda_destino_id(id,codigo_iso,simbolo)`,
    )
    .eq("espacio_id", espacioId)
    .eq("estado", "activo")
    .order("fecha", { ascending: false })
    .limit(200);

  if (error) throw new Error(`getTasasCambio: ${error.message}`);
  return (data ?? []) as unknown as TasaCambioDB[];
}

export interface NuevaTasaPayload {
  monedaOrigenId: string;
  monedaDestinoId: string;
  /** Tal cual lo escribió el usuario; se valida aquí. */
  tasa: string;
  fecha: string;
}

export type ResultadoTasa = { ok: true } | { ok: false; error: string };

/**
 * Registra una tasa nueva.
 *
 * La tasa se valida como texto y se envía como texto: convertirla a `number`
 * en el camino introduciría el error de coma flotante justo en el factor que
 * multiplica todos los importes convertidos. `numeric(18,6)` en Postgres la
 * recibe exacta.
 */
export async function registrarTasaCambio(payload: NuevaTasaPayload): Promise<ResultadoTasa> {
  const supabase = await createClient();

  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "No hay un espacio activo." };

  if (payload.monedaOrigenId === payload.monedaDestinoId) {
    return { ok: false, error: "La moneda de origen y la de destino deben ser distintas." };
  }

  // Hasta 6 decimales: es la precisión de la columna. Más decimales no se
  // rechazan en silencio, se avisa — el usuario debe saber que se perderían.
  if (!/^\d{1,11}(\.\d{1,6})?$/.test(payload.tasa.trim())) {
    return {
      ok: false,
      error: "Escribe la tasa con hasta 6 decimales, por ejemplo 58.75 o 0.017021.",
    };
  }

  if (Number(payload.tasa) <= 0) {
    return { ok: false, error: "La tasa debe ser mayor que cero." };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(payload.fecha)) {
    return { ok: false, error: "La fecha no es válida." };
  }

  const { error } = await supabase.from("tasas_cambio").insert({
    espacio_id: espacioId,
    moneda_origen_id: payload.monedaOrigenId,
    moneda_destino_id: payload.monedaDestinoId,
    tasa: payload.tasa.trim(),
    fecha: payload.fecha,
    fuente: "manual",
  });

  if (error) return { ok: false, error: `No se pudo guardar la tasa: ${error.message}` };

  revalidatePath("/configuracion/tasas");
  return { ok: true };
}

/**
 * Anula una tasa mal capturada.
 *
 * Soft delete, como todo en el proyecto: la fila queda con `estado='anulado'`
 * y deja de resolverse, pero el histórico de qué se creyó y cuándo sobrevive.
 */
export async function anularTasaCambio(id: string): Promise<ResultadoTasa> {
  const supabase = await createClient();

  const { error } = await supabase
    .from("tasas_cambio")
    .update({
      estado: "anulado",
      fecha_estado: new Date().toISOString(),
      motivo_estado: "Corregida por el usuario",
    })
    .eq("id", id);

  if (error) return { ok: false, error: `No se pudo anular la tasa: ${error.message}` };

  revalidatePath("/configuracion/tasas");
  return { ok: true };
}
