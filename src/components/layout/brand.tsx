import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Logo oficial de Koontar v2 utilizando el asset original Branding/Logo_.png
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <div className={cn("relative flex items-center justify-center overflow-hidden", className)}>
      <Image
        src="/logo.png"
        alt="Koontar Logo"
        width={120}
        height={120}
        className="object-contain h-full w-auto"
        priority
      />
    </div>
  );
}

export function Wordmark({
  className,
  showTagline = false,
  size = "md",
}: {
  className?: string;
  showTagline?: boolean;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  const logoSizes = {
    sm: "size-7",
    md: "size-9",
    lg: "size-12",
    xl: "size-16",
  };

  const titleSizes = {
    sm: "text-lg",
    md: "text-xl",
    lg: "text-2xl",
    xl: "text-3xl",
  };

  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div className={cn("relative flex items-center justify-center shrink-0", logoSizes[size])}>
        <Image
          src="/logo.png"
          alt="Koontar"
          width={120}
          height={120}
          className="size-full object-contain"
          priority
        />
      </div>
      <div className="flex flex-col leading-none">
        <span className={cn("font-extrabold tracking-tight text-foreground", titleSizes[size])}>
          Koontar
        </span>
        {showTagline && (
          <span className="mt-1 text-[11px] font-medium text-muted-foreground tracking-wide">
            Cada decisión cuenta
          </span>
        )}
      </div>
    </div>
  );
}
