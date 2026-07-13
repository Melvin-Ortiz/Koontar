"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { tabsMovil } from "./nav-config";

/**
 * Barra inferior (móvil/tablet): 4 destinos + botón azul central elevado.
 * Fondo opaco (no translúcido), sombra ascendente marcada y una línea de
 * acento de marca arriba — para que se distinga claramente del contenido en
 * ambos temas, no se difumine con el fondo.
 */
export function BottomNav({ onRegistrar }: { onRegistrar: () => void }) {
  const pathname = usePathname();
  const izquierda = tabsMovil.slice(0, 2);
  const derecha = tabsMovil.slice(2, 4);

  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 lg:hidden">
      <div
        className="relative border-t border-border/80 bg-card"
        style={{ boxShadow: "0 -10px 28px -10px hsl(var(--shadow-color) / 0.28)" }}
      >
        {/* Línea de acento de marca */}
        <div className="brand-accent-line absolute inset-x-0 top-0 h-[2.5px]" />

        <div className="mx-auto grid max-w-lg grid-cols-5 items-center px-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2">
          {izquierda.map((item) => (
            <TabLink key={item.href} item={item} pathname={pathname} />
          ))}

          <div className="flex justify-center">
            <button
              type="button"
              onClick={onRegistrar}
              aria-label="Registrar transacción"
              className="-mt-7 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-4 ring-background transition-all hover:bg-primary-hover active:scale-95"
            >
              <Plus className="size-7" strokeWidth={2.25} />
            </button>
          </div>

          {derecha.map((item) => (
            <TabLink key={item.href} item={item} pathname={pathname} />
          ))}
        </div>
      </div>

      <style>{`
        .brand-accent-line {
          background: linear-gradient(90deg, transparent, var(--primary), transparent);
          opacity: 0.55;
        }
      `}</style>
    </nav>
  );
}

function TabLink({
  item,
  pathname,
}: {
  item: (typeof tabsMovil)[number];
  pathname: string;
}) {
  const activo = pathname === item.href || pathname.startsWith(`${item.href}/`);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      className={cn(
        "flex min-w-0 flex-col items-center gap-0.5 rounded-lg py-1 text-[10.5px] font-semibold transition-colors",
        activo ? "text-primary" : "text-muted-foreground hover:text-foreground",
      )}
    >
      <span
        className={cn(
          "flex size-8 items-center justify-center rounded-full transition-colors",
          activo && "bg-primary-subtle",
        )}
      >
        <Icon className="size-[21px]" strokeWidth={activo ? 2.5 : 2} />
      </span>
      <span className="w-full truncate text-center">{item.label}</span>
    </Link>
  );
}
