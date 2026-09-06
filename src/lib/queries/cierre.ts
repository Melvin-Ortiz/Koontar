"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { getEspacioId } from "./espacio";
import { getResumenMes, getPatrimonioReal, rangoMes } from "./resumen";
import { getDeudas } from "./deudas";
import { getCuentas } from "./cuentas";
import { getPresupuestoLineas } from "./presupuesto";
import { getPromedioAcumulado } from "./kpi";
import { numericStringToDinero, sumarMontos, restarMontos, dineroToNumericString } from "@/lib/money";
import type { CodigoMoneda } from "@/lib/format";
import { normalizarReflexion } from "@/lib/kakeibo-reflexion";
import {
  periodoMensual,
  validarPeriodoCierre,
  decidirEjecucionCierre,
  calcularSnapshotCierre,
  calcularKpisCierre,
  type KpiSnapshotItem,
} from "@/lib/cierre";

// ── Lectura de históricos ────────────────────────────────────────────────

export interface CierreHistorico {
  id: string;
  fechaFin: string;
  patrimonioNeto: string;
  activosTotal: string;
  pasivosTotal: string;
  balanceMes: string | null;
  scoreSalud: number | null;
  /**
   * La reflexión Kakeibo de ese mes, si se contestó.
   *
   * Se devuelve para que se pueda LEER. Un checklist que se rellena y no se
   * vuelve a ver es un formulario que no sirve para nada: el método Kakeibo
   * funciona por comparación con lo que uno se dijo el mes pasado.
   */
  kakeiboReflexion: unknown;
}

/**
 * Cierres mensuales ya ejecutados, con su snapshot de patrimonio y KPIs.
 *
 * Dos queries planas + join en memoria en vez de un solo select con recursos
 * embebidos: desde que un periodo reabierto puede recerrarse (§5.19),
 * `patrimonio_snapshots`/`kpi_valores_snapshot` pueden tener más de una fila
 * por `cierre_mensual_id` (la vieja anulada + la nueva activa) -- filtrar
 * `estado='activo'` en cada tabla por separado es más explícito y menos
 * propenso a error que depender de cómo PostgREST filtra un embed anidado.
 */
export async function getCierresHistoricos(): Promise<CierreHistorico[]> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return [];

  const { data: periodos, error } = await supabase
    .from("periodos_cierre")
    .select("id,fecha_fin,kakeibo_reflexion")
    .eq("espacio_id", espacioId)
    .eq("estado_cierre", "cerrado")
    .eq("estado", "activo")
    .order("fecha_fin", { ascending: true });

  if (error || !periodos || periodos.length === 0) return [];
  const periodoIds = periodos.map((p) => p.id as string);

  const [{ data: snapshots }, { data: kpis }] = await Promise.all([
    supabase
      .from("patrimonio_snapshots")
      .select("cierre_mensual_id,total_activos::text,total_pasivos::text,patrimonio_neto::text")
      .in("cierre_mensual_id", periodoIds)
      .eq("estado", "activo"),
    supabase
      .from("kpi_valores_snapshot")
      .select("cierre_mensual_id,kpi_codigo,valor::text")
      .in("cierre_mensual_id", periodoIds)
      .eq("estado", "activo"),
  ]);

  type SnapshotFila = { cierre_mensual_id: string; total_activos: string; total_pasivos: string; patrimonio_neto: string };
  type KpiFila = { cierre_mensual_id: string; kpi_codigo: string; valor: string };

  const snapshotPorPeriodo = new Map(
    ((snapshots ?? []) as unknown as SnapshotFila[]).map((s) => [s.cierre_mensual_id, s]),
  );
  const kpisPorPeriodo = new Map<string, KpiFila[]>();
  for (const k of (kpis ?? []) as unknown as KpiFila[]) {
    const arr = kpisPorPeriodo.get(k.cierre_mensual_id) ?? [];
    arr.push(k);
    kpisPorPeriodo.set(k.cierre_mensual_id, arr);
  }

  return periodos.map((p) => {
    const snap = snapshotPorPeriodo.get(p.id as string);
    const kpisPeriodo = kpisPorPeriodo.get(p.id as string) ?? [];
    const balance = kpisPeriodo.find((k) => k.kpi_codigo === "balance_mes")?.valor ?? null;
    const score = kpisPeriodo.find((k) => k.kpi_codigo === "score_salud")?.valor ?? null;
    return {
      id: p.id as string,
      fechaFin: p.fecha_fin as string,
      patrimonioNeto: snap?.patrimonio_neto ?? "0.00",
      activosTotal: snap?.total_activos ?? "0.00",
      pasivosTotal: snap?.total_pasivos ?? "0.00",
      balanceMes: balance,
      scoreSalud: score ? Math.round(Number(score)) : null,
      kakeiboReflexion: (p as { kakeibo_reflexion?: unknown }).kakeibo_reflexion ?? null,
    };
  });
}

