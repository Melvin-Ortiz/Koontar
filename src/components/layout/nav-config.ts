import {
  LayoutDashboard,
  Wallet,
  PieChart,
  Target,
  BookOpen,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Si aparece en la barra inferior móvil (máx. 4 + el FAB central). */
  enBarra: boolean;
}

/**
 * Navegación del MVP. La barra inferior móvil muestra 4 destinos + el botón
 * central de "registrar"; el sidebar de escritorio muestra todos.
 */
export const navItems: NavItem[] = [
  { href: "/dashboard", label: "Inicio", icon: LayoutDashboard, enBarra: true },
  { href: "/presupuesto", label: "Presupuesto", icon: PieChart, enBarra: true },
  { href: "/metas", label: "Metas", icon: Target, enBarra: true },
  { href: "/cuentas", label: "Cuentas", icon: Wallet, enBarra: true },
  { href: "/movimientos", label: "Movimientos", icon: BookOpen, enBarra: false },
];
