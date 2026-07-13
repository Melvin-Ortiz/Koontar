"use client";

import { useState } from "react";
import {
  Check,
  ChevronDown,
  FileText,
  Paperclip,
  Save,
  Scale,
  Tag,
  UploadCloud,
} from "lucide-react";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input, Field } from "@/components/ui/input";
import { Select, Textarea } from "@/components/ui/select";
import { cn } from "@/lib/utils";

/**
 * "Agregar movimiento" — formulario completo calibrado contra el prototipo:
 * Información principal (tipo, monto+moneda, cuenta, categoría+subcategoría,
 * fecha, efecto contable), etiquetas/notas/adjunto, y Opciones avanzadas
 * plegables (recurrencia, hasta, conciliado). Los 5 tipos de movimiento del
 * esquema (5.1.2) son de primera clase desde el primer campo.
 */

const TIPOS = [
  { valor: "gasto", etiqueta: "Gasto", punto: "bg-negative" },
  { valor: "ingreso", etiqueta: "Ingreso", punto: "bg-positive" },
  { valor: "transferencia_interna", etiqueta: "Transferencia interna", punto: "bg-primary" },
  { valor: "pago_deuda", etiqueta: "Pago de deuda", punto: "bg-[var(--chart-3)]" },
  { valor: "ajuste", etiqueta: "Ajuste de conciliación", punto: "bg-[var(--chart-8)]" },
] as const;

const CUENTAS = [
  "Efectivo",
  "Popular Nómina",
  "Ahorros — Banreservas",
  "Wise (USD)",
  "Visa Clásica Popular",
  "Mastercard Oro",
];

const CATEGORIAS = [
  "Comida y bebidas",
  "Vivienda",
  "Transporte",
  "Servicios",
  "Salud",
  "Educación",
  "Entretenimiento",
  "Estilo de vida",
  "Compras",
  "Otros",
];

