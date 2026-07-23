import {
  LayoutDashboard,
  ArrowRightLeft,
  Target,
  LayoutGrid,
  PieChart,
  Wallet,
  Scale,
  TrendingUp,
  LineChart,
  BarChart3,
  FileBarChart,
  Users,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

/**
 * Navegación v2 (calibrada contra el prototipo):
 * — Barra inferior móvil: Inicio · Transacciones · [+] · Metas · Más.
 * — Sidebar de escritorio: todos los destinos, agrupados.
 * Presupuesto, Cuentas, Deudas, Patrimonio, Flujo, Inversiones y Reportes
 * viven bajo "Más" en móvil (y como accesos rápidos del dashboard).
 */
export const tabsMovil: NavItem[] = [
  { href: "/dashboard", label: "Inicio", icon: LayoutDashboard },
  { href: "/transacciones", label: "Transacciones", icon: ArrowRightLeft },
  { href: "/metas", label: "Metas", icon: Target },
  { href: "/mas", label: "Más", icon: LayoutGrid },
];

export const gruposSidebar: { titulo?: string; items: NavItem[] }[] = [
  {
    items: [
      { href: "/dashboard", label: "Inicio", icon: LayoutDashboard },
      { href: "/transacciones", label: "Transacciones", icon: ArrowRightLeft },
      { href: "/presupuesto", label: "Presupuesto", icon: PieChart },
      { href: "/metas", label: "Metas", icon: Target },
      { href: "/san", label: "SAN", icon: Users },
    ],
  },
  {
    titulo: "Patrimonio",
    items: [
      { href: "/cuentas", label: "Cuentas", icon: Wallet },
      { href: "/deudas", label: "Deudas", icon: Scale },
      { href: "/patrimonio", label: "Patrimonio neto", icon: TrendingUp },
      { href: "/inversiones", label: "Inversiones", icon: LineChart },
    ],
  },
  {
    titulo: "Análisis",
    items: [
      { href: "/flujo", label: "Flujo de caja", icon: BarChart3 },
      { href: "/reportes", label: "Reportes", icon: FileBarChart },
    ],
  },
];
