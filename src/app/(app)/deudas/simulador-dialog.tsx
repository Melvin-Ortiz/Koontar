"use client";

import { useMemo, useState } from "react";
import { BarChart3, ArrowUp, ArrowDown, Snowflake, Mountain, Hand, TriangleAlert } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { cn } from "@/lib/utils";
import { calcularTasaMensual, type TasaTipo, type TasaCapitalizacion } from "@/lib/amortizacion";
import { compararEstrategias, type DeudaSimulacion, type ResultadoEstrategia } from "@/lib/simulador-deudas";
import type { DeudaDB } from "@/lib/queries/deudas";
import type { CodigoMoneda } from "@/lib/format";

/**
 * Tasa mensual por defecto (en %, para prefijar el input) a partir de lo que
 * ya se guardó al crear la deuda. `deudas.tasa_valor` se guarda como el
 * mismo número que el usuario tipeó en "Tasa anual %" (ver crearDeuda) -- NO
 * como fracción pese al comentario de la migración 0010 -- así que se pasa
 * directo a calcularTasaMensual (que ya espera un porcentaje, ej. 24).
 */
function tasaMensualPorDefectoPct(d: DeudaDB): string {
  if (!d.tasa_valor) return "";
  const pct = Number(d.tasa_valor);
  if (!Number.isFinite(pct) || pct <= 0) return "";
  const mensual = calcularTasaMensual(
    pct,
    (d.tasa_tipo as TasaTipo) ?? "nominal",
    (d.tasa_capitalizacion as TasaCapitalizacion) ?? "mensual",
  );
  return (mensual * 100).toFixed(2);
}

interface FilaSimulacion {
  id: string;
  nombre: string;
  saldo: string;
  moneda: CodigoMoneda;
  tasaMensualPct: string;
  pagoMinimo: string;
}

function EtiquetaResultado({
  titulo,
  icono: Icono,
  resultado,
  moneda,
  esOptimo,
}: {
  titulo: string;
  icono: React.ElementType;
  resultado: ResultadoEstrategia | null;
  moneda: CodigoMoneda;
  esOptimo: boolean;
}) {
  if (!resultado) {
    return (
      <Card className="flex flex-col items-center justify-center gap-1.5 p-4 text-center text-muted-foreground">
        <Icono className="size-5 shrink-0 opacity-40" />
        <p className="min-w-0 text-xs font-bold">{titulo}</p>
        <p className="min-w-0 text-[11px]">Completa el orden manual para comparar</p>
      </Card>
    );
  }
  return (
    <Card className={cn("space-y-2 p-4", esOptimo && "border-primary/40 bg-primary-subtle/30")}>
      {/*
        `min-w-0` en la fila y en el titulo: sin ellos, la insignia "Menos
        interes" (que no debe encogerse) aplastaba el titulo a 30px sin dejarlo
        partir en dos lineas, y a 320px se recortaba "Bola de nieve". Los items
        de un flex traen `min-width: auto`, asi que no encogen por debajo de su
        contenido salvo que se les diga.
      */}
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <Icono className="size-4 shrink-0 text-primary" />
        <p className="min-w-0 flex-1 text-xs font-bold">{titulo}</p>
        {esOptimo && (
          <span className="shrink-0 whitespace-nowrap rounded-full bg-primary px-1.5 py-0.5 text-[9px] font-bold text-primary-foreground">
            Menos interés
          </span>
        )}
      </div>
      {!resultado.convergio ? (
        <p className="flex items-start gap-1.5 text-[11px] font-semibold text-destructive">
          <TriangleAlert className="size-3.5 shrink-0" />
          Con estos montos, el mínimo no cubre el interés -- nunca se liquida.
        </p>
      ) : (
        <>
          <div>
            <p className="text-[10px] font-semibold text-muted-foreground">Libre de deudas en</p>
            <p className="text-lg font-extrabold">
              {resultado.mesesHastaLibertad} {resultado.mesesHastaLibertad === 1 ? "mes" : "meses"}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold text-muted-foreground">Interés total pagado</p>
            <Money monto={resultado.interesTotalGeneral} moneda={moneda} decimales={false} className="text-sm font-bold" />
          </div>
        </>
      )}
    </Card>
  );
}

/**
 * Simulador comparador de estrategias (doc 5.4.4) -- "de las piezas de mayor
 * valor percibido de todo el sistema". 100% cálculo en el cliente: no hay
 * server action, es un "qué pasa si" sobre los datos ya cargados en
 * /deudas, reactivo a cada cambio de input.
 */
