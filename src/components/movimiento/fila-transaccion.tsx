"use client";

import { useState } from "react";
import {
  ChevronUp,
  CheckCircle2,
  Circle,
  CreditCard,
  ArrowRightLeft,
  Landmark,
  RefreshCw,
  EllipsisVertical,
  Pencil,
  Ban,
} from "lucide-react";
import { IconTile } from "@/components/ui/icon";
import { Money } from "@/components/ui/money";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { AdjuntosMovimiento } from "./adjuntos-movimiento";
import type { Movimiento, MetodoPago } from "@/lib/types";

/* ── Helpers ─────────────────────────────────────────────── */

/** Signo aplicado por concatenación de texto -- nunca aritmética sobre el monto. */
function presentacion(m: Movimiento): { montoConSigno: string; colorClass: string; signoExplicito: boolean } {
  if (m.tipo === "ingreso") return { montoConSigno: m.monto, colorClass: "text-positive", signoExplicito: true };
  if (m.tipo === "transferencia_interna" || m.tipo === "ajuste")
    return { montoConSigno: m.monto, colorClass: "text-muted-foreground", signoExplicito: false };
  return { montoConSigno: `-${m.monto}`, colorClass: "text-negative", signoExplicito: true };
}

/* Colores de etiquetas según valor */
const ETIQUETA_COLORS: Record<string, string> = {
  semanal:   "bg-blue-500/10 text-blue-500 dark:bg-blue-500/15 dark:text-blue-400",
  fijo:      "bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400",
  ocasional: "bg-amber-500/10 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400",
  ocio:      "bg-violet-500/10 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400",
  movilidad: "bg-cyan-500/10 text-cyan-600 dark:bg-cyan-500/15 dark:text-cyan-400",
};

export function EtiquetaBadge({ valor }: { valor: string }) {
  const colorClass =
    ETIQUETA_COLORS[valor.toLowerCase()] ??
    "bg-muted text-muted-foreground";
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none whitespace-nowrap",
        colorClass,
      )}
    >
      {valor}
    </span>
  );
}

/* Efecto contable */
const EFECTO_LABEL: Record<MetodoPago, string> = {
  debito: "Débito (D)",
  credito: "Crédito (C)",
  efectivo: "Efectivo",
  transferencia: "Transferencia",
  digital: "Digital",
};

/* ── Componente principal ─────────────────────────────────── */

interface FilaTransaccionProps {
  mov: Movimiento;
  onEditar?: () => void;
  onAnular?: () => void;
  puedeEditar?: boolean;
  puedeAnular?: boolean;
  motivoEditarBloqueado?: string;
  motivoAnularBloqueado?: string;
}

