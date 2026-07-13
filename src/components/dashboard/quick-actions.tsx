"use client";

import Link from "next/link";
import { Plus, Target, CreditCard, PieChart, ArrowRightLeft, LayoutGrid } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * "Accesos rápidos" del prototipo: tiles de ícono con color pleno.
 * En móvil scrollean horizontal; en pantallas anchas caben todos.
 */
const ACCIONES = [
  { label: "Nueva transacción", icon: Plus, bg: "bg-primary", accion: "registrar" as const },
  { label: "Nueva meta", icon: Target, bg: "bg-[var(--chart-2)]", href: "/metas" },
  { label: "Pagar tarjeta", icon: CreditCard, bg: "bg-[var(--chart-3)]", href: "/deudas" },
  { label: "Presupuesto", icon: PieChart, bg: "bg-[var(--chart-4)]", href: "/presupuesto" },
  { label: "Transferir", icon: ArrowRightLeft, bg: "bg-[var(--chart-6)]", accion: "registrar" as const },
  { label: "Más acciones", icon: LayoutGrid, bg: "bg-[var(--chart-8)]", href: "/mas" },
];

export function QuickActions({ onRegistrar }: { onRegistrar: () => void }) {
  return (
    <section>
      <h2 className="mb-3 text-[15px] font-bold">Accesos rápidos</h2>
      <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-6 sm:overflow-visible sm:px-0">
        {ACCIONES.map((a) => {
          const Icon = a.icon;
          const contenido = (
            <>
              <span
                className={cn(
                  "flex size-11 items-center justify-center rounded-full text-white shadow-sm transition-transform group-hover:scale-105 group-active:scale-95",
                  a.bg,
                )}
              >
                <Icon className="size-5" />
              </span>
              <span className="w-full text-center text-[11px] font-semibold leading-tight text-foreground">
                {a.label}
              </span>
            </>
          );
          const clases =
            "group flex w-[76px] shrink-0 flex-col items-center gap-2 rounded-2xl border border-border bg-card px-1.5 py-3 shadow-xs transition-shadow hover:shadow-sm sm:w-auto";

          return a.href ? (
            <Link key={a.label} href={a.href} className={clases}>
              {contenido}
            </Link>
          ) : (
            <button key={a.label} type="button" onClick={onRegistrar} className={clases}>
              {contenido}
            </button>
          );
        })}
      </div>
    </section>
  );
}
