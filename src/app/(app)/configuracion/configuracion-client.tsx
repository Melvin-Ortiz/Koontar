"use client";

import { useHidratado } from "@/lib/use-hidratado";
import { useTheme } from "next-themes";
import Link from "next/link";
import {
  ChevronLeft,
  LayoutGrid,
  Palette,
  Globe,
  ShieldCheck,
  LogOut,
  Sliders,
  ExternalLink,
  FileText,
  Lock,
  Scale,
  ArrowRightLeft,
  BellRing,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useDensity } from "@/components/providers/density-provider";
import { signOutAction } from "@/app/(app)/mas/actions";
import { EliminarCuentaDialog } from "./eliminar-cuenta-dialog";
import { cn } from "@/lib/utils";

interface ConfiguracionClientProps {
  nombre: string;
  email: string;
  inicial: string;
}

/**
 * UI de Configuración — recibe perfil real del usuario desde el Server Component padre.
 * Incluye: Interfaz, Personalización, Seguridad y Privacidad, Marco Legal, Cuenta.
 */
export function ConfiguracionClient({ nombre, email, inicial }: ConfiguracionClientProps) {
  const { modo, setModo } = useDensity();
  const { resolvedTheme, setTheme } = useTheme();
  const montado = useHidratado();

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

      {/* Sección 1: Interfaz y Densidad */}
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

          {/* Reglas de alerta y canales de notificación */}
          <Link
            href="/configuracion/alertas"
            className="flex w-full items-center justify-between gap-3 px-4 py-3.5 hover:bg-muted/30 transition-colors"
          >
            <div className="flex items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--chart-2)] text-white">
                <BellRing className="size-4.5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold">Alertas y notificaciones</p>
                <p className="text-xs text-muted-foreground">
                  Qué vigilar, con qué umbral y por dónde
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-primary">Gestionar</span>
          </Link>

          {/* Tipos de cambio */}
          <Link
            href="/configuracion/tasas"
            className="flex w-full items-center justify-between gap-3 px-4 py-3.5 hover:bg-muted/30 transition-colors"
          >
            <div className="flex items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--chart-6)] text-white">
                <ArrowRightLeft className="size-4.5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold">Tipos de cambio</p>
                <p className="text-xs text-muted-foreground">
                  Fija tú la tasa de cada moneda
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-primary">Gestionar</span>
          </Link>
        </Card>
      </section>

      {/* Sección 3: Seguridad y Privacidad */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground/80">
          Seguridad y Privacidad
        </h2>
        <Card className="p-0 divide-y divide-border">
          <div className="flex w-full items-center justify-between gap-3 px-4 py-3.5">
            <div className="flex items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500">
                <Lock className="size-4.5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">Datos aislados con RLS</p>
                <p className="text-xs text-muted-foreground">
                  Supabase Row Level Security activo
                </p>
              </div>
            </div>
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20">
              Activo ✓
            </span>
          </div>
        </Card>
      </section>

      {/* Sección 4: Marco Legal y Regulatorio */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground/80">
          Marco Legal y Regulatorio
        </h2>
        <Card className="p-0 divide-y divide-border">
          {/* Ley 172-13 */}
          <a
            href="https://indotel.gob.do/legislacion/ley-172-13/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center gap-3 px-4 py-3 hover:bg-muted/30 transition-colors group"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-500">
              <ShieldCheck className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">Ley No. 172-13 — Protección de Datos</p>
              <p className="text-xs text-muted-foreground">Datos personales · República Dominicana</p>
            </div>
            <ExternalLink className="size-3.5 shrink-0 text-muted-foreground group-hover:text-primary transition-colors" />
          </a>

          {/* Ley 53-07 */}
          <a
            href="https://indotel.gob.do/legislacion/ley-53-07/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center gap-3 px-4 py-3 hover:bg-muted/30 transition-colors group"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-blue-500/10 text-blue-500">
              <Lock className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">Ley No. 53-07 — Crímenes de Alta Tecnología</p>
              <p className="text-xs text-muted-foreground">Ciberseguridad · República Dominicana</p>
            </div>
            <ExternalLink className="size-3.5 shrink-0 text-muted-foreground group-hover:text-primary transition-colors" />
          </a>

          {/* Ley 126-02 */}
          <a
            href="https://indotel.gob.do/legislacion/ley-126-02/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center gap-3 px-4 py-3 hover:bg-muted/30 transition-colors group"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-purple-500/10 text-purple-500">
              <Scale className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">Ley No. 126-02 — Comercio Electrónico</p>
              <p className="text-xs text-muted-foreground">Firmas digitales y e-commerce · República Dominicana</p>
            </div>
            <ExternalLink className="size-3.5 shrink-0 text-muted-foreground group-hover:text-primary transition-colors" />
          </a>

          {/* Supabase Trust Center */}
          <a
            href="https://supabase.com/security"
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center gap-3 px-4 py-3 hover:bg-muted/30 transition-colors group"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--chart-1)]/10 text-[var(--chart-1)]">
              <ShieldCheck className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">Supabase Security & Compliance</p>
              <p className="text-xs text-muted-foreground">SOC 2 Type II · ISO 27001 · GDPR · Infraestructura</p>
            </div>
            <ExternalLink className="size-3.5 shrink-0 text-muted-foreground group-hover:text-primary transition-colors" />
          </a>

          {/* Política de privacidad interna */}
          <Link
            href="/privacidad"
            className="flex w-full items-center gap-3 px-4 py-3 hover:bg-muted/30 transition-colors group"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <FileText className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">Política de Privacidad de Koontar</p>
              <p className="text-xs text-muted-foreground">Cómo tratamos y protegemos tus datos</p>
            </div>
            <ExternalLink className="size-3.5 shrink-0 text-muted-foreground group-hover:text-primary transition-colors" />
          </Link>

          {/* Términos de servicio */}
          <Link
            href="/terminos"
            className="flex w-full items-center gap-3 px-4 py-3 hover:bg-muted/30 transition-colors group"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <FileText className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">Términos y Condiciones</p>
              <p className="text-xs text-muted-foreground">Condiciones de uso del servicio</p>
            </div>
            <ExternalLink className="size-3.5 shrink-0 text-muted-foreground group-hover:text-primary transition-colors" />
          </Link>
        </Card>
      </section>

      {/* Sección 5: Cuenta */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground/80">
          Mi Cuenta
        </h2>

        {/* Perfil */}
        <Card className="flex items-center gap-3.5 p-4">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-base font-bold text-primary-foreground">
            {inicial}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold">{nombre}</p>
            <p className="truncate text-xs text-muted-foreground">{email}</p>
          </div>
        </Card>

        {/* Cerrar sesión */}
        <form action={signOutAction}>
          <Button
            type="submit"
            variant="outline"
            className="w-full justify-center gap-2 text-muted-foreground border-border/60 hover:bg-muted/30"
          >
            <LogOut className="size-4" />
            Cerrar sesión
          </Button>
        </form>

        {/* Zona de peligro: eliminar cuenta */}
        <Card className="p-0 divide-y divide-border border-negative/20 overflow-hidden">
          <div className="px-4 py-3 bg-negative/5">
            <p className="text-xs font-bold uppercase tracking-wider text-negative/80">Zona de Peligro</p>
          </div>
          <EliminarCuentaDialog />
        </Card>

        <p className="text-center text-[10px] text-muted-foreground/60 pt-1 leading-relaxed">
          Al eliminar tu cuenta ejerces tu derecho de Cancelación (ARCO) conforme a la{" "}
          <a
            href="https://indotel.gob.do/legislacion/ley-172-13/"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 hover:text-muted-foreground"
          >
            Ley 172-13 RD
          </a>
          .
        </p>
      </section>

      <p className="text-center text-[10px] text-muted-foreground pt-2">
        Koontar v1.0 Demo · Quisoft One · Cada decisión cuenta
      </p>
    </div>
  );
}
