import { Users, CheckCircle2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { getSanesByEspacio } from "@/lib/queries/san";
import { getCuentas } from "@/lib/queries/cuentas";
import { formatFecha } from "@/lib/format";
import { CrearSanDialog } from "./crear-san-dialog";
import { RegistrarAccionSanDialog } from "./registrar-accion-san-dialog";

export default async function SanPage() {
  // sanes es el contenido principal: si falla, propaga al error boundary de
  // la ruta en vez de mostrarse como "no tienes SANes".
  const [sanes, cuentas] = await Promise.all([getSanesByEspacio(), getCuentas()]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">
          SAN Dominicano
        </h1>
        <CrearSanDialog cuentas={cuentas} />
      </div>

      {sanes.length === 0 ? (
        <Card className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
          <div className="mb-1 flex size-14 items-center justify-center rounded-2xl bg-primary/10">
            <Users className="size-7 text-primary" />
          </div>
          <div>
            <p className="text-base font-bold">Todavía no tienes SANes registrados</p>
            <p className="mt-1 max-w-xs text-sm text-muted-foreground">
              Un SAN te ayuda a rastrear tus cuotas y saber exactamente cuándo te toca recibir el pozo.
            </p>
          </div>
          <CrearSanDialog cuentas={cuentas} />
        </Card>
      ) : (
        <div className="space-y-3">
          {sanes.map((s) => (
            <Card key={s.id} className="p-4 sm:p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate text-base font-bold">{s.nombre}</h3>
                  <p className="text-xs text-muted-foreground">
                    {s.numero_participantes} participantes ·{" "}
                    <Money monto={s.monto_cuota} decimales={false} /> {s.periodicidad}
                  </p>
                </div>
                {s.pozo_cobrado && (
                  <span className="flex shrink-0 items-center gap-1 rounded-full bg-positive-subtle px-2.5 py-1 text-xs font-bold text-positive">
                    <CheckCircle2 className="size-3.5" /> Pozo cobrado
                  </span>
                )}
              </div>

              {/* Progreso de cuotas */}
              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span>Cuotas pagadas</span>
                  <span>
                    {s.cuotas_pagadas} / {s.numero_participantes}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-[width]"
                    style={{
                      width: `${Math.min(
                        100,
                        (s.cuotas_pagadas / s.numero_participantes) * 100
                      )}%`,
                    }}
                  />
                </div>
              </div>

              {/* Metadatos */}
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border text-xs">
                <div>
                  <p className="text-muted-foreground font-medium">Tu turno de cobro</p>
                  <p className="font-bold">Turno {s.mi_turno_numero} ({formatFecha(s.fecha_turno_cobro, true)})</p>
                </div>
                <div>
                  <p className="text-muted-foreground font-medium">Pozo estimado</p>
                  <Money monto={s.monto_pozo} decimales={false} className="font-bold text-primary" />
                </div>
              </div>

              {/* Acciones */}
              <div className="flex flex-wrap items-center gap-2 border-t border-border pt-2.5">
                <RegistrarAccionSanDialog sanId={s.id} tipo="cuota" montoSugerido={s.monto_cuota} cuentas={cuentas} />
                {!s.pozo_cobrado && (
                  <RegistrarAccionSanDialog sanId={s.id} tipo="pozo" montoSugerido={s.monto_pozo} cuentas={cuentas} />
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
