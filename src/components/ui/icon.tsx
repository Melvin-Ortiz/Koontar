import {
  Wallet,
  ShoppingCart,
  UtensilsCrossed,
  Fuel,
  Clapperboard,
  Car,
  HeartPulse,
  Coffee,
  Wrench,
  GraduationCap,
  Zap,
  Home,
  Target,
  PiggyBank,
  TrendingUp,
  TrendingDown,
  CreditCard,
  Landmark,
  Banknote,
  Plane,
  Shield,
  Trophy,
  Gift,
  ArrowRightLeft,
  ArrowDownLeft,
  ArrowUpRight,
  Receipt,
  Scale,
  Building2,
  Smartphone,
  Laptop,
  Sparkles,
  LayoutGrid,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Registro de íconos usados por los datos (categorías, cuentas, metas).
 * Un mapa explícito mantiene el bundle liviano y el tipado seguro, en vez de
 * importar toda la librería de Lucide.
 */
const REGISTRO: Record<string, LucideIcon> = {
  Wallet,
  ShoppingCart,
  UtensilsCrossed,
  Fuel,
  Clapperboard,
  Car,
  HeartPulse,
  Coffee,
  Wrench,
  GraduationCap,
  Zap,
  Home,
  Target,
  PiggyBank,
  TrendingUp,
  TrendingDown,
  CreditCard,
  Landmark,
  Banknote,
  Plane,
  Shield,
  Trophy,
  Gift,
  ArrowRightLeft,
  ArrowDownLeft,
  ArrowUpRight,
  Receipt,
  Scale,
  Building2,
  Smartphone,
  Laptop,
  Sparkles,
  LayoutGrid,
};

export function DynamicIcon({
  name,
  className,
}: {
  name?: string;
  className?: string;
}) {
  const Cmp = (name && REGISTRO[name]) || Receipt;
  return <Cmp className={cn("size-5", className)} aria-hidden />;
}

/**
 * Tile de categoría del prototipo: cuadrado redondeado de color pleno con
 * ícono blanco. `color` es un token chart-N.
 */
export function IconTile({
  name,
  color = "chart-1",
  className,
  iconClassName,
}: {
  name?: string;
  color?: string;
  className?: string;
  iconClassName?: string;
}) {
  return (
    <span
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-xl text-white",
        className,
      )}
      style={{ background: `var(--${color})` }}
    >
      <DynamicIcon name={name} className={cn("size-5", iconClassName)} />
    </span>
  );
}

export { REGISTRO as iconRegistry };
