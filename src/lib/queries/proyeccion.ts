"use server";

import { createClient } from "@/lib/supabase/server";
import { getEspacioId, getZonaHorariaEspacio } from "./espacio";
import { hoyEnZona } from "@/lib/zona-horaria";
import {
  proyectarFlujo,
  mesesFuturos,
  MESES_PROYECCION,
  VENTANA_PROMEDIO,
  type ProyeccionFlujo,
  type RecurrenteMensual,
  type EventoProyectado,
} from "@/lib/proyeccion";
import { sumarSaldosPorMoneda } from "@/lib/money";

/**
 * Lectura de la proyección de flujo de caja (§5.12).
 *
 * Reparto de responsabilidades, deliberado:
 *
 *   SQL   — cuándo toca cada recurrencia (`fn_proyeccion_recurrentes`, que a su
 *           vez usa `fn_proximas_ocurrencias`) y el promedio móvil de los
 *           gastos no recurrentes.
 *   Este  — reunir los insumos.
 *   Puro  — `proyectarFlujo()` en `lib/proyeccion.ts`, testeado con Vitest.
 *
 * Aquí no se calcula nada: si aparece aritmética en este archivo, está en el
 * sitio equivocado.
 */

export async function getProyeccionFlujo(
  meses: number = MESES_PROYECCION,
): Promise<ProyeccionFlujo | null> {
  const espacioId = await getEspacioId();
  if (!espacioId) return null;

  const supabase = await createClient();

  const [recurrentesRes, promedioRes, cuentasRes] = await Promise.all([
    supabase.rpc("fn_proyeccion_recurrentes", { p_espacio_id: espacioId, p_meses: meses }),
    supabase.rpc("fn_gasto_variable_promedio", {
      p_espacio_id: espacioId,
      p_ventana_meses: VENTANA_PROMEDIO,
    }),
    // `::text` en el saldo: PostgREST serializa NUMERIC como float por defecto,
    // y eso está prohibido para dinero. Mismo contrato que el resto de la capa.
    supabase
      .from("cuentas")
      .select("saldo_actual::text, moneda:monedas(codigo_iso)")
      .eq("espacio_id", espacioId)
      .eq("estado", "activo")
      .in("tipo", ["bancaria", "efectivo", "billetera_digital"]),
  ]);

  if (recurrentesRes.error) throw new Error(recurrentesRes.error.message);

  const recurrentes: RecurrenteMensual[] = (recurrentesRes.data ?? []).map(
    (r: { mes: string; tipo: string; total: number | string }) => ({
      mes: r.mes,
      tipo: r.tipo as "ingreso" | "gasto",
      // `sum()` de una función SQL llega como número por PostgREST; se
      // normaliza a string con dos decimales antes de cruzar a `money.ts`.
      total: typeof r.total === "string" ? r.total : r.total.toFixed(2),
    }),
  );

  const promedioFila = (promedioRes.data ?? [])[0] as
    | { promedio: number | string; meses_con_datos: number }
    | undefined;

  const promedioGastoVariable =
    promedioFila === undefined
      ? "0.00"
      : typeof promedioFila.promedio === "string"
        ? promedioFila.promedio
        : promedioFila.promedio.toFixed(2);

  const filasCuenta = (cuentasRes.data ?? []) as unknown as {
    saldo_actual: string;
    moneda: { codigo_iso: string } | null;
  }[];

  // Multimoneda: se agrupa por moneda y se proyecta sobre la principal. Sumar
  // pesos con dólares sin tasa daría un número que no significa nada — misma
  // decisión que el resto de la capa de lectura (doc 5.8.2).
  const { total: saldoInicial } = sumarSaldosPorMoneda(filasCuenta);

  return proyectarFlujo({
    meses: mesesFuturos(hoyEnZona(await getZonaHorariaEspacio()), meses),
    saldoInicial,
    recurrentes,
    promedioGastoVariable,
    mesesHistorial: promedioFila?.meses_con_datos ?? 0,
    eventos: await getEventosConocidos(espacioId),
  });
}

/**
 * Eventos conocidos con fecha: el tercer sumando de §5.12.
 *
 * Hoy solo cubre los sinking funds que vencen dentro del horizonte. Las cuotas
 * que terminan (el otro ejemplo del documento) necesitan la tabla de
 * amortización proyectada mes a mes, y meterlas a medias produciría un evento
 * con fecha inventada. Se añaden cuando se lean de `deuda_amortizacion_cuotas`,
 * no antes.
 */
async function getEventosConocidos(espacioId: string): Promise<EventoProyectado[]> {
  const supabase = await createClient();

  const { data } = await supabase
    .from("objetivos_ahorro")
    .select("nombre, fecha_objetivo, monto_objetivo::text, tipo")
    .eq("espacio_id", espacioId)
    .eq("estado", "activo")
    .eq("tipo", "sinking_fund")
    .not("fecha_objetivo", "is", null);

  const filas = (data ?? []) as unknown as {
    nombre: string;
    fecha_objetivo: string;
    monto_objetivo: string;
  }[];

  return filas.map((f) => ({
    mes: f.fecha_objetivo.slice(0, 7),
    descripcion: f.nombre,
    // Un sinking fund que vence es una SALIDA: el dinero se aparta durante
    // meses precisamente para gastarlo ese mes.
    monto: `-${f.monto_objetivo}`,
  }));
}
