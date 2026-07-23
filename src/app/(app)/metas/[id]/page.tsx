import { notFound } from "next/navigation";
import { getMetaById, getAportesMeta } from "@/lib/queries/metas";
import { numeroAPrioridad } from "@/lib/metas-helpers";
import { getCuentas } from "@/lib/queries/cuentas";
import type { Objetivo, Aporte } from "@/lib/demo-data";
import { MetaDetailClient } from "./metas-detail-client";

const MESES_CORTOS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

export default async function MetaDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const meta = await getMetaById(id);
  if (!meta) return notFound();

  const [aportesDB, cuentas] = await Promise.all([
    meta.bolsillo_cuenta_id ? getAportesMeta(meta.bolsillo_cuenta_id) : Promise.resolve([]),
    getCuentas(),
  ]);

  const acumulado = Number(meta.bolsillo?.saldo_actual ?? "0.00");
  const objetivo = Number(meta.monto_objetivo ?? "0.00");

  const aportes: Aporte[] = aportesDB.map((a) => ({
    id: a.id,
    fecha: a.fecha,
    monto: Number(a.monto),
    tipo: "adicional",
    cuenta: a.cuenta ?? undefined,
  }));

  // Serie de progreso acumulado por mes -- derivada de los aportes reales.
  const porMes = new Map<string, number>();
  let acumuladoCorrida = 0;
  for (const a of [...aportesDB].sort((x, y) => x.fecha.localeCompare(y.fecha))) {
    const d = new Date(a.fecha);
    const clave = `${MESES_CORTOS[d.getMonth()]}`;
    acumuladoCorrida += Number(a.monto);
    porMes.set(clave, acumuladoCorrida);
  }
  const serieProgreso = [...porMes.entries()].map(([mes, monto]) => ({ mes, monto }));

  const objetivoUI: Objetivo = {
    id: meta.id,
    nombre: meta.nombre,
    tipo: meta.tipo as Objetivo["tipo"],
    paraQue: meta.para_que ?? undefined,
    descripcion: meta.para_que ?? undefined,
    objetivo,
    acumulado,
    fechaObjetivo: meta.fecha_objetivo ?? undefined,
    moneda: "DOP",
    color: meta.color,
    icono: meta.icono,
    imagen: meta.imagen_id ?? undefined,
    categoria: (meta.categoria as Objetivo["categoria"]) ?? undefined,
    prioridad: numeroAPrioridad(meta.prioridad),
    completada: objetivo > 0 && acumulado >= objetivo,
    aportesMensuales: meta.aporte_mensual_sugerido ? Number(meta.aporte_mensual_sugerido) : undefined,
    aportes,
    serieProgreso,
    bolsilloNombre: meta.bolsillo?.nombre,
  };

  return <MetaDetailClient meta={objetivoUI} cuentas={cuentas} />;
}
