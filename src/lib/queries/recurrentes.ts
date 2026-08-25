"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { getEspacioId } from "./espacio";

/**
 * Plantillas recurrentes (§5.1.3).
 *
 * Toda la aritmética de fechas vive en SQL (`fn_sumar_periodo`,
 * `fn_proximas_ocurrencias`, migración 20260823153000). Este módulo NO
 * recalcula recurrencias: si lo hiciera, habría dos motores de fechas que
 * divergirían en el primer 31 de enero — justo la lógica de cálculo paralela
 * que el proyecto prohíbe. Aquí solo se leen, se crean y se confirman.
 */

export type Frecuencia =
  | "diaria"
  | "semanal"
  | "quincenal"
  | "mensual"
  | "bimestral"
  | "trimestral"
  | "semestral"
  | "anual";

export type ModoGeneracion = "automatica" | "sugerida";

export interface PlantillaRecurrenteDB {
  id: string;
  tipo: string;
  descripcion: string;
  monto: string; // NUMERIC exacto
  frecuencia: Frecuencia;
  intervalo: number;
  dia_mes: number | null;
  dia_semana: number | null;
  fecha_inicio: string;
  fecha_fin: string | null;
  proxima_fecha: string;
  modo_generacion: ModoGeneracion;
  activa: boolean;
  es_hormiga: boolean;
  es_extraordinario: boolean;
  categoria_id: string | null;
  cuenta_origen_id: string | null;
  cuenta_destino_id: string | null;
  tarjeta_id: string | null;
  categoria: { nombre: string; icono: string | null; color: string | null } | null;
  cuenta_origen: { nombre: string } | null;
  cuenta_destino: { nombre: string } | null;
}

export type ResultadoRecurrente = { ok: true } | { ok: false; error: string };

const SELECT_PLANTILLA = `
  id,tipo,descripcion,monto::text,frecuencia,intervalo,dia_mes,dia_semana,
  fecha_inicio,fecha_fin,proxima_fecha,modo_generacion,activa,
  es_hormiga,es_extraordinario,categoria_id,cuenta_origen_id,cuenta_destino_id,tarjeta_id,
  categoria:categoria_id(nombre,icono,color),
  cuenta_origen:cuenta_origen_id(nombre),
  cuenta_destino:cuenta_destino_id(nombre)
`;

export async function getPlantillasRecurrentes(): Promise<PlantillaRecurrenteDB[]> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return [];

  const { data, error } = await supabase
    .from("plantillas_recurrentes")
    .select(SELECT_PLANTILLA)
    .eq("espacio_id", espacioId)
    .eq("estado", "activo")
    .order("proxima_fecha");

  if (error) throw new Error(`getPlantillasRecurrentes: ${error.message}`);
  return (data ?? []) as unknown as PlantillaRecurrenteDB[];
}

/**
 * Dispara la generación de lo vencido para el espacio actual.
 *
 * Se llama al abrir la pantalla de Programadas además del trabajo nocturno de
 * pg_cron: una plantilla que venció ayer debe aparecer en cuanto el usuario
 * entra, no a las 11 de la noche.
 */
export async function generarRecurrentesPendientes(): Promise<number> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return 0;

  const { data, error } = await supabase.rpc("fn_generar_movimientos_recurrentes", {
    p_espacio_id: espacioId,
  });

  // Un fallo aquí no debe tumbar la pantalla: se informa como "0 generados" y
  // la lista se muestra igual. El trabajo nocturno lo reintentará.
  if (error) return 0;
  return typeof data === "number" ? data : 0;
}

/** Próximas ocurrencias proyectadas por SQL, para el calendario. */
export async function getProximasOcurrencias(
  plantillaId: string,
  cantidad = 6,
): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("fn_proximas_ocurrencias", {
    p_plantilla_id: plantillaId,
    p_cantidad: cantidad,
  });

  if (error) return [];
  return ((data ?? []) as Array<{ fecha: string } | string>).map((f) =>
    typeof f === "string" ? f : f.fecha,
  );
}

export interface NuevaPlantillaPayload {
  tipo: string;
  descripcion: string;
  monto: string;
  frecuencia: Frecuencia;
  intervalo: number;
  fechaInicio: string;
  fechaFin?: string | null;
  modoGeneracion: ModoGeneracion;
  categoriaId?: string | null;
  cuentaOrigenId?: string | null;
  cuentaDestinoId?: string | null;
  tarjetaId?: string | null;
  esHormiga?: boolean;
}

/** Frecuencias que se anclan a un día del mes. */
const FRECUENCIAS_MENSUALES: Frecuencia[] = [
  "mensual",
  "bimestral",
  "trimestral",
  "semestral",
  "anual",
];

