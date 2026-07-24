import { createClient } from "@/lib/supabase/server";
import {
  numericStringToDinero,
  sumarMontos,
  restarMontos,
  ceroMonto,
  dineroToNumericString,
} from "@/lib/money";
import { nombrePeriodo, type CodigoMoneda } from "@/lib/format";

function iconoPorTipoCuenta(tipo: string): string {
  switch (tipo) {
    case "efectivo":
      return "Banknote";
    case "billetera_digital":
      return "Smartphone";
    case "bolsillo_virtual":
      return "Shield";
    default:
      return "Landmark";
  }
}

/**
 * Agregados del período. La aritmética de dinero se hace con Dinero.js sobre
 * los `monto::text` (nunca float).
 */
export interface ResumenMes {
  ingresos: string;
  gastos: string;
  flujo: string; // ingresos − gastos (flujo neto del período, doc 5.1.1)
  hormiga: string; // suma de gastos marcados hormiga
  numTransacciones: number;
}

export function rangoMes(anio: number, mes: number): { desde: string; hasta: string } {
  const desde = new Date(Date.UTC(anio, mes - 1, 1)).toISOString();
  const hasta = new Date(Date.UTC(anio, mes, 1)).toISOString();
  return { desde, hasta };
}

export async function getResumenMes(
  anio: number,
  mes: number,
  moneda: CodigoMoneda = "DOP",
): Promise<ResumenMes> {
  const supabase = await createClient();
  const { desde, hasta } = rangoMes(anio, mes);

  const { data, error } = await supabase
    .from("movimientos")
    .select("tipo,monto::text,es_hormiga")
    .eq("estado", "activo")
    .gte("fecha", desde)
    .lt("fecha", hasta);
  if (error) throw new Error(`getResumenMes: ${error.message}`);
  const filas = (data ?? []) as { tipo: string; monto: string; es_hormiga: boolean }[];

  const d = (arr: { monto: string }[]) =>
    arr.length ? sumarMontos(arr.map((m) => numericStringToDinero(m.monto, moneda))) : ceroMonto(moneda);

  const gastos = filas.filter((m) => m.tipo === "gasto");
  const ingresosD = d(filas.filter((m) => m.tipo === "ingreso"));
  const gastosD = d(gastos);
  const hormigaD = d(gastos.filter((m) => m.es_hormiga));

  return {
    ingresos: dineroToNumericString(ingresosD),
    gastos: dineroToNumericString(gastosD),
    flujo: dineroToNumericString(restarMontos(ingresosD, gastosD)),
    hormiga: dineroToNumericString(hormigaD),
    numTransacciones: filas.length,
  };
}

export interface GastoCategoria {
  categoriaId: string | null;
  nombre: string;
  icono: string | null;
  color: string | null;
  total: string;
}

/** Gasto del período agrupado por categoría, mayor a menor. */
export async function getGastoPorCategoria(
  anio: number,
  mes: number,
  moneda: CodigoMoneda = "DOP",
): Promise<GastoCategoria[]> {
  const supabase = await createClient();
  const { desde, hasta } = rangoMes(anio, mes);

  const { data, error } = await supabase
    .from("movimientos")
    .select("monto::text,categoria:categorias(id,nombre,icono,color)")
    .eq("estado", "activo")
    .eq("tipo", "gasto")
    .gte("fecha", desde)
    .lt("fecha", hasta);
  if (error) throw new Error(`getGastoPorCategoria: ${error.message}`);

  type Fila = { monto: string; categoria: { id: string; nombre: string; icono: string | null; color: string | null } | null };
  const filas = (data ?? []) as unknown as Fila[];

  const grupos = new Map<string, { info: GastoCategoria; montos: string[] }>();
  for (const f of filas) {
    const key = f.categoria?.id ?? "__sin__";
    if (!grupos.has(key)) {
      grupos.set(key, {
        info: {
          categoriaId: f.categoria?.id ?? null,
          nombre: f.categoria?.nombre ?? "Sin categoría",
          icono: f.categoria?.icono ?? null,
          color: f.categoria?.color ?? null,
          total: "0.00",
        },
        montos: [],
      });
    }
    grupos.get(key)!.montos.push(f.monto);
  }

  return [...grupos.values()]
    .map((g) => ({
      ...g.info,
      total: dineroToNumericString(sumarMontos(g.montos.map((m) => numericStringToDinero(m, moneda)))),
    }))
    .sort((a, b) => Number(b.total) - Number(a.total));
}

