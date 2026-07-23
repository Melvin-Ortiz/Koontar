import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PlantIllustration } from "./plant-illustration";

export interface BannerMotivacionalProps {
  /** Ahorro real del mes (ingresos − gastos). Determina el tono del mensaje. */
  ahorroMes: string | number;
}

/**
 * Banner navy de refuerzo positivo. En móvil apila en filas cortas (ícono +
 * título, luego descripción breve, luego botón de ancho completo) para no
 * comprimir tres elementos en una sola fila y forzar el texto a partirse en
 * muchas líneas; desde sm vuelve al layout horizontal compacto.
 */
export function BannerMotivacional({ ahorroMes }: BannerMotivacionalProps) {
  const vaBien = Number(ahorroMes) > 0;
  const titulo = vaBien ? "¡Vas bien!" : "Sigamos ajustando";
  const mensaje = vaBien
    ? "Este mes tus ingresos superan tus gastos."
    : "Este mes tus gastos superaron tus ingresos. Revisa tus metas de ahorro.";

  return (
    <section className="navy-surface rounded-2xl p-4 shadow-md sm:p-5">
      <div className="flex items-center gap-3 sm:gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white/10 sm:size-14">
          <PlantIllustration className="size-8 sm:size-9" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">{titulo}</p>
          <p className="mt-0.5 text-[13px] leading-snug text-navy-muted">
            {mensaje}
          </p>
        </div>
        <Link
          href="/metas"
          className="hidden shrink-0 items-center gap-1.5 rounded-full border border-white/20 px-3.5 py-2 text-[13px] font-semibold text-navy-foreground transition-colors hover:bg-white/10 sm:flex"
        >
          Ver metas <ArrowRight className="size-4" />
        </Link>
      </div>

      <Link
        href="/metas"
        className="mt-3 flex items-center justify-center gap-1.5 rounded-full border border-white/20 py-2.5 text-[13px] font-semibold text-navy-foreground transition-colors hover:bg-white/10 sm:hidden"
      >
        Ver mis metas <ArrowRight className="size-4" />
      </Link>
    </section>
  );
}
