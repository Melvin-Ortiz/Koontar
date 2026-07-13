"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { tabsMovil } from "./nav-config";

/**
 * Barra inferior (móvil/tablet), calibrada contra el prototipo: 4 destinos +
 * botón azul central elevado. Respeta el safe-area inferior.
 */
export function BottomNav({ onRegistrar }: { onRegistrar: () => void }) {
  const pathname = usePathname();
  const izquierda = tabsMovil.slice(0, 2);
  const derecha = tabsMovil.slice(2, 4);

  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 lg:hidden">
      <div className="border-t border-border bg-card/95 backdrop-blur-xl">
        <div className="mx-auto grid max-w-lg grid-cols-5 items-center px-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5">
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
        "flex min-w-0 flex-col items-center gap-0.5 rounded-lg px-1 py-1 text-[10.5px] font-semibold transition-colors",
        activo ? "text-primary" : "text-muted-foreground hover:text-foreground",
      )}
    >
      <Icon className="size-[22px]" strokeWidth={activo ? 2.4 : 2} />
      <span className="w-full truncate text-center">{item.label}</span>
    </Link>
  );
}
