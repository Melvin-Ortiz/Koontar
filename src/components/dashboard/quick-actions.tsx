import Link from "next/link";
import { IconTile } from "@/components/ui/icon";

/**
 * "Accesos rápidos": solo páginas que NO están ya en el menú inferior
 * (Inicio, Transacciones, Metas, Más). 4 tiles fijos, centrados, sin scroll
 * horizontal — pensados para caber en pantallas de 375 a 425px. Íconos con
 * el mismo tratamiento de degradado que el resto de la app (IconTile).
 */
const ACCIONES = [
  { label: "Presupuesto", icon: "PieChart", color: "chart-1", href: "/presupuesto" },
  { label: "Cuentas", icon: "Landmark", color: "chart-2", href: "/cuentas" },
  { label: "Deudas", icon: "Scale", color: "chart-3", href: "/deudas" },
  { label: "Más opciones", icon: "LayoutGrid", color: "chart-8", href: "/mas" },
];

export function QuickActions() {
  return (
    <section>
      <h2 className="mb-3 text-[15px] font-bold">Accesos rápidos</h2>
      <div className="mx-auto grid max-w-sm grid-cols-4 gap-2 sm:gap-3">
        {ACCIONES.map((a) => (
          <Link
            key={a.label}
            href={a.href}
            className="group flex flex-col items-center gap-1.5 rounded-2xl border border-border bg-card px-1 py-3 shadow-xs transition-shadow hover:shadow-md active:scale-[0.97]"
          >
            <IconTile
              name={a.icon}
              color={a.color}
              className="size-10 rounded-full transition-transform group-hover:scale-105 sm:size-11"
              iconClassName="size-[18px] sm:size-5"
            />
            <span className="line-clamp-2 w-full text-center text-[10.5px] font-semibold leading-tight text-foreground sm:text-[11px]">
              {a.label}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
