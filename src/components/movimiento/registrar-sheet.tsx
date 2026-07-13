"use client";

import { useState } from "react";
import {
  ArrowDownLeft,
  ArrowRightLeft,
  ArrowUpRight,
  Landmark,
  Check,
} from "lucide-react";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Segmented } from "@/components/ui/segmented";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DynamicIcon } from "@/components/ui/icon";
import { Keypad } from "./keypad";
import { cn } from "@/lib/utils";
import { formatMoney } from "@/lib/format";
import { cuentas, tarjetas } from "@/lib/demo-data";

type TipoMov = "gasto" | "ingreso" | "transferencia_interna" | "pago_deuda";

const CATEGORIAS_GASTO = [
  { nombre: "Supermercado", icono: "ShoppingCart" },
  { nombre: "Transporte", icono: "Fuel" },
  { nombre: "Restaurantes", icono: "UtensilsCrossed" },
  { nombre: "Servicios", icono: "Zap" },
  { nombre: "Salud", icono: "HeartPulse" },
  { nombre: "Vivienda", icono: "Home" },
  { nombre: "Educación", icono: "GraduationCap" },
  { nombre: "Entretenimiento", icono: "Clapperboard" },
];

const CATEGORIAS_INGRESO = [
  { nombre: "Salario", icono: "Wallet" },
  { nombre: "Negocio", icono: "Landmark" },
  { nombre: "Rendimientos", icono: "TrendingUp" },
  { nombre: "Regalía", icono: "Gift" },
];

