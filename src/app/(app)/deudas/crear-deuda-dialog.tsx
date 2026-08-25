"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Landmark, Loader2, Plus } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { crearDeuda } from "./actions";

const TIPOS = [
  { valor: "prestamo_personal", etiqueta: "Préstamo personal" },
  { valor: "prestamo_vehicular", etiqueta: "Préstamo vehicular" },
  { valor: "hipoteca", etiqueta: "Hipoteca" },
  { valor: "prestamo_informal", etiqueta: "Préstamo informal (familiar, prestamista)" },
  { valor: "servicios", etiqueta: "Deuda de servicios (luz, colegio, atrasos)" },
] as const;

// Préstamo informal y deuda de servicios son "solo saldo y notas" (§5.4.1) --
// sin tabla de amortización obligatoria.
const TIPOS_CON_AMORTIZACION = new Set(["prestamo_personal", "prestamo_vehicular", "hipoteca"]);

const SISTEMAS = [
  { valor: "frances", etiqueta: "Francés (cuota fija)" },
  { valor: "aleman", etiqueta: "Alemán (capital constante)" },
  { valor: "americano", etiqueta: "Americano (solo interés + capital al final)" },
] as const;

/**
 * Diálogo de creación de deuda (todos los tipos salvo tarjeta de crédito,
 * que vive en crearTarjeta). Si el tipo admite amortización y se completan
 * tasa + plazo, la tabla completa se autogenera en el servidor (§5.4.3).
 */
export function CrearDeudaDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [tipo, setTipo] = useState<string>("prestamo_personal");
  const [nombre, setNombre] = useState("");
  const [entidadAcreedora, setEntidadAcreedora] = useState("");
  const [montoPrincipal, setMontoPrincipal] = useState("");
  const [tasaValor, setTasaValor] = useState("");
  const [tasaTipo, setTasaTipo] = useState<string>("nominal");
  const [tasaCapitalizacion, setTasaCapitalizacion] = useState<string>("mensual");
  const [sistemaAmortizacion, setSistemaAmortizacion] = useState<string>("frances");
  const [plazoMeses, setPlazoMeses] = useState("");
  const [fechaInicio, setFechaInicio] = useState(() => new Date().toISOString().split("T")[0]);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const admiteAmortizacion = TIPOS_CON_AMORTIZACION.has(tipo);

  function resetear() {
    setTipo("prestamo_personal");
    setNombre("");
    setEntidadAcreedora("");
    setMontoPrincipal("");
    setTasaValor("");
    setTasaTipo("nominal");
    setTasaCapitalizacion("mensual");
    setSistemaAmortizacion("frances");
    setPlazoMeses("");
    setFechaInicio(new Date().toISOString().split("T")[0]);
    setError(null);
  }

  function guardar() {
    if (!nombre.trim()) {
      setError("Ingresa un nombre para la deuda.");
      return;
    }
    if (!montoPrincipal) {
      setError("Ingresa el monto principal.");
      return;
    }
    if (admiteAmortizacion && tasaValor && !plazoMeses) {
      setError("Si defines una tasa, indica también el plazo en meses.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await crearDeuda({
        tipo,
        nombre: nombre.trim(),
        entidadAcreedora: entidadAcreedora.trim() || undefined,
        montoPrincipal,
        tasaValor: tasaValor || undefined,
        tasaTipo: tasaValor ? tasaTipo : undefined,
        tasaCapitalizacion: tasaValor ? tasaCapitalizacion : undefined,
        sistemaAmortizacion: admiteAmortizacion && tasaValor && plazoMeses ? sistemaAmortizacion : undefined,
        plazoMeses: admiteAmortizacion && tasaValor && plazoMeses ? plazoMeses : undefined,
        fechaInicio,
      });
      if (result.ok) {
        setOpen(false);
        resetear();
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) resetear();
      }}
    >
      <SheetTrigger className="flex h-9 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-bold text-primary-foreground shadow-sm transition-all hover:bg-primary-hover">
        <Plus className="size-4" />
        Añadir deuda
      </SheetTrigger>
      <SheetContent title="Añadir deuda" description="Préstamos, hipoteca u otros compromisos -- las tarjetas de crédito se agregan aparte">
        <div className="space-y-4 pb-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
              Tipo de deuda
            </span>
            <Select value={tipo} onChange={(e) => setTipo(e.target.value)}>
              {TIPOS.map((t) => (
                <option key={t.valor} value={t.valor}>
                  {t.etiqueta}
                </option>
              ))}
            </Select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
              Nombre
            </span>
            <Input
              placeholder="Ej: Préstamo carro, Hipoteca casa"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              className="h-11"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
              Acreedor (opcional)
            </span>
            <Input
              placeholder="Ej: Banreservas, familiar, colegio"
              value={entidadAcreedora}
              onChange={(e) => setEntidadAcreedora(e.target.value)}
              className="h-11"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
              Monto principal
            </span>
            <Input
              inputMode="decimal"
              placeholder="0.00"
              value={montoPrincipal}
              onChange={(e) => setMontoPrincipal(e.target.value.replace(/[^0-9.]/g, ""))}
              className="h-11"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
              Tasa anual % (opcional -- deja vacío si es sin interés)
            </span>
            <Input
              inputMode="decimal"
              placeholder="Ej: 24"
              value={tasaValor}
              onChange={(e) => setTasaValor(e.target.value.replace(/[^0-9.]/g, ""))}
              className="h-11"
            />
          </label>

          {tasaValor && (
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
                  Tipo de tasa
                </span>
                <Select value={tasaTipo} onChange={(e) => setTasaTipo(e.target.value)}>
                  <option value="nominal">Nominal</option>
                  <option value="efectiva">Efectiva</option>
                </Select>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
                  Capitalización
                </span>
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
                    <option key={s.valor} value={s.valor}>
                      {s.etiqueta}
                    </option>
                  ))}
                </Select>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
                    Plazo (meses)
                  </span>
                  <Input
                    inputMode="numeric"
                    placeholder="Ej: 36"
                    value={plazoMeses}
                    onChange={(e) => setPlazoMeses(e.target.value.replace(/[^0-9]/g, ""))}
                    className="h-11"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
                    Fecha de inicio
                  </span>
                  <Input
                    type="date"
                    value={fechaInicio}
                    onChange={(e) => setFechaInicio(e.target.value)}
                    className="h-11"
                  />
                </label>
              </div>
              <p className="text-xs text-muted-foreground">
                Con tasa y plazo definidos, la tabla de amortización completa se genera automáticamente.
              </p>
            </>
          )}

          {error && (
            <p className="rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-2.5 text-sm font-semibold text-destructive">
              {error}
            </p>
          )}

          <Button onClick={guardar} disabled={isPending} className="h-12 w-full gap-2 font-bold">
            {isPending ? <Loader2 className="size-4 animate-spin" /> : <Landmark className="size-4" />}
            {isPending ? "Creando…" : "Crear deuda"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
