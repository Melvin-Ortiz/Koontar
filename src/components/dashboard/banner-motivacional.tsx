import Link from "next/link";
import { ArrowRight, Sprout } from "lucide-react";

/** Banner navy del prototipo: refuerzo positivo + CTA hacia metas. */
export function BannerMotivacional() {
  return (
    <section className="navy-surface flex items-center gap-4 rounded-2xl p-4 shadow-md sm:p-5">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-positive/20 text-positive">
        <Sprout className="size-6" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold">¡Vas excelente!</p>
        <p className="mt-0.5 text-[13px] leading-snug text-navy-muted">
          Llevas 3 meses consecutivos ahorrando. Sigue así para alcanzar tu libertad financiera.
        </p>
      </div>
      <Link
        href="/metas"
        className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/20 px-3.5 py-2 text-[13px] font-semibold text-navy-foreground transition-colors hover:bg-white/10"
      >
        Ver metas <ArrowRight className="size-4" />
      </Link>
    </section>
  );
}
