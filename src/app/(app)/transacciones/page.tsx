"use client";

import { useMemo, useState } from "react";
import {
  CalendarDays,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Search,
  SlidersHorizontal,
  TrendingUp,
  TrendingDown,
  ArrowRightLeft,
  Minus,
  BarChart2,
  ChevronDown,
  ChevronRight,
  X,
  Zap,
  Scan,
  LayoutTemplate,
  BarChart3,
  Wallet,
  Activity,
  Upload,
  CheckCircle2,
  Settings,
  Trash2,
  RefreshCw,
  Tags,
} from "lucide-react";
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Area,
  AreaChart,
} from "recharts";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { FilaTransaccion } from "@/components/movimiento/fila-transaccion";
import { useDensity } from "@/components/providers/density-provider";
import { cn } from "@/lib/utils";
import { formatMoney, formatPorcentaje } from "@/lib/format";
import {
  movimientos,
  totalesMes,
  flujoMensual,
  cuentas,
  type Movimiento,
} from "@/lib/demo-data";

/* ─── Tipos ──────────────────────────────────────────────── */
type Filtro = "todas" | "gastos" | "ingresos" | "transferencias";

const FILTROS: {
  valor: Filtro;
  etiqueta: string;
  icon: React.ElementType;
  color: string;
}[] = [
  { valor: "todas",          etiqueta: "Todas",        icon: BarChart2,      color: "bg-primary text-primary-foreground" },
  { valor: "gastos",         etiqueta: "Gastos",       icon: TrendingDown,   color: "bg-negative text-negative-foreground" },
  { valor: "ingresos",       etiqueta: "Ingresos",     icon: TrendingUp,     color: "bg-positive text-positive-foreground" },
  { valor: "transferencias", etiqueta: "Movimientos",  icon: ArrowRightLeft, color: "bg-primary text-primary-foreground" },
];

/* ─── Helpers ────────────────────────────────────────────── */
const HOY_DEMO = new Date("2026-07-12");
const MESES_ES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
const DIAS_ES_FULL = ["Domingo","Lunes","Martes","Miércoles","Jueves","Viernes","Sábado"];

function agruparPorDia(items: Movimiento[]): [string, Movimiento[]][] {
  const mapa = new Map<string, Movimiento[]>();
  for (const m of items) {
    const d = new Date(m.fecha);
    const diff = Math.round(
      (new Date(HOY_DEMO.getFullYear(), HOY_DEMO.getMonth(), HOY_DEMO.getDate()).getTime() -
        new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) /
        86_400_000,
    );
    const dia = d.getDate();
    const mes = MESES_ES[d.getMonth()];
    const clave =
      diff === 0 ? `Hoy, ${dia} de ${mes}` :
      diff === 1 ? `Ayer, ${dia} de ${mes}` :
      `${DIAS_ES_FULL[d.getDay()]}, ${dia} de ${mes}`;
    if (!mapa.has(clave)) mapa.set(clave, []);
    mapa.get(clave)!.push(m);
  }
  return [...mapa.entries()];
}

/* Saldo disponible total (de las cuentas — fuente real: tabla cuentas) */
const saldoDisponible = cuentas.reduce((s, c) => s + c.saldo, 0);

