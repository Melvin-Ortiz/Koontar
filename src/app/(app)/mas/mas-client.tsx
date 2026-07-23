"use client";

import Link from "next/link";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import {
  ChevronRight,
  Settings,
  PieChart,
  Target,
  FileBarChart,
  LayoutGrid,
  Landmark,
  ArrowRightLeft,
  Bell,
  Download,
  ShieldCheck,
  Palette,
  Globe,
  Languages,
  Headphones,
  Scale,
  TrendingUp,
  LineChart,
  Users,
  LogOut,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { signOutAction } from "./actions";

interface Tile {
  titulo: string;
  descripcion: string;
  icono: React.ElementType;
  color: string;
  href?: string;
  proximamente?: boolean;
}

// Descripciones cortas a propósito: la grilla es de 3 columnas a 375px
// (~90px de texto por celda) y el copy debe caber en 2 líneas sin cortarse.
const FINANZAS: Tile[] = [
  { titulo: "Presupuesto", descripcion: "Planifica tus gastos", icono: PieChart, color: "chart-1", href: "/presupuesto" },
  { titulo: "Metas", descripcion: "Alcanza tus objetivos", icono: Target, color: "chart-2", href: "/metas" },
  { titulo: "Reportes", descripcion: "Análisis y gráficos", icono: FileBarChart, color: "chart-4", href: "/reportes" },
  { titulo: "Cuentas", descripcion: "Cuentas y saldos", icono: Landmark, color: "chart-5", href: "/cuentas" },
  { titulo: "Deudas", descripcion: "Préstamos y tarjetas", icono: Scale, color: "chart-3", href: "/deudas" },
  { titulo: "Patrimonio", descripcion: "Activos menos pasivos", icono: TrendingUp, color: "chart-6", href: "/patrimonio" },
  { titulo: "Inversiones", descripcion: "Tu portafolio", icono: LineChart, color: "chart-2", href: "/inversiones" },
  { titulo: "SAN", descripcion: "Ahorro en grupo", icono: Users, color: "chart-7", href: "/san" },
  { titulo: "Transferencias", descripcion: "Entre tus cuentas", icono: ArrowRightLeft, color: "chart-7", href: "/transacciones" },
  { titulo: "Categorías", descripcion: "Organiza tus conceptos", icono: LayoutGrid, color: "chart-8", href: "/configuracion/categorias" },
];

const HERRAMIENTAS: Tile[] = [
  { titulo: "Recordatorios", descripcion: "Alertas de pagos", icono: Bell, color: "chart-1", proximamente: true },
  { titulo: "Exportar datos", descripcion: "Descarga tu información", icono: Download, color: "chart-3", proximamente: true },
  { titulo: "Seguridad", descripcion: "Privacidad y datos", icono: ShieldCheck, color: "chart-2", href: "/configuracion" },
];

interface MasClientProps {
  nombre: string;
  email: string;
  inicial: string;
}

export function MasClient({ nombre, email, inicial }: MasClientProps) {
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">Más</h1>
        <Link
          href="/configuracion"
          aria-label="Configuración"
          className="flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground border border-border/50 bg-card shadow-xs"
        >
          <Settings className="size-5" />
        </Link>
      </div>

      {/* Perfil */}
      <Link href="/configuracion">
        <Card className="flex items-center gap-3.5 p-4 transition-colors hover:bg-muted/30">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-lg font-bold text-primary-foreground">
            {inicial}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-bold">{nombre}</p>
            <p className="truncate text-xs text-muted-foreground">{email}</p>
          </div>
          <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
        </Card>
      </Link>

      {/* Finanzas */}
      <Seccion titulo="Finanzas">
        <div className="grid grid-cols-3 gap-3">
          {FINANZAS.map((t) => (
            <TileCard key={t.titulo} tile={t} />
          ))}
        </div>
      </Seccion>

      {/* Herramientas */}
      <Seccion titulo="Herramientas">
        <div className="grid grid-cols-3 gap-3">
          {HERRAMIENTAS.map((t) => (
            <TileCard key={t.titulo} tile={t} />
          ))}
        </div>
      </Seccion>

      {/* Personalización */}
      <Seccion titulo="Personalización">
        <Card className="divide-y divide-border p-0">
          <FilaApariencia />
          <FilaConfig icono={Bell} color="chart-1" titulo="Notificaciones" detalle="Alertas de pagos y presupuesto" proximamente />
          <FilaConfig icono={Globe} color="chart-3" titulo="Moneda" detalle="DOP (RD$) 🇩🇴" href="/configuracion" />
          <FilaConfig icono={Languages} color="chart-4" titulo="Idioma" detalle="Español" proximamente />
        </Card>
      </Seccion>

      {/* Soporte */}
      <Seccion titulo="Soporte y Legal">
        <Card className="divide-y divide-border p-0">
          <FilaConfig
            icono={Headphones}
            color="chart-5"
            titulo="Contactar soporte"
            detalle="info.koontar@gmail.com"
            href="mailto:info.koontar@gmail.com"
          />
          <FilaConfig icono={ShieldCheck} color="chart-2" titulo="Términos y Privacidad" detalle="Marco legal Ley 172-13 RD" href="/privacidad" />
        </Card>
      </Seccion>

      {/* Cuenta */}
      <Seccion titulo="Cuenta">
        <form action={signOutAction}>
          <Button type="submit" variant="outline" className="w-full justify-center gap-2 text-negative">
            <LogOut className="size-4" />
            Cerrar sesión
          </Button>
        </form>
      </Seccion>

      <p className="pb-2 text-center text-[11px] text-muted-foreground">
        Koontar v1.0 Demo · Quisoft One · Cada decisión cuenta
      </p>
    </div>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2.5">
      <h2 className="text-[15px] font-bold">{titulo}</h2>
      {children}
    </section>
  );
}

