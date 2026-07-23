"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { getEspacioId } from "./espacio";
import { parseMontoInput, dineroToNumericString } from "@/lib/money";
import { prioridadANumero } from "@/lib/metas-helpers";

export interface MetaDB {
  id: string;
  tipo: string;
  nombre: string;
  para_que: string | null;
  monto_objetivo: string | null;
  fecha_objetivo: string | null;
  prioridad: number | null;
  icono: string;
  color: string;
  categoria: string | null;
  imagen_id: string | null;
  aporte_mensual_sugerido: string | null;
  bolsillo_cuenta_id: string | null;
  bolsillo: {
    id: string;
    nombre: string;
    saldo_actual: string;
  } | null;
}

const SELECT_META =
  "id,tipo,nombre,para_que,monto_objetivo::text,fecha_objetivo,prioridad,icono,color,categoria,imagen_id,aporte_mensual_sugerido::text,bolsillo_cuenta_id,bolsillo:cuentas!objetivos_ahorro_bolsillo_cuenta_id_fkey(id,nombre,saldo_actual::text)";

/** Obtiene los objetivos de ahorro / metas activas del espacio con su bolsillo vinculado. */
export async function getMetas(): Promise<MetaDB[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("objetivos_ahorro")
    .select(SELECT_META)
    .eq("estado", "activo")
    .order("created_at", { ascending: false });

  if (error) throw new Error(`getMetas: ${error.message}`);
  return (data ?? []) as unknown as MetaDB[];
}

/** Obtiene una meta por id (para la página de detalle y de edición). */
export async function getMetaById(id: string): Promise<MetaDB | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("objetivos_ahorro")
    .select(SELECT_META)
    .eq("id", id)
    .eq("estado", "activo")
    .maybeSingle();

  if (error) throw new Error(`getMetaById: ${error.message}`);
  return data as unknown as MetaDB | null;
}

export interface MetaFormPayload {
  nombre: string;
  descripcion?: string;
  monto_objetivo: string;
  fecha_objetivo?: string;
  aporte_mensual_sugerido?: string;
  icono: string;
  color: string;
  categoria?: string;
  imagen_id?: string;
  prioridad: "alta" | "media" | "baja";
}

/**
 * Crea una meta (objetivos_ahorro tipo 'meta_compra' -- las especializadas
 * fondo_emergencia/reto_ahorro necesitan sus propios campos y no los captura
 * este formulario) junto con el bolsillo virtual donde se acumula el ahorro.
 */
export async function crearMetaAction(
  payload: MetaFormPayload,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "Sin espacio activo" };

  if (!payload.nombre.trim()) return { ok: false, error: "Ingresa un nombre para la meta." };
  // chk_objetivos_ahorro_fecha: toda meta 'meta_compra' exige fecha_objetivo.
  if (!payload.fecha_objetivo) return { ok: false, error: "Ingresa una fecha objetivo." };

  let montoObjetivoNumeric: string;
  try {
    montoObjetivoNumeric = dineroToNumericString(parseMontoInput(payload.monto_objetivo, "DOP"));
  } catch {
    return { ok: false, error: "Meta total inválida." };
  }

  let aporteNumeric: string | null = null;
  if (payload.aporte_mensual_sugerido) {
    try {
      aporteNumeric = dineroToNumericString(parseMontoInput(payload.aporte_mensual_sugerido, "DOP"));
    } catch {
      return { ok: false, error: "Aporte mensual inválido." };
    }
  }

  // Cuenta padre para el bolsillo virtual: la primera cuenta principal del espacio.
  const { data: cuentaPadre } = await supabase
    .from("cuentas")
    .select("id")
    .eq("espacio_id", espacioId)
    .eq("estado", "activo")
    .is("cuenta_padre_id", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!cuentaPadre) {
    return { ok: false, error: "Crea primero una cuenta para poder ahorrar hacia una meta." };
  }

  const { data: bolsillo, error: bolsilloError } = await supabase
    .from("cuentas")
    .insert({
      espacio_id: espacioId,
      nombre: `Meta: ${payload.nombre.trim()}`,
      tipo: "bolsillo_virtual",
      moneda_id: (
        await supabase.from("cuentas").select("moneda_id").eq("id", cuentaPadre.id).single()
      ).data?.moneda_id,
      cuenta_padre_id: cuentaPadre.id,
      color: payload.color,
      saldo_actual: "0.00",
    })
    .select("id")
    .single();

  if (bolsilloError || !bolsillo) {
    return { ok: false, error: bolsilloError?.message ?? "No se pudo crear el bolsillo de ahorro." };
  }

  const { data, error } = await supabase
    .from("objetivos_ahorro")
    .insert({
      espacio_id: espacioId,
      tipo: "meta_compra",
      nombre: payload.nombre.trim(),
      para_que: payload.descripcion || null,
      monto_objetivo: montoObjetivoNumeric,
      fecha_objetivo: payload.fecha_objetivo || null,
      aporte_mensual_sugerido: aporteNumeric,
      prioridad: prioridadANumero(payload.prioridad),
      icono: payload.icono,
      color: payload.color,
      categoria: payload.categoria || null,
      imagen_id: payload.imagen_id || null,
      bolsillo_cuenta_id: bolsillo.id,
    })
    .select("id")
    .single();

  if (error) {
    // Compensar: sin esto, el bolsillo recién creado queda huérfano (sin
    // meta que lo referencie) si este insert falla por cualquier motivo.
    await supabase.from("cuentas").delete().eq("id", bolsillo.id);
    return { ok: false, error: error.message };
  }

  revalidatePath("/metas");
  revalidatePath("/dashboard");
  return { ok: true, id: data.id };
}

