"use client";

import { ArrowUpRight, Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { useDensity } from "@/components/providers/density-provider";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { resumen, patrimonioSerie, espacio } from "@/lib/demo-data";

/**
 * Tarjeta hero del dashboard. En Modo Simple protagoniza "¿cuánto te queda para
 * gastar?"; en Avanzado, el patrimonio neto. Ambos sobre los mismos datos.
 */
export function HeroBalance() {
  const { esAvanzado } = useDensity();
  const [oculto, setOculto] = useState(false);

  const netos = patrimonioSerie.map((p) => p.neto);
  const spark = sparklinePath(netos, 260, 48);

  const principal = esAvanzado
    ? { label: "Patrimonio neto", valor: resumen.patrimonioNeto }
    : { label: "Disponible para gastar", valor: resumen.disponibleGastar };

  return (
    <div className="brand-gradient relative overflow-hidden rounded-3xl p-6 text-primary-foreground shadow-lg sm:p-7">
      {/* Textura decorativa */}
      <div
        className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full opacity-20"
        style={{ background: "radial-gradient(circle, white, transparent 70%)" }}
      />
      <svg
        viewBox="0 0 260 48"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-16 w-full opacity-25"
      >
        <path d={spark} fill="none" stroke="white" strokeWidth="2" />
      </svg>

      <div className="relative">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-primary-foreground/80">
              Hola, {espacio.usuario.split(" ")[0]} 👋
            </p>
            <p className="mt-3 text-sm font-medium text-primary-foreground/70">
              {principal.label}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOculto((o) => !o)}
            aria-label={oculto ? "Mostrar montos" : "Ocultar montos"}
            className="flex size-9 items-center justify-center rounded-full bg-white/15 text-primary-foreground transition-colors hover:bg-white/25"
          >
            {oculto ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
          </button>
        </div>

        <div className="mt-1 flex items-end gap-3">
          <span className="tabular text-4xl font-extrabold tracking-tight sm:text-5xl">
            {oculto ? "••••••" : formatMoney(principal.valor, espacio.monedaBase, { decimales: false })}
          </span>
          <span className="mb-1.5 inline-flex items-center gap-0.5 rounded-full bg-white/20 px-2 py-0.5 text-xs font-bold">
            <ArrowUpRight className="size-3.5" />
            12%
          </span>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-3 border-t border-white/15 pt-4">
          <MiniStat label="Liquidez" valor={resumen.liquidezTotal} oculto={oculto} />
          <MiniStat
            label={esAvanzado ? "Disponible" : "Patrimonio"}
            valor={esAvanzado ? resumen.disponibleGastar : resumen.patrimonioNeto}
            oculto={oculto}
          />
          <MiniStat label="Deuda total" valor={resumen.deudaTotal} oculto={oculto} />
        </div>
      </div>
    </div>
  );
}

function MiniStat({
  label,
  valor,
  oculto,
}: {
  label: string;
  valor: number;
  oculto: boolean;
}) {
  return (
    <div>
      <p className="text-xs font-medium text-primary-foreground/70">{label}</p>
      <p className={cn("tabular mt-0.5 text-sm font-bold sm:text-base")}>
        {oculto ? "••••" : formatMoney(valor, "DOP", { decimales: false, compacto: true })}
      </p>
    </div>
  );
}

/** Genera un path SVG de sparkline normalizado a un ancho/alto dado. */
function sparklinePath(valores: number[], w: number, h: number): string {
  if (valores.length < 2) return "";
  const min = Math.min(...valores);
  const max = Math.max(...valores);
  const rango = max - min || 1;
  const paso = w / (valores.length - 1);
  return valores
    .map((v, i) => {
      const x = i * paso;
      const y = h - ((v - min) / rango) * (h - 6) - 3;
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
}