function TileCard({ tile }: { tile: Tile }) {
  const Icon = tile.icono;
  const contenido = (
    <>
      <span
        className="flex size-10 items-center justify-center rounded-full text-white"
        style={{ background: `var(--${tile.color})` }}
      >
        <Icon className="size-5" />
      </span>
      <p className="w-full truncate text-center text-[12px] font-bold">{tile.titulo}</p>
      <p className="line-clamp-2 w-full text-center text-[10.5px] leading-tight text-muted-foreground">
        {tile.descripcion}
      </p>
      {tile.proximamente && (
        <span className="rounded-md bg-muted/80 px-1.5 py-0.5 text-[9px] font-bold text-muted-foreground">
          Próximamente
        </span>
      )}
    </>
  );

  if (tile.proximamente) {
    return (
      <div
        aria-disabled="true"
        className="flex flex-col items-center gap-1.5 rounded-2xl border border-border bg-card px-2 py-3.5 opacity-60 shadow-xs"
      >
        {contenido}
      </div>
    );
  }

  return (
    <Link
      href={tile.href ?? "/mas"}
      className="flex flex-col items-center gap-1.5 rounded-2xl border border-border bg-card px-2 py-3.5 shadow-xs transition-all hover:shadow-sm active:scale-[0.98]"
    >
      {contenido}
    </Link>
  );
}

function FilaConfig({
  icono: Icon,
  color,
  titulo,
  detalle,
  href,
  proximamente,
}: {
  icono: React.ElementType;
  color: string;
  titulo: string;
  detalle: string;
  href?: string;
  proximamente?: boolean;
}) {
  const contenido = (
    <>
      <span
        className="flex size-9 shrink-0 items-center justify-center rounded-full text-white"
        style={{ background: `var(--${color})` }}
      >
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{titulo}</p>
        <p className="truncate text-xs text-muted-foreground">{detalle}</p>
      </div>
      {proximamente ? (
        <span className="shrink-0 rounded-md bg-muted/80 px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
          Próximamente
        </span>
      ) : (
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
      )}
    </>
  );
  const clases = "flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50";

  if (proximamente || !href) {
    return (
      <div aria-disabled="true" className="flex w-full items-center gap-3 px-4 py-3 text-left opacity-70">
        {contenido}
      </div>
    );
  }

  // mailto/https no pasan por el router de Next: <a> plano.
  if (href.startsWith("mailto:") || href.startsWith("http")) {
    return (
      <a href={href} className={clases}>
        {contenido}
      </a>
    );
  }

  return (
    <Link href={href} className={clases}>
      {contenido}
    </Link>
  );
}

function FilaApariencia() {
  const { resolvedTheme, setTheme } = useTheme();
  const [montado, setMontado] = useState(false);
  useEffect(() => setMontado(true), []);
  const esOscuro = montado && resolvedTheme === "dark";

  return (
    <div className="flex w-full items-center gap-3 px-4 py-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--chart-4)] text-white">
        <Palette className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">Apariencia</p>
        <p className="truncate text-xs text-muted-foreground">
          {esOscuro ? "Modo oscuro" : "Modo claro"}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={esOscuro}
        aria-label="Cambiar tema"
        onClick={() => setTheme(esOscuro ? "light" : "dark")}
        className={cn(
          "relative h-6 w-11 shrink-0 rounded-full transition-colors",
          esOscuro ? "bg-primary" : "bg-muted",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 size-5 rounded-full bg-white shadow-sm transition-transform",
            esOscuro ? "translate-x-[22px]" : "translate-x-0.5",
          )}
        />
      </button>
    </div>
  );
}
