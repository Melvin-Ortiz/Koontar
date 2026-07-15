import { createClient } from "@/lib/supabase/server";
import {
  numericStringToDinero,
  sumarMontos,
  restarMontos,
  ceroMonto,
  dineroToNumericString,
} from "@/lib/money";
import type { CodigoMoneda } from "@/lib/format";

/**
 * Agregados del período. La aritmética de dinero se hace con Dinero.js sobre
 * los `monto::text` (nunca float): se traen las filas del mes y se suman en el
 * borde de dinero. Suficiente para el volumen mensual de un usuario.
 *
 * Simplificación conocida (ver PENDIENTES): asume moneda base (DOP). El resumen
 * multi-moneda con conversión (tasas_cambio, doc 5.8.2) es un refinamiento. Y
 * la porción de interés de `pago_deuda` (que el doc 5.1.2 cuenta como gasto) no
 * se incluye aquí todavía — solo `tipo = 'gasto'`.
 */
export interface ResumenMes {
  ingresos: string;
  gastos: string;
  flujo: string; // ingresos − gastos (flujo neto del período, doc 5.1.1)
  hormiga: string; // suma de gastos marcados hormiga
  numTransacciones: number;
}

function rangoMes(anio: number, mes: number): { desde: string; hasta: string } {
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