export function RegistrarSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const [tipo, setTipo] = useState<TipoMov>("gasto");
  const [monto, setMonto] = useState("0");
  const [categoria, setCategoria] = useState<string | null>(null);
  const [cuentaId, setCuentaId] = useState<string>(cuentas[0].id);
  const [destinoId, setDestinoId] = useState<string>(cuentas[1].id);
  const [hormiga, setHormiga] = useState(false);
  const [descripcion, setDescripcion] = useState("");

  const medios = [
    ...cuentas.filter((c) => !c.esBolsillo).map((c) => ({ id: c.id, nombre: c.nombre, sub: c.banco ?? "Efectivo" })),
    ...tarjetas.map((t) => ({ id: t.id, nombre: t.alias, sub: t.emisor })),
  ];

  const montoNum = Number(monto);
  const colorMonto =
    tipo === "ingreso" ? "text-positive" : tipo === "gasto" ? "text-negative" : "text-foreground";

  function pulsar(d: string) {
    setMonto((m) => {
      if (d === ".") return m.includes(".") ? m : `${m}.`;
      if (m === "0") return d;
      // limitar a 2 decimales
      if (m.includes(".") && m.split(".")[1]?.length >= 2) return m;
      return m + d;
    });
  }
  function borrar() {
    setMonto((m) => (m.length <= 1 ? "0" : m.slice(0, -1)));
  }
  function reiniciar() {
    setMonto("0");
    setCategoria(null);
    setHormiga(false);
    setDescripcion("");
    setTipo("gasto");
  }
  function guardar() {
    // Fase 4: sin persistencia. Fase 5 lo conecta a Supabase.
    onOpenChange(false);
    setTimeout(reiniciar, 250);
  }

  const catList = tipo === "ingreso" ? CATEGORIAS_INGRESO : CATEGORIAS_GASTO;
  const mostrarCategoria = tipo === "gasto" || tipo === "ingreso";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent title="Registrar movimiento" size="lg">
        <div className="space-y-5">
          {/* Tipo */}
          <Segmented<TipoMov>
            valor={tipo}
            onChange={setTipo}
            opciones={[
              { valor: "gasto", etiqueta: "Gasto", icono: <ArrowUpRight /> },
              { valor: "ingreso", etiqueta: "Ingreso", icono: <ArrowDownLeft /> },
              { valor: "transferencia_interna", etiqueta: "Transferir", icono: <ArrowRightLeft /> },
              { valor: "pago_deuda", etiqueta: "Pago", icono: <Landmark /> },
            ]}
          />

          {/* Monto grande */}
          <div className="rounded-2xl bg-muted/40 py-6 text-center">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Monto
            </p>
            <p className={cn("tabular mt-1 text-[2.75rem] font-extrabold leading-none", colorMonto)}>
              {formatMoney(montoNum, "DOP")}
            </p>
          </div>

          {/* Categoría (gasto/ingreso) */}
          {mostrarCategoria && (
            <div className="space-y-2">
              <p className="text-sm font-semibold">Categoría</p>
              <div className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1">
                {catList.map((c) => {
                  const sel = categoria === c.nombre;
                  return (
                    <button
                      key={c.nombre}
                      type="button"
                      onClick={() => setCategoria(c.nombre)}
                      className={cn(
                        "flex shrink-0 snap-start flex-col items-center gap-1.5 rounded-2xl border px-3 py-2.5 transition-all",
                        sel
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-card text-muted-foreground hover:border-foreground/15 hover:text-foreground",
                      )}
                    >
                      <DynamicIcon name={c.icono} className="size-5" />
                      <span className="text-[11px] font-semibold">{c.nombre}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Medio de pago / cuenta */}
          <div className="space-y-2">
            <p className="text-sm font-semibold">
              {tipo === "ingreso" ? "Entra a" : tipo === "transferencia_interna" ? "Desde" : "Pagar con"}
            </p>
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              {medios.map((m) => {
                const sel = cuentaId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setCuentaId(m.id)}
                    className={cn(
                      "flex shrink-0 flex-col items-start rounded-xl border px-3.5 py-2 text-left transition-all",
                      sel
                        ? "border-primary bg-primary/10"
                        : "border-border bg-card hover:border-foreground/15",
                    )}
                  >
                    <span className="text-sm font-semibold">{m.nombre}</span>
                    <span className="text-[11px] text-muted-foreground">{m.sub}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Destino (transferencia) */}
          {tipo === "transferencia_interna" && (
            <div className="space-y-2">
              <p className="text-sm font-semibold">Hacia</p>
              <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                {cuentas
                  .filter((c) => c.id !== cuentaId)
                  .map((c) => {
                    const sel = destinoId === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setDestinoId(c.id)}
                        className={cn(
                          "flex shrink-0 flex-col items-start rounded-xl border px-3.5 py-2 text-left transition-all",
                          sel ? "border-primary bg-primary/10" : "border-border bg-card hover:border-foreground/15",
                        )}
                      >
                        <span className="text-sm font-semibold">{c.nombre}</span>
                        <span className="text-[11px] text-muted-foreground">{c.banco ?? "Efectivo"}</span>
                      </button>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Marcas (gasto) */}
          {tipo === "gasto" && (
            <button
              type="button"
              onClick={() => setHormiga((h) => !h)}
              className={cn(
                "flex w-full items-center justify-between rounded-xl border px-4 py-3 text-sm transition-colors",
                hormiga ? "border-accent bg-accent-subtle" : "border-border bg-card",
              )}
            >
              <span className="flex items-center gap-2 font-semibold">
                <span className="text-base">🐜</span> Gasto hormiga
              </span>
              <span
                className={cn(
                  "flex size-5 items-center justify-center rounded-full border transition-colors",
                  hormiga ? "border-accent bg-accent text-accent-foreground" : "border-border",
                )}
              >
                {hormiga && <Check className="size-3.5" strokeWidth={3} />}
              </span>
            </button>
          )}

          {/* Descripción */}
          <Input
            placeholder="Descripción (opcional)"
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
          />

          {/* Teclado */}
          <Keypad onKey={pulsar} onDelete={borrar} />

          {/* Guardar */}
          <Button
            size="lg"
            className="w-full"
            disabled={montoNum <= 0}
            onClick={guardar}
          >
            Guardar movimiento
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
