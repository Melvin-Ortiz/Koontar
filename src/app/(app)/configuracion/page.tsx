"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import Link from "next/link";
import {
  ChevronLeft,
  LayoutGrid,
  Palette,
  Globe,
  Settings,
  ShieldCheck,
  User,
  LogOut,
  Sliders,
  Check,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useDensity } from "@/components/providers/density-provider";
import { espacio } from "@/lib/demo-data";
import { signOutAction } from "@/app/(app)/mas/actions";
import { cn } from "@/lib/utils";

export default function ConfiguracionPage() {
  const { modo, setModo } = useDensity();
  const { resolvedTheme, setTheme } = useTheme();
  const [montado, setMontado] = useState(false);

  useEffect(() => {
    setMontado(true);
  }, []);

  const esOscuro = montado && resolvedTheme === "dark";

  return (
    <div className="space-y-5">
      {/* Cabecera con botón de retroceso */}
      <div className="flex items-center gap-3">
        <Link
          href="/mas"
          className="flex size-9 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label="Volver a Más"
        >
          <ChevronLeft className="size-5" />
        </Link>
        <div>
          <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">
            Configuración
          </h1>
          <p className="text-xs text-muted-foreground">
            Personaliza tus preferencias y cuenta
          </p>
        </div>
      </div>

      {/* Sección 1: Interfaz y Densidad (Simple/Avanzado) */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground/80">
          Interfaz y Densidad
        </h2>
        <Card className="p-4 space-y-4">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Sliders className="size-5" />
            </span>
            <div className="space-y-1">
              <h3 className="text-sm font-bold">Modo de Visualización</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Elige cómo prefieres ver tus finanzas. El Modo Avanzado muestra
                tablas densas y análisis contables más detallados, ideal para
                pantallas grandes o usuarios experimentados.
              </p>
            </div>
          </div>

          {/* Selector de modo estilo segmented control premium */}
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted/40 p-1.5 border border-border/40">
            <button
              type="button"
              onClick={() => setModo("simple")}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 py-2.5 rounded-lg text-xs font-extrabold tracking-wide transition-all",
                modo === "simple"
                  ? "bg-card text-foreground shadow-sm border border-border/60"
                  : "bg-transparent text-muted-foreground hover:text-foreground hover:bg-muted/30"
              )}
            >
              <span>Modo Normal (Simple)</span>
              <span className="text-[10px] font-medium text-muted-foreground/75">
                Layout amigable e intuitivo
              </span>
            </button>
            <button
              type="button"
              onClick={() => setModo("avanzado")}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 py-2.5 rounded-lg text-xs font-extrabold tracking-wide transition-all",
                modo === "avanzado"
                  ? "bg-card text-foreground shadow-sm border border-border/60"
                  : "bg-transparent text-muted-foreground hover:text-foreground hover:bg-muted/30"
              )}
            >
              <span>Modo Avanzado</span>
              <span className="text-[10px] font-medium text-muted-foreground/75">
                Tabla densa y análisis contable
              </span>
            </button>
          </div>
        </Card>
      </section>

      {/* Sección 2: Personalización */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground/80">
          Personalización
        </h2>
        <Card className="p-0 divide-y divide-border">
          {/* Apariencia / Tema */}
          <div className="flex w-full items-center justify-between gap-3 px-4 py-3.5">
            <div className="flex items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--chart-4)] text-white">
                <Palette className="size-4.5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold">Apariencia</p>
                <p className="text-xs text-muted-foreground">
                  {esOscuro ? "Modo oscuro activo" : "Modo claro activo"}
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={esOscuro}
              aria-label="Cambiar tema"
              onClick={() => setTheme(esOscuro ? "light" : "dark")}
              className={cn(
                "relative h-6.5 w-12 shrink-0 rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-background",
                esOscuro ? "bg-primary" : "bg-muted"
              )}
            >
              <span
                className={cn(
                  "absolute top-0.5 size-5.5 rounded-full bg-white shadow-sm transition-transform",
                  esOscuro ? "translate-x-[22px]" : "translate-x-0.5"
                )}
              />
            </button>
          </div>

          {/* Moneda */}
          <div className="flex w-full items-center justify-between gap-3 px-4 py-3.5">
            <div className="flex items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--chart-3)] text-white">
                <Globe className="size-4.5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold">Moneda del Espacio</p>
                <p className="text-xs text-muted-foreground">
                  Establece la divisa predeterminada
                </p>
              </div>
            </div>
            <span className="text-xs font-bold text-muted-foreground bg-muted/60 px-2.5 py-1 rounded-lg border border-border/40">
              DOP (RD$) 🇩🇴
            </span>
          </div>

          {/* Categorías */}
          <Link
            href="/configuracion/categorias"
            className="flex w-full items-center justify-between gap-3 px-4 py-3.5 hover:bg-muted/30 transition-colors"
          >
            <div className="flex items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--chart-8)] text-white">
                <LayoutGrid className="size-4.5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold">Categorías y Subcategorías</p>
                <p className="text-xs text-muted-foreground">
                  Configura tus propios conceptos
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-primary">Gestionar</span>
          </Link>
        </Card>
      </section>

      {/* Sección 3: Seguridad */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground/80">
          Seguridad y Privacidad
        </h2>
        <Card className="p-0">
          <div className="flex w-full items-center justify-between gap-3 px-4 py-3.5">
            <div className="flex items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--chart-2)] text-white">
                <ShieldCheck className="size-4.5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold">Seguridad biométrica</p>
                <p className="text-xs text-muted-foreground">
                  Bloqueo por FaceID o Huella dactilar
                </p>
              </div>
            </div>
            <span className="text-xs font-bold text-muted-foreground bg-muted/60 px-2 py-0.5 rounded-md">
              Próximamente
            </span>
          </div>
        </Card>
      </section>

      {/* Sección 4: Cuenta */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground/80">
          Cuenta
        </h2>
        <Card className="flex items-center gap-3.5 p-4">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-base font-bold text-primary-foreground">
            {espacio.inicial}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold">{espacio.usuario}</p>
            <p className="truncate text-xs text-muted-foreground">
              {espacio.email}
            </p>
          </div>
          <span className="rounded-full bg-primary-subtle px-2 py-0.5 text-[10px] font-extrabold tracking-wider uppercase text-primary">
            Plan Personal
          </span>
        </Card>

        {/* Botón de logout */}
        <form action={signOutAction} className="pt-2">
          <Button
            type="submit"
            variant="outline"
            className="w-full justify-center gap-2 text-negative border-negative/30 hover:bg-negative/5"
          >
            <LogOut className="size-4" />
            Cerrar sesión
          </Button>
        </form>
      </section>

      <p className="text-center text-[10px] text-muted-foreground pt-4">
        Koontar v0.1 · Quisoft One · Cada decisión cuenta
      </p>
    </div>
  );
}
