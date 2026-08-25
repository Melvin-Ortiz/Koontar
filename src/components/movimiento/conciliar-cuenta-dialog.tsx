"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Landmark, Loader2, CheckCircle2 } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger, SheetClose } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Money } from "@/components/ui/money";
import { registrarMovimiento } from "@/app/(app)/transacciones/actions";
import { actualizarConciliacionCuentaAction } from "@/app/(app)/cuentas/actions";
import { parseMontoInput, restarMontos, dineroToNumericString, numericStringToDinero } from "@/lib/money";
import type { CuentaDB } from "@/lib/queries/cuentas";
import { formatFechaRelativa, type CodigoMoneda } from "@/lib/format";

interface ConciliarCuentaDialogProps {
  cuentasDB: CuentaDB[];
  cuentaSeleccionadaId?: string;
}

/**
 * Conciliación general de cuenta (doc 5.8.3): el usuario digita el saldo real
 * del banco, el sistema muestra la diferencia contra el saldo calculado, y si
 * no cuadra genera un movimiento tipo `ajuste` -- nunca "cuadra en silencio".
 * Reutiliza `registrarMovimiento` (mismo Server Action que el formulario de
 * registro), no un camino de escritura paralelo.
 */
export function ConciliarCuentaDialog({ cuentasDB, cuentaSeleccionadaId }: ConciliarCuentaDialogProps) {
  const router = useRouter();
  const cuentasElegibles = useMemo(() => cuentasDB.filter((c) => c.tipo !== "bolsillo_virtual"), [cuentasDB]);
  const [open, setOpen] = useState(false);
  const [cuentaId, setCuentaId] = useState(cuentaSeleccionadaId ?? cuentasElegibles[0]?.id ?? "");
  const [saldoReal, setSaldoReal] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState(false);

  const cuenta = cuentasDB.find((c) => c.id === cuentaId);
  const codigo = (cuenta?.moneda?.codigo_iso as CodigoMoneda) ?? "DOP";

  let diferencia: string | null = null;
  let diferenciaError: string | null = null;
  if (cuenta && saldoReal.trim()) {
    try {
      const real = parseMontoInput(saldoReal, codigo);
      const calculado = numericStringToDinero(cuenta.saldo_actual, codigo);
      diferencia = dineroToNumericString(restarMontos(real, calculado));
    } catch {
      diferenciaError = "Monto inválido.";
    }
  }

  function resetAlAbrir(v: boolean) {
    setOpen(v);
    if (v) {
      setCuentaId(cuentaSeleccionadaId ?? cuentasElegibles[0]?.id ?? "");
      setSaldoReal("");
      setError(null);
      setExito(false);
    }
  }

  const hayDiferencia = diferencia !== null && Number(diferencia) !== 0;
  const cuadra = diferencia !== null && Number(diferencia) === 0;

  async function confirmar() {
    if (!cuenta || diferencia === null) return;
    setGuardando(true);
    setError(null);

    if (hayDiferencia) {
      const res = await registrarMovimiento({
        tipo: "ajuste",
        monto: diferencia,
        cuentaOrigenId: cuenta.id,
        descripcion: "Ajuste de conciliación",
        conciliado: true,
      });
      if (!res.ok) {
        setGuardando(false);
        setError(res.error);
        return;
      }
    }

    // Deja constancia de la conciliación (saldo_conciliado_manual +
    // fecha_ultima_conciliacion) sin importar si hizo falta un ajuste.
    const res = await actualizarConciliacionCuentaAction(cuenta.id, saldoReal);
    setGuardando(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setExito(true);
    router.refresh();
  }

  return (
    <Sheet open={open} onOpenChange={resetAlAbrir}>
      <SheetTrigger className="flex h-9 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-xs font-bold text-foreground shadow-sm transition-all hover:bg-muted/50">
        <Landmark className="size-4" />
        Conciliar cuenta
      </SheetTrigger>
      <SheetContent
        title="Conciliar cuenta"
        description="Compara el saldo real de tu banco contra el saldo que Koontar calculó"
      >
        <div className="space-y-4 pb-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">Cuenta</span>
            <Select
              value={cuentaId}
              onChange={(e) => {
                setCuentaId(e.target.value);
                setExito(false);
              }}
            >
              {cuentasElegibles.map((c) => (
                <option key={c.id} value={c.id}>{c.nombre}</option>
              ))}
            </Select>
          </label>

          {cuenta && (
            <div className="space-y-1">
              <div className="flex items-center justify-between rounded-xl bg-muted/50 px-4 py-3">
                <p className="text-xs font-semibold text-muted-foreground">Saldo calculado por Koontar</p>
                <Money monto={cuenta.saldo_actual} moneda={codigo} className="text-sm font-extrabold" />
              </div>
              <p className="px-1 text-[11px] text-muted-foreground">
                {cuenta.fecha_ultima_conciliacion
                  ? `Última conciliación: ${formatFechaRelativa(cuenta.fecha_ultima_conciliacion)}`
                  : "Todavía no has conciliado esta cuenta."}
              </p>
            </div>
          )}

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
              Saldo real (según tu banco)
            </span>
            <input
              type="text"
              inputMode="decimal"
              placeholder="0.00"
              value={saldoReal}
              onChange={(e) => {
                setSaldoReal(e.target.value);
                setExito(false);
              }}
              className="h-12 rounded-xl border border-input bg-card px-3.5 text-base font-semibold"
            />
          </label>

          {diferenciaError && (
            <p className="text-xs font-semibold text-destructive">{diferenciaError}</p>
          )}

          {exito ? (
            <div className="flex items-start gap-2 rounded-xl border border-positive/30 bg-positive/10 px-4 py-3 text-sm font-semibold text-positive">
              <CheckCircle2 className="size-4 shrink-0 translate-y-0.5" />
              {hayDiferencia ? "Ajuste registrado. La cuenta ya cuadra con tu banco." : "Conciliación registrada."}
            </div>
          ) : cuadra ? (
            <div className="flex items-start gap-2 rounded-xl border border-positive/30 bg-positive/10 px-4 py-3 text-sm font-semibold text-positive">
              <CheckCircle2 className="size-4 shrink-0 translate-y-0.5" />
              Tu cuenta ya cuadra. Confirma para dejar constancia de la conciliación.
            </div>
          ) : diferencia !== null ? (
            <div className="space-y-3 rounded-xl border border-border bg-card px-4 py-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-muted-foreground">Diferencia</p>
                <Money
                  monto={diferencia}
                  moneda={codigo}
                  colorearSigno
                  signoExplicito
                  className="text-sm font-extrabold"
                />
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Se registrará un movimiento de <strong>Ajuste de conciliación</strong> por esta diferencia,
                siempre visible en tu historial -- nunca se cuadra en silencio.
              </p>
            </div>
          ) : null}

          {error && (
            <p className="rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-2.5 text-sm font-semibold text-destructive">
              {error}
            </p>
          )}

          {!exito && (
            <Button
              onClick={confirmar}
              disabled={!cuenta || diferencia === null || guardando}
              className="h-12 w-full gap-2 font-bold"
            >
              {guardando ? <Loader2 className="size-4 animate-spin" /> : <Landmark className="size-4" />}
              {guardando ? "Guardando…" : hayDiferencia ? "Registrar ajuste de conciliación" : "Confirmar conciliación"}
            </Button>
          )}
          <SheetClose className="w-full text-center text-xs font-semibold text-muted-foreground hover:text-foreground">
            {exito ? "Cerrar" : "Cancelar"}
          </SheetClose>
        </div>
      </SheetContent>
    </Sheet>
  );
}