export interface PatrimonioReal {
  neto: string;
  activos: string;
  pasivos: string;
  detalle: {
    nombre: string;
    monto: string;
    icono: string;
    color: string;
    tipo: "activo" | "pasivo";
  }[];
  serieHistorica: { mes: string; neto: number }[];
  tieneHistoricoSnapshots: boolean;
}

/**
 * Calcula el Patrimonio Neto Real (§5.10):
 * Activos = Suma de saldos de cuentas de activo (bancarias, efectivo, billeteras) + Inversiones.
 * Pasivos = Suma de saldos de deudas + tarjetas.
 * Dinero.js para la suma sin punto flotante.
 */
export async function getPatrimonioReal(moneda: CodigoMoneda = "DOP"): Promise<PatrimonioReal> {
  const supabase = await createClient();

  const [cuentasRes, deudasRes, inversionesRes, bienesRes, snapshotsRes] = await Promise.all([
    supabase.from("cuentas").select("id, nombre, tipo, saldo_actual::text").eq("estado", "activo"),
    supabase.from("deudas").select("id, nombre, saldo_actual::text").eq("estado", "activo"),
    supabase.from("v_inversion_posiciones").select("activo_inversion_id, nombre, valor_mercado::text").gt("cantidad_actual", 0),
    supabase.from("bienes_uso").select("id, nombre, valor_estimado::text").eq("estado", "activo"),
    supabase.from("patrimonio_snapshots").select("fecha_corte, patrimonio_neto::text").eq("estado", "activo").order("fecha_corte", { ascending: true }),
  ]);

  if (cuentasRes.error) throw new Error(`getPatrimonioReal (cuentas): ${cuentasRes.error.message}`);
  if (deudasRes.error) throw new Error(`getPatrimonioReal (deudas): ${deudasRes.error.message}`);
  if (inversionesRes.error) throw new Error(`getPatrimonioReal (inversiones): ${inversionesRes.error.message}`);
  if (bienesRes.error) throw new Error(`getPatrimonioReal (bienes_uso): ${bienesRes.error.message}`);
  if (snapshotsRes.error) throw new Error(`getPatrimonioReal (snapshots): ${snapshotsRes.error.message}`);

  const cuentas = (cuentasRes.data ?? []) as { id: string; nombre: string; tipo: string; saldo_actual: string }[];
  const deudas = (deudasRes.data ?? []) as { id: string; nombre: string; saldo_actual: string }[];
  const inversiones = (inversionesRes.data ?? []) as { activo_inversion_id: string; nombre: string; valor_mercado: string | null }[];
  const bienes = (bienesRes.data ?? []) as { id: string; nombre: string; valor_estimado: string }[];
  const snapshots = (snapshotsRes.data ?? []) as { fecha_corte: string; patrimonio_neto: string }[];

  const activosArr = [
    ...cuentas.map((c) => numericStringToDinero(c.saldo_actual || "0", moneda)),
    ...inversiones.map((i) => numericStringToDinero(i.valor_mercado || "0", moneda)),
    ...bienes.map((b) => numericStringToDinero(b.valor_estimado || "0", moneda)),
  ];
  const pasivosArr = deudas.map((d) => numericStringToDinero(d.saldo_actual || "0", moneda));

  const totalActivosD = activosArr.length ? sumarMontos(activosArr) : ceroMonto(moneda);
  const totalPasivosD = pasivosArr.length ? sumarMontos(pasivosArr) : ceroMonto(moneda);
  const patrimonioNetoD = restarMontos(totalActivosD, totalPasivosD);

  const detalle = [
    ...cuentas.map((c) => ({
      nombre: c.nombre,
      monto: c.saldo_actual,
      icono: iconoPorTipoCuenta(c.tipo),
      color: "positive",
      tipo: "activo" as const,
    })),
    ...inversiones.map((i) => ({
      nombre: i.nombre,
      monto: i.valor_mercado ?? "0.00",
      icono: "TrendingUp",
      color: "positive",
      tipo: "activo" as const,
    })),
    ...bienes.map((b) => ({
      nombre: b.nombre,
      monto: b.valor_estimado,
      icono: "Home",
      color: "positive",
      tipo: "activo" as const,
    })),
    ...deudas.map((d) => ({
      nombre: d.nombre,
      monto: d.saldo_actual,
      icono: "CreditCard",
      color: "negative",
      tipo: "pasivo" as const,
    })),
  ];

  const tieneHistorico = snapshots.length > 0;
  const mesActualNombre = new Date().toLocaleString("es", { month: "short" });

  const serieHistorica = tieneHistorico
    ? snapshots.map((s) => ({ mes: nombrePeriodo(s.fecha_corte), neto: Number(s.patrimonio_neto) }))
    : [{ mes: mesActualNombre, neto: Number(dineroToNumericString(patrimonioNetoD)) }];

  return {
    neto: dineroToNumericString(patrimonioNetoD),
    activos: dineroToNumericString(totalActivosD),
    pasivos: dineroToNumericString(totalPasivosD),
    detalle,
    serieHistorica,
    tieneHistoricoSnapshots: tieneHistorico,
  };
}

