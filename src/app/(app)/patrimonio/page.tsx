import { Info } from "lucide-react";
import { Card } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon";
import { Money } from "@/components/ui/money";
import { getPatrimonioReal } from "@/lib/queries/resumen";
import { getCierresHistoricos } from "@/lib/queries/cierre";
import { reflexionParaFormulario } from "@/lib/kakeibo-reflexion";
import { CerrarMesDialog } from "./cerrar-mes-dialog";
import { ReabrirPeriodoDialog } from "./reabrir-periodo-dialog";

const NOMBRE_MES_CORTO = [
  "ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic",
];

function etiquetaFechaCorte(fecha: string): string {
  const [anio, mes] = fecha.split("-").map(Number);
  return `${NOMBRE_MES_CORTO[mes - 1]} ${anio}`;
}

/**
 * Patrimonio neto (§5.10) — Datos reales desde la BD Supabase.
 * Conectado a cuentas y deudas. Muestra nota explícita si no hay snapshots históricos de cierre.
 */
export default async function PatrimonioPage() {
  const [patrimonio, cierres] = await Promise.all([
    getPatrimonioReal().catch(() => ({
      neto: "0.00",
      activos: "0.00",
      pasivos: "0.00",
      detalle: [],
      serieHistorica: [{ mes: "Mes actual", neto: 0 }],
      tieneHistoricoSnapshots: false,
    })),
    getCierresHistoricos().catch(() => []),
  ]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">Patrimonio neto</h1>
        <CerrarMesDialog />
      </div>

      {/* Total + evolución */}
      <Card className="p-4 sm:p-5 space-y-3">
        <p className="text-xs font-medium text-muted-foreground">Patrimonio neto total (calculado de BD)</p>
        <div className="flex flex-wrap items-baseline gap-2">
          <Money monto={patrimonio.neto} decimales={false} className="text-3xl font-extrabold" />
        </div>

        {/* Nota explicativa de histórico si no existen cierres mensuales */}
        {!patrimonio.tieneHistoricoSnapshots && (
          <div className="flex items-center gap-2 rounded-xl bg-muted/60 px-3 py-2 text-xs text-muted-foreground border border-border/50">
            <Info className="size-4 shrink-0 text-primary" />
            <span>El historial aparecerá al completar el primer cierre mensual.</span>
          </div>
        )}
      </Card>

      {/* Histórico de cierres mensuales (§5.19) */}
      {cierres.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-[15px] font-bold">Histórico de cierres</h2>
          <Card className="divide-y divide-border p-0">
            {cierres.map((c) => {
              const etiqueta = etiquetaFechaCorte(c.fechaFin);
              const reflexion = reflexionParaFormulario(c.kakeiboReflexion).filter(
                (p) => p.respuesta !== "",
              );
              return (
                <div key={c.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="min-w-0 flex-1 truncate text-sm font-semibold capitalize">{etiqueta}</p>
                    {c.scoreSalud !== null && (
                      <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-bold text-muted-foreground">
                        {c.scoreSalud} pts
                      </span>
                    )}
                    <Money monto={c.patrimonioNeto} decimales={false} className="shrink-0 text-sm font-bold" />
                    <ReabrirPeriodoDialog periodoId={c.id} etiqueta={etiqueta} />
                  </div>

                  {/*
                    La reflexión Kakeibo de ese mes (§5.19 paso 2).
                    Se enseña aquí porque el método funciona por comparación con
                    lo que uno se dijo el mes pasado: un checklist que se rellena
                    y no se vuelve a ver es un formulario que no sirve de nada.
                    Solo aparecen las preguntas contestadas.
                  */}
                  {reflexion.length > 0 && (
                    <dl className="mt-2.5 space-y-2 border-l-2 border-border pl-3">
                      {reflexion.map((p) => (
                        <div key={p.clave}>
                          <dt className="text-[11px] font-semibold text-muted-foreground">
                            {p.texto}
                          </dt>
                          <dd className="text-xs leading-relaxed whitespace-pre-line">
                            {p.respuesta}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </div>
              );
            })}
          </Card>
        </section>
      )}

      {/* Activos vs pasivos reales */}
      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Activos (Cuentas)</p>
          <Money monto={patrimonio.activos} decimales={false} className="mt-1 block text-lg font-extrabold text-positive sm:text-xl" />
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Pasivos (Deudas)</p>
          <Money monto={patrimonio.pasivos} decimales={false} className="mt-1 block text-lg font-extrabold text-negative sm:text-xl" />
        </Card>
      </div>

      {/* Detalle real */}
      <section className="space-y-2.5">
        <h2 className="text-[15px] font-bold">Detalle de componentes</h2>
        {patrimonio.detalle.length === 0 ? (
          <Card className="p-6 text-center text-xs text-muted-foreground">
            No tienes componentes registrados aún en tu espacio.
          </Card>
        ) : (
          <Card className="divide-y divide-border p-0">
            {patrimonio.detalle.map((d, idx) => (
              <div key={`${d.nombre}-${idx}`} className="flex items-center gap-3 px-4 py-3">
                <IconTile name={d.icono} color={d.color} className="size-9 rounded-lg" iconClassName="size-4" />
                <p className="min-w-0 flex-1 truncate text-sm font-semibold">{d.nombre}</p>
                <Money monto={d.monto} decimales={false} className={`shrink-0 text-sm font-bold ${d.tipo === "pasivo" ? "text-negative" : "text-positive"}`} />
              </div>
            ))}
          </Card>
        )}
      </section>
    </div>
  );
}
