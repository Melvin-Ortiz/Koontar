"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { getEspacioId } from "./espacio";

/**
 * Bandeja de alertas (§5.13) y suscripciones de notificación push.
 *
 * Las alertas las CREA el evaluador SQL (`fn_evaluar_alertas`, migración
 * 20260823154000), nunca este módulo: si el cliente pudiera insertarlas,
 * podría fabricarse un "tu tarjeta está al 90%" que no informa de nada. Aquí
 * solo se leen, se marcan como leídas y se gestionan los dispositivos.
 */

export type SeveridadAlerta = "info" | "aviso" | "critica";

export interface AlertaDB {
  id: string;
  codigo: string;
  severidad: SeveridadAlerta;
  titulo: string;
  cuerpo: string;
  ruta: string | null;
  leida_at: string | null;
  created_at: string;
}

export type ResultadoAlerta = { ok: true } | { ok: false; error: string };

export async function getAlertas(limite = 50): Promise<AlertaDB[]> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return [];

  const { data, error } = await supabase
    .from("alertas_generadas")
    .select("id,codigo,severidad,titulo,cuerpo,ruta,leida_at,created_at")
    .eq("espacio_id", espacioId)
    .eq("estado", "activo")
    .order("created_at", { ascending: false })
    .limit(limite);

  if (error) return [];
  return (data ?? []) as AlertaDB[];
}

/**
 * Evalúa las condiciones para el espacio actual y devuelve la bandeja.
 *
 * Se evalúa al vuelo además del trabajo nocturno de pg_cron porque hay
 * condiciones que cambian durante el día: gastar hasta el 90% del presupuesto
 * de una categoría debe avisar en ese momento, no la madrugada siguiente.
 * `fn_evaluar_alertas` es idempotente, así que llamarla en cada carga no
 * duplica avisos.
 */
export async function getAlertasEvaluadas(limite = 50): Promise<AlertaDB[]> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return [];

  // Si la evaluación falla, la bandeja se muestra igual con lo que ya había:
  // una alerta que no se pudo calcular no debe tumbar la pantalla.
  await supabase.rpc("fn_evaluar_alertas", { p_espacio_id: espacioId });

  return getAlertas(limite);
}

export async function contarAlertasNoLeidas(): Promise<number> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return 0;

  const { count } = await supabase
    .from("alertas_generadas")
    .select("id", { count: "exact", head: true })
    .eq("espacio_id", espacioId)
    .eq("estado", "activo")
    .is("leida_at", null);

  return count ?? 0;
}

export async function marcarAlertaLeida(alertaId: string): Promise<ResultadoAlerta> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("alertas_generadas")
    .update({ leida_at: new Date().toISOString() })
    .eq("id", alertaId)
    .is("leida_at", null);

  if (error) return { ok: false, error: error.message };
  revalidatePath("/alertas");
  return { ok: true };
}

export async function marcarTodasLeidas(): Promise<ResultadoAlerta> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "No hay un espacio activo." };

  const { error } = await supabase
    .from("alertas_generadas")
    .update({ leida_at: new Date().toISOString() })
    .eq("espacio_id", espacioId)
    .eq("estado", "activo")
    .is("leida_at", null);

  if (error) return { ok: false, error: error.message };
  revalidatePath("/alertas");
  return { ok: true };
}

/** Archiva una alerta que el usuario no quiere volver a ver. */
export async function descartarAlerta(alertaId: string): Promise<ResultadoAlerta> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("alertas_generadas")
    .update({
      estado: "archivado",
      fecha_estado: new Date().toISOString(),
      motivo_estado: "Descartada por el usuario",
    })
    .eq("id", alertaId);

  if (error) return { ok: false, error: error.message };
  revalidatePath("/alertas");
  return { ok: true };
}

// ── Suscripciones push ───────────────────────────────────────────────────

export interface SuscripcionPayload {
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string;
}

/**
 * Guarda la suscripción push del navegador actual.
 *
 * `upsert` por endpoint: el navegador puede devolver el mismo endpoint tras
 * reinstalar la PWA, y un insert a secas chocaría con el índice único dejando
 * al usuario sin notificaciones y con un error incomprensible.
 */
export async function guardarSuscripcionPush(
  payload: SuscripcionPayload,
): Promise<ResultadoAlerta> {
  const supabase = await createClient();

  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "No hay un espacio activo." };

  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Sesión no válida." };

  const { error } = await supabase.from("suscripciones_push").upsert(
    {
      espacio_id: espacioId,
      usuario_id: auth.user.id,
      endpoint: payload.endpoint,
      p256dh: payload.p256dh,
      auth: payload.auth,
      user_agent: payload.userAgent?.slice(0, 300) ?? null,
      // Reactiva un endpoint que se había retirado por fallos: si el navegador
      // lo vuelve a ofrecer, es que funciona otra vez.
      estado: "activo",
      fallos_consecutivos: 0,
    },
    { onConflict: "endpoint" },
  );

  if (error) return { ok: false, error: `No se pudo activar: ${error.message}` };
  return { ok: true };
}

export async function eliminarSuscripcionPush(endpoint: string): Promise<ResultadoAlerta> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("suscripciones_push")
    .update({
      estado: "anulado",
      fecha_estado: new Date().toISOString(),
      motivo_estado: "Desactivada por el usuario",
    })
    .eq("endpoint", endpoint);

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/** ¿Este navegador ya está suscrito? Para pintar el interruptor sin parpadeo. */
export async function tieneSuscripcionActiva(endpoint: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("suscripciones_push")
    .select("id")
    .eq("endpoint", endpoint)
    .eq("estado", "activo")
    .maybeSingle();

  return !!data;
}