export interface FlujoMensualItem {
  mes: string;
  ingresos: number;
  gastos: number;
  ahorro: number;
}

export interface FlujoRealData {
  totalesMes: {
    ingresos: string;
    gastos: string;
    ahorro: string;
  };
  serieHistorica: FlujoMensualItem[];
  tieneHistoricoMultiplesMeses: boolean;
}

/**
 * Consulta el flujo mensual histórico desde la tabla movimientos (últimos 6 meses).
 */
export async function getFlujoReal(moneda: CodigoMoneda = "DOP"): Promise<FlujoRealData> {
  const supabase = await createClient();
  const ahora = new Date();
  const anio = ahora.getFullYear();
  const mes = ahora.getMonth() + 1;

  const resumenActual = await getResumenMes(anio, mes, moneda);

  // Obtener movimientos de los últimos 6 meses
  const seisMesesAtras = new Date(Date.UTC(anio, mes - 6, 1)).toISOString();

  const { data } = await supabase
    .from("movimientos")
    .select("fecha, tipo, monto::text")
    .eq("estado", "activo")
    .gte("fecha", seisMesesAtras);

  const movimientos = (data ?? []) as { fecha: string; tipo: string; monto: string }[];

  const mapaMeses = new Map<string, { ingresos: string[]; gastos: string[] }>();

  for (const m of movimientos) {
    const d = new Date(m.fecha);
    const key = d.toLocaleString("es", { month: "short" });
    if (!mapaMeses.has(key)) {
      mapaMeses.set(key, { ingresos: [], gastos: [] });
    }
    const item = mapaMeses.get(key)!;
    if (m.tipo === "ingreso") item.ingresos.push(m.monto);
    if (m.tipo === "gasto") item.gastos.push(m.monto);
  }

  const serieHistorica: FlujoMensualItem[] = [];
  for (const [nombreMes, valores] of mapaMeses.entries()) {
    const ingD = valores.ingresos.length ? sumarMontos(valores.ingresos.map((val) => numericStringToDinero(val, moneda))) : ceroMonto(moneda);
    const gasD = valores.gastos.length ? sumarMontos(valores.gastos.map((val) => numericStringToDinero(val, moneda))) : ceroMonto(moneda);
    const ahoD = restarMontos(ingD, gasD);

    serieHistorica.push({
      mes: nombreMes,
      ingresos: Number(dineroToNumericString(ingD)),
      gastos: Number(dineroToNumericString(gasD)),
      ahorro: Number(dineroToNumericString(ahoD)),
    });
  }

  const mesActualStr = ahora.toLocaleString("es", { month: "short" });
  if (serieHistorica.length === 0) {
    serieHistorica.push({
      mes: mesActualStr,
      ingresos: Number(resumenActual.ingresos),
      gastos: Number(resumenActual.gastos),
      ahorro: Number(resumenActual.flujo),
    });
  }

  return {
    totalesMes: {
      ingresos: resumenActual.ingresos,
      gastos: resumenActual.gastos,
      ahorro: resumenActual.flujo,
    },
    serieHistorica,
    tieneHistoricoMultiplesMeses: mapaMeses.size > 1,
  };
}
