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
  PieChart,
  Camera,
  Upload,
  Image,
  Bell,
  ChevronLeft,
  Check,
  Pencil,
  Trash2,
  Eye,
  Filter,
  Clock,
  ArrowLeft,
  Plus,
  X,
  ChevronRight,
  Star,
  Flag,
  CircleDollarSign,
  Bitcoin,
  BarChart3,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Registro de íconos usados por los datos (categorías, cuentas, metas).
 * Un mapa explícito mantiene el bundle liviano y el tipado seguro, en vez de
 * importar toda la librería de Lucide.
 */
const REGISTRO: Record<string, LucideIcon> = {
  Bitcoin,
  BarChart3,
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
  PieChart,
  Camera,
  Upload,
  Image,
  Bell,
  ChevronLeft,
  Check,
  Pencil,
  Trash2,
  Eye,
  Filter,
  Clock,
  ArrowLeft,
  Plus,
  X,
  ChevronRight,
  Star,
  Flag,
  CircleDollarSign,
};

export function DynamicIcon({
  name,
  className,
  strokeWidth,
}: {
  name?: string;
  className?: string;
  strokeWidth?: number;
}) {
  const Cmp = (name && REGISTRO[name]) || Receipt;
  return <Cmp className={cn("size-5", className)} strokeWidth={strokeWidth} aria-hidden />;
}

/**
 * Tile de categoría: cuadrado redondeado con degradado de dos tonos (no
 * color plano) + un leve resalte interior — un acabado más "app icon",
 * menos plano que un círculo de un solo color. `color` es un token chart-N.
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
      style={{
        background: `linear-gradient(150deg, color-mix(in oklch, var(--${color}) 100%, white 12%), var(--${color}) 55%, color-mix(in oklch, var(--${color}) 100%, black 16%))`,
        boxShadow:
          "inset 0 1px 0 color-mix(in oklch, white 30%, transparent), 0 1px 2px color-mix(in oklch, black 18%, transparent)",
      }}
    >
      <DynamicIcon
        name={name}
        strokeWidth={2.25}
        className={cn("size-5 drop-shadow-[0_1px_1px_rgba(0,0,0,0.15)]", iconClassName)}
      />
    </span>
  );
}

export { REGISTRO as iconRegistry };
