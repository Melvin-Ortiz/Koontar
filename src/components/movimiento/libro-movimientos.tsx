"use client";

import { Fragment, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, CheckCircle2, Circle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { Select } from "@/components/ui/select";
import { formatFecha } from "@/lib/format";
import type { CodigoMoneda } from "@/lib/format";
import { numericStringToDinero, sumarMontos, dineroToNumericString } from "@/lib/money";
import { toggleConciliadoAction, type LibroMovimientoDB } from "@/lib/queries/movimientos";
import type { CuentaDB } from "@/lib/queries/cuentas";
import type { CategoriaDB } from "@/lib/queries/categorias";
import { estaEnPeriodoCerrado, type RangoPeriodoCerrado } from "@/lib/cierre";
import { ConciliarCuentaDialog } from "./conciliar-cuenta-dialog";

const TIPOS_LIBRO: { valor: string; etiqueta: string }[] = [
  { valor: "todos", etiqueta: "Todos los tipos" },
  { valor: "ingreso", etiqueta: "Ingreso" },
  { valor: "gasto", etiqueta: "Gasto" },
  { valor: "transferencia_interna", etiqueta: "Transferencia" },
  { valor: "pago_deuda", etiqueta: "Pago de deuda" },
  { valor: "ajuste", etiqueta: "Ajuste" },
];

interface LibroMovimientosProps {
  filas: LibroMovimientoDB[];
  cuentasDB: CuentaDB[];
  categoriasDB: CategoriaDB[];
  periodosCerrados: RangoPeriodoCerrado[];
}

/**
 * Libro de movimientos (Modo Avanzado, doc 5.8.5): estado de cuenta bancario
 * -- fecha, descripción, categoría, Débito/Crédito y saldo resultante por
 * línea, con filtros y conciliación por movimiento. Reutiliza el mismo dato
 * (`v_libro_movimientos`) que ya alimenta el Modo Simple; ningún cálculo
 * nuevo, solo otra proyección de columnas.
 */
export function LibroMovimientos({ filas, cuentasDB, categoriasDB, periodosCerrados }: LibroMovimientosProps) {
  const router = useRouter();
  const [cuentaId, setCuentaId] = useState("todas");
  const [tipo, setTipo] = useState("todos");
  const [moneda, setMoneda] = useState("todas");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [soloPendientes, setSoloPendientes] = useState(false);
  const [conciliando, setConciliando] = useState<string | null>(null);

  const cuentasMap = useMemo(() => new Map(cuentasDB.map((c) => [c.id, c])), [cuentasDB]);
  const categoriasMap = useMemo(() => new Map(categoriasDB.map((c) => [c.id, c])), [categoriasDB]);

  const monedasDisponibles = useMemo(() => {
    const set = new Set<string>();
    for (const c of cuentasDB) set.add(c.moneda?.codigo_iso ?? "DOP");
    return [...set];
  }, [cuentasDB]);

  const filtradas = useMemo(() => {
    return filas.filter((f) => {
      if (cuentaId !== "todas" && f.cuenta_id !== cuentaId) return false;
      if (tipo !== "todos" && f.tipo !== tipo) return false;
      if (moneda !== "todas") {
        const monedaFila = cuentasMap.get(f.cuenta_id)?.moneda?.codigo_iso ?? "DOP";
        if (monedaFila !== moneda) return false;
      }
      if (soloPendientes && f.conciliado) return false;
      const fechaSolo = f.fecha.slice(0, 10);
      if (desde && fechaSolo < desde) return false;
      if (hasta && fechaSolo > hasta) return false;
      return true;
    });
  }, [filas, cuentaId, tipo, moneda, soloPendientes, desde, hasta, cuentasMap]);

  // Totales de débitos/créditos del periodo filtrado, agrupados por moneda --
  // nunca se suman montos de monedas distintas (Dinero.js lo impediría igual).
  const totalesPorMoneda = useMemo(() => {
    const grupos = new Map<string, { debitos: string[]; creditos: string[] }>();
    for (const f of filtradas) {
      const cod = cuentasMap.get(f.cuenta_id)?.moneda?.codigo_iso ?? "DOP";
      const g = grupos.get(cod) ?? { debitos: [], creditos: [] };
      if (f.debito) g.debitos.push(f.debito);
      if (f.credito) g.creditos.push(f.credito);
      grupos.set(cod, g);
    }
    return [...grupos.entries()].map(([cod, g]) => {
      const codigo = cod as CodigoMoneda;
      const totalDebito = g.debitos.length
        ? dineroToNumericString(sumarMontos(g.debitos.map((m) => numericStringToDinero(m, codigo))))
        : "0.00";
      const totalCredito = g.creditos.length
        ? dineroToNumericString(sumarMontos(g.creditos.map((m) => numericStringToDinero(m, codigo))))
        : "0.00";
      return { moneda: codigo, totalDebito, totalCredito };
    });
  }, [filtradas, cuentasMap]);

  function nombreCategoria(id: string | null) {
    if (!id) return "Sin categoría";
    const cat = categoriasMap.get(id);
    if (!cat) return "Sin categoría";
    if (cat.categoria_padre_id) {
      const padre = categoriasMap.get(cat.categoria_padre_id);
      return padre ? `${padre.nombre} · ${cat.nombre}` : cat.nombre;
    }
    return cat.nombre;
  }

  async function handleToggleConciliado(fila: LibroMovimientoDB) {
    setConciliando(fila.movimiento_id);
    const res = await toggleConciliadoAction(fila.movimiento_id, !fila.conciliado);
    setConciliando(null);
    if (!res.ok) {
      alert(res.error);
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <Card className="space-y-2.5 p-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Select value={cuentaId} onChange={(e) => setCuentaId(e.target.value)}>
            <option value="todas">Todas las cuentas</option>
            {cuentasDB.map((c) => (
              <option key={c.id} value={c.id}>{c.nombre}</option>
            ))}
          </Select>
          <Select value={tipo} onChange={(e) => setTipo(e.target.value)}>
            {TIPOS_LIBRO.map((t) => (
              <option key={t.valor} value={t.valor}>{t.etiqueta}</option>
            ))}
          </Select>
          {monedasDisponibles.length > 1 ? (
            <Select value={moneda} onChange={(e) => setMoneda(e.target.value)}>
              <option value="todas">Todas las monedas</option>
              {monedasDisponibles.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </Select>
          ) : (
            <div />
          )}
          <div className="flex gap-1.5">
            <input
              type="date"
              value={desde}
              onChange={(e) => setDesde(e.target.value)}
              aria-label="Desde"
              className="h-11 w-full rounded-xl border border-input bg-card px-2 text-xs font-medium"
            />
            <input
              type="date"
              value={hasta}
              onChange={(e) => setHasta(e.target.value)}
              aria-label="Hasta"
              className="h-11 w-full rounded-xl border border-input bg-card px-2 text-xs font-medium"
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <input
              type="checkbox"
              checked={soloPendientes}
              onChange={(e) => setSoloPendientes(e.target.checked)}
              className="size-4 rounded border-input"
            />
            Solo pendientes de conciliar
          </label>
          <div className="flex items-center gap-2">
            <ConciliarCuentaDialog
              cuentasDB={cuentasDB}
              cuentaSeleccionadaId={cuentaId !== "todas" ? cuentaId : undefined}
            />
            <button
              type="button"
              disabled
              title="La exportación a PDF/CSV llega próximamente"
              className="flex h-9 items-center gap-1.5 rounded-full border border-border bg-muted/40 px-3 text-xs font-bold text-muted-foreground opacity-70"
            >
              <Download className="size-3.5" />
              Exportar (próximamente)
            </button>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {totalesPorMoneda.map((t) => (
          <Fragment key={t.moneda}>
            <Card className="p-3">
              <p className="text-[10px] font-semibold text-muted-foreground">Débitos ({t.moneda})</p>
              <Money monto={t.totalDebito} moneda={t.moneda} decimales={false} className="text-sm font-extrabold text-negative" />
            </Card>
            <Card className="p-3">
              <p className="text-[10px] font-semibold text-muted-foreground">Créditos ({t.moneda})</p>
              <Money monto={t.totalCredito} moneda={t.moneda} decimales={false} className="text-sm font-extrabold text-positive" />
            </Card>
          </Fragment>
        ))}
      </div>

      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[760px] text-xs">
          <thead>
            <tr className="border-b border-border text-[10px] font-bold tracking-wide text-muted-foreground uppercase">
              <th className="px-3 py-2 text-left">Fecha</th>
              <th className="px-3 py-2 text-left">Descripción</th>
              <th className="px-3 py-2 text-left">Categoría</th>
              <th className="px-3 py-2 text-left">Cuenta</th>
              <th className="px-3 py-2 text-right">Débito</th>
              <th className="px-3 py-2 text-right">Crédito</th>
              <th className="px-3 py-2 text-right">Saldo</th>
              <th className="px-3 py-2 text-center">Conciliado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtradas.map((f) => {
              const cuenta = cuentasMap.get(f.cuenta_id);
              const codigo = (cuenta?.moneda?.codigo_iso as CodigoMoneda) ?? "DOP";
              const bloqueado = estaEnPeriodoCerrado(f.fecha, periodosCerrados);
              return (
                <tr key={`${f.movimiento_id}-${f.cuenta_id}`} className="hover:bg-muted/30">
                  <td className="px-3 py-2 whitespace-nowrap">{formatFecha(f.fecha, true)}</td>
                  <td className="max-w-[220px] truncate px-3 py-2">{f.descripcion ?? "—"}</td>
                  <td className="px-3 py-2">{nombreCategoria(f.categoria_id)}</td>
                  <td className="px-3 py-2">{cuenta?.nombre ?? "—"}</td>
                  <td className="px-3 py-2 text-right">
                    {f.debito ? <Money monto={f.debito} moneda={codigo} decimales={false} className="text-negative" /> : "—"}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {f.credito ? <Money monto={f.credito} moneda={codigo} decimales={false} className="text-positive" /> : "—"}
                  </td>
                  <td className="px-3 py-2 text-right font-bold">
                    <Money monto={f.saldo_resultante} moneda={codigo} decimales={false} />
                  </td>
                  <td className="px-3 py-2 text-center">
                    <button
                      type="button"
                      disabled={bloqueado || conciliando === f.movimiento_id}
                      onClick={() => handleToggleConciliado(f)}
                      title={
                        bloqueado
                          ? "Periodo cerrado -- reabre el periodo para cambiar la conciliación"
                          : f.conciliado
                            ? "Marcar como pendiente"
                            : "Marcar como conciliado"
                      }
                      className="inline-flex disabled:opacity-40"
                    >
                      {f.conciliado ? (
                        <CheckCircle2 className="size-4 text-positive" />
                      ) : (
                        <Circle className="size-4 text-muted-foreground" />
                      )}
                    </button>
                  </td>
                </tr>
              );
            })}
            {filtradas.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-10 text-center text-muted-foreground">
                  No hay movimientos para estos filtros.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
