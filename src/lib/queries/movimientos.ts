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
  /** Plantilla que lo generó, si nació de una programación (§5.1.3). */
  plantilla_recurrente_id: string | null;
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
      "id,tipo,fecha,monto::text,descripcion,notas,categoria_id,cuenta_origen_id,cuenta_destino_id,tarjeta_id,es_hormiga,es_extraordinario,conciliado,plantilla_recurrente_id",
    )
    .eq("estado", "activo")
    .order("fecha", { ascending: false })
    .limit(limite);
  if (error) throw new Error(`getMovimientos: ${error.message}`);
  return data ?? [];
}

/**
 * Una "pata" (débito o crédito) de `v_libro_movimientos` (§5.8.5) — un
 * movimiento puede producir 1 o 2 filas (una por cuenta afectada; una
 * transferencia interna aparece como débito en origen y crédito en destino).
 * `debito`/`credito`/`saldo_resultante` llegan como texto (NUMERIC), igual
 * que `monto` en `MovimientoDB`.
 */
export interface LibroMovimientoDB {
  movimiento_id: string;
  cuenta_id: string;
  fecha: string;
  tipo: string;
  descripcion: string | null;
  categoria_id: string | null;
  debito: string | null;
  credito: string | null;
  conciliado: boolean;
  fecha_conciliacion: string | null;
  saldo_resultante: string;
}

/**
 * Libro de movimientos (Modo Avanzado, §5.8.5) — lee directo de la vista, que
 * ya aplica RLS vía `security_invoker` (0006). Un solo dato (`efecto_contable`
 * ya definido desde 5.1.2) alimenta esta vista y el resumen del Modo Simple:
 * no hay lógica de negocio duplicada aquí, solo lectura + cast a texto.
 */
export async function getLibroMovimientos(limite = 500): Promise<LibroMovimientoDB[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("v_libro_movimientos")
    .select(
      "movimiento_id,cuenta_id,fecha,tipo,descripcion,categoria_id,debito::text,credito::text,conciliado,fecha_conciliacion,saldo_resultante::text",
    )
    .order("fecha", { ascending: false })
    .limit(limite);
  if (error) throw new Error(`getLibroMovimientos: ${error.message}`);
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
 * Conciliación por línea (§5.8.5, extiende la conciliación agregada de
 * 5.8.3): marca/desmarca un movimiento como `conciliado` y registra la fecha.
 * Es metadata, no cambia montos ni saldos, pero pasa por la misma guardia de
 * periodo cerrado que editar/anular -- el trigger de BD (20260723234000)
 * bloquea igual cualquier UPDATE sobre un movimiento de un periodo cerrado,
 * sin distinguir qué columna cambia.
 */
export async function toggleConciliadoAction(
  id: string,
  conciliado: boolean,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "Sin espacio activo" };

  const existente = await obtenerMovimientoActivo(espacioId, id);
  if (!existente) return { ok: false, error: "Movimiento no encontrado." };

  const periodos = await getPeriodosCerrados();
  if (estaEnPeriodoCerrado(existente.fecha, periodos)) {
    return { ok: false, error: MENSAJE_PERIODO_CERRADO };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("movimientos")
    .update({
      conciliado,
      fecha_conciliacion: conciliado ? new Date().toISOString() : null,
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

// ── Papelera ──────────────────────────────────────────────────────────────

/**
 * Movimiento anulado (§5.19): mismos campos base que `MovimientoDB` más el
 * rastro de la anulación (cuándo y por qué) -- la papelera existe para que
 * "anular" nunca se sienta como "borrar".
 */
export interface MovimientoAnuladoDB extends MovimientoDB {
  fecha_estado: string | null;
  motivo_estado: string | null;
}

/** Movimientos anulados del espacio, más recientes primero (la "papelera"). */
export async function getMovimientosAnulados(limite = 200): Promise<MovimientoAnuladoDB[]> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return [];

  const { data, error } = await supabase
    .from("movimientos")
    .select(
      "id,tipo,fecha,monto::text,descripcion,notas,categoria_id,cuenta_origen_id,cuenta_destino_id,tarjeta_id,es_hormiga,es_extraordinario,conciliado,plantilla_recurrente_id,fecha_estado,motivo_estado",
    )
    .eq("espacio_id", espacioId)
    .eq("estado", "anulado")
    .order("fecha_estado", { ascending: false })
    .limit(limite);
  if (error) throw new Error(`getMovimientosAnulados: ${error.message}`);
  return data ?? [];
}

/**
 * Restaura un movimiento anulado (vuelve a `estado='activo'`). El trigger de
 * saldo de la BD (0006/0010/0011) reaplica su efecto automáticamente al ver
 * el UPDATE -- mismo criterio que editar/anular, ningún cálculo paralelo
 * aquí. Bloqueado en periodo cerrado igual que el resto de las acciones
 * sobre movimientos -- restaurar uno viejo no debería ser la puerta trasera
 * para saltarse esa regla.
 *
 * No se ofrece borrado definitivo automático (ej. a los 30 días) todavía --
 * documentado como pendiente explícito, no una omisión silenciosa.
 */
export async function restaurarMovimientoAction(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "Sin espacio activo" };

  const existente = await obtenerMovimientoActivo(espacioId, id);
  if (!existente) return { ok: false, error: "Movimiento no encontrado." };
  if (existente.estado !== "anulado") return { ok: false, error: "Este movimiento no está en la papelera." };

  const periodos = await getPeriodosCerrados();
  if (estaEnPeriodoCerrado(existente.fecha, periodos)) {
    return { ok: false, error: MENSAJE_PERIODO_CERRADO };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("movimientos")
    .update({ estado: "activo", fecha_estado: new Date().toISOString(), motivo_estado: null })
    .eq("id", id);
  if (error) return { ok: false, error: error.message };

  revalidarTodo();
  return { ok: true };
}