// ── Construcción de datos del cierre (compartida entre preview y ejecución) ──

interface PeriodoExistenteDB {
  id: string;
  estado_cierre: "abierto" | "cerrado";
  kakeibo_reflexion: unknown;
}

/**
 * ¿Corre el checklist Kakeibo al cerrar? (§5.19, paso 2: "si está activo".)
 *
 * Se leen las dos tablas de parámetros y se resuelve la precedencia aquí en vez
 * de llamar a `fn_parametro_booleano`: esa función es `SECURITY DEFINER` y está
 * revocada para el cliente desde `20260905006000`, porque leía
 * `parametros_espacio` de cualquier espacio. Leyendo las tablas directamente, la
 * RLS hace el trabajo. Es el mismo patrón que `referenciasHormiga` en
 * `queries/reportes.ts`.
 *
 * Ante cualquier duda —parámetro borrado del catálogo, valor corrupto— gana
 * `true`: el checklist son cuatro campos opcionales, así que el coste de
 * enseñarlo de más es un vistazo y el de esconderlo es que nadie sepa que
 * existe.
 */
const CLAVE_CHECKLIST_KAKEIBO = "cierre.kakeibo.checklist";

async function checklistKakeiboActivo(espacioId: string): Promise<boolean> {
  const supabase = await createClient();

  const [catalogoRes, espacioRes] = await Promise.all([
    supabase
      .from("parametros_catalogo")
      .select("valor_default")
      .eq("clave", CLAVE_CHECKLIST_KAKEIBO)
      .maybeSingle(),
    supabase
      .from("parametros_espacio")
      .select("valor")
      .eq("espacio_id", espacioId)
      .eq("parametro_clave", CLAVE_CHECKLIST_KAKEIBO)
      .eq("estado", "activo")
      .maybeSingle(),
  ]);

  const propio = (espacioRes.data as { valor: unknown } | null)?.valor;
  const global = (catalogoRes.data as { valor_default: unknown } | null)?.valor_default;
  const elegido = propio ?? global;

  // El jsonb puede volver como booleano o como la cadena "true"/"false" según
  // cómo se sembrara. Solo un `false` explícito lo apaga.
  if (elegido === false || elegido === "false") return false;
  return true;
}

export interface DatosCierre {
  ok: true;
  fechaInicio: string;
  fechaFin: string;
  periodoExistenteId: string | null;
  resumenMes: { ingresos: string; gastos: string; flujo: string };
  patrimonio: { neto: string; activos: string; pasivos: string; detalle: unknown };
  kpis: KpiSnapshotItem[];
  advertencias: string[];
  /** §5.19 paso 2: si este espacio quiere las cuatro preguntas antes de cerrar. */
  kakeiboChecklist: boolean;
  /** Lo ya contestado, si el periodo se está recerrando tras una reapertura. */
  kakeiboReflexion: unknown;
}

export interface DatosCierreError {
  ok: false;
  error: string;
}

async function getFondoEmergenciaDisponible(moneda: CodigoMoneda = "DOP"): Promise<string> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("objetivos_ahorro")
    .select("bolsillo:cuentas!objetivos_ahorro_bolsillo_cuenta_id_fkey(saldo_actual::text)")
    .eq("tipo", "fondo_emergencia")
    .eq("estado", "activo");

  if (error || !data) return "0.00";
  type Fila = { bolsillo: { saldo_actual: string } | null };
  const montos = (data as unknown as Fila[])
    .map((f) => f.bolsillo?.saldo_actual)
    .filter((v): v is string => !!v);

  return montos.length ? dineroToNumericString(sumarMontos(montos.map((m) => numericStringToDinero(m, moneda)))) : "0.00";
}

