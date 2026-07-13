import { cn } from "@/lib/utils";

/**
 * Marca Koontar v2 (calibrada contra el prototipo aprobado): una "K"
 * geométrica en azul de acción — el trazo superior termina en flecha
 * ascendente (crecimiento) — acompañada del wordmark en tinta navy.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      className={cn("size-8", className)}
      role="img"
      aria-label="Koontar"
    >
      <defs>
        <linearGradient id="k-grad" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="oklch(0.5 0.21 262)" />
          <stop offset="100%" stopColor="oklch(0.63 0.19 258)" />
        </linearGradient>
      </defs>
      {/* Trazo vertical */}
      <rect x="4" y="3" width="7" height="30" rx="3.5" fill="url(#k-grad)" />
      {/* Brazo superior: diagonal ascendente con punta de flecha */}
      <path
        d="M14.5 18.5 L26.5 6.5"
        stroke="url(#k-grad)"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <path
        d="M27.5 14 L29.5 4.5 L20 6.5 Z"
        fill="oklch(0.63 0.19 258)"
      />
      {/* Pierna inferior */}
      <path
        d="M14.5 17.5 L27 31"
        stroke="url(#k-grad)"
        strokeWidth="7"
        strokeLinecap="round"
      />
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
    <div className={cn("flex items-center gap-2", className)}>
      <LogoMark />
      <div className="flex flex-col leading-none">
        <span className="text-xl font-extrabold tracking-tight">Koontar</span>
        {showTagline && (
          <span className="mt-0.5 text-[11px] font-medium text-muted-foreground">
            Cada decisión cuenta
          </span>
        )}
      </div>
    </div>
  );
}
