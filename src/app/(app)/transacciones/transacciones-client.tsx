"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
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
import { sumarSaldosPorMoneda } from "@/lib/money";
import { anularMovimientoAction, type MovimientoDB } from "@/lib/queries/movimientos";
import type { CuentaDB } from "@/lib/queries/cuentas";
import type { CategoriaDB } from "@/lib/queries/categorias";
import type { ResumenMes } from "@/lib/queries/resumen";
import type { Movimiento, TipoMovimiento } from "@/lib/demo-data";
import { useRegistrar } from "@/components/layout/app-shell";
import { estaEnPeriodoCerrado, type RangoPeriodoCerrado } from "@/lib/cierre";
import { puedeEditarseTipo } from "@/lib/movimiento-edicion";
import { useDensity } from "@/components/providers/density-provider";
import { LibroMovimientos } from "@/components/movimiento/libro-movimientos";
import type { LibroMovimientoDB } from "@/lib/queries/movimientos";
import { BookOpen, List } from "lucide-react";
import { Segmented } from "@/components/ui/segmented";

const MENSAJE_PERIODO_CERRADO =
  "Este movimiento pertenece a un periodo ya cerrado. No se puede editar ni anular sin reabrir el periodo primero.";
const MENSAJE_PAGO_DEUDA_NO_EDITABLE =
  "Los pagos de deuda no se pueden editar. Anúlalo y registra uno nuevo.";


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
  { valor: "transferencias", etiqueta: "Transferencias", icon: ArrowRightLeft, color: "bg-primary text-primary-foreground" },
];

/* ─── Helpers ────────────────────────────────────────────── */
const MESES_ES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
const DIAS_ES_FULL = ["Domingo","Lunes","Martes","Miércoles","Jueves","Viernes","Sábado"];

function agruparPorDia(items: Movimiento[]): [string, Movimiento[]][] {
  const hoy = new Date();
  const anioActual = hoy.getFullYear();
  const hoyCero = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()).getTime();
  // clave interna incluye el año (evita fusionar "15 de julio" de años
  // distintos); la etiqueta visible solo lo muestra cuando difiere del actual.
  const mapa = new Map<string, { etiqueta: string; items: Movimiento[] }>();

  for (const m of items) {
    const d = new Date(m.fecha);
    const dCero = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diff = Math.round((hoyCero - dCero) / 86_400_000);
    const dia = d.getDate();
    const mes = MESES_ES[d.getMonth()];
    const anioSufijo = d.getFullYear() !== anioActual ? ` de ${d.getFullYear()}` : "";
    const etiqueta =
      diff === 0 && anioSufijo === "" ? `Hoy, ${dia} de ${mes}` :
      diff === 1 && anioSufijo === "" ? `Ayer, ${dia} de ${mes}` :
      `${DIAS_ES_FULL[d.getDay()]}, ${dia} de ${mes}${anioSufijo}`;
    const clave = `${d.getFullYear()}-${etiqueta}`;
    if (!mapa.has(clave)) mapa.set(clave, { etiqueta, items: [] });
    mapa.get(clave)!.items.push(m);
  }
  return [...mapa.values()].map((v) => [v.etiqueta, v.items]);
}

function TarjetaMetrica({
  label,
  monto,
  moneda = "DOP",
  montoClass,
}: {
  label: string;
  monto: string;
  moneda?: CodigoMoneda;
  montoClass: string;
}) {
  return (
    <Card className="flex flex-col gap-0.5 p-3">
      <p className="text-[10px] font-semibold text-muted-foreground">{label}</p>
      <Money
        monto={monto}
        moneda={moneda}
        decimales={false}
        className={cn("text-[14px] font-extrabold leading-tight", montoClass)}
      />
    </Card>
  );
}

interface TransaccionesClientProps {
  movimientosDB: MovimientoDB[];
  cuentasDB: CuentaDB[];
  categoriasDB: CategoriaDB[];
  etiquetasMap: Record<string, string>;
  resumenDB?: ResumenMes | null;
  periodosCerrados: RangoPeriodoCerrado[];
  libroMovimientosDB: LibroMovimientoDB[];
}