export function FilaTransaccion({
  mov,
  onEditar,
  onAnular,
  puedeEditar = true,
  puedeAnular = true,
  motivoEditarBloqueado,
  motivoAnularBloqueado,
}: FilaTransaccionProps) {
  const [abierta, setAbierta] = useState(false);
  const { montoConSigno, colorClass, signoExplicito } = presentacion(mov);
  const mostrarMenu = !!onEditar || !!onAnular;

  const cuentaLabel = mov.cuentaMascara
    ? `${mov.cuenta} •••• ${mov.cuentaMascara}`
    : mov.cuenta;

  return (
    <div className="overflow-hidden transition-all">
      {/* ── Fila colapsada ─────────────────────────────────── */}
      <div className="flex items-center">
        <button
          type="button"
          onClick={() => setAbierta((a) => !a)}
          className="flex flex-1 items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/20"
        >
          {/* Icono de categoría */}
          <div className="shrink-0">
            <IconTile
              name={mov.categoriaIcono}
              color={mov.categoriaColor}
              className="size-10 rounded-full"
              iconClassName="size-5"
            />
          </div>

          {/* Descripción + meta */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-[13px] font-bold leading-tight">
                {mov.descripcion}
              </p>
              {mov.etiqueta && <EtiquetaBadge valor={mov.etiqueta} />}
              {mov.esHormiga && (
                <span className="shrink-0 rounded-full bg-caution/10 px-1.5 py-0.5 text-[10px] font-bold leading-none text-caution dark:bg-caution/15 whitespace-nowrap">
                  Hormiga
                </span>
              )}
            </div>
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
              {[mov.categoria, mov.subcategoria].filter(Boolean).join(" · ")}
            </p>
            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground whitespace-nowrap">
              {mov.cuentaMascara ? (
                <>
                  <CreditCard className="size-3 shrink-0" />
                  <span className="truncate">{mov.cuenta} •••• {mov.cuentaMascara}</span>
                </>
              ) : (
                <>
                  <Landmark className="size-3 shrink-0" />
                  <span className="truncate">{mov.cuenta}</span>
                </>
              )}
            </p>
          </div>

          {/* Monto + chevron */}
          <div className="flex shrink-0 flex-col items-end gap-1">
            <Money
              monto={montoConSigno}
              moneda={mov.moneda}
              decimales={false}
              signoExplicito={signoExplicito}
              className={cn("text-[13px] font-extrabold tabular", colorClass)}
            />
            <ChevronUp
              className={cn(
                "size-4 text-muted-foreground/50 transition-transform duration-200",
                !abierta && "rotate-180",
              )}
            />
          </div>
        </button>

        {/* Acciones: editar/anular */}
        {mostrarMenu && (
          <div className="shrink-0 pr-2">
            <DropdownMenu
              etiqueta={`Acciones de ${mov.descripcion}`}
              trigger={
                <span className="flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
                  <EllipsisVertical className="size-4" />
                </span>
              }
              items={[
                {
                  label: "Editar",
                  icon: <Pencil className="size-4" />,
                  onClick: () => onEditar?.(),
                  disabled: !puedeEditar,
                  disabledReason: motivoEditarBloqueado,
                },
                {
                  label: "Anular",
                  icon: <Ban className="size-4" />,
                  onClick: () => onAnular?.(),
                  variant: "danger",
                  disabled: !puedeAnular,
                  disabledReason: motivoAnularBloqueado,
                  separator: true,
                },
              ]}
            />
          </div>
        )}
      </div>

      {/* ── Panel expandido ─────────────────────────────────── */}
      <div
        className={cn(
          "grid transition-all duration-200 ease-in-out",
          abierta ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="overflow-hidden">
          <div className="mx-4 mb-3 rounded-xl border border-border/60 bg-muted/20 dark:bg-muted/5 px-3.5 py-3">

            {/* Fila 1: Cuenta + Efecto contable */}
            <div className="flex items-start gap-6">
              <div className="flex-1 min-w-0">
                <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground/60">Cuenta</p>
                <p className="mt-0.5 text-[12px] font-bold leading-tight">
                  {mov.tipo === "transferencia_interna" ? (
                    <span className="flex items-center gap-1 flex-wrap">
                      {mov.cuenta}
                      <ArrowRightLeft className="size-3 text-muted-foreground/50" />
                      {mov.cuentaDestino}
                    </span>
                  ) : (
                    cuentaLabel
                  )}
                </p>
              </div>
              {mov.metodoPago && (
                <div className="shrink-0 text-right">
                  <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground/60">Efecto</p>
                  <p className="mt-0.5 text-[12px] font-bold leading-tight">
                    {EFECTO_LABEL[mov.metodoPago]}
                  </p>
                </div>
              )}
            </div>

            {/* Separador sutil */}
            <div className="my-2.5 border-t border-border/40" />

            {/* Fila 2: Badges de estado en línea horizontal */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Conciliado (sólo aplica si no es efectivo) */}
              {mov.cuentaTipo !== "efectivo" && (
                mov.conciliado ? (
                  <span className="flex items-center gap-1 rounded-md bg-positive/8 px-1.5 py-0.5 text-[10px] font-bold text-positive dark:bg-positive/10">
                    <CheckCircle2 className="size-3" /> Conciliado
                  </span>
                ) : (
                  <span className="flex items-center gap-1 rounded-md bg-muted/40 px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground">
                    <Circle className="size-3" /> Sin conciliar
                  </span>
                )
              )}
              {/*
                Recurrente. No es un booleano del movimiento: lo es por haber
                nacido de una plantilla recurrente (§5.1.3). Si la plantilla se
                borra, el movimiento ya registrado sigue siendo real y deja de
                anunciarse como recurrente, que es lo correcto.
              */}
              {mov.plantillaRecurrenteId && (
                <span className="flex items-center gap-1 rounded-md bg-primary/8 px-1.5 py-0.5 text-[10px] font-bold text-primary dark:bg-primary/10">
                  <RefreshCw className="size-3" /> Recurrente
                </span>
              )}
              {/* Extraordinario */}
              {mov.esExtraordinario && (
                <span className="rounded-md bg-caution/8 px-1.5 py-0.5 text-[10px] font-bold text-caution dark:bg-caution/10">
                  Extraordinario
                </span>
              )}
              {/* Etiqueta */}
              {mov.etiqueta && <EtiquetaBadge valor={mov.etiqueta} />}
            </div>

            {/*
              Adjuntos reales sobre Supabase Storage.
              `abierta &&` no es cosmético: el panel expandido SIEMPRE está en el
              DOM (se colapsa con `grid-rows-[0fr]`, no se desmonta), así que sin
              esta condición cada fila del libro montaría el componente y
              dispararía su propia consulta de adjuntos — decenas de consultas
              para un panel que nadie ha abierto.
            */}
            {abierta && (
              <>
                <div className="my-2.5 border-t border-border/40" />
                <AdjuntosMovimiento movimientoId={mov.id} />
              </>
            )}

            {/* Notas */}
            {mov.notas && (
              <>
                <div className="my-2.5 border-t border-border/40" />
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  <span className="font-bold text-muted-foreground/80">Nota: </span>
                  {mov.notas}
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