export async function crearPlantillaRecurrente(
  payload: NuevaPlantillaPayload,
): Promise<ResultadoRecurrente> {
  const supabase = await createClient();

  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "No hay un espacio activo." };

  if (!payload.descripcion.trim()) {
    return { ok: false, error: "Ponle un nombre para reconocerla después." };
  }

  if (!/^\d{1,12}(\.\d{1,2})?$/.test(payload.monto.trim()) || Number(payload.monto) <= 0) {
    return { ok: false, error: "El monto debe ser mayor que cero." };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(payload.fechaInicio)) {
    return { ok: false, error: "La fecha de inicio no es válida." };
  }

  if (payload.tipo === "pago_deuda") {
    // La restricción también existe en la base; se repite aquí para dar un
    // motivo en vez de un error de constraint.
    return {
      ok: false,
      error:
        "Los pagos de deuda no se programan: el reparto entre interés y capital cambia en cada cuota.",
    };
  }

  const anclaMes = FRECUENCIAS_MENSUALES.includes(payload.frecuencia)
    ? Number(payload.fechaInicio.slice(8, 10))
    : null;

  const { error } = await supabase.from("plantillas_recurrentes").insert({
    espacio_id: espacioId,
    tipo: payload.tipo,
    descripcion: payload.descripcion.trim(),
    monto: payload.monto.trim(),
    categoria_id: payload.categoriaId || null,
    cuenta_origen_id: payload.cuentaOrigenId || null,
    cuenta_destino_id: payload.cuentaDestinoId || null,
    tarjeta_id: payload.tarjetaId || null,
    es_hormiga: payload.esHormiga ?? false,
    frecuencia: payload.frecuencia,
    intervalo: payload.intervalo,
    dia_mes: anclaMes,
    fecha_inicio: payload.fechaInicio,
    fecha_fin: payload.fechaFin || null,
    // La primera ocurrencia es la propia fecha de inicio.
    proxima_fecha: payload.fechaInicio,
    modo_generacion: payload.modoGeneracion,
  });

  if (error) return { ok: false, error: `No se pudo crear la programación: ${error.message}` };

  revalidatePath("/transacciones/programadas");
  revalidatePath("/transacciones");
  return { ok: true };
}

/**
 * Confirma una ocurrencia sugerida: crea el movimiento y avanza la plantilla.
 *
 * El monto es un parámetro y no se toma de la plantilla a propósito: el sentido
 * de 'sugerida' es justo que el importe real difiere (la factura de la luz de
 * este mes no es la del mes pasado). La plantilla conserva su monto como
 * referencia para la próxima sugerencia.
 */
export async function confirmarOcurrencia(
  plantillaId: string,
  montoReal: string,
): Promise<ResultadoRecurrente> {
  const supabase = await createClient();

  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "No hay un espacio activo." };

  if (!/^\d{1,12}(\.\d{1,2})?$/.test(montoReal.trim()) || Number(montoReal) <= 0) {
    return { ok: false, error: "El monto debe ser mayor que cero." };
  }

  // Una sola llamada, no tres. Antes esto insertaba el movimiento, pedía la
  // fecha siguiente y actualizaba la plantilla por separado; si algo fallaba
  // entre medias, el movimiento quedaba registrado y la plantilla sin avanzar,
  // así que la sugerencia seguía pendiente y confirmarla otra vez creaba un
  // movimiento duplicado. `fn_confirmar_ocurrencia` hace las dos cosas en una
  // transacción, con `for update` sobre la plantilla.
  //
  // El monto viaja como STRING hasta el borde: PostgREST lo entrega a un
  // parámetro `numeric` sin pasar por el float de JavaScript.
  const { error } = await supabase.rpc("fn_confirmar_ocurrencia", {
    p_plantilla_id: plantillaId,
    p_monto: montoReal.trim(),
  });

  if (error) {
    return { ok: false, error: `No se pudo registrar el movimiento: ${error.message}` };
  }

  revalidatePath("/transacciones/programadas");
  revalidatePath("/transacciones");
  return { ok: true };
}

/** Pausa o reanuda una programación sin perderla. */
export async function alternarPlantilla(
  plantillaId: string,
  activa: boolean,
): Promise<ResultadoRecurrente> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("plantillas_recurrentes")
    .update({ activa })
    .eq("id", plantillaId);

  if (error) return { ok: false, error: `No se pudo actualizar: ${error.message}` };

  revalidatePath("/transacciones/programadas");
  return { ok: true };
}

/** Retira una programación. Soft delete: los movimientos que ya generó siguen ahí. */
export async function eliminarPlantilla(plantillaId: string): Promise<ResultadoRecurrente> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("plantillas_recurrentes")
    .update({
      estado: "anulado",
      activa: false,
      fecha_estado: new Date().toISOString(),
      motivo_estado: "Retirada por el usuario",
    })
    .eq("id", plantillaId);

  if (error) return { ok: false, error: `No se pudo retirar: ${error.message}` };

  revalidatePath("/transacciones/programadas");
  return { ok: true };
}
