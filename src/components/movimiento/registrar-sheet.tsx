"use client";

import { useEffect, useState } from "react";
import {
  Check,
  ChevronDown,
  FileText,
  Paperclip,
  RefreshCw,
  Save,
  Scale,
  Tag,
  UploadCloud,
  Wallet,
  ArrowDownRight,
  ArrowUpLeft,
  CreditCard,
  Sliders,
  Utensils,
  Home,
  Car,
  Zap,
  HeartPulse,
  GraduationCap,
  Tv,
  Sparkles,
  ShoppingBag,
  DollarSign,
  Coins,
  Calendar,
} from "lucide-react";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { Movimiento, MetodoPago } from "@/lib/demo-data";

/* ─── Constantes y Configuración de Negocio ───────────────── */

const TIPOS = [
  {
    valor: "gasto",
    etiqueta: "Gasto",
    iconColor: "text-red-500 dark:text-red-400",
    borderColor: "border-red-500/30 dark:border-red-500/20 focus-within:border-red-500 focus-within:ring-red-500/10",
    textColor: "text-red-600 dark:text-red-400",
    bgColor: "bg-red-500/5 dark:bg-red-500/10",
    icon: ArrowDownRight,
    descripcion: "Registra una salida de dinero de tus cuentas",
  },
  {
    valor: "ingreso",
    etiqueta: "Ingreso",
    iconColor: "text-emerald-500 dark:text-emerald-400",
    borderColor: "border-emerald-500/30 dark:border-emerald-500/20 focus-within:border-emerald-500 focus-within:ring-emerald-500/10",
    textColor: "text-emerald-600 dark:text-emerald-400",
    bgColor: "bg-emerald-500/5 dark:bg-emerald-500/10",
    icon: ArrowUpLeft,
    descripcion: "Registra una entrada de dinero a tus cuentas",
  },
  {
    valor: "transferencia_interna",
    etiqueta: "Transferencia interna",
    iconColor: "text-blue-500 dark:text-blue-400",
    borderColor: "border-blue-500/30 dark:border-blue-500/20 focus-within:border-blue-500 focus-within:ring-blue-500/10",
    textColor: "text-blue-600 dark:text-blue-400",
    bgColor: "bg-blue-500/5 dark:bg-blue-500/10",
    icon: RefreshCw,
    descripcion: "Mueve dinero entre tus propias cuentas",
  },
  {
    valor: "pago_deuda",
    etiqueta: "Pago de deuda",
    iconColor: "text-amber-500 dark:text-amber-400",
    borderColor: "border-amber-500/30 dark:border-amber-500/20 focus-within:border-amber-500 focus-within:ring-amber-500/10",
    textColor: "text-amber-600 dark:text-amber-400",
    bgColor: "bg-amber-500/5 dark:bg-amber-500/10",
    icon: CreditCard,
    descripcion: "Abona o liquida el saldo de tus deudas",
  },
  {
    valor: "ajuste",
    etiqueta: "Ajuste de conciliación",
    iconColor: "text-slate-500 dark:text-slate-400",
    borderColor: "border-slate-500/30 dark:border-slate-500/20 focus-within:border-slate-500 focus-within:ring-slate-500/10",
    textColor: "text-slate-600 dark:text-slate-400",
    bgColor: "bg-slate-500/5 dark:bg-slate-500/10",
    icon: Sliders,
    descripcion: "Corrige saldos para conciliación",
  },
] as const;

const MONEDAS = [
  { valor: "DOP", simbolo: "RD$", nombre: "DOP" },
  { valor: "USD", simbolo: "US$", nombre: "USD" },
  { valor: "EUR", simbolo: "€", nombre: "EUR" },
] as const;