async function getCuotasMensualesTotal(moneda: CodigoMoneda = "DOP"): Promise<string> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("deudas")
    .select("cuota_fija::text")
    .eq("estado", "activo")
    .not("cuota_fija", "is", null);

  if (error || !data) return "0.00";
  const montos = (data as unknown as { cuota_fija: string }[]).map((d) => d.cuota_fija);
  return montos.length ? dineroToNumericString(sumarMontos(montos.map((m) => numericStringToDinero(m, moneda)))) : "0.00";
}

/**
 * Saldos y límites de las tarjetas, para el KPI #4★ de §5.11.
 *
 * Se leen juntos y de una vez porque la utilización es un ratio entre los dos:
 * traerlos por separado abriría la puerta a calcularla con un numerador de una
 * consulta y un denominador de otra.
 *
 * Un límite `null` no se cuenta como cero en el denominador y sí se cuenta su
 * saldo en el numerador. Es deliberado: una tarjeta sin límite declarado es
 * deuda revolvente cuya presión no se puede medir, y meterla solo en el
 * numerador hace que la utilización salga alta —que es la verdad— en vez de
 * repartirse contra un límite que nadie sabe.
 */
async function getTarjetasSaldoYLimite(
  moneda: CodigoMoneda = "DOP",
): Promise<{ saldos: string; limites: string }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tarjetas_credito")
    .select("limite_credito::text,deuda:deudas!tarjetas_credito_deuda_id_fkey(saldo_actual::text,estado)")
    .eq("estado", "activo");

  if (error || !data) return { saldos: "0.00", limites: "0.00" };

  type Fila = { limite_credito: string | null; deuda: { saldo_actual: string; estado: string } | null };
  const filas = (data as unknown as Fila[]).filter((f) => f.deuda?.estado === "activo");

  const saldos = filas.map((f) => f.deuda!.saldo_actual);
  const limites = filas.map((f) => f.limite_credito).filter((l): l is string => !!l);

  return {
    saldos: saldos.length
      ? dineroToNumericString(sumarMontos(saldos.map((m) => numericStringToDinero(m, moneda))))
      : "0.00",
    limites: limites.length
      ? dineroToNumericString(sumarMontos(limites.map((m) => numericStringToDinero(m, moneda))))
      : "0.00",
  };
}

/**
 * Presupuestado y gastado del MES QUE SE CIERRA, para el KPI #7★ de §5.11.
 *
 * Se busca el presupuesto por las fechas del periodo y no `getPresupuestoActual()`,
 * que devuelve el del mes en curso: cerrar agosto en septiembre habría medido la
 * disciplina de agosto contra el plan de septiembre. Es el mismo error de
 * "instante contra fecha de calendario" que esta base de código ya se comió tres
 * veces, con otro disfraz.
 *
 * `getPresupuestoLineas` aplica el ajuste de rollover, y así debe ser: el
 * denominador correcto es lo que la línea tenía disponible de verdad ese mes,
 * no lo que se le asignó antes de arrastrar el sobrante del mes anterior.
 */
async function getPresupuestoDelPeriodo(
  fechaInicio: string,
  fechaFin: string,
  moneda: CodigoMoneda = "DOP",
): Promise<{ presupuestado: string; gastado: string } | null> {
  const supabase = await createClient();
  const { data: presupuesto } = await supabase
    .from("presupuestos")
    .select("id")
    .eq("estado", "activo")
    .lte("fecha_inicio", fechaFin)
    .gte("fecha_fin", fechaInicio)
    .order("fecha_inicio", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!presupuesto) return null;

  const lineas = await getPresupuestoLineas(presupuesto.id as string).catch(() => []);
  if (lineas.length === 0) return null;

  const suma = (montos: string[]) =>
    montos.length
      ? dineroToNumericString(sumarMontos(montos.map((m) => numericStringToDinero(m, moneda))))
      : "0.00";

  return {
    presupuestado: suma(lineas.map((l) => l.monto_presupuestado)),
    gastado: suma(lineas.map((l) => l.monto_real)),
  };
}

