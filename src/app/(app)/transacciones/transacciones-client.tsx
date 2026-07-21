"use client";

import { useMemo, useState } from "react";
import {
  Search,
  TrendingUp,
  TrendingDown,
  ArrowRightLeft,
  BarChart2,
  X,
  Receipt,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { FilaTransaccion } from "@/components/movimiento/fila-transaccion";
import { cn } from "@/lib/utils";
import type { CodigoMoneda } from "@/lib/format";
import { obtenerEtiqueta } from "@/lib/etiquetas-helper";
import type { MovimientoDB } from "@/lib/queries/movimientos";
import type { CuentaDB } from "@/lib/queries/cuentas";
import type { CategoriaDB } from "@/lib/queries/categorias";
import type { ResumenMes } from "@/lib/queries/resumen";
import type { Movimiento, TipoMovimiento } from "@/lib/demo-data";
import { Area, AreaChart, ResponsiveContainer } from "recharts";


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
const MESES_ES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
const DIAS_ES_FULL = ["Domingo","Lunes","Martes","Miércoles","Jueves","Viernes","Sábado"];

function agruparPorDia(items: Movimiento[]): [string, Movimiento[]][] {
  const hoy = new Date();
  const hoyCero = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()).getTime();
  const mapa = new Map<string, Movimiento[]>();

  for (const m of items) {
    const d = new Date(m.fecha);
    const dCero = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diff = Math.round((hoyCero - dCero) / 86_400_000);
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

/* ─── Sparkline ─────────────────────────────────────────── */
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

function TarjetaMetrica({
  label,
  monto,
  sparkData,
  color,
  montoClass,
  gradientId,
}: {
  label: string;
  monto: number;
  sparkData: number[];
  color: string;
  montoClass: string;
  gradientId: string;
}) {
  return (
    <Card className="flex flex-col gap-0.5 p-3 overflow-hidden">
      <p className="text-[10px] font-semibold text-muted-foreground">{label}</p>
      <Money
        monto={monto}
        decimales={false}
        className={cn("text-[14px] font-extrabold leading-tight", montoClass)}
      />
      <div className="-mx-3 -mb-3 mt-0.5">
        <SparkArea data={sparkData} color={color} gradientId={gradientId} />
      </div>
    </Card>
  );
}

interface TransaccionesClientProps {
  movimientosDB: MovimientoDB[];
  cuentasDB: CuentaDB[];
  categoriasDB: CategoriaDB[];
  etiquetasMap: Record<string, string>;
  resumenDB?: ResumenMes | null;
}

export function TransaccionesClient({
  movimientosDB,
  cuentasDB,
  categoriasDB,
  etiquetasMap,
  resumenDB,
}: TransaccionesClientProps) {
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [busqueda, setBusqueda] = useState("");

  // Mapeos
  const categoriasMap = useMemo(() => new Map(categoriasDB.map((c) => [c.id, c])), [categoriasDB]);
  const cuentasMap = useMemo(() => new Map(cuentasDB.map((c) => [c.id, c])), [cuentasDB]);

  // Convertir DB -> UI Movimiento
  const listaMovimientos: Movimiento[] = useMemo(() => {
    return movimientosDB.map((m) => {
      const catObj = m.categoria_id ? categoriasMap.get(m.categoria_id) : null;
      let catNombre = "Sin categoría";
      let subcatNombre: string | undefined = undefined;
      let icon = "Tag";
      let color = "chart-1";

      if (catObj) {
        icon = catObj.icono ?? "Tag";
        color = catObj.color ?? "chart-1";

        if (catObj.categoria_padre_id) {
          const padre = categoriasMap.get(catObj.categoria_padre_id);
          catNombre = padre?.nombre ?? catObj.nombre;
          subcatNombre = catObj.nombre;
        } else {
          catNombre = catObj.nombre;
        }
      }

      const cuentaId = m.cuenta_origen_id ?? m.cuenta_destino_id ?? m.tarjeta_id;
      const cuentaObj = cuentaId ? cuentasMap.get(cuentaId) : null;
      const cuentaNombre = cuentaObj?.nombre ?? "Cuenta";
      const cuentaMascara = cuentaObj?.alias ?? undefined;
      const moneda = (cuentaObj?.moneda?.codigo_iso as CodigoMoneda) ?? "DOP";

      const etiqueta = m.categoria_id
        ? (etiquetasMap[m.categoria_id] ?? (catNombre ? obtenerEtiqueta(catNombre, subcatNombre) : undefined))
        : undefined;

      return {
        id: m.id,
        tipo: m.tipo as TipoMovimiento,
        fecha: m.fecha,
        descripcion: m.descripcion ?? catNombre,
        categoria: catNombre,
        subcategoria: subcatNombre,
        categoriaIcono: icon,
        categoriaColor: color,
        monto: Number(m.monto),
        moneda,
        cuenta: cuentaNombre,
        cuentaMascara,
        esHormiga: m.es_hormiga,
        esExtraordinario: m.es_extraordinario,
        conciliado: m.conciliado,
        etiqueta,
      };
    });
  }, [movimientosDB, categoriasMap, cuentasMap, etiquetasMap]);

  // Saldo disponible total
  const saldoDisponible = useMemo(() => {
    return cuentasDB
      .filter((c) => !c.cuenta_padre_id)
      .reduce((sum, c) => sum + Number(c.saldo_actual), 0);
  }, [cuentasDB]);

  // Totales
  const totalIngresos = Number(resumenDB?.ingresos ?? "0.00");
  const totalGastos = Number(resumenDB?.gastos ?? "0.00");
  const totalFlujo = Number(resumenDB?.flujo ?? "0.00");

  // Filtrado de lista
  const filtrados = useMemo(() => {
    return listaMovimientos.filter((m) => {
      if (filtro === "gastos" && m.tipo !== "gasto" && m.tipo !== "pago_deuda") return false;
      if (filtro === "ingresos" && m.tipo !== "ingreso") return false;
      if (filtro === "transferencias" && m.tipo !== "transferencia_interna" && m.tipo !== "ajuste") return false;

      if (busqueda.trim()) {
        const q = busqueda.toLowerCase();
        const enDesc = m.descripcion.toLowerCase().includes(q);
        const enCat = m.categoria?.toLowerCase().includes(q);
        const enSubcat = m.subcategoria?.toLowerCase().includes(q);
        const enCuenta = m.cuenta.toLowerCase().includes(q);
        const enEtiqueta = m.etiqueta?.toLowerCase().includes(q);
        if (!enDesc && !enCat && !enSubcat && !enCuenta && !enEtiqueta) return false;
      }
      return true;
    });
  }, [listaMovimientos, filtro, busqueda]);

  const agrupados = useMemo(() => agruparPorDia(filtrados), [filtrados]);

  return (
    <div className="space-y-4">
      {/* ── Encabezado ────────────────────────────────────────── */}
      <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">Transacciones</h1>
          <p className="text-xs text-muted-foreground sm:text-sm">
            {filtrados.length} de {listaMovimientos.length} movimientos
          </p>
        </div>
      </div>

      {/* ── Tarjetas de métricas del período ───────────────────── */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        <TarjetaMetrica
          label="Saldo disponible"
          monto={saldoDisponible}
          sparkData={[saldoDisponible * 0.9, saldoDisponible * 0.95, saldoDisponible]}
          color="#2554EB"
          montoClass="text-primary"
          gradientId="spark-saldo-real"
        />
        <TarjetaMetrica
          label="Ingresos del mes"
          monto={totalIngresos}
          sparkData={[totalIngresos * 0.8, totalIngresos * 0.9, totalIngresos]}
          color="#059669"
          montoClass="text-positive"
          gradientId="spark-ingresos-real"
        />
        <TarjetaMetrica
          label="Gastos del mes"
          monto={totalGastos}
          sparkData={[totalGastos * 0.7, totalGastos * 0.85, totalGastos]}
          color="#DC2626"
          montoClass="text-negative"
          gradientId="spark-gastos-real"
        />
        <TarjetaMetrica
          label="Flujo neto"
          monto={totalFlujo}
          sparkData={[totalFlujo * 0.8, totalFlujo * 0.9, totalFlujo]}
          color="#7C3AED"
          montoClass="text-primary"
          gradientId="spark-flujo-real"
        />
      </div>

      {/* ── Barra de búsqueda y filtros ──────────────────────── */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            placeholder="Buscar por concepto, categoría, cuenta..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="w-full rounded-xl border border-input bg-card py-2.5 pl-9 pr-9 text-xs font-medium placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
          {busqueda && (
            <button
              type="button"
              onClick={() => setBusqueda("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          )}
        </div>

        {/* Chips de filtro */}
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTROS.map((f) => {
            const Icon = f.icon;
            const activo = filtro === f.valor;
            return (
              <button
                key={f.valor}
                type="button"
                onClick={() => setFiltro(f.valor)}
                className={cn(
                  "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-all",
                  activo ? f.color : "bg-muted/60 text-muted-foreground hover:bg-muted"
                )}
              >
                <Icon className="size-3.5" />
                {f.etiqueta}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Lista de movimientos agrupada ────────────────────── */}
      {agrupados.length === 0 ? (
        <Card className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
          <Receipt className="mb-3 size-10 opacity-30" />
          <p className="text-sm font-bold text-foreground">No hay transacciones para mostrar</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {busqueda || filtro !== "todas"
              ? "Prueba a cambiar los filtros o la búsqueda."
              : "Usa el botón '+' en el menú para registrar tu primer movimiento."}
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {agrupados.map(([dia, items]) => (
            <div key={dia} className="space-y-1.5">
              <p className="px-1 text-[11px] font-bold tracking-wider text-muted-foreground uppercase">
                {dia}
              </p>
              <Card className="divide-y divide-border p-0 overflow-hidden">
                {items.map((m) => (
                  <FilaTransaccion key={m.id} mov={m} />
                ))}
              </Card>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
