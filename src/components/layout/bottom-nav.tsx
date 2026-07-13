"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { navItems } from "./nav-config";

/**
 * Barra de navegación inferior (móvil/tablet). 4 destinos + botón central
 * flotante de registrar. Respeta el safe-area inferior (notch/gesture bar).
 */
export function BottomNav({ onRegistrar }: { onRegistrar: () => void }) {
  const pathname = usePathname();
  const items = navItems.filter((i) => i.enBarra).slice(0, 4);
  const izquierda = items.slice(0, 2);
  const derecha = items.slice(2, 4);

  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 lg:hidden">
      <div className="relative border-t border-border bg-card/90 backdrop-blur-xl">
        <div className="mx-auto grid max-w-lg grid-cols-5 items-end px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2">
          {izquierda.map((item) => (
            <TabLink key={item.href} item={item} pathname={pathname} />
          ))}

          {/* Botón central de registrar */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={onRegistrar}
              aria-label="Registrar movimiento"
              className="brand-gradient -mt-6 flex size-14 items-center justify-center rounded-full text-primary-foreground shadow-lg ring-4 ring-background transition-transform active:scale-95"
            >
              <Plus className="size-6" strokeWidth={2.5} />
            </button>
          </div>

          {derecha.map((item) => (
            <TabLink key={item.href} item={item} pathname={pathname} />
          ))}
        </div>
      </div>
    </nav>
  );
}

function TabLink({
  item,
  pathname,
}: {
  item: (typeof navItems)[number];
  pathname: string;
}) {
  const activo = pathname === item.href || pathname.startsWith(`${item.href}/`);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      className={cn(
        "flex flex-col items-center gap-1 rounded-lg py-1 text-[11px] font-semibold transition-colors",
        activo ? "text-primary" : "text-muted-foreground",
      )}
    >
      <Icon className={cn("size-[22px]", activo && "fill-primary/10")} />
      {item.label}
    </Link>
  );
}
