"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  BellRing,
  CheckCheck,
  Info,
  TriangleAlert,
  X,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { formatFechaRelativa } from "@/lib/format";
import { ActivarPush } from "@/components/alertas/activar-push";
import {
  marcarAlertaLeida,
  marcarTodasLeidas,
  descartarAlerta,
  type AlertaDB,
} from "@/lib/queries/alertas";

const ESTILO_SEVERIDAD = {
  info: {
    icono: Info,
    borde: "border-border",
    color: "text-muted-foreground",
    fondo: "bg-muted",
  },
  aviso: {
    icono: TriangleAlert,
    borde: "border-caution/40",
    color: "text-caution",
    fondo: "bg-caution/10",
  },
  critica: {
    icono: AlertTriangle,
    borde: "border-destructive/40",
    color: "text-destructive",
    fondo: "bg-destructive/10",
  },
} as const;

export function AlertasClient({ alertas }: { alertas: AlertaDB[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const noLeidas = alertas.filter((a) => !a.leida_at).length;

  function accion(fn: () => Promise<{ ok: boolean }>) {
    startTransition(async () => {
      await fn();
      router.refresh();
    });
  }

  return (
    <div className="space-y-5 pb-6">
      <header className="flex items-center gap-3">
        <Link
          href="/dashboard"
          aria-label="Volver al Dashboard"
          className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-card transition-colors hover:bg-muted/50"
        >
          <ArrowLeft className="size-4" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-extrabold leading-tight">Avisos</h1>
          <p className="text-xs text-muted-foreground">
            {noLeidas > 0 ? `${noLeidas} sin leer` : "Todo al día"}
          </p>
        </div>
        {noLeidas > 0 && (
          <button
            type="button"
            onClick={() => accion(marcarTodasLeidas)}
            disabled={isPending}
            className="flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-xs font-bold transition-colors hover:bg-muted/50 disabled:opacity-40"
          >
            <CheckCheck className="size-4" />
            Marcar leídas
          </button>
        )}
      </header>

      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground/80">
          Notificaciones
        </h2>
        <ActivarPush />
        <p className="text-[11px] leading-snug text-muted-foreground">
          Los avisos aparecen siempre aquí. Actívalos también en el teléfono para
          enterarte sin abrir la app.
        </p>
      </section>

      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground/80">
          Historial
        </h2>

        {alertas.length === 0 ? (
          <Card className="space-y-2 p-6 text-center">
            <BellRing className="mx-auto size-8 text-muted-foreground/50" />
            <p className="text-sm font-bold">No hay avisos</p>
            <p className="text-xs text-muted-foreground">
              Koontar te avisará cuando se acerque el pago de una deuda, el corte
              de una tarjeta o te quede poco margen en una categoría.
            </p>
          </Card>
        ) : (
          <ul className="space-y-2">
            {alertas.map((a) => {
              const estilo = ESTILO_SEVERIDAD[a.severidad] ?? ESTILO_SEVERIDAD.info;
              const Icono = estilo.icono;
              const leida = !!a.leida_at;

              return (
                <li key={a.id}>
                  <Card className={`p-3.5 ${estilo.borde} ${leida ? "opacity-60" : ""}`}>
                    <div className="flex items-start gap-3">
                      <span
                        className={`flex size-8 shrink-0 items-center justify-center rounded-full ${estilo.fondo} ${estilo.color}`}
                      >
                        <Icono className="size-4" />
                      </span>

                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-bold leading-snug">{a.titulo}</p>
                        <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                          {a.cuerpo}
                        </p>
                        <p className="mt-1 text-[10px] text-muted-foreground/70">
                          {formatFechaRelativa(a.created_at)}
                        </p>

                        {a.ruta && (
                          <Link
                            href={a.ruta}
                            onClick={() => {
                              if (!leida) void marcarAlertaLeida(a.id);
                            }}
                            className="mt-2 inline-flex items-center rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-bold text-primary transition-colors hover:bg-primary/15"
                          >
                            Ver
                          </Link>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => accion(() => descartarAlerta(a.id))}
                        disabled={isPending}
                        aria-label={`Descartar: ${a.titulo}`}
                        className="shrink-0 rounded-full p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
                      >
                        <X className="size-4" />
                      </button>
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