async function getConciliacionPendienteCount(anio: number, mes: number): Promise<number> {
  const supabase = await createClient();
  const { desde, hasta } = rangoMes(anio, mes);
  const { count } = await supabase
    .from("movimientos")
    .select("id", { count: "exact", head: true })
    .eq("estado", "activo")
    .eq("conciliado", false)
    .gte("fecha", desde)
    .lt("fecha", hasta);
  return count ?? 0;
}

/**
 * Reúne todo lo que necesita el cierre mensual (§5.19: conciliación, snapshot
 * de patrimonio/KPIs/saldos) reutilizando las mismas queries/funciones que ya
 * calculan estos valores en vivo (`resumen.ts`, `kpi.ts`, `cierre.ts`) — sin
 * lógica de cálculo paralela. No escribe nada; sirve tanto para la
 * previsualización como para la ejecución real.
 */
async function construirDatosCierre(anio: number, mes: number): Promise<DatosCierre | DatosCierreError> {
  const validacion = validarPeriodoCierre(anio, mes);
  if (!validacion.valido) return { ok: false, error: validacion.motivo! };

  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "Sin espacio activo" };

  const { fechaInicio, fechaFin } = periodoMensual(anio, mes);
  const supabase = await createClient();

  const { data: periodoExistente } = await supabase
    .from("periodos_cierre")
    .select("id,estado_cierre,kakeibo_reflexion")
    .eq("espacio_id", espacioId)
    .eq("fecha_inicio", fechaInicio)
    .eq("fecha_fin", fechaFin)
    .maybeSingle();

  const decision = decidirEjecucionCierre(
    (periodoExistente as PeriodoExistenteDB | null) && {
      estadoCierre: (periodoExistente as PeriodoExistenteDB).estado_cierre,
    },
  );
  if (!decision.puedeEjecutar) return { ok: false, error: decision.motivo! };

  const [resumen, patrimonio, deudas, cuentas, promedios, fondoEmergenciaStr, cuotasMensualesStr, conciliacionPendiente, tarjetas, presupuestoPeriodo] =
    await Promise.all([
      getResumenMes(anio, mes),
      getPatrimonioReal(),
      getDeudas(),
      getCuentas(),
      getPromedioAcumulado(),
      getFondoEmergenciaDisponible(),
      getCuotasMensualesTotal(),
      getConciliacionPendienteCount(anio, mes),
      getTarjetasSaldoYLimite(),
      getPresupuestoDelPeriodo(fechaInicio, fechaFin),
    ]);

  const deudasMontos = deudas.map((d) => numericStringToDinero(d.saldo_actual, "DOP"));
  const totalDeudaStr = deudasMontos.length ? dineroToNumericString(sumarMontos(deudasMontos)) : "0.00";

  const saldos = cuentas.filter((c) => !c.cuenta_padre_id).map((c) => numericStringToDinero(c.saldo_actual, "DOP"));
  const saldoTotalCuentasStr = saldos.length ? dineroToNumericString(sumarMontos(saldos)) : "0.00";

  const ingresosD = numericStringToDinero(resumen.ingresos, "DOP");
  const gastosD = numericStringToDinero(resumen.gastos, "DOP");
  const patrimonioNetoD = numericStringToDinero(patrimonio.neto, "DOP");
  const activosD = numericStringToDinero(patrimonio.activos, "DOP");
  const pasivosD = numericStringToDinero(patrimonio.pasivos, "DOP");
  const flujoNetoD = restarMontos(ingresosD, gastosD);

  const snapshot = calcularSnapshotCierre({
    patrimonioNeto: patrimonioNetoD,
    activosTotal: activosD,
    pasivosTotal: pasivosD,
    ingresosMes: ingresosD,
    gastosMes: gastosD,
  });

  // La base del gasto mensual: el promedio histórico si existe, si no el gasto
  // del propio mes. Se elige entre strings exactos y NO se pasa por `Number`
  // para decidir — `Number("0.00") || …` y `"0.00" ? … : …` no significan lo
  // mismo, así que la comparación con cero se hace explícita.
  const esCero = (monto: string) => Number(monto) === 0;
  const gastoMensualBase = !esCero(promedios.promedioGastosMensual)
    ? promedios.promedioGastosMensual
    : resumen.gastos;

  const kpis = calcularKpisCierre({
    flujoNetoMes: flujoNetoD,
    patrimonioNeto: patrimonioNetoD,
    // Montos exactos de `NUMERIC`: la conversión a ratio ocurre dentro de
    // `kpi.ts`, una sola vez y en un solo sitio.
    ingresosMes: resumen.ingresos,
    gastosMes: resumen.gastos,
    cuotasMensuales: cuotasMensualesStr,
    fondoEmergenciaDisponible: fondoEmergenciaStr,
    gastoMensualBase,
    activosTotal: snapshot.activosTotal,
    pasivosTotal: snapshot.pasivosTotal,
    saldosTarjetas: tarjetas.saldos,
    limitesTarjetas: tarjetas.limites,
    presupuestadoMes: presupuestoPeriodo?.presupuestado,
    gastadoPresupuestoMes: presupuestoPeriodo?.gastado,
    hormigaMes: resumen.hormiga,
    saldoTotalCuentas: saldoTotalCuentasStr,
    promedioGastosMensual: promedios.promedioGastosMensual,
    scoreInputs: {
      ingresosMes: resumen.ingresos,
      gastosMes: resumen.gastos,
      flujoMes: resumen.flujo,
      hormigaMes: resumen.hormiga,
      totalDeuda: totalDeudaStr,
      saldoTotalCuentas: saldoTotalCuentasStr,
      // El presupuesto del mes que se cierra, que antes NO se pasaba: la
      // dimensión de presupuesto del score se quedaba siempre en su valor
      // neutro (5 de 10) y el score del cierre salía sistemáticamente peor —o
      // mejor— que el que el usuario veía en el dashboard.
      presupuestadoMes: presupuestoPeriodo?.presupuestado,
      gastadoPresupuestoMes: presupuestoPeriodo?.gastado,
      promedioIngresosMensual: promedios.promedioIngresosMensual,
      promedioGastosMensual: promedios.promedioGastosMensual,
      mesesConDatos: promedios.mesesConDatos,
    },
  });

  const advertencias: string[] = [];
  if (conciliacionPendiente > 0) {
    advertencias.push(
      `${conciliacionPendiente} movimiento(s) de este periodo aún no están conciliados.`,
    );
  }
  // La advertencia "el checklist Kakeibo se omite: esa vista todavía no existe"
  // llevaba aquí desde el 23 jul y dejó de ser cierta el 5 sep, cuando se
  // construyó `/presupuesto/kakeibo`. Ahora el paso 2 de §5.19 se ejecuta.

  const kakeiboChecklist = await checklistKakeiboActivo(espacioId);

  return {
    ok: true,
    fechaInicio,
    fechaFin,
    kakeiboChecklist,
    kakeiboReflexion: (periodoExistente as PeriodoExistenteDB | null)?.kakeibo_reflexion ?? null,
    periodoExistenteId: (periodoExistente as PeriodoExistenteDB | null)?.id ?? null,
    resumenMes: { ingresos: snapshot.ingresosMes, gastos: snapshot.gastosMes, flujo: snapshot.flujoNetoMes },
    patrimonio: {
      neto: snapshot.patrimonioNeto,
      activos: snapshot.activosTotal,
      pasivos: snapshot.pasivosTotal,
      detalle: patrimonio.detalle,
    },
    kpis,
    advertencias,
  };
}