const CUENTAS = [
  { valor: "efectivo", etiqueta: "Efectivo", tipo: "efectivo" },
  { valor: "popular_nomina", etiqueta: "Popular Nómina", tipo: "banco" },
  { valor: "banreservas", etiqueta: "Ahorros — Banreservas", tipo: "banco" },
  { valor: "wise_usd", etiqueta: "Wise (USD)", tipo: "banco" },
  { valor: "visa_popular", etiqueta: "Visa Clásica Popular", tipo: "tarjeta" },
  { valor: "mc_oro", etiqueta: "Mastercard Oro", tipo: "tarjeta" },
];

const CATEGORIAS = [
  { valor: "comida", etiqueta: "Comida y bebidas", icon: Utensils, colorClass: "text-orange-500 dark:text-orange-400" },
  { valor: "vivienda", etiqueta: "Vivienda", icon: Home, colorClass: "text-cyan-500 dark:text-cyan-400" },
  { valor: "transporte", etiqueta: "Transporte", icon: Car, colorClass: "text-blue-500 dark:text-blue-400" },
  { valor: "servicios", etiqueta: "Servicios", icon: Zap, colorClass: "text-yellow-500 dark:text-yellow-400" },
  { valor: "salud", etiqueta: "Salud", icon: HeartPulse, colorClass: "text-red-500 dark:text-red-400" },
  { valor: "educacion", etiqueta: "Educación", icon: GraduationCap, colorClass: "text-indigo-500 dark:text-indigo-400" },
  { valor: "entretenimiento", etiqueta: "Entretenimiento", icon: Tv, colorClass: "text-purple-500 dark:text-purple-400" },
  { valor: "estilo_vida", etiqueta: "Estilo de vida", icon: Sparkles, colorClass: "text-pink-500 dark:text-pink-400" },
  { valor: "compras", etiqueta: "Compras", icon: ShoppingBag, colorClass: "text-emerald-500 dark:text-emerald-400" },
  { valor: "otros", etiqueta: "Otros", icon: DollarSign, colorClass: "text-slate-500 dark:text-slate-400" },
];

const SUBCATEGORIAS: Record<string, string[]> = {
  comida: ["Supermercado", "Restaurantes", "Delivery", "Cafetería"],
  vivienda: ["Alquiler", "Hipoteca", "Servicios", "Mantenimiento"],
  transporte: ["Gasolina", "Transporte público", "Uber/Taxi", "Parking"],
  servicios: ["Electricidad", "Agua", "Internet", "Teléfono"],
  salud: ["Médico", "Farmacia", "Seguro", "Gimnasio"],
  educacion: ["Matrícula", "Materiales", "Cursos en línea"],
  entretenimiento: ["Streaming", "Cine", "Eventos", "Juegos"],
  estilo_vida: ["Ropa", "Cosméticos", "Cuidado personal"],
  compras: ["Electrónicos", "Hogar", "Regalos"],
  otros: [],
};

/* ─── Sub-componentes Visuales Refinados ──────────────────── */

function FL({
  children,
  req,
}: {
  children: React.ReactNode;
  req?: boolean;
}) {
  return (
    <span className="text-xs font-bold tracking-wide uppercase text-muted-foreground/80 dark:text-muted-foreground/90">
      {children}
      {req && (
        <span className="text-negative ml-0.5" aria-hidden>
          *
        </span>
      )}
    </span>
  );
}

interface NativeSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  leading?: React.ReactNode;
  compact?: boolean;
  borderAndRingClass?: string;
  selectBgClass?: string;
  selectTextClass?: string;
}