/** Actualiza los campos editables de una meta existente. */
export async function actualizarMetaAction(
  id: string,
  payload: MetaFormPayload,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = await createClient();

  if (!payload.nombre.trim()) return { ok: false, error: "Ingresa un nombre para la meta." };
  // chk_objetivos_ahorro_fecha: toda meta 'meta_compra' exige fecha_objetivo.
  if (!payload.fecha_objetivo) return { ok: false, error: "Ingresa una fecha objetivo." };

  let montoObjetivoNumeric: string;
  try {
    montoObjetivoNumeric = dineroToNumericString(parseMontoInput(payload.monto_objetivo, "DOP"));
  } catch {
    return { ok: false, error: "Meta total inválida." };
  }

  let aporteNumeric: string | null = null;
  if (payload.aporte_mensual_sugerido) {
    try {
      aporteNumeric = dineroToNumericString(parseMontoInput(payload.aporte_mensual_sugerido, "DOP"));
    } catch {
      return { ok: false, error: "Aporte mensual inválido." };
    }
  }

  const { error } = await supabase
    .from("objetivos_ahorro")
    .update({
      nombre: payload.nombre.trim(),
      para_que: payload.descripcion || null,
      monto_objetivo: montoObjetivoNumeric,
      fecha_objetivo: payload.fecha_objetivo || null,
      aporte_mensual_sugerido: aporteNumeric,
      prioridad: prioridadANumero(payload.prioridad),
      icono: payload.icono,
      color: payload.color,
      categoria: payload.categoria || null,
      imagen_id: payload.imagen_id || null,
    })
    .eq("id", id);

  if (error) return { ok: false, error: error.message };

  revalidatePath("/metas");
  revalidatePath(`/metas/${id}`);
  revalidatePath("/dashboard");
  return { ok: true };
}

/** Archiva una meta (estado_registro solo admite activo/anulado/archivado). */
export async function archivarMetaAction(id: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("objetivos_ahorro")
    .update({ estado: "archivado" })
    .eq("id", id);

  if (!error) {
    revalidatePath("/metas");
    revalidatePath("/dashboard");
  }
  return { ok: !error, error: error?.message };
}

/** Elimina una meta -- soft delete (regla del proyecto: nunca DELETE físico). */
export async function eliminarMetaAction(id: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("objetivos_ahorro")
    .update({ estado: "anulado" })
    .eq("id", id);

  if (!error) {
    revalidatePath("/metas");
    revalidatePath("/dashboard");
  }
  return { ok: !error, error: error?.message };
}

export interface AporteMetaDB {
  id: string;
  fecha: string;
  monto: string;
  cuenta: string | null;
}

/** Aportes reales de una meta: movimientos hacia su bolsillo (no hay tabla de "aportes" separada). */
export async function getAportesMeta(bolsilloCuentaId: string): Promise<AporteMetaDB[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("movimientos")
    .select("id,fecha,monto::text,cuenta_origen:cuentas!movimientos_cuenta_origen_id_fkey(nombre)")
    .eq("cuenta_destino_id", bolsilloCuentaId)
    .eq("tipo", "transferencia_interna")
    .eq("estado", "activo")
    .order("fecha", { ascending: false });

  if (error) throw new Error(`getAportesMeta: ${error.message}`);
  return ((data ?? []) as unknown as { id: string; fecha: string; monto: string; cuenta_origen: { nombre: string } | null }[]).map(
    (m) => ({ id: m.id, fecha: m.fecha, monto: m.monto, cuenta: m.cuenta_origen?.nombre ?? null }),
  );
}

/**
 * Registra un aporte: es una transferencia_interna real de una cuenta propia
 * hacia el bolsillo de la meta (el trigger de saldo se encarga del resto,
 * igual que cualquier otra transferencia entre cuentas propias).
 */
export async function registrarAporteAction(
  metaId: string,
  cuentaOrigenId: string,
  monto: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "Sin espacio activo" };

  const meta = await getMetaById(metaId);
  if (!meta?.bolsillo_cuenta_id) return { ok: false, error: "Esta meta no tiene un bolsillo de ahorro." };
  if (cuentaOrigenId === meta.bolsillo_cuenta_id) {
    return { ok: false, error: "La cuenta de origen no puede ser el propio bolsillo de la meta." };
  }

  let montoNumeric: string;
  try {
    montoNumeric = dineroToNumericString(parseMontoInput(monto, "DOP"));
  } catch {
    return { ok: false, error: "Monto inválido." };
  }

  const { error } = await supabase.from("movimientos").insert({
    espacio_id: espacioId,
    tipo: "transferencia_interna",
    monto: montoNumeric,
    cuenta_origen_id: cuentaOrigenId,
    cuenta_destino_id: meta.bolsillo_cuenta_id,
    descripcion: `Aporte a meta: ${meta.nombre}`,
  });

  if (error) return { ok: false, error: error.message };

  revalidatePath("/metas");
  revalidatePath(`/metas/${metaId}`);
  revalidatePath("/dashboard");
  revalidatePath("/transacciones");
  return { ok: true };
}