/** Previsualización de lo que el cierre va a guardar — no escribe nada. */
export async function previsualizarCierreAction(
  anio: number,
  mes: number,
): Promise<DatosCierre | DatosCierreError> {
  return construirDatosCierre(anio, mes);
}

// ── Ejecución ─────────────────────────────────────────────────────────────

/**
 * Ejecuta el cierre. `reflexion` es el paso 2 de §5.19: las cuatro preguntas
 * del método Kakeibo, todas opcionales, tal como salen del formulario.
 *
 * Se normalizan aquí y no en el cliente porque `kakeibo_reflexion` es un `jsonb`
 * libre: sin recorte, lo que mande el navegador entra tal cual en la fila del
 * periodo. Contestar nada guarda `null`, no `{}` — "no se contestó" y "se
 * contestó en blanco" no son lo mismo para el histórico.
 */
export async function ejecutarCierreAction(
  anio: number,
  mes: number,
  reflexion?: unknown,
): Promise<{ ok: true; cierreId: string; advertencias: string[] } | { ok: false; error: string }> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "Sin espacio activo" };

  const datos = await construirDatosCierre(anio, mes);
  if (!datos.ok) return { ok: false, error: datos.error };

  // 1. Asegurar la fila del periodo (sin marcarlo cerrado todavía): si el
  // snapshot o los KPIs fallan, el periodo se queda 'abierto' -- nunca
  // 'cerrado' sin datos que lo respalden.
  let periodoId = datos.periodoExistenteId;
  if (!periodoId) {
    const { data: nuevoPeriodo, error: errPeriodo } = await supabase
      .from("periodos_cierre")
      .insert({
        espacio_id: espacioId,
        fecha_inicio: datos.fechaInicio,
        fecha_fin: datos.fechaFin,
        tipo: "mensual",
        estado_cierre: "abierto",
      })
      .select("id")
      .single();
    if (errPeriodo || !nuevoPeriodo) return { ok: false, error: errPeriodo?.message ?? "No se pudo crear el periodo de cierre." };
    periodoId = nuevoPeriodo.id as string;
  }
  if (!periodoId) return { ok: false, error: "No se pudo determinar el periodo de cierre." };

  // 2. Si este periodo ya tenía snapshot/KPIs de un cierre anterior (se
  // reabrió explícitamente y ahora se recierra -- decidirEjecucionCierre ya
  // garantiza que no se llega aquí con estado_cierre='cerrado'), anúlalos
  // primero. Nunca se sobrescriben ni se borran físicamente -- el snapshot
  // anulado sigue siendo consultable, solo deja de ser "el activo" (mismo
  // criterio que cualquier otro soft delete del proyecto).
  const motivoReemplazo = "Reemplazado al recerrar un periodo reabierto";
  const ahoraISO = new Date().toISOString();
  await supabase
    .from("patrimonio_snapshots")
    .update({ estado: "anulado", fecha_estado: ahoraISO, motivo_estado: motivoReemplazo })
    .eq("cierre_mensual_id", periodoId)
    .eq("estado", "activo");
  await supabase
    .from("kpi_valores_snapshot")
    .update({ estado: "anulado", fecha_estado: ahoraISO, motivo_estado: motivoReemplazo })
    .eq("cierre_mensual_id", periodoId)
    .eq("estado", "activo");

  // 3. Snapshot de patrimonio (§5.10.2) — inmutable una vez guardado, solo INSERT.
  const { error: errSnapshot } = await supabase.from("patrimonio_snapshots").insert({
    espacio_id: espacioId,
    fecha_corte: datos.fechaFin,
    total_activos: datos.patrimonio.activos,
    total_pasivos: datos.patrimonio.pasivos,
    detalle: datos.patrimonio.detalle,
    cierre_mensual_id: periodoId,
  });
  if (errSnapshot) return { ok: false, error: errSnapshot.message };

  // 4. Valores de KPI (§5.11) — inmutables una vez guardados, solo INSERT.
  const { error: errKpis } = await supabase.from("kpi_valores_snapshot").insert(
    datos.kpis.map((k) => ({
      espacio_id: espacioId,
      kpi_codigo: k.kpiCodigo,
      cierre_mensual_id: periodoId,
      valor: k.valor,
      semaforo_resultante: k.semaforo,
    })),
  );
  if (errKpis) return { ok: false, error: errKpis.message };

  // 5. Marcar el periodo como cerrado -- último paso, solo si 3 y 4 ya están
  // guardados. La reflexión Kakeibo (§5.19 paso 2) viaja en el mismo update: es
  // parte del cierre, no un añadido posterior, y así no hay una ventana en la
  // que el periodo esté cerrado sin ella.
  //
  // `kakeibo_reflexion` solo se escribe si se contestó algo. Al recerrar un
  // periodo reabierto sin tocar el formulario, mandar `null` borraría lo que el
  // usuario escribió la primera vez — y a diferencia de los snapshots, que se
  // anulan y se reemplazan porque son un cálculo, esto son sus palabras.
  const cambios: Record<string, unknown> = {
    estado_cierre: "cerrado",
    fecha_cierre: new Date().toISOString(),
  };
  const reflexionLimpia = normalizarReflexion(reflexion);
  if (reflexionLimpia !== null) cambios.kakeibo_reflexion = reflexionLimpia;

  const { error: errCierre } = await supabase
    .from("periodos_cierre")
    .update(cambios)
    .eq("id", periodoId);
  if (errCierre) return { ok: false, error: errCierre.message };

  revalidatePath("/patrimonio");
  revalidatePath("/flujo");
  revalidatePath("/dashboard");

  return { ok: true, cierreId: periodoId, advertencias: datos.advertencias };
}