function NativeSelect({
  leading,
  compact,
  borderAndRingClass,
  selectBgClass,
  selectTextClass,
  children,
  className,
  ...props
}: NativeSelectProps) {
  return (
    <div className={cn("relative group", className)}>
      {leading && (
        <span className="pointer-events-none absolute left-3.5 top-1/2 flex -translate-y-1/2 items-center transition-colors group-focus-within:text-primary">
          {leading}
        </span>
      )}
      <select
        className={cn(
          "h-11 w-full appearance-none rounded-xl border text-sm font-bold shadow-xs transition-all",
          borderAndRingClass || "border-input/80 focus:border-primary focus:ring-4 focus:ring-primary/10",
          selectBgClass || "bg-card/60 dark:bg-card/40 hover:bg-card/85 dark:hover:bg-card/60",
          selectTextClass || "text-foreground",
          "focus-visible:outline-none",
          leading ? "pl-10" : "pl-4",
          compact ? "pr-8" : "pr-10",
          "disabled:cursor-not-allowed disabled:opacity-50",
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        className={cn(
          "pointer-events-none absolute top-1/2 size-4 -translate-y-1/2 text-muted-foreground/80 transition-transform group-focus-within:rotate-180",
          compact ? "right-2.5" : "right-3.5",
        )}
      />
    </div>
  );
}

function MonedaPrefix({ simbolo }: { simbolo: string }) {
  return (
    <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-extrabold text-muted-foreground/70 dark:text-muted-foreground/80">
      {simbolo}
    </span>
  );
}

/* ─── Componente principal ────────────────────────────────── */

function obtenerEtiqueta(cat: string, subcat: string): string {
  if (cat === "vivienda" || cat === "educacion" || cat === "servicios") return "Fijo";
  if (cat === "comida") {
    if (subcat === "Supermercado") return "Semanal";
    if (subcat === "Cafetería" || subcat === "Delivery") return "Ocio";
    return "Ocasional";
  }
  if (cat === "transporte") {
    if (subcat === "Gasolina" || subcat === "Transporte público") return "Movilidad";
    return "Ocasional";
  }
  if (cat === "entretenimiento") return "Ocio";
  return "Ocasional";
}

export function RegistrarSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const [descripcion, setDescripcion] = useState("");
  const [tipo, setTipo] = useState<string>("gasto");
  const [monto, setMonto] = useState("");
  const [moneda, setMoneda] = useState<string>("DOP");
  const [cuenta, setCuenta] = useState("efectivo");
  const [metodoPago, setMetodoPago] = useState<MetodoPago>("efectivo");
  const [categoria, setCategoria] = useState("comida");
  const [subcategoria, setSubcategoria] = useState("");
  const [centroCosto, setCentroCosto] = useState("");
  const [proyecto, setProyecto] = useState("");
  const [etiqueta, setEtiqueta] = useState("");
  const [notas, setNotas] = useState("");
  const [avanzadasAbiertas, setAvanzadasAbiertas] = useState(false);
  const [conciliado, setConciliado] = useState(false);
  const [recurrente, setRecurrente] = useState(false);
  const [hasta, setHasta] = useState("");

  const [hoy, setHoy] = useState("");
  useEffect(() => {
    setHoy(new Date().toISOString().split("T")[0]);
  }, []);

  useEffect(() => {
    setEtiqueta(obtenerEtiqueta(categoria, subcategoria));
  }, [categoria, subcategoria]);

  const tipoActual = TIPOS.find((t) => t.valor === tipo) ?? TIPOS[0];
  const monedaActual = MONEDAS.find((m) => m.valor === moneda) ?? MONEDAS[0];
  const subcats = SUBCATEGORIAS[categoria] ?? [];

  // Mapear icono dinámico para la cuenta seleccionada
  const cuentaActual = CUENTAS.find((c) => c.valor === cuenta) ?? CUENTAS[0];
  const renderCuentaIcon = () => {
    switch (cuentaActual.tipo) {
      case "tarjeta":
        return <CreditCard className="size-4 text-purple-500 dark:text-purple-400" />;
      case "efectivo":
        return <Coins className="size-4 text-emerald-500 dark:text-emerald-400" />;
      default:
        return <Wallet className="size-4 text-blue-500 dark:text-blue-400" />;
    }
  };

  // Mapear icono y color dinámico para la categoría seleccionada
  const categoriaActual = CATEGORIAS.find((c) => c.valor === categoria) ?? CATEGORIAS[0];
  const CategoriaIcon = categoriaActual.icon;
  const TipoIcon = tipoActual.icon;

  function guardar() {
    onOpenChange(false);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        title="Agregar movimiento"
        description="Registra tus ingresos, gastos o transferencias"
        size="lg"
      >
        <div className="space-y-4 pb-2">
          {/* ══ SECCIÓN 1: Información principal ══════════════════ */}
          <section className="rounded-2xl border border-border/80 bg-muted/60 dark:bg-muted/20 p-4 shadow-sm space-y-4">
            <h3 className="flex items-center gap-2 text-xs font-extrabold tracking-wider uppercase text-primary/95">
              <FileText className="size-4 shrink-0" />
              Información principal
            </h3>

            <div className="space-y-3.5">
              {/* Tipo de movimiento (ComboBox premium con colores vivos) */}
              <div className="flex flex-col gap-1.5">
                <FL req>Tipo de movimiento</FL>
                <NativeSelect
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value)}
                  leading={<TipoIcon className={cn("size-4 transition-transform duration-200 scale-110", tipoActual.iconColor)} />}
                  borderAndRingClass={tipoActual.borderColor}
                  selectBgClass={tipoActual.bgColor}
                  selectTextClass={tipoActual.textColor}
                >
                  {TIPOS.map((t) => (
                    <option key={t.valor} value={t.valor} className="text-foreground bg-card font-semibold">
                      {t.etiqueta}
                    </option>
                  ))}
                </NativeSelect>
                <p className="text-[11px] font-semibold text-muted-foreground/80 pl-1 italic">
                  {tipoActual.descripcion}
                </p>
              </div>

              {/* Descripción */}
              <div className="flex flex-col gap-1.5">
                <FL req>Descripción</FL>
                <Input
                  placeholder="Ej: Compra mensual, Salario, etc."
                  value={descripcion}
                  onChange={(e) => setDescripcion(e.target.value)}
                  className={cn(
                    "h-11 font-semibold bg-card/60 dark:bg-card/40 border-input/80",
                    "hover:bg-card/85 dark:hover:bg-card/60",
                    "focus:border-primary focus:bg-card focus:ring-4 focus:ring-primary/10 focus-visible:outline-none focus-visible:ring-offset-0",
                  )}
                />
              </div>

              {/* Monto + Moneda */}
              <div className="grid grid-cols-2 gap-3">
                {/* Monto */}
                <div className="flex flex-col gap-1.5">
                  <FL req>Monto</FL>
                  <div className="relative group">
                    <MonedaPrefix simbolo={monedaActual.simbolo} />
                    <Input
                      inputMode="decimal"
                      placeholder="0.00"
                      value={monto}
                      onChange={(e) =>
                        setMonto(e.target.value.replace(/[^0-9.]/g, ""))
                      }
                      className={cn(
                        "h-11 tabular font-extrabold text-base bg-card/60 dark:bg-card/40 border-input/80",
                        "hover:bg-card/85 dark:hover:bg-card/60",
                        "focus:border-primary focus:bg-card focus:ring-4 focus:ring-primary/10 focus-visible:outline-none focus-visible:ring-offset-0",
                        monedaActual.simbolo === "€" ? "pl-8" : "pl-12",
                      )}
                    />
                  </div>
                </div>

                {/* Moneda */}
                <div className="flex flex-col gap-1.5">
                  <FL req>Moneda</FL>
                  <NativeSelect
                    value={moneda}
                    onChange={(e) => setMoneda(e.target.value)}
                    compact
                  >
                    {MONEDAS.map((m) => (
                      <option key={m.valor} value={m.valor}>
                        {m.simbolo} ({m.nombre})
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              </div>

              {/* Cuenta + Método de pago */}
              <div className="grid grid-cols-2 gap-3">
                {/* Cuenta */}
                <div className="flex flex-col gap-1.5">
                  <FL req>Cuenta</FL>
                  <NativeSelect
                    value={cuenta}
                    onChange={(e) => setCuenta(e.target.value)}
                    leading={renderCuentaIcon()}
                  >
                    {CUENTAS.map((c) => (
                      <option key={c.valor} value={c.valor}>
                        {c.etiqueta}
                      </option>
                    ))}
                  </NativeSelect>
                </div>

                {/* Método de pago */}
                <div className="flex flex-col gap-1.5">
                  <FL req>Método de pago</FL>
                  <NativeSelect
                    value={metodoPago}
                    onChange={(e) => setMetodoPago(e.target.value as MetodoPago)}
                  >
                    <option value="efectivo">Efectivo</option>
                    <option value="debito">Débito</option>
                    <option value="credito">Crédito</option>
                    <option value="transferencia">Transferencia</option>
                    <option value="digital">Billetera digital</option>
                  </NativeSelect>
                </div>
              </div>

              {/* Categoría y Subcategoría (Alineados en una sola columna para evitar cortes de texto) */}
              <div className="flex flex-col gap-3.5">
                {/* Categoría */}
                <div className="flex flex-col gap-1.5">
                  <FL req>Categoría</FL>
                  <NativeSelect
                    value={categoria}
                    onChange={(e) => {
                      setCategoria(e.target.value);
                      setSubcategoria(""); // Resetear subcategoría
                    }}
                    leading={<CategoriaIcon className={cn("size-4", categoriaActual.colorClass)} />}
                  >
                    {CATEGORIAS.map((c) => (
                      <option key={c.valor} value={c.valor}>
                        {c.etiqueta}
                      </option>
                    ))}
                  </NativeSelect>
                </div>

                {/* Subcategoría */}
                <div className="flex flex-col gap-1.5">
                  <FL>Subcategoría</FL>
                  <NativeSelect
                    value={subcategoria}
                    onChange={(e) => setSubcategoria(e.target.value)}
                  >
                    <option value="">(ninguna)</option>
                    {subcats.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              </div>

              {/* Fecha + Efecto contable */}
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <FL req>Fecha</FL>
                  <div className="relative group">
                    <Calendar className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" />
                    <Input
                      type="date"
                      value={hoy}
                      onChange={(e) => setHoy(e.target.value)}
                      suppressHydrationWarning
                      className={cn(
                        "h-11 pl-10 font-semibold bg-card/60 dark:bg-card/40 border-input/80",
                        "hover:bg-card/85 dark:hover:bg-card/60",
                        "focus:border-primary focus:bg-card focus:ring-4 focus:ring-primary/10 focus-visible:outline-none focus-visible:ring-offset-0",
                      )}
                    />
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <FL>Efecto contable</FL>
                  <NativeSelect
                    defaultValue="normal"
                    compact
                    leading={<Scale className="size-4 text-blue-500 dark:text-blue-400" />}
                  >
                    <option value="normal">Normal (D/C)</option>
                    <option value="ajuste_pos">Ajuste +</option>
                    <option value="ajuste_neg">Ajuste −</option>
                  </NativeSelect>
                  <p className="text-[10px] font-medium leading-tight text-muted-foreground/80 pl-1">
                    Define qué columna afecta en el libro
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* ══ SECCIÓN 2: Detalles (Etiquetas, notas, adjunto) ════ */}
          <section className="rounded-2xl border border-border/80 bg-muted/60 dark:bg-muted/20 p-4 shadow-sm space-y-4">
            <h3 className="flex items-center gap-2 text-xs font-extrabold tracking-wider uppercase text-primary/95">
              <Tag className="size-4 shrink-0" />
              Detalles adicionales
            </h3>

            <div className="space-y-3.5">
              {/* Centro de costo & Proyecto */}
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <FL>Centro de costo</FL>
                  <Input
                    placeholder="Ej: Hogar, Oficina"
                    value={centroCosto}
                    onChange={(e) => setCentroCosto(e.target.value)}
                    className={cn(
                      "h-11 font-medium bg-card/60 dark:bg-card/40 border-input/80",
                      "hover:bg-card/85 dark:hover:bg-card/60",
                      "focus:border-primary focus:bg-card focus:ring-4 focus:ring-primary/10 focus-visible:outline-none focus-visible:ring-offset-0",
                    )}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <FL>Proyecto</FL>
                  <Input
                    placeholder="Ej: Casa, Negocio"
                    value={proyecto}
                    onChange={(e) => setProyecto(e.target.value)}
                    className={cn(
                      "h-11 font-medium bg-card/60 dark:bg-card/40 border-input/80",
                      "hover:bg-card/85 dark:hover:bg-card/60",
                      "focus:border-primary focus:bg-card focus:ring-4 focus:ring-primary/10 focus-visible:outline-none focus-visible:ring-offset-0",
                    )}
                  />
                </div>
              </div>

              {/* Etiquetas */}
              <div className="flex flex-col gap-1.5">
                <FL>Etiqueta (Tag)</FL>
                <div className="relative group opacity-85">
                  <Tag className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    disabled
                    placeholder="Asignado automáticamente"
                    value={etiqueta}
                    className={cn(
                      "h-11 pl-10 font-bold bg-muted/60 text-muted-foreground border-input/40 cursor-not-allowed",
                    )}
                  />
                </div>
                <p className="text-[10px] font-semibold text-muted-foreground/80 pl-1">
                  Clasificación automática del sistema para honestidad y salud financiera
                </p>
              </div>

              {/* Notas */}
              <div className="flex flex-col gap-1.5">
                <FL>Notas y detalles</FL>
                <Textarea
                  placeholder="Ej: Pago mensual de servicios básicos..."
                  value={notas}
                  onChange={(e) => setNotas(e.target.value)}
                  className={cn(
                    "min-h-[76px] font-medium bg-card/60 dark:bg-card/40 border-input/80 rounded-xl",
                    "hover:bg-card/85 dark:hover:bg-card/60",
                    "focus:border-primary focus:bg-card focus:ring-4 focus:ring-primary/10 focus-visible:outline-none focus-visible:ring-offset-0",
                  )}
                />
              </div>

              {/* Archivo adjunto */}
              <div className="space-y-2">
                <span className="text-xs font-bold tracking-wide uppercase text-muted-foreground/80">
                  Archivo adjunto (recibo/póliza)
                </span>
                <button
                  type="button"
                  className={cn(
                    "flex w-full flex-col items-center gap-1.5 rounded-xl border border-dashed border-input/80 bg-card/30 dark:bg-card/10 px-4 py-4.5 text-center transition-all",
                    "hover:border-primary/50 hover:bg-primary-subtle/30 dark:hover:bg-primary/5",
                    "focus:outline-none focus-visible:ring-4 focus-visible:ring-primary/20",
                  )}
                >
                  <UploadCloud className="size-6.5 text-primary" />
                  <span className="text-[13px] font-bold text-primary">
                    Arrastra tu archivo o haz clic para buscar
                  </span>
                  <span className="text-[11px] font-semibold text-muted-foreground/75">
                    PDF, JPG, PNG (máx. 5MB)
                  </span>
                </button>
              </div>
            </div>
          </section>

          {/* ══ SECCIÓN 3: Opciones avanzadas (colapsable) ════════ */}
          <section className="overflow-hidden rounded-2xl border border-border/80 bg-muted/60 dark:bg-muted/20 shadow-sm">
            <button
              type="button"
              onClick={() => setAvanzadasAbiertas((a) => !a)}
              className="flex w-full items-center justify-center gap-2 px-4 py-3 text-xs font-extrabold tracking-wider uppercase text-muted-foreground transition-all hover:text-foreground active:bg-muted/10"
            >
              Opciones avanzadas
              <ChevronDown
                className={cn(
                  "size-4 transition-transform duration-300",
                  avanzadasAbiertas && "rotate-180",
                )}
              />
            </button>

            {avanzadasAbiertas && (
              <div className="space-y-4 border-t border-border/80 px-4 pb-4 pt-3.5">
                {/* Recurrencia + Hasta */}
                <div className="flex flex-col gap-3">
                  {/* Toggle recurrente */}
                  <button
                    type="button"
                    onClick={() => setRecurrente((r) => !r)}
                    className="flex w-full items-center gap-3 rounded-xl border border-border/60 bg-card/30 dark:bg-card/10 px-3.5 py-2.5 text-left transition-all hover:bg-card/60 hover:border-border"
                  >
                    <span
                      className={cn(
                        "flex size-5 shrink-0 items-center justify-center rounded-md border transition-all",
                        recurrente
                          ? "border-primary bg-primary text-primary-foreground scale-105"
                          : "border-input bg-card",
                      )}
                    >
                      {recurrente && (
                        <Check className="size-3.5 text-primary-foreground" strokeWidth={3} />
                      )}
                    </span>
                    <span className="text-xs font-bold tracking-wide uppercase text-foreground/90">
                      Movimiento Recurrente
                    </span>
                  </button>

                  {recurrente && (
                    <div className="flex flex-col gap-1.5 animate-in fade-in slide-in-from-top-1 duration-200">
                      <FL>Hasta cuándo</FL>
                      <div className="relative group">
                        <Calendar className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <Input
                          type="date"
                          value={hasta}
                          onChange={(e) => setHasta(e.target.value)}
                          suppressHydrationWarning
                          className={cn(
                            "h-11 pl-10 font-semibold bg-card/60 dark:bg-card/40 border-input/80",
                            "hover:bg-card/85 dark:hover:bg-card/60",
                            "focus:border-primary focus:bg-card focus:ring-4 focus:ring-primary/10 focus-visible:outline-none focus-visible:ring-offset-0",
                          )}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Conciliado con banco */}
                <button
                  type="button"
                  onClick={() => setConciliado((c) => !c)}
                  className="flex w-full items-center gap-3 rounded-xl border border-border/60 bg-card/30 dark:bg-card/10 px-3.5 py-2.5 text-left transition-all hover:bg-card/60 hover:border-border"
                >
                  <span
                    className={cn(
                      "flex size-5 shrink-0 items-center justify-center rounded-md border transition-all",
                      conciliado
                        ? "border-primary bg-primary text-primary-foreground scale-105"
                        : "border-input bg-card",
                    )}
                  >
                    {conciliado && (
                      <Check className="size-3.5 text-primary-foreground" strokeWidth={3} />
                    )}
                  </span>
                  <span className="text-xs font-bold tracking-wide uppercase text-foreground/90">
                    Conciliado con banco
                  </span>
                  <span className="ml-auto rounded-full bg-primary/10 px-2 py-0.5 text-[9px] font-extrabold tracking-wider uppercase text-primary">
                    Opcional
                  </span>
                </button>
              </div>
            )}
          </section>

          {/* ══ ACCIONES ══════════════════════════════════════════ */}
          <div className="grid grid-cols-[2fr_3fr] gap-3 pb-1 pt-2">
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="h-12 whitespace-nowrap px-4 text-xs font-extrabold tracking-wider uppercase rounded-xl border-border/80 hover:bg-muted/30"
            >
              Cancelar
            </Button>
            <Button
              disabled={!monto || Number(monto) <= 0}
              onClick={guardar}
              className="h-12 gap-2 whitespace-nowrap px-4 text-xs font-extrabold tracking-wider uppercase rounded-xl shadow-md hover:shadow-lg transition-all"
            >
              <Save className="size-4 shrink-0" />
              Guardar movimiento
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
