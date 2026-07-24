"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { getEspacioId } from "./espacio";
import { parseMontoInput, dineroToNumericString } from "@/lib/money";
import { movimientoSchema } from "@/lib/validation/movimiento";
import { estaEnPeriodoCerrado, type RangoPeriodoCerrado } from "@/lib/cierre";
import { puedeEditarseTipo, construirCuentasPorTipo } from "@/lib/movimiento-edicion";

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

/**
 * Periodos ya cerrados del espacio (§5.19). Se usa tanto para bloquear
 * edición/anulación en el servidor como para deshabilitar esas acciones en la
 * UI de Transacciones — misma fuente, sin duplicar la consulta.
 */
export async function getPeriodosCerrados(): Promise<RangoPeriodoCerrado[]> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return [];

  const { data, error } = await supabase
    .from("periodos_cierre")
    .select("fecha_inicio,fecha_fin")
    .eq("espacio_id", espacioId)
    .eq("estado_cierre", "cerrado")
    .eq("estado", "activo");

  if (error || !data) return [];
  return data.map((p) => ({ fechaInicio: p.fecha_inicio, fechaFin: p.fecha_fin }));
}

const REVALIDAR_PATHS = ["/transacciones", "/dashboard", "/cuentas", "/deudas", "/patrimonio", "/flujo"];

function revalidarTodo() {
  for (const p of REVALIDAR_PATHS) revalidatePath(p);
}

async function obtenerMovimientoActivo(espacioId: string, id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("movimientos")
    .select("id,tipo,fecha,estado")
    .eq("id", id)
    .eq("espacio_id", espacioId)
    .maybeSingle();
  if (error || !data) return null;
  return data as { id: string; tipo: string; fecha: string; estado: string };
}

const MENSAJE_PERIODO_CERRADO =
  "Este movimiento pertenece a un periodo ya cerrado. No se puede editar ni anular sin reabrir el periodo primero.";

/**
 * Anulación (soft delete, §5.19) — nunca DELETE físico. El efecto en saldo
 * (cuenta, deuda, tarjeta) lo revierte automáticamente el trigger de la BD al
 * ver `estado` pasar de 'activo' a otra cosa; este código solo decide SI se
 * puede anular y aplica el cambio de estado.
 */
export async function anularMovimientoAction(
  id: string,
  motivo?: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "Sin espacio activo" };

  const existente = await obtenerMovimientoActivo(espacioId, id);
  if (!existente) return { ok: false, error: "Movimiento no encontrado." };
  if (existente.estado !== "activo") return { ok: false, error: "Este movimiento ya está anulado." };

  const periodos = await getPeriodosCerrados();
  if (estaEnPeriodoCerrado(existente.fecha, periodos)) {
    return { ok: false, error: MENSAJE_PERIODO_CERRADO };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("movimientos")
    .update({
      estado: "anulado",
      fecha_estado: new Date().toISOString(),
      motivo_estado: motivo?.trim() || "Anulado por el usuario",
    })
    .eq("id", id);

  if (error) return { ok: false, error: error.message };

  revalidarTodo();
  return { ok: true };
}

/**
 * Edición de movimiento. El tipo NO es editable (cambiar el tipo cambia por
 * completo cómo se contabiliza — el camino es anular + crear uno nuevo), y
 * `pago_deuda` no se puede editar en absoluto (ver `puedeEditarseTipo`).
 * Reutiliza `movimientoSchema` (mismo Zod que la creación) — sin duplicar
 * reglas de validación. El efecto en saldo lo revierte/reaplica el trigger de
 * la BD al ver el UPDATE, igual que en la anulación.
 */
export async function editarMovimientoAction(
  id: string,
  input: unknown,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "Sin espacio activo" };

  const existente = await obtenerMovimientoActivo(espacioId, id);
  if (!existente) return { ok: false, error: "Movimiento no encontrado." };
  if (existente.estado !== "activo") return { ok: false, error: "Este movimiento está anulado; no se puede editar." };
  if (!puedeEditarseTipo(existente.tipo)) {
    return { ok: false, error: "Los pagos de deuda no se pueden editar. Anúlalo y registra uno nuevo." };
  }

  const parsed = movimientoSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  }
  const d = parsed.data;

  if (d.tipo !== existente.tipo) {
    return { ok: false, error: "El tipo de movimiento no se puede cambiar. Anula este y crea uno nuevo del tipo correcto." };
  }
  if (d.tipo === "pago_deuda") {
    // Inalcanzable en la práctica (bloqueado arriba por existente.tipo), pero
    // el schema lo admite como variante -- guardia defensiva explícita.
    return { ok: false, error: "Los pagos de deuda no se pueden editar. Anúlalo y registra uno nuevo." };
  }
  if (d.tipo === "transferencia_interna" && d.cuentaOrigenId === d.cuentaDestinoId) {
    return { ok: false, error: "La cuenta origen y destino deben ser distintas." };
  }

  const periodos = await getPeriodosCerrados();
  if (estaEnPeriodoCerrado(existente.fecha, periodos)) {
    return { ok: false, error: MENSAJE_PERIODO_CERRADO };
  }
  const nuevaFecha = d.fecha ?? existente.fecha;
  if (estaEnPeriodoCerrado(nuevaFecha, periodos)) {
    return { ok: false, error: "No se puede mover este movimiento a un periodo ya cerrado." };
  }

  let montoNumeric: string;
  try {
    montoNumeric = dineroToNumericString(parseMontoInput(d.monto, "DOP"));
  } catch {
    return { ok: false, error: "Monto inválido." };
  }

  const cuentas = construirCuentasPorTipo(d.tipo, {
    cuentaOrigenId: "cuentaOrigenId" in d ? d.cuentaOrigenId : null,
    cuentaDestinoId: "cuentaDestinoId" in d ? d.cuentaDestinoId : null,
    tarjetaId: "tarjetaId" in d ? d.tarjetaId : null,
  });

  const fila: Record<string, unknown> = {
    monto: montoNumeric,
    descripcion: d.descripcion ?? null,
    notas: d.notas ?? null,
    categoria_id: d.categoriaId ?? null,
    es_hormiga: d.esHormiga ?? false,
    es_extraordinario: d.esExtraordinario ?? false,
    conciliado: d.conciliado ?? false,
    cuenta_origen_id: cuentas.cuenta_origen_id,
    cuenta_destino_id: cuentas.cuenta_destino_id,
    tarjeta_id: cuentas.tarjeta_id,
  };
  if (d.fecha) fila.fecha = d.fecha;

  const supabase = await createClient();
  const { error } = await supabase.from("movimientos").update(fila).eq("id", id);
  if (error) {
    console.error("[editarMovimientoAction] update:", error.message);
    return { ok: false, error: "No se pudo actualizar el movimiento. Revisa los datos." };
  }

  revalidarTodo();
  return { ok: true };
}
