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

export { REGISTRO as iconRegistry };
