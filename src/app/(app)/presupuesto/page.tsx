import Link from "next/link";
import { CalendarDays, PieChartIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon";
import { Money } from "@/components/ui/money";
import { cn } from "@/lib/utils";
import { getPresupuestoActual, getPresupuestoLineas } from "@/lib/queries/presupuesto";
import { getGastoPorCategoria, getResumenMes } from "@/lib/queries/resumen";
import { numericStringToDinero, sumarMontos, dineroToNumericString, restarMontos, ceroMonto } from "@/lib/money";
import { calcularPorAsignar } from "@/lib/presupuesto-zbb";

/** % de gasto sobre presupuesto comparando enteros de unidades menores (centavos), no floats. */
function pctDinero(gastadoStr: string, presupuestadoStr: string): number {
  const g = numericStringToDinero(gastadoStr, "DOP").toJSON().amount;
  const p = numericStringToDinero(presupuestadoStr, "DOP").toJSON().amount;
  return p > 0 ? Math.round((g / p) * 100) : 0;
}

const MESES_ES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
];

/**
 * Presupuesto — Conectado a la vista v_presupuesto_lineas_ejecucion
 * y agregados mensuales de Supabase.
 */
export default async function PresupuestoPage() {
  const ahora = new Date();
  const anio = ahora.getFullYear();
  const mes = ahora.getMonth() + 1;

  // presupuestoDB/resumenMes son el contenido principal: si fallan, propagan
  // al error boundary de la ruta en vez de mostrarse como "sin presupuesto".
  const [presupuestoDB, resumenMes, gastosCategoriaDB] = await Promise.all([
    getPresupuestoActual(),
    getResumenMes(anio, mes),
    getGastoPorCategoria(anio, mes).catch(() => []),
  ]);

  const lineasDB = presupuestoDB ? await getPresupuestoLineas(presupuestoDB.id) : [];

  // Si no hay líneas de presupuesto configuradas aún, usar gastos del período como referencia
  const lineas = lineasDB.length > 0
    ? lineasDB.map((l) => ({
        id: l.presupuesto_linea_id,
        categoria: l.categoria?.nombre ?? "Categoría",
        icono: l.categoria?.icono ?? "Tag",
        color: l.categoria?.color ?? "chart-1",
        presupuestado: l.monto_presupuestado,
        gastado: l.monto_real,
      }))
    : gastosCategoriaDB.map((g, i) => ({
        id: g.categoriaId ?? `g-${i}`,
        categoria: g.nombre,
        icono: g.icono ?? "Tag",
        color: g.color ?? `chart-${(i % 5) + 1}`,
        presupuestado: g.total,
        gastado: g.total,
      }));

  const totalPresupuestadoD = lineas.length
    ? sumarMontos(lineas.map((l) => numericStringToDinero(l.presupuestado, "DOP")))
    : ceroMonto("DOP");

  const totalGastadoD = resumenMes
    ? numericStringToDinero(resumenMes.gastos, "DOP")
    : ceroMonto("DOP");

  const totalPresupuestadoStr = dineroToNumericString(totalPresupuestadoD);
  const totalGastadoStr = dineroToNumericString(totalGastadoD);

  const pctTotal = pctDinero(totalGastadoStr, totalPresupuestadoStr);

  const disponibleD = restarMontos(totalPresupuestadoD, totalGastadoD);
  const disponibleStr = dineroToNumericString(disponibleD);

  // Contador de Base Cero (§5.2.1). No es otra metodología con su propio
  // motor: es una lectura del MISMO presupuesto, que es lo que exige la regla
  // "un motor de presupuesto, no cinco". Compara el ingreso real del periodo
  // con lo que ya está asignado en líneas.
  const zbb = calcularPorAsignar(
    resumenMes?.ingresos ?? "0.00",
    lineas.map((l) => l.presupuestado),
  );

  const periodoNombre = `${MESES_ES[ahora.getMonth()]} ${anio}`;
  const gastoHormigaStr = resumenMes?.hormiga ?? "0.00";

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">Presupuesto</h1>
        <div className="flex shrink-0 items-center gap-2">
          {/*
            Kakeibo es una LENTE sobre este mismo presupuesto, no otro módulo, y
            por eso se entra desde aquí y no desde el menú principal. La ruta
            (`/presupuesto/kakeibo`) dice lo mismo que el enlace.
          */}
          <Link
            href="/presupuesto/kakeibo"
            className="rounded-full border border-border bg-card px-3.5 py-2 text-[13px] font-semibold text-muted-foreground transition-colors hover:bg-muted"
          >
            Vista Kakeibo
          </Link>
          <div className="hidden items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-2 text-[13px] font-semibold text-muted-foreground sm:flex">
            <CalendarDays className="size-4 text-primary" />
            {periodoNombre}
          </div>
        </div>
      </div>

      {/* Total del mes */}
      <Card className="p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-muted-foreground">Presupuesto total</p>
            <Money monto={totalPresupuestadoStr} decimales={false} className="text-xl font-extrabold sm:text-2xl" />
          </div>
          <div className="text-right">
            <p className="text-xs font-medium text-muted-foreground">Gastado</p>
            <Money monto={totalGastadoStr} decimales={false} className="text-xl font-extrabold text-negative sm:text-2xl" />
          </div>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-positive transition-[width] duration-500"
              style={{ width: `${Math.min(100, pctTotal)}%` }}
            />
          </div>
          <span className="tabular shrink-0 text-sm font-bold">{pctTotal}%</span>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
          <p className="text-sm text-muted-foreground">Disponible</p>
          <Money monto={disponibleStr} decimales={false} className="text-base text-primary" />
        </div>
      </Card>

      {/* Base Cero: "Por asignar" (§5.2.1) */}
      <Card className="p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">Por asignar</p>
            <Money
              monto={zbb.porAsignar}
              decimales={false}
              className={cn(
                "text-xl font-extrabold sm:text-2xl",
                zbb.estado === "equilibrado" && "text-positive",
                zbb.estado === "sobreasignado" && "text-negative",
              )}
            />
          </div>
          <div className="text-right">
            <p className="text-xs font-medium text-muted-foreground">Ingreso del mes</p>
            <Money monto={zbb.ingresoPeriodo} decimales={false} className="text-base font-bold" />
          </div>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
            <div
              className={cn(
                "h-full rounded-full transition-[width] duration-500",
                zbb.estado === "sobreasignado" ? "bg-negative" : "bg-primary",
              )}
              style={{ width: `${Math.min(100, zbb.porcentajeAsignado)}%` }}
            />
          </div>
          <span className="tabular shrink-0 text-sm font-bold">{zbb.porcentajeAsignado}%</span>
        </div>

        {/*
          Advertencia, nunca bloqueo: §5.2.1 lo pide expresamente. Impedir
          guardar hasta que cuadre a cero empuja al usuario a inventarse una
          línea de "varios" para que le deje seguir — el gasto fantasma que ZBB
          existe para eliminar.
        */}
        <p className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">
          {zbb.mensaje}
        </p>
      </Card>

      {/* Por categorías */}
      <Card className="p-4 sm:p-5">
        <div className="mb-1 flex items-center justify-between">
          <h2 className="text-[15px] font-bold">Por categorías</h2>
        </div>

        {lineas.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center text-muted-foreground">
            <PieChartIcon className="mb-2 size-8 opacity-40" />
            <p className="text-sm font-medium">Sin presupuesto asignado</p>
            <p className="text-xs">Los consumos por categoría aparecerán tabulados aquí.</p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {lineas.map((l) => {
              const pct = pctDinero(l.gastado, l.presupuestado);
              const excedido = pct > 100;
              const alerta = pct >= 80 && pct <= 100;
              return (
                <div key={l.id} className="flex items-center gap-3 py-3">
                  <IconTile name={l.icono} color={l.color} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate text-sm font-semibold">{l.categoria}</p>
                      <span
                        className={cn(
                          "tabular shrink-0 text-xs font-bold",
                          excedido ? "text-negative" : alerta ? "text-caution" : "text-muted-foreground",
                        )}
                      >
                        {pct}%
                      </span>
                    </div>
                    <p className="tabular mt-0.5 text-xs text-muted-foreground">
                      <Money monto={l.gastado} decimales={false} className="text-xs font-semibold text-foreground" />{" "}
                      de{" "}
                      <Money monto={l.presupuestado} decimales={false} className="text-xs font-medium text-muted-foreground" />
                    </p>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full transition-[width] duration-500"
                        style={{
                          width: `${Math.min(100, pct)}%`,
                          background: excedido ? "var(--negative)" : `var(--${l.color})`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Insight de gasto hormiga */}
      <Card className="flex items-center gap-3.5 border-caution/30 bg-caution-subtle p-4">
        <span className="text-2xl">🐜</span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">Gasto hormiga del mes</p>
          <p className="text-[13px] leading-snug text-foreground/75">
            <Money monto={gastoHormigaStr} decimales={false} className="text-[13px] font-bold" /> en pequeños gastos del período.
          </p>
        </div>
      </Card>
    </div>
  );
}
