import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Logo oficial completo de Koontar
 * Usa logo-dark.png (letras ntar negras) en tema claro y logo.png (letras claras) en tema oscuro.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <div className={cn("relative inline-flex items-center justify-center", className)}>
      <Image
        src="/logo-dark.png"
        alt="Koontar"
        width={240}
        height={80}
        className="h-auto w-full object-contain dark:hidden"
        priority
      />
      <Image
        src="/logo.png"
        alt="Koontar"
        width={240}
        height={80}
        className="hidden h-auto w-full object-contain dark:block"
        priority
      />
    </div>
  );
}

export function Wordmark({
  className,
  size = "md",
}: {
  className?: string;
  showTagline?: boolean;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  const widths = {
    sm: "w-28",
    md: "w-36",
    lg: "w-48",
    xl: "w-64",
  };

  return (
    <div className={cn("inline-flex items-center justify-center", widths[size], className)}>
      <Image
        src="/logo-dark.png"
        alt="Koontar"
        width={300}
        height={100}
        className="h-auto w-full object-contain drop-shadow-sm dark:hidden"
        priority
      />
      <Image
        src="/logo.png"
        alt="Koontar"
        width={300}
        height={100}
        className="hidden h-auto w-full object-contain drop-shadow-sm dark:block"
        priority
      />
    </div>
  );
}