export function SimuladorDialog({ deudasDB }: { deudasDB: DeudaDB[] }) {
  const [open, setOpen] = useState(false);
  const [extraMensual, setExtraMensual] = useState("");

  const deudasConSaldo = useMemo(() => deudasDB.filter((d) => Number(d.saldo_actual) > 0), [deudasDB]);

  const [filas, setFilas] = useState<FilaSimulacion[]>(() =>
    deudasConSaldo.map((d) => ({
      id: d.id,
      nombre: d.nombre,
      saldo: d.saldo_actual,
      moneda: (d.moneda?.codigo_iso as CodigoMoneda) ?? "DOP",
      tasaMensualPct: tasaMensualPorDefectoPct(d),
      pagoMinimo: d.cuota_fija ?? "",
    })),
  );
  const [ordenManual, setOrdenManual] = useState<string[]>(() => deudasConSaldo.map((d) => d.id));

  function actualizarFila(id: string, campo: "tasaMensualPct" | "pagoMinimo", valor: string) {
    setFilas((prev) => prev.map((f) => (f.id === id ? { ...f, [campo]: valor.replace(/[^0-9.]/g, "") } : f)));
  }

  function moverManual(id: string, direccion: -1 | 1) {
    setOrdenManual((prev) => {
      const idx = prev.indexOf(id);
      const destino = idx + direccion;
      if (destino < 0 || destino >= prev.length) return prev;
      const copia = [...prev];
      [copia[idx], copia[destino]] = [copia[destino], copia[idx]];
      return copia;
    });
  }

  const monedaPrincipal = filas[0]?.moneda ?? "DOP";

  const comparacion = useMemo(() => {
    const deudasSim: DeudaSimulacion[] = filas.map((f) => ({
      id: f.id,
      nombre: f.nombre,
      saldo: f.saldo,
      tasaMensual: (Number(f.tasaMensualPct) || 0) / 100,
      pagoMinimo: f.pagoMinimo || "0.00",
    }));
    return compararEstrategias(deudasSim, extraMensual || "0.00", monedaPrincipal, ordenManual);
  }, [filas, extraMensual, monedaPrincipal, ordenManual]);

  const interesesValidos = [comparacion.bolaDeNieve, comparacion.avalancha, comparacion.manual].filter(
    (r): r is ResultadoEstrategia => Boolean(r?.convergio),
  );
  const menorInteres =
    interesesValidos.length > 0 ? Math.min(...interesesValidos.map((r) => Number(r.interesTotalGeneral))) : null;

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger className="flex h-9 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-xs font-bold text-foreground shadow-sm transition-all hover:bg-muted/50">
        <BarChart3 className="size-4" />
        Simulador
      </SheetTrigger>
      <SheetContent
        title="Simulador de estrategias"
        description="Bola de nieve vs. avalancha vs. tu propio orden -- compara fecha de libertad e interés total"
      >
        {deudasConSaldo.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No tienes deudas con saldo pendiente para simular.
          </p>
        ) : (
          <div className="space-y-5 pb-2">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
                Extra mensual disponible
              </span>
              <input
                type="text"
                inputMode="decimal"
                placeholder="0.00"
                value={extraMensual}
                onChange={(e) => setExtraMensual(e.target.value.replace(/[^0-9.]/g, ""))}
                className="h-12 rounded-xl border border-input bg-card px-3.5 text-base font-semibold"
              />
              <p className="text-[11px] text-muted-foreground">
                Además del mínimo de cada deuda, esto es lo que puedes destinar cada mes a acelerar el pago.
              </p>
            </label>

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
                Confirma tasa mensual y pago mínimo por deuda
              </p>
              {filas.map((f) => (
                <Card key={f.id} className="space-y-2 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-bold">{f.nombre}</p>
                    <Money monto={f.saldo} moneda={f.moneda} decimales={false} className="shrink-0 text-sm font-bold text-negative" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] font-semibold text-muted-foreground">Tasa mensual %</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="Ej: 2"
                        value={f.tasaMensualPct}
                        onChange={(e) => actualizarFila(f.id, "tasaMensualPct", e.target.value)}
                        className="h-9 rounded-lg border border-input bg-card px-2.5 text-xs font-semibold"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] font-semibold text-muted-foreground">Pago mínimo</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="0.00"
                        value={f.pagoMinimo}
                        onChange={(e) => actualizarFila(f.id, "pagoMinimo", e.target.value)}
                        className="h-9 rounded-lg border border-input bg-card px-2.5 text-xs font-semibold"
                      />
                    </label>
                  </div>
                </Card>
              ))}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
                Tu orden manual (arriba = se paga primero)
              </p>
              <Card className="divide-y divide-border p-0">
                {ordenManual.map((id, idx) => {
                  const f = filas.find((x) => x.id === id)!;
                  return (
                    <div key={id} className="flex items-center justify-between gap-2 px-3 py-2">
                      <span className="text-xs font-semibold">
                        {idx + 1}. {f.nombre}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moverManual(id, -1)}
                          disabled={idx === 0}
                          aria-label={`Subir ${f.nombre}`}
                          className="flex size-6 items-center justify-center rounded-full border border-border bg-card text-muted-foreground disabled:opacity-30"
                        >
                          <ArrowUp className="size-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moverManual(id, 1)}
                          disabled={idx === ordenManual.length - 1}
                          aria-label={`Bajar ${f.nombre}`}
                          className="flex size-6 items-center justify-center rounded-full border border-border bg-card text-muted-foreground disabled:opacity-30"
                        >
                          <ArrowDown className="size-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </Card>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">Comparador</p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <EtiquetaResultado
                  titulo="Bola de nieve"
                  icono={Snowflake}
                  resultado={comparacion.bolaDeNieve}
                  moneda={monedaPrincipal}
                  esOptimo={
                    menorInteres !== null &&
                    comparacion.bolaDeNieve.convergio &&
                    Number(comparacion.bolaDeNieve.interesTotalGeneral) === menorInteres
                  }
                />
                <EtiquetaResultado
                  titulo="Avalancha"
                  icono={Mountain}
                  resultado={comparacion.avalancha}
                  moneda={monedaPrincipal}
                  esOptimo={
                    menorInteres !== null &&
                    comparacion.avalancha.convergio &&
                    Number(comparacion.avalancha.interesTotalGeneral) === menorInteres
                  }
                />
                <EtiquetaResultado
                  titulo="Tu orden"
                  icono={Hand}
                  resultado={comparacion.manual}
                  moneda={monedaPrincipal}
                  esOptimo={
                    menorInteres !== null &&
                    Boolean(comparacion.manual?.convergio) &&
                    Number(comparacion.manual?.interesTotalGeneral) === menorInteres
                  }
                />
              </div>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
