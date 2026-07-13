"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, Circle } from "lucide-react";
import { useDensity } from "@/components/providers/density-provider";
import { MovimientoItem } from "./movimiento-item";
import { Card, CardContent } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { Money } from "@/components/ui/money";
import { cn } from "@/lib/utils";
import { formatFecha, formatFechaRelativa } from "@/lib/format";
import { movimientos, type Movimiento } from "@/lib/demo-data";

/** Débito/crédito consolidado de un movimiento (5.8.5). Transferencia = neutra. */
function patas(m: Movimiento): { debito: number; credito: number } {
  if (m.tipo === "ingreso") return { debito: 0, credito: m.monto };
  if (m.tipo === "gasto" || m.tipo === "pago_deuda") return { debito: m.monto, credito: 0 };
  return { debito: 0, credito: 0 }; // transferencia_interna / ajuste
}

const SALDO_INICIAL = 78000;

export function LibroMovimientos() {
  const { esAvanzado } = useDensity();
  const [filtro, setFiltro] = useState<"todos" | "pendientes">("todos");

  // Saldo corriente: cronológico ascendente, luego se muestra descendente.
  const conSaldo = useMemo(() => {
    const asc = [...movimientos].sort(
      (a, b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime(),
    );
    let saldo = SALDO_INICIAL;
    const mapa = new Map<string, number>();
    for (const m of asc) {
      const { debito, credito } = patas(m);
      saldo += credito - debito;
      mapa.set(m.id, saldo);
    }
    return [...movimientos]
      .sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime())
      .map((m) => ({ mov: m, saldo: mapa.get(m.id)!, ...patas(m) }));
  }, []);

  const filtrados = conSaldo.filter((r) =>
    filtro === "pendientes" ? !r.mov.conciliado : true,
  );

  // ── Modo Simple: historial agrupado por día ──
  if (!esAvanzado) {
    const grupos = agruparPorDia(movimientos);
    return (
      <Card>
        <CardContent className="p-4 sm:p-6">
          {grupos.map(([dia, items]) => (
            <div key={dia} className="mb-2 last:mb-0">
              <p className="sticky top-16 z-[1] bg-card/90 py-2 text-xs font-bold uppercase tracking-wide text-muted-foreground backdrop-blur lg:top-0">
                {dia}
              </p>
              <ul className="divide-y divide-border">
                {items.map((m) => (
                  <li key={m.id}>
                    <MovimientoItem mov={m} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </CardContent>
      </Card>
    );
  }

  // ── Modo Avanzado: libro estilo estado de cuenta ──
  return (
    <Card>
      <div className="flex flex-col gap-3 border-b border-border px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <h2 className="text-base font-bold">Balance consolidado</h2>
          <p className="text-xs text-muted-foreground">
            Débitos y créditos de todas tus cuentas · saldo corriente
          </p>
        </div>
        <div className="w-full sm:w-64">
          <Segmented
            size="sm"
            valor={filtro}
            onChange={setFiltro}
            opciones={[
              { valor: "todos", etiqueta: "Todos" },
              { valor: "pendientes", etiqueta: "Por conciliar" },
            ]}
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <th className="px-4 py-3 sm:px-6">Fecha</th>
              <th className="px-2 py-3">Descripción</th>
              <th className="px-2 py-3 text-right">Débito</th>
              <th className="px-2 py-3 text-right">Crédito</th>
              <th className="px-2 py-3 text-right">Saldo</th>
              <th className="px-4 py-3 text-center sm:px-6">Concil.</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtrados.map(({ mov, saldo, debito, credito }) => (
              <tr key={mov.id} className="transition-colors hover:bg-muted/40">
                <td className="whitespace-nowrap px-4 py-3 text-muted-foreground sm:px-6">
                  {formatFecha(mov.fecha)}
                </td>
                <td className="px-2 py-3">
                  <p className="font-semibold">{mov.descripcion}</p>
                  <p className="text-xs text-muted-foreground">
                    {mov.categoria ?? "—"} · {mov.cuenta}
                  </p>
                </td>
                <td className="tabular px-2 py-3 text-right text-negative">
                  {debito > 0 ? <Money monto={debito} decimales={false} className="text-negative" /> : "—"}
                </td>
                <td className="tabular px-2 py-3 text-right text-positive">
                  {credito > 0 ? <Money monto={credito} decimales={false} className="text-positive" /> : "—"}
                </td>
                <td className="tabular px-2 py-3 text-right font-bold">
                  <Money monto={saldo} decimales={false} />
                </td>
                <td className="px-4 py-3 text-center sm:px-6">
                  {mov.conciliado ? (
                    <CheckCircle2 className="mx-auto size-4 text-positive" />
                  ) : (
                    <Circle className="mx-auto size-4 text-muted-foreground/40" />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {filtrados.length === 0 && (
        <p className="px-6 py-10 text-center text-sm text-muted-foreground">
          No hay movimientos pendientes de conciliar. Todo cuadra 🎉
        </p>
      )}
    </Card>
  );
}

function agruparPorDia(items: Movimiento[]): [string, Movimiento[]][] {
  const orden = [...items].sort(
    (a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime(),
  );
  const mapa = new Map<string, Movimiento[]>();
  for (const m of orden) {
    const clave = formatFechaRelativa(m.fecha);
    if (!mapa.has(clave)) mapa.set(clave, []);
    mapa.get(clave)!.push(m);
  }
  return [...mapa.entries()];
}
