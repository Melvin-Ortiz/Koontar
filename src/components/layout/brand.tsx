import { cn } from "@/lib/utils";

/**
 * Logomark de Koontar. Una "K" geométrica dentro de un cuadrado redondeado con
 * degradado de marca; el trazo diagonal insinúa una flecha de crecimiento
 * (ascendente) — dinero que sube. Va acompañado del wordmark opcional.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      className={cn("size-9", className)}
      role="img"
      aria-label="Koontar"
    >
      <defs>
        <linearGradient id="koontar-mark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="oklch(0.60 0.13 162)" />
          <stop offset="100%" stopColor="oklch(0.72 0.12 150)" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill="url(#koontar-mark)" />
      {/* Trazo vertical de la K */}
      <rect x="11" y="10" width="4.4" height="20" rx="2.2" fill="white" />
      {/* Diagonal ascendente (brazo superior de la K = flecha de crecimiento) */}
      <path
        d="M17 20 L26 10"
        stroke="white"
        strokeWidth="4.4"
        strokeLinecap="round"
      />
      {/* Diagonal inferior */}
      <path
        d="M17 20 L27 31"
        stroke="white"
        strokeWidth="4.4"
        strokeLinecap="round"
      />
      {/* Punta de flecha sutil (oro) sobre el brazo ascendente */}
      <circle cx="27" cy="9" r="2.6" fill="oklch(0.85 0.13 84)" />
    </svg>
  );
}

export function Wordmark({
  className,
  showTagline = false,
}: {
  className?: string;
  showTagline?: boolean;
}) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <LogoMark />
      <div className="flex flex-col leading-none">
        <span className="text-lg font-extrabold tracking-tight">Koontar</span>
        {showTagline && (
          <span className="text-[11px] font-medium text-muted-foreground">
            Cada decisión cuenta
          </span>
        )}
      </div>
    </div>
  );
}