export function TransaccionesClient({
  movimientosDB,
  cuentasDB,
  categoriasDB,
  etiquetasMap,
  resumenDB,
  periodosCerrados,
  libroMovimientosDB,
}: TransaccionesClientProps) {
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [busqueda, setBusqueda] = useState("");
  const [vistaLibro, setVistaLibro] = useState(false);
  const router = useRouter();
  const { abrir } = useRegistrar();
  const { esAvanzado } = useDensity();

  // Mapeos
  const categoriasMap = useMemo(() => new Map(categoriasDB.map((c) => [c.id, c])), [categoriasDB]);
  const cuentasMap = useMemo(() => new Map(cuentasDB.map((c) => [c.id, c])), [cuentasDB]);
  const movimientosDBMap = useMemo(() => new Map(movimientosDB.map((m) => [m.id, m])), [movimientosDB]);

  function handleEditar(id: string) {
    const raw = movimientosDBMap.get(id);
    if (raw) abrir(raw);
  }

  async function handleAnular(id: string, descripcion: string) {
    if (!confirm(`¿Anular "${descripcion}"? Esto revierte su efecto en el saldo. Esta acción no se puede deshacer.`)) {
      return;
    }
    const result = await anularMovimientoAction(id);
    if (!result.ok) {
      alert(result.error ?? "No se pudo anular el movimiento.");
      return;
    }
    router.refresh();
  }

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
      const cuentaTipo = cuentaObj?.tipo;
      const cuentaMascara = cuentaObj?.alias ?? undefined;
      const moneda = (cuentaObj?.moneda?.codigo_iso as CodigoMoneda) ?? "DOP";
      const cuentaDestino =
        m.tipo === "transferencia_interna" && m.cuenta_destino_id
          ? cuentasMap.get(m.cuenta_destino_id)?.nombre
          : undefined;

      // La etiqueta se deriva únicamente del mapeo editable Cat+Subcat
      // (etiquetas_por_categoria) -- nunca de texto libre/adivinado por nombre.
      const etiqueta = m.categoria_id ? etiquetasMap[m.categoria_id] : undefined;

      return {
        id: m.id,
        tipo: m.tipo as TipoMovimiento,
        fecha: m.fecha,
        descripcion: m.descripcion ?? catNombre,
        categoria: catNombre,
        subcategoria: subcatNombre,
        categoriaIcono: icon,
        categoriaColor: color,
        monto: m.monto,
        moneda,
        cuenta: cuentaNombre,
        cuentaTipo,
        cuentaMascara,
        cuentaDestino,
        notas: m.notas ?? undefined,
        esHormiga: m.es_hormiga,
        esExtraordinario: m.es_extraordinario,
        conciliado: m.conciliado,
        etiqueta,
      };
    });
  }, [movimientosDB, categoriasMap, cuentasMap, etiquetasMap]);

  // Saldo disponible total (Dinero.js, incluye bolsillos -- ya están descontados
  // de la cuenta padre por el trigger, no hay doble conteo)
  const saldoDisponible = useMemo(() => sumarSaldosPorMoneda(cuentasDB), [cuentasDB]);

  // Totales -- ya vienen calculados con Dinero.js desde resumen.ts, se pasan
  // como string directo a <Money>, sin Number() intermedio.
  const totalIngresos = resumenDB?.ingresos ?? "0.00";
  const totalGastos = resumenDB?.gastos ?? "0.00";
  const totalFlujo = resumenDB?.flujo ?? "0.00";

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
        {esAvanzado && (
          <Segmented
            size="sm"
            className="w-full sm:w-56"
            valor={vistaLibro ? "libro" : "historial"}
            onChange={(v) => setVistaLibro(v === "libro")}
            opciones={[
              { valor: "historial", etiqueta: "Historial", icono: <List /> },
              { valor: "libro", etiqueta: "Libro contable", icono: <BookOpen /> },
            ]}
          />
        )}
      </div>

      {/* ── Tarjetas de métricas del período ───────────────────── */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        <TarjetaMetrica
          label="Saldo disponible"
          monto={saldoDisponible.total}
          moneda={saldoDisponible.moneda}
          montoClass="text-primary"
        />
        <TarjetaMetrica
          label="Ingresos del mes"
          monto={totalIngresos}
          montoClass="text-positive"
        />
        <TarjetaMetrica
          label="Gastos del mes"
          monto={totalGastos}
          montoClass="text-negative"
        />
        <TarjetaMetrica
          label="Flujo neto"
          monto={totalFlujo}
          montoClass="text-primary"
        />
      </div>

      {esAvanzado && vistaLibro ? (
        <LibroMovimientos
          filas={libroMovimientosDB}
          cuentasDB={cuentasDB}
          categoriasDB={categoriasDB}
          periodosCerrados={periodosCerrados}
        />
      ) : (
        <>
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
              aria-label="Limpiar búsqueda"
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
                {items.map((m) => {
                  const enPeriodoCerrado = estaEnPeriodoCerrado(m.fecha, periodosCerrados);
                  const editableTipo = puedeEditarseTipo(m.tipo);
                  return (
                    <FilaTransaccion
                      key={m.id}
                      mov={m}
                      onEditar={() => handleEditar(m.id)}
                      onAnular={() => handleAnular(m.id, m.descripcion)}
                      puedeEditar={editableTipo && !enPeriodoCerrado}
                      puedeAnular={!enPeriodoCerrado}
                      motivoEditarBloqueado={
                        enPeriodoCerrado ? MENSAJE_PERIODO_CERRADO : !editableTipo ? MENSAJE_PAGO_DEUDA_NO_EDITABLE : undefined
                      }
                      motivoAnularBloqueado={enPeriodoCerrado ? MENSAJE_PERIODO_CERRADO : undefined}
                    />
                  );
                })}
              </Card>
            </div>
          ))}
        </div>
      )}
        </>
      )}
    </div>
  );
}
