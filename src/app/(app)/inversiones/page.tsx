import { TrendingUp, BarChart3 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon";
import { Money } from "@/components/ui/money";
import { cn } from "@/lib/utils";
import { getPosicionesInversion } from "@/lib/queries/inversiones";
import { getMonedasDisponibles } from "@/lib/queries/monedas";
import {
  numericStringToDinero,
  sumarMontos,
  dineroToNumericString,
  ceroMonto,
} from "@/lib/money";
import { AgregarActivoDialog } from "./agregar-activo-dialog";
import { RendimientoCartera } from "./rendimiento-cartera";

/** Mapea clase de activo a ícono y color de la UI */
function claseUI(clase: string): { icono: string; color: string } {
  const mapa: Record<string, { icono: string; color: string }> = {
    accion: { icono: "TrendingUp", color: "chart-6" },
    bono: { icono: "Receipt", color: "chart-3" },
    fondo_mutuo: { icono: "Landmark", color: "chart-1" },
    etf: { icono: "BarChart3", color: "chart-4" },
    cripto: { icono: "Bitcoin", color: "chart-7" },
    inmueble: { icono: "Home", color: "chart-2" },
    otro: { icono: "LayoutGrid", color: "chart-8" },
  };
  return mapa[clase] ?? mapa.otro;
}

/**
 * Inversiones (§5.9, MVP = registro manual) — conectado a
 * v_inversion_posiciones de Supabase. Sin recharts porque no hay serie
 * temporal en la vista; cuando no hay posiciones muestra empty state.
 */
export default async function InversionesPage() {
  // Contenido principal: si falla, propaga al error boundary de la ruta.
  const [posiciones, monedas] = await Promise.all([
    getPosicionesInversion(),
    getMonedasDisponibles(),
  ]);

  // Totales con Dinero.js
  const totalValorD = posiciones.length
    ? sumarMontos(
        posiciones
          .filter((p) => p.valor_mercado != null)
          .map((p) => numericStringToDinero(p.valor_mercado!, "DOP"))
      )
    : ceroMonto("DOP");

  const totalGPD = posiciones.length
    ? sumarMontos(
        posiciones
          .filter((p) => p.ganancia_perdida_no_realizada != null)
          .map((p) => numericStringToDinero(p.ganancia_perdida_no_realizada!, "DOP"))
      )
    : ceroMonto("DOP");

  const totalValorStr = dineroToNumericString(totalValorD);
  const totalGPStr = dineroToNumericString(totalGPD);
  const esPositivo = !totalGPD.toJSON().amount || totalGPD.toJSON().amount >= 0;

  // Distribución por clase -- acumulada con Dinero.js, no con floats de JS.
  const porClaseD = posiciones.reduce((acc, p) => {
    if (p.valor_mercado == null) return acc;
    const vmD = numericStringToDinero(p.valor_mercado, "DOP");
    const existente = acc.find((a) => a.clase === p.clase);
    if (existente) {
      existente.dinero = sumarMontos([existente.dinero, vmD]);
    } else {
      acc.push({ clase: p.clase, dinero: vmD });
    }
    return acc;
  }, [] as { clase: string; dinero: ReturnType<typeof numericStringToDinero> }[]);

  const totalUnidades = totalValorD.toJSON().amount;
  const pctDe = (d: ReturnType<typeof numericStringToDinero>) =>
    totalUnidades > 0 ? Math.round((d.toJSON().amount / totalUnidades) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">
          Inversiones
        </h1>
        <AgregarActivoDialog monedas={monedas} />
      </div>

      {posiciones.length === 0 ? (
        /* ── Empty state — invita al registro manual ── */
        <Card className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
          <div className="mb-1 flex size-14 items-center justify-center rounded-2xl bg-primary/10">
            <BarChart3 className="size-7 text-primary" />
          </div>
          <div>
            <p className="text-base font-bold">Aún no hay inversiones registradas</p>
            <p className="mt-1 max-w-xs text-sm text-muted-foreground">
              Registra tus activos manualmente: acciones, fondos, bonos, cripto o inmuebles.
              Los precios se actualizan a mano en esta versión Demo.
            </p>
          </div>
          <AgregarActivoDialog monedas={monedas} />
        </Card>
      ) : (
        <>
          {/* ── Valor total ── */}
          <Card className="p-4 sm:p-5">
            <p className="text-xs font-medium text-muted-foreground">
              Valor total de inversiones
            </p>
            <div className="mt-1 flex flex-wrap items-baseline gap-2">
              <Money
                monto={totalValorStr}
                decimales={false}
                className="text-3xl font-extrabold"
              />
              {totalGPD.toJSON().amount !== 0 && (
                <span
                  className={cn(
                    "flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-bold",
                    esPositivo
                      ? "bg-positive-subtle text-positive"
                      : "bg-negative-subtle text-negative"
                  )}
                >
                  <TrendingUp
                    className={cn("size-3.5", !esPositivo && "rotate-180")}
                  />
                  <Money
                    monto={totalGPStr}
                    decimales={false}
                    compacto
                    className="text-xs font-bold"
                  />
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {esPositivo ? "Ganancia" : "Pérdida"} no realizada
            </p>
          </Card>

          {/* ── Posiciones individuales ── */}
          <section className="space-y-2.5">
            <h2 className="text-[15px] font-bold">Portafolio</h2>
            <Card className="divide-y divide-border p-0">
              {posiciones.map((p) => {
                const ui = claseUI(p.clase);
                const vm = p.valor_mercado ?? "0";
                const pct = pctDe(numericStringToDinero(vm, "DOP"));
                return (
                  <div
                    key={p.activo_inversion_id}
                    className="flex items-center gap-3 px-4 py-3"
                  >
                    <IconTile
                      name={ui.icono}
                      color={ui.color}
                      className="size-9 rounded-lg"
                      iconClassName="size-4"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">
                        {p.nombre}
                      </p>
                      <div className="mt-1 h-1.5 w-full max-w-40 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${pct}%`,
                            background: `var(--${ui.color})`,
                          }}
                        />
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <Money
                        monto={vm}
                        decimales={false}
                        className="block text-sm"
                      />
                      <p className="tabular text-[11px] font-semibold text-muted-foreground">
                        {pct}%
                      </p>
                    </div>
                  </div>
                );
              })}
            </Card>
          </section>

          {/* ── Distribución por clase ── */}
          {porClaseD.length > 1 && (
            <section className="space-y-2.5">
              <h2 className="text-[15px] font-bold">Distribución por clase</h2>
              <Card className="p-4 sm:p-5">
                <div className="space-y-2.5">
                  {porClaseD
                    .sort((a, b) => b.dinero.toJSON().amount - a.dinero.toJSON().amount)
                    .map((c) => {
                      const ui = claseUI(c.clase);
                      const pct = pctDe(c.dinero);
                      return (
                        <div
                          key={c.clase}
                          className="flex items-center gap-3"
                        >
                          <IconTile
                            name={ui.icono}
                            color={ui.color}
                            className="size-7 rounded-md"
                            iconClassName="size-3.5"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between">
                              <p className="text-sm font-semibold capitalize">
                                {c.clase.replace(/_/g, " ")}
                              </p>
                              <span className="tabular text-xs font-bold text-muted-foreground">
                                {pct}%
                              </span>
                            </div>
                            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${pct}%`,
                                  background: `var(--${ui.color})`,
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </Card>
            </section>
          )}
        </>
      )}

      <RendimientoCartera posiciones={posiciones} hoyIso={new Date().toISOString().slice(0, 10)} />

      <p className="px-1 text-xs leading-relaxed text-muted-foreground">
        Los precios se capturan manualmente: Koontar no consulta cotizaciones en
        tiempo real (regla §7.5). El rendimiento se calcula sobre el último
        precio que registraste.
      </p>
    </div>
  );
}