// ── Reapertura ────────────────────────────────────────────────────────────

/**
 * Reabre un periodo cerrado (§5.19): fricción consciente (confirmación
 * explícita en la UI, motivo opcional) para volver a permitir editar/anular
 * los movimientos de ese periodo y, si hace falta, recerrarlo. No borra ni
 * toca el snapshot/KPIs ya guardados -- solo cuando el usuario vuelve a
 * ejecutar el cierre se anulan y se reemplazan (ver `ejecutarCierreAction`).
 *
 * La regla de bloqueo de edición/anulación de movimientos
 * (fn_movimientos_bloquear_periodo_cerrado, trigger de BD, y
 * `getPeriodosCerrados` en movimientos.ts) filtra únicamente por
 * `estado_cierre = 'cerrado'` -- al volver a 'abierto' aquí, ambas capas
 * dejan de bloquear ese periodo automáticamente, sin tocar ese código.
 *
 * Queda registrado en `bitacora_cambios` -- `periodos_cierre` no tiene el
 * trigger genérico `fn_bitacora_registrar` (esa función asume una columna
 * `motivo_estado` que esta tabla no tiene, usa `motivo_reapertura`), así que
 * se inserta explícitamente con el mismo contrato que usa el resto del
 * sistema (tabla_afectada, registro_id, operación, antes/después, motivo).
 */
