"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRightLeft, Loader2, Plus, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { formatFecha } from "@/lib/format";
import {
  registrarTasaCambio,
  anularTasaCambio,
  type TasaCambioDB,
} from "@/lib/queries/tasas-cambio";
import type { MonedaDB } from "@/lib/queries/monedas";

/**
 * Tipos de cambio del espacio.
 *
 * Koontar no consulta APIs de precios (§7.5): la tasa la fija el usuario. Esta
 * pantalla es lo que faltaba para que multimoneda deje de ser un tipo de dato
 * sin manera de alimentarlo — `tasas_cambio` existía desde 0005 y estaba vacía
 * porque ninguna interfaz escribía en ella.
 *
 * Cada tasa es una fila con su fecha; las anteriores no se pisan. Corregir una
 * tasa mal escrita la anula (soft delete), no la borra.
 */
export function TasasClient({ monedas, tasas }: { monedas: MonedaDB[]; tasas: TasaCambioDB[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const hoy = new Date().toISOString().slice(0, 10);

  const [origenId, setOrigenId] = useState(monedas[0]?.id ?? "");
  const [destinoId, setDestinoId] = useState(monedas[1]?.id ?? "");
  const [tasa, setTasa] = useState("");
  const [fecha, setFecha] = useState(hoy);
  const [error, setError] = useState<string | null>(null);

  const origen = monedas.find((m) => m.id === origenId);
  const destino = monedas.find((m) => m.id === destinoId);

  function guardar() {
    setError(null);
    startTransition(async () => {
      const res = await registrarTasaCambio({
        monedaOrigenId: origenId,
        monedaDestinoId: destinoId,
        tasa,
        fecha,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setTasa("");
      router.refresh();
    });
  }

  function anular(id: string) {
    if (!confirm("¿Anular esta tasa? Dejará de usarse para convertir importes.")) return;
    startTransition(async () => {
      const res = await anularTasaCambio(id);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.refresh();
    });
  }

  if (monedas.length < 2) {
    return (
      <div className="space-y-4 pb-6">
        <Encabezado />
        <Card className="p-5 text-center">
          <p className="text-sm text-muted-foreground">
            Tu espacio usa una sola moneda, así que no hay nada que convertir. Cuando añadas una
            cuenta en otra moneda, aquí podrás fijar su tasa.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-6">
      <Encabezado />

      <Card className="space-y-4 p-4">
        <p className="text-[13px] leading-snug text-muted-foreground">
          Koontar no consulta el tipo de cambio en internet: lo fijas tú. Así el importe convertido
          refleja la tasa a la que <em>tú</em> cambiaste, no un promedio de mercado.
        </p>

        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
              De
            </span>
            <Select value={origenId} onChange={(e) => setOrigenId(e.target.value)}>
              {monedas.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.codigo_iso} ({m.simbolo})
                </option>
              ))}
            </Select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
              A
            </span>
            <Select value={destinoId} onChange={(e) => setDestinoId(e.target.value)}>
              {monedas.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.codigo_iso} ({m.simbolo})
                </option>
              ))}
            </Select>
          </label>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
            ¿Cuánto vale 1 {origen?.codigo_iso ?? "—"} en {destino?.codigo_iso ?? "—"}?
          </span>
          <Input
            inputMode="decimal"
            placeholder="58.75"
            value={tasa}
            // Solo dígitos y un punto: el teclado decimal de Android ofrece coma
            // en es-DO, y una coma llegaría a Postgres como texto inválido.
            onChange={(e) => setTasa(e.target.value.replace(",", ".").replace(/[^0-9.]/g, ""))}
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
            Fecha de la tasa
          </span>
          <Input type="date" value={fecha} max={hoy} onChange={(e) => setFecha(e.target.value)} />
        </label>

        {error && (
          <p className="rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-2.5 text-sm font-semibold text-destructive">
            {error}
          </p>
        )}

        <Button
          onClick={guardar}
          disabled={isPending || !tasa}
          className="h-12 w-full gap-2 font-bold"
        >
          {isPending ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
          Guardar tasa
        </Button>
      </Card>

      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground/80">
          Historial
        </h2>

        {tasas.length === 0 ? (
          <Card className="p-5 text-center">
            <p className="text-sm text-muted-foreground">
              Todavía no has fijado ninguna tasa.
            </p>
          </Card>
        ) : (
          <ul className="space-y-2">
            {tasas.map((t) => (
              <li key={t.id}>
                <Card className="flex items-center justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-sm font-bold">
                      1 {t.moneda_origen?.codigo_iso}
                      <ArrowRightLeft className="size-3.5 shrink-0 text-muted-foreground" />
                      <span className="tabular">{t.tasa}</span> {t.moneda_destino?.codigo_iso}
                    </p>
                    <p className="text-[11px] text-muted-foreground">{formatFecha(t.fecha)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => anular(t.id)}
                    disabled={isPending}
                    aria-label={`Anular la tasa del ${t.fecha}`}
                    className="flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-bold text-muted-foreground transition-colors hover:bg-muted disabled:opacity-40"
                  >
                    <Trash2 className="size-3.5" />
                    Anular
                  </button>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Encabezado() {
  return (
    <header className="flex items-center gap-3">
      <Link
        href="/configuracion"
        aria-label="Volver a Configuración"
        className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-card transition-colors hover:bg-muted/50"
      >
        <ArrowLeft className="size-4" />
      </Link>
      <div className="min-w-0">
        <h1 className="text-lg font-extrabold leading-tight">Tipos de cambio</h1>
        <p className="text-xs text-muted-foreground">Los fijas tú, no una API</p>
      </div>
    </header>
  );
}
