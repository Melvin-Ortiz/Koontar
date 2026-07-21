"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { getEspacioId } from "./espacio";
import { getResumenMes, getPatrimonioReal } from "./resumen";
import { numericStringToDinero, ceroMonto } from "@/lib/money";
import { calcularSnapshotCierre } from "@/lib/cierre";

export interface CierreHistorico {
  id: string;
  anio: number;
  mes: number;
  patrimonio_neto: string;
  activos_total: string;
  pasivos_total: string;
  ingresos_mes: string;
  gastos_mes: string;
  flujo_neto_mes: string;
  score_salud: number | null;
  created_at: string;
}

export async function getCierresHistoricos(): Promise<CierreHistorico[]> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return [];

  const { data, error } = await supabase
    .from("auditoria_cierres")
    .select(
      "id,anio,mes,patrimonio_neto::text,activos_total::text,pasivos_total::text,ingresos_mes::text,gastos_mes::text,flujo_neto_mes::text,score_salud,created_at"
    )
    .eq("espacio_id", espacioId)
    .order("anio", { ascending: true })
    .order("mes", { ascending: true });

  if (error || !data) return [];
  return data as unknown as CierreHistorico[];
}

export async function ejecutarCierreAction(anio: number, mes: number) {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return { error: "Sin espacio activo" };

  // 1. Obtener datos reales del mes
  const resumenMes = await getResumenMes(anio, mes).catch(() => ({
    ingresos: "0.00",
    gastos: "0.00",
    flujo: "0.00",
    hormiga: "0.00",
    numTransacciones: 0,
  }));

  const patrimonioReal = await getPatrimonioReal().catch(() => ({
    neto: "0.00",
    activos: "0.00",
    pasivos: "0.00",
    detalle: [],
    serieHistorica: [],
    tieneHistoricoSnapshots: false,
  }));

  // 2. Calcular snapshot
  const snapshot = calcularSnapshotCierre({
    patrimonioNeto: numericStringToDinero(patrimonioReal.neto, "DOP"),
    activosTotal: numericStringToDinero(patrimonioReal.activos, "DOP"),
    pasivosTotal: numericStringToDinero(patrimonioReal.pasivos, "DOP"),
    ingresosMes: numericStringToDinero(resumenMes.ingresos, "DOP"),
    gastosMes: numericStringToDinero(resumenMes.gastos, "DOP"),
    scoreSalud: 75,
  });

  // 3. Insertar snapshot en auditoria_cierres (RPC o insert directo con RLS)
  const { data, error } = await supabase
    .from("auditoria_cierres")
    .upsert(
      {
        espacio_id: espacioId,
        anio,
        mes,
        patrimonio_neto: Number(snapshot.patrimonioNeto),
        activos_total: Number(snapshot.activosTotal),
        pasivos_total: Number(snapshot.pasivosTotal),
        ingresos_mes: Number(snapshot.ingresosMes),
        gastos_mes: Number(snapshot.gastosMes),
        flujo_neto_mes: Number(snapshot.flujoNetoMes),
        score_salud: snapshot.scoreSalud,
      },
      { onConflict: "espacio_id,anio,mes" }
    )
    .select("id")
    .single();

  if (error) return { error: error.message };

  revalidatePath("/patrimonio");
  revalidatePath("/flujo");
  revalidatePath("/cierre");
  revalidatePath("/dashboard");

  return { cierreId: data.id };
}