export function RegistrarSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const [tipo, setTipo] = useState<string>("gasto");
  const [monto, setMonto] = useState("");
  const [avanzadasAbiertas, setAvanzadasAbiertas] = useState(false);
  const [conciliado, setConciliado] = useState(false);

  const tipoActual = TIPOS.find((t) => t.valor === tipo) ?? TIPOS[0];

  function guardar() {
    // Fase 4: sin persistencia; Fase 5 lo conecta a Supabase + Dinero.js.
    onOpenChange(false);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        title="Agregar movimiento"
        description="Registra tus ingresos, gastos o transferencias"
        size="lg"
      >
        <div className="space-y-4">
          {/* ── Información principal ── */}
          <section className="rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-5">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-primary">
              <FileText className="size-4" />
              Información principal
            </h3>

            <div className="space-y-3.5">
              <Field label="Tipo de movimiento">
                <Select
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value)}
                  leading={<span className={cn("size-2.5 rounded-full", tipoActual.punto)} />}
                >
                  {TIPOS.map((t) => (
                    <option key={t.valor} value={t.valor}>
                      {t.etiqueta}
                    </option>
                  ))}
                </Select>
                <span className="text-xs text-muted-foreground">
                  Define cómo afecta este movimiento a tu patrimonio
                </span>
              </Field>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Monto">
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-muted-foreground">
                      RD$
                    </span>
                    <Input
                      inputMode="decimal"
                      placeholder="0.00"
                      value={monto}
                      onChange={(e) => setMonto(e.target.value.replace(/[^0-9.]/g, ""))}
                      className="tabular pl-12 font-semibold"
                    />
                  </div>
                </Field>
                <Field label="Moneda">
                  <Select defaultValue="DOP" leading={<span className="text-sm">🇩🇴</span>}>
                    <option value="DOP">RD$ (Dominicano)</option>
                    <option value="USD">US$ (Dólar)</option>
                    <option value="EUR">€ (Euro)</option>
                  </Select>
                </Field>
              </div>

              <Field label="Cuenta o tarjeta">
                <Select defaultValue="Efectivo">
                  {CUENTAS.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </Select>
              </Field>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Categoría">
                  <Select defaultValue="Comida y bebidas">
                    {CATEGORIAS.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Subcategoría">
                  <Select defaultValue="">
                    <option value="">(ninguna)</option>
                    <option>Supermercado</option>
                    <option>Restaurantes</option>
                    <option>Delivery</option>
                  </Select>
                </Field>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Fecha">
                  <Input type="date" defaultValue="2026-07-13" />
                </Field>
                <Field label="Efecto contable" hint="Define qué columna afecta en el libro">
                  <Select defaultValue="normal" leading={<Scale className="text-muted-foreground" />}>
                    <option value="normal">Normal (Débito/Crédito)</option>
                    <option value="ajuste_pos">Ajuste positivo</option>
                    <option value="ajuste_neg">Ajuste negativo</option>
                  </Select>
                </Field>
              </div>
            </div>
          </section>

          {/* ── Detalles ── */}
          <section className="space-y-3.5 rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-5">
            <Field label="Etiquetas (Tags)" hint="Separa con comas para filtrar después">
              <div className="relative">
                <Tag className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input placeholder="Ej: oficina, recurrente, urgente" className="pl-9" />
              </div>
            </Field>

            <Field label="Notas y detalles">
              <Textarea placeholder="Ej: Pago mensual de servicios básicos..." />
            </Field>

            <div className="space-y-1.5">
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                <Paperclip className="size-4 text-muted-foreground" />
                Archivo adjunto (recibo/póliza)
              </p>
              <button
                type="button"
                className="flex w-full flex-col items-center gap-1 rounded-xl border border-dashed border-input bg-muted/30 px-4 py-5 text-center transition-colors hover:border-primary/50 hover:bg-primary-subtle/40"
              >
                <UploadCloud className="size-6 text-primary" />
                <span className="text-[13px] font-semibold text-primary">
                  Arrastra tu archivo o haz clic para buscar
                </span>
                <span className="text-xs text-muted-foreground">PDF, JPG, PNG (máx. 5MB)</span>
              </button>
            </div>
          </section>

          {/* ── Opciones avanzadas ── */}
          <section className="rounded-2xl border border-border bg-card shadow-xs">
            <button
              type="button"
              onClick={() => setAvanzadasAbiertas((a) => !a)}
              className="flex w-full items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
            >
              Opciones avanzadas
              <ChevronDown
                className={cn("size-4 transition-transform", avanzadasAbiertas && "rotate-180")}
              />
            </button>

            {avanzadasAbiertas && (
              <div className="space-y-3.5 border-t border-border p-4 sm:p-5">
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Recurrencia">
                    <Select defaultValue="una">
                      <option value="una">Una sola vez</option>
                      <option value="semanal">Semanal</option>
                      <option value="quincenal">Quincenal</option>
                      <option value="mensual">Mensual</option>
                    </Select>
                  </Field>
                  <Field label="Hasta" hint="Si es recurrente, ¿hasta cuándo?">
                    <Input type="date" />
                  </Field>
                </div>

                <button
                  type="button"
                  onClick={() => setConciliado((c) => !c)}
                  className="flex w-full items-center gap-2.5 rounded-xl px-1 py-1 text-left"
                >
                  <span
                    className={cn(
                      "flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                      conciliado
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-input bg-card",
                    )}
                  >
                    {conciliado && <Check className="size-3.5" strokeWidth={3} />}
                  </span>
                  <span className="text-sm font-semibold">Conciliado con banco</span>
                  <span className="rounded-md bg-primary-subtle px-1.5 py-0.5 text-[11px] font-bold text-primary">
                    Opcional
                  </span>
                </button>
              </div>
            )}
          </section>

          {/* ── Acciones ── */}
          <div className="grid grid-cols-2 gap-3 pb-1">
            <Button variant="outline" size="lg" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button size="lg" disabled={!monto || Number(monto) <= 0} onClick={guardar}>
              <Save className="size-4" />
              Guardar
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