export async function reabrirPeriodoAction(
  periodoId: string,
  motivo?: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "Sin espacio activo" };

  const { data: periodo } = await supabase
    .from("periodos_cierre")
    .select("id,estado_cierre,reabierto,motivo_reapertura")
    .eq("id", periodoId)
    .eq("espacio_id", espacioId)
    .eq("estado", "activo")
    .maybeSingle();
  if (!periodo) return { ok: false, error: "Periodo no encontrado." };
  if (periodo.estado_cierre !== "cerrado") {
    return { ok: false, error: "Este periodo no está cerrado -- no hace falta reabrirlo." };
  }

  const motivoLimpio = motivo?.trim() || null;
  const { error: errUpdate } = await supabase
    .from("periodos_cierre")
    .update({ estado_cierre: "abierto", reabierto: true, motivo_reapertura: motivoLimpio })
    .eq("id", periodoId);
  if (errUpdate) return { ok: false, error: errUpdate.message };

  const { data: userData } = await supabase.auth.getUser();
  const { error: errBitacora } = await supabase.from("bitacora_cambios").insert({
    espacio_id: espacioId,
    tabla_afectada: "periodos_cierre",
    registro_id: periodoId,
    operacion: "reabrir",
    valores_anteriores: { estado_cierre: periodo.estado_cierre, reabierto: periodo.reabierto },
    valores_nuevos: { estado_cierre: "abierto", reabierto: true, motivo_reapertura: motivoLimpio },
    usuario_id: userData.user?.id ?? null,
    motivo: motivoLimpio,
  });
  if (errBitacora) {
    // La reapertura ya se aplicó (lo importante para el usuario); un fallo
    // solo al registrar la bitácora no debe revertirla -- se loguea para
    // investigar, no se le muestra como error al usuario.
    console.error("[reabrirPeriodoAction] bitacora:", errBitacora.message);
  }

  revalidatePath("/patrimonio");
  revalidatePath("/transacciones");
  revalidatePath("/flujo");
  revalidatePath("/dashboard");

  return { ok: true };
}
