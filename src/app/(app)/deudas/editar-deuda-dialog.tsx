"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Loader2, Landmark, Lock } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { editarDeudaAction } from "./actions";
import type { DeudaDB } from "@/lib/queries/deudas";

const TIPOS_CON_AMORTIZACION = new Set(["prestamo_personal", "prestamo_vehicular", "hipoteca"]);

const SISTEMAS = [
  { valor: "frances", etiqueta: "Francés (cuota fija)" },
  { valor: "aleman", etiqueta: "Alemán (capital constante)" },
  { valor: "americano", etiqueta: "Americano (solo interés + capital al final)" },
] as const;

/**
 * Edición de deuda ya creada. Nombre, acreedor y día de pago siempre
 * editables. Tasa/plazo/sistema de amortización solo si la deuda no tiene
 * ningún pago registrado todavía (`tienePagos`) -- cambiarlos invalidaría el
 * historial de cuotas de una deuda con pagos reales.
 */
export function EditarDeudaDialog({ deuda, tienePagos }: { deuda: DeudaDB; tienePagos: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [nombre, setNombre] = useState(deuda.nombre);
  const [entidadAcreedora, setEntidadAcreedora] = useState(deuda.entidad_acreedora ?? "");
  const [diaPago, setDiaPago] = useState(deuda.dia_pago ? String(deuda.dia_pago) : "");
  const [tasaValor, setTasaValor] = useState(deuda.tasa_valor ?? "");
  const [tasaTipo, setTasaTipo] = useState<string>(deuda.tasa_tipo ?? "nominal");
  const [tasaCapitalizacion, setTasaCapitalizacion] = useState<string>(deuda.tasa_capitalizacion ?? "mensual");
  const [sistemaAmortizacion, setSistemaAmortizacion] = useState<string>(deuda.sistema_amortizacion ?? "frances");
  const [plazoMeses, setPlazoMeses] = useState(deuda.plazo_meses ? String(deuda.plazo_meses) : "");
  const [fechaInicio, setFechaInicio] = useState(() => new Date().toISOString().split("T")[0]);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const admiteAmortizacion = TIPOS_CON_AMORTIZACION.has(deuda.tipo) && !tienePagos;

  function guardar() {
    if (!nombre.trim()) {
      setError("Ingresa un nombre para la deuda.");
      return;
    }
    if (admiteAmortizacion && tasaValor && !plazoMeses) {
      setError("Si defines una tasa, indica también el plazo en meses.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await editarDeudaAction({
        id: deuda.id,
        nombre: nombre.trim(),
        entidadAcreedora: entidadAcreedora.trim() || undefined,
        diaPago: diaPago || undefined,
        tasaValor: admiteAmortizacion && tasaValor ? tasaValor : undefined,
        tasaTipo: admiteAmortizacion && tasaValor ? tasaTipo : undefined,
        tasaCapitalizacion: admiteAmortizacion && tasaValor ? tasaCapitalizacion : undefined,
        sistemaAmortizacion: admiteAmortizacion && tasaValor && plazoMeses ? sistemaAmortizacion : undefined,
        plazoMeses: admiteAmortizacion && tasaValor && plazoMeses ? plazoMeses : undefined,
        fechaInicio,
      });
      if (result.ok) {
        setOpen(false);
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        aria-label={`Editar ${deuda.nombre}`}
        className="flex size-7 shrink-0 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <Pencil className="size-3.5" />
      </SheetTrigger>
      <SheetContent title="Editar deuda" description="Actualiza los datos de esta deuda">
        <div className="space-y-4 pb-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">Nombre</span>
            <Input value={nombre} onChange={(e) => setNombre(e.target.value)} className="h-11" />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">Acreedor (opcional)</span>
            <Input value={entidadAcreedora} onChange={(e) => setEntidadAcreedora(e.target.value)} className="h-11" />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">Día de pago</span>
            <Input
              inputMode="numeric"
              placeholder="1-31"
              value={diaPago}
              onChange={(e) => setDiaPago(e.target.value.replace(/[^0-9]/g, "").slice(0, 2))}
              className="h-11"
            />
          </label>

          {tienePagos ? (
            <p className="flex items-start gap-2 rounded-xl bg-muted/60 px-3.5 py-2.5 text-xs text-muted-foreground">
              <Lock className="size-4 shrink-0 text-primary" />
              Esta deuda ya tiene pagos registrados: tasa, plazo, sistema de amortización y monto principal ya no se
              pueden cambiar sin invalidar el historial de cuotas.
            </p>
          ) : (
            <>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
                  Tasa anual % (deja vacío si es sin interés)
                </span>
                <Input
                  inputMode="decimal"
                  value={tasaValor}
                  onChange={(e) => setTasaValor(e.target.value.replace(/[^0-9.]/g, ""))}
                  className="h-11"
                />
              </label>

              {tasaValor && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">Tipo de tasa</span>
                    <Select value={tasaTipo} onChange={(e) => setTasaTipo(e.target.value)}>
                      <option value="nominal">Nominal</option>
                      <option value="efectiva">Efectiva</option>
                    </Select>
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">Capitalización</span>
                    <Select value={tasaCapitalizacion} onChange={(e) => setTasaCapitalizacion(e.target.value)}>
                      <option value="mensual">Mensual</option>
                      <option value="trimestral">Trimestral</option>
                      <option value="semestral">Semestral</option>
                      <option value="anual">Anual</option>
                    </Select>
                  </label>
                </div>
              )}

              {admiteAmortizacion && tasaValor && (
                <>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
                      Sistema de amortización
                    </span>
                    <Select value={sistemaAmortizacion} onChange={(e) => setSistemaAmortizacion(e.target.value)}>
                      {SISTEMAS.map((s) => (
                        <option key={s.valor} value={s.valor}>{s.etiqueta}</option>
                      ))}
                    </Select>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">Plazo (meses)</span>
                      <Input
                        inputMode="numeric"
                        value={plazoMeses}
                        onChange={(e) => setPlazoMeses(e.target.value.replace(/[^0-9]/g, ""))}
                        className="h-11"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">Fecha de inicio</span>
                      <Input type="date" value={fechaInicio} onChange={(e) => setFechaInicio(e.target.value)} className="h-11" />
                    </label>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Cambiar tasa/plazo/sistema regenera la tabla de amortización completa (versión nueva; la anterior
                    queda archivada, nunca se pierde).
                  </p>
                </>
              )}
            </>
          )}

          {error && (
            <p className="rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-2.5 text-sm font-semibold text-destructive">
              {error}
            </p>
          )}

          <Button onClick={guardar} disabled={isPending} className="h-12 w-full gap-2 font-bold">
            {isPending ? <Loader2 className="size-4 animate-spin" /> : <Landmark className="size-4" />}
            {isPending ? "Guardando…" : "Guardar cambios"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
