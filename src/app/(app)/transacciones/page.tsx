"use client";

import { useMemo, useState } from "react";
import { CalendarDays, Download } from "lucide-react";
import { Card } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon";
import { Money } from "@/components/ui/money";
import { Segmented } from "@/components/ui/segmented";
import { TransaccionDetail } from "@/components/movimiento/transaccion-detail";
import { useDensity, type Modo } from "@/components/providers/density-provider";
import { cn } from "@/lib/utils";
import { formatFecha } from "@/lib/format";
import { movimientos, totalesMes, type Movimiento } from "@/lib/demo-data";

type Filtro = "todas" | "gastos" | "ingresos" | "transferencias";

const FILTROS: { valor: Filtro; etiqueta: string }[] = [
  { valor: "todas", etiqueta: "Todas" },
  { valor: "gastos", etiqueta: "Gastos" },
  { valor: "ingresos", etiqueta: "Ingresos" },
  { valor: "transferencias", etiqueta: "Transferencias" },
];

/**
 * Transacciones — la única pantalla donde el Modo Simple/Avanzado cambia la
 * presentación (7.3.4): lista amigable por día vs. tabla densa cronológica.
 * Ambas caben en 375px sin desbordes; el detalle completo de cualquier
 * transacción se abre al tocarla.
 */