/* ─── Sparkline con área ─────────────────────────────────── */
function SparkArea({ data, color, gradientId }: { data: number[]; color: string; gradientId: string }) {
  const points = data.map((v, i) => ({ i, v }));
  return (
    <ResponsiveContainer width="100%" height={44}>
      <AreaChart data={points} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.25} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <Area
          type="monotone"
          dataKey="v"
          stroke={color}
          strokeWidth={2}
          fill={`url(#${gradientId})`}
          dot={false}
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

/* ─── Tarjeta de métrica con sparkline mejorada ──────────── */
function TarjetaMetrica({
  label,
  monto,
  variacion,
  variacionLabel,
  sparkData,
  color,
  montoClass,
  gradientId,
}: {
  label: string;
  monto: number;
  variacion?: number;
  variacionLabel?: string;
  sparkData: number[];
  color: string;
  montoClass: string;
  gradientId: string;
}) {
  const sube = (variacion ?? 0) >= 0;
  return (
    <Card className="flex flex-col gap-0.5 p-3 overflow-hidden">
      <p className="text-[10px] font-semibold text-muted-foreground">{label}</p>
      <Money
        monto={monto}
        decimales={false}
        className={cn("text-[14px] font-extrabold leading-tight", montoClass)}
      />
      {variacion !== undefined && (
        <p className="flex items-center gap-0.5 text-[10px] font-bold text-muted-foreground">
          {sube ? <TrendingUp className="size-3 text-positive" /> : <TrendingDown className="size-3 text-negative" />}
          <span className={sube ? "text-positive" : "text-negative"}>
            {formatPorcentaje(Math.abs(variacion))}
          </span>
          <span className="text-muted-foreground/60"> vs {variacionLabel}</span>
        </p>
      )}
      <div className="-mx-3 -mb-3 mt-0.5">
        <SparkArea data={sparkData} color={color} gradientId={gradientId} />
      </div>
    </Card>
  );
}

/* ─── Distribución por tipo de transacción (Avanzado) ───── */
function DistribucionTransacciones({ items }: { items: Movimiento[] }) {
  const [colapsada, setColapsada] = useState(false);

  const tipos = useMemo(() => {
    const ingresos = items.filter(m => m.tipo === "ingreso");
    const egresos = items.filter(m => m.tipo === "gasto" || m.tipo === "pago_deuda");
    const movInternos = items.filter(m => m.tipo === "transferencia_interna" || m.tipo === "ajuste");

    const totalIngresos = ingresos.reduce((s, m) => s + m.monto, 0);
    const totalEgresos = egresos.reduce((s, m) => s + m.monto, 0);
    const totalInternos = movInternos.reduce((s, m) => s + m.monto, 0);
    const total = totalIngresos + totalEgresos + totalInternos;

    return [
      { cat: "Ingresos",       monto: totalIngresos, color: "chart-1", pct: total > 0 ? (totalIngresos / total) * 100 : 0, count: ingresos.length },
      { cat: "Egresos",        monto: totalEgresos,  color: "chart-3", pct: total > 0 ? (totalEgresos / total) * 100 : 0,  count: egresos.length },
      { cat: "Entre cuentas",  monto: totalInternos, color: "chart-5", pct: total > 0 ? (totalInternos / total) * 100 : 0, count: movInternos.length },
    ].filter(t => t.count > 0);
  }, [items]);

  const totalMonto = tipos.reduce((s, t) => s + t.monto, 0);
  const [seleccionada, setSeleccionada] = useState<string | null>(null);
  const selItem = seleccionada ? tipos.find(c => c.cat === seleccionada) : null;

  return (
    <Card className="overflow-hidden">
      {/* Header con toggle de colapso */}
      <button
        type="button"
        onClick={() => setColapsada(c => !c)}
        className="flex w-full items-center justify-between px-4 py-3 text-left"
      >
        <div>
          <h3 className="text-[13px] font-bold">Distribución por tipo</h3>
          <p className="text-[11px] text-muted-foreground">
            {items.length} transacciones · período actual
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-muted/60 px-2 py-0.5 text-[11px] font-bold tabular text-foreground">
            {formatMoney(totalMonto, "DOP", { decimales: false })}
          </span>
          <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", colapsada && "-rotate-90")} />
        </div>
      </button>

      {/* Contenido colapsable */}
      {!colapsada && (
        <div className="flex items-center gap-4 px-4 pb-4">
          {/* Donut compacto */}
          <div className="relative size-28 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={tipos}
                  dataKey="monto"
                  nameKey="cat"
                  innerRadius={34}
                  outerRadius={52}
                  paddingAngle={3}
                  strokeWidth={0}
                  startAngle={90}
                  endAngle={-270}
                  onClick={(entry: any) =>
                    setSeleccionada(prev => prev === entry.cat ? null : entry.cat)
                  }
                >
                  {tipos.map((c) => (
                    <Cell
                      key={c.cat}
                      fill={`var(--${c.color})`}
                      opacity={seleccionada && seleccionada !== c.cat ? 0.3 : 1}
                      className="cursor-pointer transition-opacity"
                    />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-1">
              {selItem ? (
                <>
                  <p className="text-[9px] font-bold text-muted-foreground">{selItem.cat}</p>
                  <p className="text-[11px] font-extrabold">{formatPorcentaje(selItem.pct)}</p>
                </>
              ) : (
                <>
                  <p className="text-[10px] font-extrabold text-foreground">
                    {formatMoney(totalMonto, "DOP", { decimales: false, compacto: true })}
                  </p>
                  <p className="text-[9px] text-muted-foreground">Total</p>
                </>
              )}
            </div>
          </div>

          {/* Leyenda horizontal — máximo 5 items */}
          <div className="flex-1 min-w-0 space-y-2">
            {tipos.map((c) => (
              <button
                key={c.cat}
                type="button"
                onClick={() => setSeleccionada(prev => prev === c.cat ? null : c.cat)}
                className={cn(
                  "flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left transition-colors",
                  seleccionada === c.cat && "bg-muted/50",
                )}
              >
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ background: `var(--${c.color})` }}
                />
                <span className="min-w-0 flex-1 truncate text-[12px] font-semibold">{c.cat}</span>
                <span className="shrink-0 text-[11px] font-bold tabular text-foreground">
                  {formatMoney(c.monto, "DOP", { decimales: false })}
                </span>
                <span className="shrink-0 w-9 text-right text-[10px] font-semibold tabular text-muted-foreground">
                  {formatPorcentaje(c.pct)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}

/* ─── Análisis y tendencias (Avanzado) ───────────────────── */
function AnalisisTendencias({ items }: { items: Movimiento[] }) {
  const gastosDia = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const m of items) {
      if (m.tipo !== "ingreso") {
        const d = new Date(m.fecha);
        const clave = DIAS_ES_FULL[d.getDay()];
        mapa.set(clave, (mapa.get(clave) ?? 0) + m.monto);
      }
    }
    return mapa;
  }, [items]);

  const diaMasGastos = [...gastosDia.entries()].sort((a, b) => b[1] - a[1])[0];

  const catMasGasto = useMemo(() => {
    const mapa = new Map<string, { monto: number; color: string }>();
    for (const m of items) {
      if (m.tipo !== "ingreso" && m.categoria) {
        const prev = mapa.get(m.categoria) ?? { monto: 0, color: m.categoriaColor ?? "chart-8" };
        mapa.set(m.categoria, { monto: prev.monto + m.monto, color: prev.color });
      }
    }
    return [...mapa.entries()].sort((a, b) => b[1].monto - a[1].monto)[0];
  }, [items]);

  const totalGastos = items.filter(m => m.tipo !== "ingreso").reduce((s, m) => s + m.monto, 0);
  const promDiario = Math.round(totalGastos / 30);

  return (
    <Card className="p-4">
      <h3 className="mb-3 text-[13px] font-bold">Análisis y tendencias</h3>

      {/* Leyenda */}
      <div className="flex items-center gap-3 mb-2">
        <span className="flex items-center gap-1 text-[10px] font-semibold text-negative">
          <span className="size-2 rounded-full bg-negative inline-block" /> Gastos
        </span>
        <span className="flex items-center gap-1 text-[10px] font-semibold text-positive">
          <span className="size-2 rounded-full bg-positive inline-block" /> Ingresos
        </span>
      </div>

      {/* Gráfico de barras — ocupa todo el ancho */}
      <ResponsiveContainer width="100%" height={120}>
        <BarChart data={flujoMensual} barCategoryGap="20%">
          <XAxis
            dataKey="mes"
            tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis hide />
          <Tooltip
            contentStyle={{
              background: "var(--card)",
              border: "1px solid var(--border)",
              borderRadius: 8,
              fontSize: 11,
            }}
            formatter={(v: any) => formatMoney(v, "DOP", { decimales: false })}
          />
          <Bar dataKey="gastos" fill="var(--negative)" radius={[3,3,0,0]} />
          <Bar dataKey="ingresos" fill="var(--positive)" radius={[3,3,0,0]} />
        </BarChart>
      </ResponsiveContainer>

      {/* Stats en fila debajo del gráfico */}
      <div className="mt-3 grid grid-cols-3 gap-2">
        {diaMasGastos && (
          <div className="rounded-lg bg-muted/30 px-2.5 py-2 text-center">
            <p className="text-[9px] font-bold uppercase tracking-wide text-muted-foreground">
              Día con más gastos
            </p>
            <p className="mt-0.5 text-[12px] font-extrabold">{diaMasGastos[0]}</p>
            <p className="text-[10px] text-negative font-semibold tabular">
              {formatMoney(diaMasGastos[1], "DOP", { decimales: false })}
            </p>
          </div>
        )}
        <div className="rounded-lg bg-muted/30 px-2.5 py-2 text-center">
          <p className="text-[9px] font-bold uppercase tracking-wide text-muted-foreground">Promedio diario</p>
          <p className="mt-0.5 text-[12px] font-extrabold tabular">
            {formatMoney(promDiario, "DOP", { decimales: false })}
          </p>
          <p className="text-[9px] text-muted-foreground">por día</p>
        </div>
        {catMasGasto && (
          <div className="rounded-lg bg-muted/30 px-2.5 py-2 text-center">
            <p className="text-[9px] font-bold uppercase tracking-wide text-muted-foreground">
              Mayor categoría
            </p>
            <p className="mt-0.5 text-[11px] font-bold leading-tight truncate">{catMasGasto[0]}</p>
            <p className="text-[9px] text-negative font-semibold tabular">
              {formatMoney(catMasGasto[1].monto, "DOP", { decimales: false })}
            </p>
          </div>
        )}
      </div>
    </Card>
  );
}

/* ─── Acciones rápidas (botones flotantes, sin card) ─────── */
const ACCIONES_RAPIDAS = [
  { label: "Conciliar banco",   icon: CheckCircle2,  color: "text-white", bg: "bg-gradient-to-br from-blue-500 to-indigo-600 shadow-md shadow-blue-500/20" },
  { label: "Programadas",       icon: RefreshCw,     color: "text-white", bg: "bg-gradient-to-br from-emerald-500 to-green-600 shadow-md shadow-emerald-500/20" },
  { label: "Categorías",        icon: Tags,          color: "text-white", bg: "bg-gradient-to-br from-violet-500 to-purple-600 shadow-md shadow-violet-500/20" },
  { label: "Papelera",          icon: Trash2,        color: "text-white", bg: "bg-gradient-to-br from-slate-500 to-slate-600 shadow-md shadow-slate-500/20" },
];

function AccionesRapidas() {
  return (
    <div>
      <h3 className="mb-3 text-[13px] font-bold">Acciones rápidas</h3>
      <div className="flex items-center justify-center gap-4">
        {ACCIONES_RAPIDAS.map((a) => (
          <button
            key={a.label}
            type="button"
            className="flex flex-col items-center gap-1.5 group"
          >
            <span className={cn(
              "flex size-12 items-center justify-center rounded-2xl transition-transform group-hover:scale-110",
              a.bg,
            )}>
              <a.icon className={cn("size-5", a.color)} />
            </span>
            <span className="text-[10px] font-semibold text-muted-foreground group-hover:text-foreground transition-colors">
              {a.label}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ─── Exportar / Informes (Avanzado) ─────────────────────── */
function ExportarInformes() {
  return (
    <Card className="p-4">
      <h3 className="mb-1 text-[13px] font-bold">Exportar transacciones</h3>
      <p className="mb-3 text-[11px] text-muted-foreground">
        Descarga tus movimientos del período actual para contabilidad o análisis externo.
      </p>

      <div className="grid grid-cols-2 gap-2">
        {/* Excel — formato más usado para contabilidad personal */}
        <button
          type="button"
          className="flex items-center gap-2.5 rounded-xl border border-border/60 bg-muted/15 px-3 py-3 text-left transition-colors hover:bg-muted/30"
        >
          <span className="flex size-9 items-center justify-center rounded-lg bg-emerald-500/10 dark:bg-emerald-500/15">
            <FileSpreadsheet className="size-4.5 text-emerald-500" />
          </span>
          <div>
            <p className="text-[12px] font-bold">Excel (.xlsx)</p>
            <p className="text-[10px] text-muted-foreground">Hoja de cálculo</p>
          </div>
        </button>

        {/* PDF — para archivo formal */}
        <button
          type="button"
          className="flex items-center gap-2.5 rounded-xl border border-border/60 bg-muted/15 px-3 py-3 text-left transition-colors hover:bg-muted/30"
        >
          <span className="flex size-9 items-center justify-center rounded-lg bg-red-500/10 dark:bg-red-500/15">
            <FileText className="size-4.5 text-red-500" />
          </span>
          <div>
            <p className="text-[12px] font-bold">PDF</p>
            <p className="text-[10px] text-muted-foreground">Informe formal</p>
          </div>
        </button>
      </div>

      <p className="mt-2 text-[10px] text-muted-foreground/70">
        Incluye {totalesMes.periodo} · filtros aplicados · todas las columnas visibles.
      </p>
    </Card>
  );
}

/* ─── Chip de filtro activo ──────────────────────────────── */
function ChipFiltro({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
      {label}
      <button
        type="button"
        onClick={onRemove}
        className="rounded-full p-0.5 hover:bg-muted/60 hover:text-foreground transition-colors"
        aria-label="Quitar filtro"
      >
        <X className="size-3" />
      </button>
    </span>
  );
}

/* ─── Página principal ───────────────────────────────────── */
export default function TransaccionesPage() {
  const { esAvanzado } = useDensity();
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [busqueda, setBusqueda] = useState("");
  const [filtrosPanel, setFiltrosPanel] = useState(false);
  const [exportarMenu, setExportarMenu] = useState(false);

  const filtradas = useMemo(() => {
    let lista = [...movimientos].sort(
      (a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime(),
    );
    switch (filtro) {
      case "gastos":         lista = lista.filter((m) => m.tipo === "gasto" || m.tipo === "pago_deuda"); break;
      case "ingresos":       lista = lista.filter((m) => m.tipo === "ingreso"); break;
      case "transferencias": lista = lista.filter((m) => m.tipo === "transferencia_interna"); break;
    }
    if (busqueda.trim()) {
      const q = busqueda.toLowerCase();
      lista = lista.filter((m) =>
        m.descripcion.toLowerCase().includes(q) ||
        (m.categoria ?? "").toLowerCase().includes(q) ||
        (m.subcategoria ?? "").toLowerCase().includes(q) ||
        m.cuenta.toLowerCase().includes(q),
      );
    }
    return lista;
  }, [filtro, busqueda]);

  const grupos = useMemo(() => agruparPorDia(filtradas), [filtradas]);

  const sparkIngresos = flujoMensual.map((m) => m.ingresos);
  const sparkGastos   = flujoMensual.map((m) => m.gastos);
  const sparkAhorro   = flujoMensual.map((m) => m.ahorro);

  const promDiario = Math.round(totalesMes.gastos / 30);

  return (
    <div className="space-y-4">
      {/* ── Sección Superior (Fondo de Controles y Filtros diferenciado) ── */}
      <div className="-mx-4 px-4 pt-4 pb-6 bg-muted/50 dark:bg-muted/10 border-b border-border/40 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 -mt-4 sm:-mt-6 lg:-mt-8 space-y-4">

      {/* ── Header ── */}
      <div className="flex items-center justify-between">
        <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">
          Transacciones
        </h1>
      </div>

      {/* ── Pills de tipo (ajustados para 'Movimientos') ── */}
      <div className="grid grid-cols-[1fr_1fr_1fr_1.3fr] gap-1.5">
        {FILTROS.map((f) => {
          const Icon = f.icon;
          const activo = filtro === f.valor;
          return (
            <button
              key={f.valor}
              type="button"
              onClick={() => setFiltro(f.valor)}
              className={cn(
                "flex items-center justify-center gap-1 rounded-full py-1.5 text-[11px] font-bold transition-all",
                activo
                  ? f.color + " shadow-sm"
                  : "border border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="size-3.5" />
              {f.etiqueta}
            </button>
          );
        })}
      </div>

      {/* ── Período + Filtros (coherente) ── */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="flex items-center gap-1.5 rounded-xl border border-border/70 bg-card px-3 py-2 text-[12px] font-semibold text-muted-foreground transition-colors hover:bg-muted/40"
        >
          <CalendarDays className="size-4 text-primary" />
          Junio 2026
          <ChevronDown className="size-3.5" />
        </button>
        <div className="flex-1" />
        <button
          type="button"
          onClick={() => setFiltrosPanel(p => !p)}
          className={cn(
            "flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[12px] font-semibold transition-colors",
            filtrosPanel
              ? "border-primary bg-primary/5 text-primary"
              : "border-border/70 bg-card text-muted-foreground hover:bg-muted/40",
          )}
        >
          {esAvanzado ? <SlidersHorizontal className="size-4" /> : <Filter className="size-4" />}
          Filtros
        </button>
      </div>

      {/* ── Panel de filtros desplegable (con separación visual de fondo) ── */}
      {filtrosPanel && (
        <Card className="p-3 bg-muted/80 dark:bg-muted/20 border-border/80 shadow-xs ring-1 ring-primary/5 animate-in fade-in slide-in-from-top-1 duration-200">
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1">
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground/70">Categoría</p>
              <select className="h-8 w-full rounded-lg border border-border/70 bg-card px-2 text-[11px] font-semibold">
                <option>Todas las categorías</option>
                <option>Alimentación</option>
                <option>Transporte</option>
                <option>Vivienda</option>
                <option>Entretenimiento</option>
                <option>Servicios</option>
                <option>Salud</option>
                <option>Educación</option>
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground/70">Cuenta</p>
              <select className="h-8 w-full rounded-lg border border-border/70 bg-card px-2 text-[11px] font-semibold">
                <option>Todas las cuentas</option>
                {cuentas.map(c => <option key={c.id}>{c.nombre}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground/70">Clasificación</p>
              <select className="h-8 w-full rounded-lg border border-border/70 bg-card px-2 text-[11px] font-semibold">
                <option>Todas</option>
                <option>🐜 Gasto hormiga</option>
                <option>⚡ Extraordinario</option>
                <option>🔁 Recurrente</option>
                <option>✅ Conciliado</option>
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground/70">Etiqueta</p>
              <select className="h-8 w-full rounded-lg border border-border/70 bg-card px-2 text-[11px] font-semibold">
                <option>Todas</option>
                <option>Fijo</option>
                <option>Semanal</option>
                <option>Ocasional</option>
                <option>Ocio</option>
                <option>Movilidad</option>
              </select>
            </div>
          </div>
          <div className="mt-2.5 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setFiltrosPanel(false)}
              className="text-[11px] font-semibold text-muted-foreground hover:text-foreground"
            >
              Limpiar filtros
            </button>
            <button
              type="button"
              onClick={() => setFiltrosPanel(false)}
              className="rounded-lg bg-primary px-3 py-1 text-[11px] font-bold text-primary-foreground hover:bg-primary/90"
            >
              Aplicar
            </button>
          </div>
        </Card>
      )}

      {/* ── Métricas ── */}
      {esAvanzado ? (
        <>
          {/* 3 tarjetas con sparklines mejoradas */}
          <div className="grid grid-cols-3 gap-2">
            <TarjetaMetrica
              label="Ingresos"
              monto={totalesMes.ingresos}
              variacion={totalesMes.variacionIngresos}
              variacionLabel="mayo"
              sparkData={sparkIngresos}
              color="var(--positive)"
              montoClass="text-positive"
              gradientId="spark-ing"
            />
            <TarjetaMetrica
              label="Gastos"
              monto={totalesMes.gastos}
              variacion={-totalesMes.variacionGastos}
              variacionLabel="mayo"
              sparkData={sparkGastos}
              color="var(--negative)"
              montoClass="text-negative"
              gradientId="spark-gas"
            />
            <TarjetaMetrica
              label="Ahorro"
              monto={totalesMes.ahorro}
              variacion={totalesMes.variacionAhorro}
              variacionLabel="mayo"
              sparkData={sparkAhorro}
              color="var(--primary)"
              montoClass="text-primary"
              gradientId="spark-aho"
            />
          </div>

          {/* 3 mini cards: Flujo neto / Saldo disponible / Promedio diario */}
          <div className="grid grid-cols-3 gap-2">
            <Card className="p-2.5 text-center">
              <p className="text-[9px] font-semibold text-muted-foreground">Flujo neto</p>
              <Money
                monto={totalesMes.ahorro}
                decimales={false}
                signoExplicito
                className="text-[13px] font-extrabold text-positive"
              />
              <p className="flex items-center justify-center gap-0.5 text-[9px] font-bold text-muted-foreground">
                <TrendingUp className="size-2.5 text-positive" />
                <span className="text-positive">{formatPorcentaje(totalesMes.variacionAhorro)}</span> vs mayo
              </p>
            </Card>
            <Card className="p-2.5 text-center">
              <p className="text-[9px] font-semibold text-muted-foreground">Saldo disponible</p>
              <Money
                monto={saldoDisponible}
                decimales={false}
                className="text-[13px] font-extrabold text-foreground"
              />
              <p className="flex items-center justify-center gap-0.5 text-[9px] text-muted-foreground">
                <Wallet className="size-2.5" /> Total en cuentas
              </p>
            </Card>
            <Card className="p-2.5 text-center">
              <p className="text-[9px] font-semibold text-muted-foreground">Promedio diario</p>
              <Money
                monto={promDiario}
                decimales={false}
                className="text-[13px] font-extrabold text-foreground"
              />
              <p className="flex items-center justify-center gap-0.5 text-[9px] text-muted-foreground">
                <Activity className="size-2.5" /> Gasto por día
              </p>
            </Card>
          </div>
        </>
      ) : (
        /* Modo Normal: resumen compacto y bien alineado */
        <Card className="p-3.5">
          {/* Fila principal: 3 métricas alineadas */}
          <div className="grid grid-cols-3 gap-0 text-center">
            <div>
              <p className="text-[10px] font-semibold text-muted-foreground">Ingresos</p>
              <Money monto={totalesMes.ingresos} decimales={false} className="text-[14px] font-extrabold text-positive" />
              <p className="mt-0.5 text-[9px] font-semibold text-muted-foreground">
                ↑ {formatPorcentaje(totalesMes.variacionIngresos)} vs mayo
              </p>
            </div>
            <div className="border-x border-border">
              <p className="text-[10px] font-semibold text-muted-foreground">Gastos</p>
              <Money monto={totalesMes.gastos} decimales={false} className="text-[14px] font-extrabold text-negative" />
              <p className="mt-0.5 text-[9px] font-semibold text-muted-foreground">
                ↓ {formatPorcentaje(totalesMes.variacionGastos)} vs mayo
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold text-muted-foreground">Balance</p>
              <Money monto={totalesMes.ahorro} decimales={false} signoExplicito className="text-[14px] font-extrabold text-primary" />
              <p className="mt-0.5 text-[9px] font-semibold text-muted-foreground">
                ↑ {formatPorcentaje(totalesMes.variacionAhorro)} vs mayo
              </p>
            </div>
          </div>
        </Card>
      )}

      {/* ── Distribución por tipo (solo Avanzado) ── */}
      {esAvanzado && <DistribucionTransacciones items={filtradas} />}

      {/* ── Buscador + barra de info ── */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground/60" />
          <input
            type="search"
            placeholder="Buscar transacción..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="h-9 w-full rounded-xl border border-border/70 bg-card pl-9 pr-3 text-[13px] font-medium placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
          />
        </div>
      </div>
      </div>

      {/* ── Sección Inferior (Lista de transacciones en fondo por defecto) ── */}
      <div className="pt-2 space-y-4">
        {/* ── Header de lista: cantidad + exportar rápido con dropdown interactivo ── */}
      <div className="flex items-center justify-between px-0.5 relative">
        <p className="text-[12px] font-bold text-muted-foreground">
          {filtradas.length} transacciones
        </p>
        <div className="relative">
          <button
            type="button"
            onClick={() => setExportarMenu(e => !e)}
            className="flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 text-[11px] font-bold text-muted-foreground hover:bg-muted/40 hover:text-foreground transition-colors"
          >
            <Download className="size-3 shrink-0" /> Exportar
          </button>

          {exportarMenu && (
            <div className="absolute right-0 top-full mt-1.5 z-40 min-w-[110px] rounded-xl border border-border bg-card p-1 shadow-md animate-in fade-in slide-in-from-top-1 duration-150">
              <button
                type="button"
                onClick={() => {
                  setExportarMenu(false);
                  alert("Exportando transacciones a Excel (.xlsx)...");
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              >
                <FileSpreadsheet className="size-3.5 text-emerald-500 shrink-0" />
                Excel
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportarMenu(false);
                  alert("Exportando transacciones a PDF...");
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              >
                <FileText className="size-3.5 text-red-500 shrink-0" />
                PDF
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── Lista agrupada por día ── */}
      <div className="space-y-4">
        {grupos.length === 0 && (
          <Card className="flex flex-col items-center gap-2 p-8 text-center">
            <Zap className="size-8 text-muted-foreground/30" />
            <p className="text-sm font-semibold text-muted-foreground">No hay transacciones</p>
            <p className="text-xs text-muted-foreground/60">Ajusta los filtros o registra una nueva</p>
          </Card>
        )}
        {grupos.map(([dia, items]) => (
          <section key={dia}>
            <h2 className="mb-2 px-0.5 text-[13px] font-bold text-muted-foreground">
              {dia}
            </h2>
            <Card className="divide-y divide-border p-0 overflow-hidden">
              {items.map((m) => (
                <FilaTransaccion key={m.id} mov={m} />
              ))}
            </Card>
          </section>
        ))}
      </div>

      {/* ── Análisis y tendencias (solo Avanzado) ── */}
      {esAvanzado && <AnalisisTendencias items={filtradas} />}

      {/* ── Acciones rápidas (solo Avanzado) ── */}
      {esAvanzado && <AccionesRapidas />}

      {/* ── Exportar (solo Avanzado) ── */}
      {esAvanzado && <ExportarInformes />}
      </div>
    </div>
  );
}