export default function TransaccionesPage() {
  const { modo, setModo, esAvanzado } = useDensity();
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [detalle, setDetalle] = useState<Movimiento | null>(null);

  const filtradas = useMemo(() => {
    const lista = [...movimientos].sort(
      (a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime(),
    );
    switch (filtro) {
      case "gastos":
        return lista.filter((m) => m.tipo === "gasto" || m.tipo === "pago_deuda");
      case "ingresos":
        return lista.filter((m) => m.tipo === "ingreso");
      case "transferencias":
        return lista.filter((m) => m.tipo === "transferencia_interna");
      default:
        return lista;
    }
  }, [filtro]);

  const grupos = useMemo(() => agruparPorDia(filtradas), [filtradas]);

  return (
    <div className="space-y-4">
      {/* Encabezado + vista */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">Transacciones</h1>
        <Segmented<Modo>
          size="sm"
          className="w-44"
          valor={modo}
          onChange={setModo}
          opciones={[
            { valor: "simple", etiqueta: "Normal" },
            { valor: "avanzado", etiqueta: "Avanzada" },
          ]}
        />
      </div>

      {/* Filtros */}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:px-0">
        {FILTROS.map((f) => (
          <button
            key={f.valor}
            type="button"
            onClick={() => setFiltro(f.valor)}
            className={cn(
              "shrink-0 rounded-full px-4 py-2 text-[13px] font-semibold transition-colors",
              filtro === f.valor
                ? "bg-primary text-primary-foreground shadow-sm"
                : "border border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            {f.etiqueta}
          </button>
        ))}
      </div>

      {/* Total del mes */}
      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-sm font-bold">Total del mes</p>
          <button
            type="button"
            className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-[13px] font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <CalendarDays className="size-4" />
            {totalesMes.periodo}
          </button>
        </div>
        <div className="grid grid-cols-3 divide-x divide-border text-center">
          <div className="px-1">
            <p className="text-xs font-medium text-muted-foreground">Ingresos</p>
            <Money monto={totalesMes.ingresos} decimales={false} className="text-[15px] font-extrabold text-positive min-[420px]:text-base" />
          </div>
          <div className="px-1">
            <p className="text-xs font-medium text-muted-foreground">Gastos</p>
            <Money monto={totalesMes.gastos} decimales={false} className="text-[15px] font-extrabold text-negative min-[420px]:text-base" />
          </div>
          <div className="px-1">
            <p className="text-xs font-medium text-muted-foreground">Ahorro</p>
            <Money monto={totalesMes.ahorro} decimales={false} className="text-[15px] font-extrabold text-primary min-[420px]:text-base" />
          </div>
        </div>
      </Card>

      {/* Lista (Normal) o tabla densa (Avanzada) */}
      {esAvanzado ? (
        <TablaAvanzada items={filtradas} onVer={setDetalle} />
      ) : (
        <div className="space-y-4">
          {grupos.map(([dia, items]) => (
            <section key={dia}>
              <h2 className="mb-2 px-0.5 text-[13px] font-bold text-muted-foreground">{dia}</h2>
              <Card className="divide-y divide-border p-0">
                {items.map((m) => (
                  <FilaSimple key={m.id} mov={m} onVer={() => setDetalle(m)} />
                ))}
              </Card>
            </section>
          ))}
        </div>
      )}

      {detalle && <TransaccionDetail mov={detalle} onOpenChange={() => setDetalle(null)} />}
    </div>
  );
}

/* ── Fila del modo Normal (prototipo: tile de color, descripción, hora, monto) ── */
function FilaSimple({ mov, onVer }: { mov: Movimiento; onVer: () => void }) {
  const { signo, clase } = presentacionMonto(mov);
  const hora = new Date(mov.fecha).toLocaleTimeString("es-DO", { hour: "2-digit", minute: "2-digit" });

  return (
    <button
      type="button"
      onClick={onVer}
      className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50 active:bg-muted"
    >
      <IconTile name={mov.categoriaIcono} color={mov.categoriaColor} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{mov.descripcion}</p>
        <p className="truncate text-xs text-muted-foreground">
          {mov.categoria} · {hora}
        </p>
      </div>
      <Money
        monto={signo * mov.monto}
        moneda={mov.moneda}
        decimales={false}
        signoExplicito={signo !== 0}
        className={cn("shrink-0 text-sm", clase)}
      />
    </button>
  );
}

/* ── Tabla del modo Avanzada — densa pero SIEMPRE cabe en 375px ── */
function TablaAvanzada({
  items,
  onVer,
}: {
  items: Movimiento[];
  onVer: (m: Movimiento) => void;
}) {
  const grupos = agruparPorDia(items, true);

  return (
    <Card className="p-0">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <p className="text-[13px] font-semibold text-muted-foreground">
          {items.length} transacciones
        </p>
        {/* Encabezados de columna (solo ≥ sm; en móvil la fila se explica sola) */}
        <div className="hidden gap-6 text-[11px] font-bold uppercase tracking-wide text-muted-foreground sm:flex">
          <span>Categoría</span>
          <span>Monto</span>
        </div>
      </div>

      <div className="divide-y divide-border">
        {grupos.map(([dia, movs]) => (
          <div key={dia}>
            <p className="bg-muted/60 px-4 py-1.5 text-xs font-bold text-muted-foreground">
              {dia}
            </p>
            <div className="divide-y divide-border/60">
              {movs.map((m) => {
                const { signo, clase } = presentacionMonto(m);
                const hora = new Date(m.fecha).toLocaleTimeString("es-DO", {
                  hour: "2-digit",
                  minute: "2-digit",
                });
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onVer(m)}
                    className="grid w-full grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-2 px-4 py-2.5 text-left transition-colors hover:bg-muted/50 sm:grid-cols-[56px_minmax(0,1fr)_120px_auto]"
                  >
                    <span className="tabular text-xs text-muted-foreground">{hora}</span>
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-semibold">
                        {m.descripcion}
                      </span>
                      <span className="block truncate text-[11px] text-muted-foreground sm:hidden">
                        {m.categoria}
                      </span>
                    </span>
                    <span className="hidden truncate text-xs text-muted-foreground sm:block">
                      {m.categoria}
                    </span>
                    <Money
                      monto={signo * m.monto}
                      moneda={m.moneda}
                      decimales={false}
                      signoExplicito={signo !== 0}
                      className={cn("text-[13px]", clase)}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between border-t border-border px-4 py-3">
        <p className="text-xs text-muted-foreground">
          Mostrando {items.length} de {items.length}
        </p>
        <button
          type="button"
          className="flex items-center gap-1.5 text-[13px] font-semibold text-primary hover:text-primary-hover"
        >
          Exportar <Download className="size-4" />
        </button>
      </div>
    </Card>
  );
}

/* ── Utilidades ── */
function presentacionMonto(m: Movimiento): { signo: 1 | -1 | 0; clase: string } {
  if (m.tipo === "ingreso") return { signo: 1, clase: "text-positive" };
  if (m.tipo === "transferencia_interna" || m.tipo === "ajuste")
    return { signo: 0, clase: "text-muted-foreground" };
  return { signo: -1, clase: "text-negative" };
}

function agruparPorDia(items: Movimiento[], fechaLarga = false): [string, Movimiento[]][] {
  const mapa = new Map<string, Movimiento[]>();
  const hoy = new Date("2026-07-12");
  for (const m of items) {
    const d = new Date(m.fecha);
    const diff = Math.round(
      (new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()).getTime() -
        new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) /
        86_400_000,
    );
    const clave = fechaLarga
      ? formatFecha(d, true)
      : diff === 0
        ? `Hoy, ${formatFecha(d)}`
        : diff === 1
          ? `Ayer, ${formatFecha(d)}`
          : formatFecha(d, true);
    if (!mapa.has(clave)) mapa.set(clave, []);
    mapa.get(clave)!.push(m);
  }
  return [...mapa.entries()];
}
