"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarClock,
  Check,
  Loader2,
  Pause,
  Play,
  Plus,
  Trash2,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { IconTile } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { formatFecha, parseFechaLocal, type CodigoMoneda } from "@/lib/format";
import {
  crearPlantillaRecurrente,
  confirmarOcurrencia,
  alternarPlantilla,
  eliminarPlantilla,
  type PlantillaRecurrenteDB,
  type Frecuencia,
  type ModoGeneracion,
} from "@/lib/queries/recurrentes";
import type { CategoriaDB } from "@/lib/queries/categorias";
import type { CuentaDB } from "@/lib/queries/cuentas";

const FRECUENCIAS: { valor: Frecuencia; etiqueta: string }[] = [
  { valor: "diaria", etiqueta: "Cada día" },
  { valor: "semanal", etiqueta: "Cada semana" },
  { valor: "quincenal", etiqueta: "Cada quincena" },
  { valor: "mensual", etiqueta: "Cada mes" },
  { valor: "bimestral", etiqueta: "Cada 2 meses" },
  { valor: "trimestral", etiqueta: "Cada 3 meses" },
  { valor: "semestral", etiqueta: "Cada 6 meses" },
  { valor: "anual", etiqueta: "Cada año" },
];

const ETIQUETA_FRECUENCIA = Object.fromEntries(
  FRECUENCIAS.map((f) => [f.valor, f.etiqueta]),
) as Record<Frecuencia, string>;

interface Props {
  plantillas: PlantillaRecurrenteDB[];
  ocurrencias: Record<string, string[]>;
  categoriasDB: CategoriaDB[];
  cuentasDB: CuentaDB[];
}

/**
 * Transacciones programadas.
 *
 * Dos bloques, y el orden importa: primero lo que RECLAMA acción (sugerencias
 * ya vencidas que esperan confirmación), después el calendario de lo que viene.
 * Al revés, lo urgente quedaría bajo una lista de fechas futuras.
 */
export function ProgramadasClient({ plantillas, ocurrencias, categoriasDB, cuentasDB }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const hoyIso = new Date().toISOString().slice(0, 10);
  const monedaBase = (cuentasDB[0]?.moneda?.codigo_iso as CodigoMoneda) ?? "DOP";

  /** Sugeridas cuya fecha ya llegó: esperan que el usuario diga cuánto fue. */
  const pendientes = useMemo(
    () =>
      plantillas.filter(
        (p) => p.activa && p.modo_generacion === "sugerida" && p.proxima_fecha <= hoyIso,
      ),
    [plantillas, hoyIso],
  );

  /** Todo lo demás, ordenado por cuándo toca. */
  const agenda = useMemo(
    () => plantillas.filter((p) => !pendientes.includes(p)),
    [plantillas, pendientes],
  );

  function accion(fn: () => Promise<{ ok: boolean; error?: string }>) {
    setError(null);
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) {
        setError(res.error ?? "No se pudo completar la acción.");
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-5 pb-6">
      <header className="flex items-center gap-3">
        <Link
          href="/transacciones"
          aria-label="Volver a Transacciones"
          className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-card transition-colors hover:bg-muted/50"
        >
          <ArrowLeft className="size-4" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-extrabold leading-tight">Programadas</h1>
          <p className="text-xs text-muted-foreground">Lo que se repite, sin volver a teclearlo</p>
        </div>
        <NuevaProgramadaSheet categoriasDB={categoriasDB} cuentasDB={cuentasDB} />
      </header>

      {error && (
        <p className="rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-2.5 text-sm font-semibold text-destructive">
          {error}
        </p>
      )}

      {plantillas.length === 0 && (
        <Card className="space-y-2 p-6 text-center">
          <CalendarClock className="mx-auto size-8 text-muted-foreground/50" />
          <p className="text-sm font-bold">Todavía no hay nada programado</p>
          <p className="text-xs text-muted-foreground">
            El alquiler, Netflix, el seguro del carro: lo que pagas siempre igual se registra solo.
          </p>
        </Card>
      )}

      {pendientes.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-caution">
            Esperan tu confirmación
          </h2>
          <ul className="space-y-2">
            {pendientes.map((p) => (
              <li key={p.id}>
                <FilaPendiente
                  plantilla={p}
                  moneda={monedaBase}
                  deshabilitado={isPending}
                  onConfirmar={(monto) => accion(() => confirmarOcurrencia(p.id, monto))}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      {agenda.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground/80">
            Agenda
          </h2>
          <ul className="space-y-2">
            {agenda.map((p) => (
              <li key={p.id}>
                <Card className="space-y-2.5 p-3.5">
                  <div className="flex items-start gap-3">
                    <IconTile
                      name={p.categoria?.icono ?? "CalendarClock"}
                      color={p.categoria?.color ?? "chart-1"}
                      className="size-10 shrink-0 rounded-full"
                      iconClassName="size-5"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-bold leading-tight">
                        {p.descripcion}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {ETIQUETA_FRECUENCIA[p.frecuencia]}
                        {p.intervalo > 1 && ` · cada ${p.intervalo}`}
                        {p.categoria?.nombre && ` · ${p.categoria.nombre}`}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {p.modo_generacion === "automatica"
                          ? "Se registra sola"
                          : "Te pregunta el monto"}
                        {!p.activa && " · en pausa"}
                      </p>
                    </div>
                    <Money
                      monto={p.monto}
                      moneda={monedaBase}
                      decimales={false}
                      className="shrink-0 text-[13px] font-extrabold tabular"
                    />
                  </div>

                  {p.activa && (ocurrencias[p.id]?.length ?? 0) > 0 && (
                    <div className="flex flex-wrap gap-1.5 border-t border-border/40 pt-2.5">
                      {ocurrencias[p.id].map((fecha, i) => (
                        <span
                          key={fecha}
                          className={
                            i === 0
                              ? "rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary"
                              : "rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground"
                          }
                        >
                          {formatFecha(parseFechaLocal(fecha))}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2 border-t border-border/40 pt-2.5">
                    <button
                      type="button"
                      onClick={() => accion(() => alternarPlantilla(p.id, !p.activa))}
                      disabled={isPending}
                      className="flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-bold transition-colors hover:bg-muted disabled:opacity-40"
                    >
                      {p.activa ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
                      {p.activa ? "Pausar" : "Reanudar"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          confirm(
                            `¿Retirar "${p.descripcion}"? Los movimientos que ya generó se quedan.`,
                          )
                        ) {
                          accion(() => eliminarPlantilla(p.id));
                        }
                      }}
                      disabled={isPending}
                      aria-label={`Retirar ${p.descripcion}`}
                      className="flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-bold text-muted-foreground transition-colors hover:bg-muted hover:text-destructive disabled:opacity-40"
                    >
                      <Trash2 className="size-3.5" />
                      Retirar
                    </button>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/**
 * Una sugerida vencida. Propone el monto de la plantilla pero deja editarlo:
 * el sentido de 'sugerida' es que la cifra real cambia cada vez.
 */
function FilaPendiente({
  plantilla,
  moneda,
  deshabilitado,
  onConfirmar,
}: {
  plantilla: PlantillaRecurrenteDB;
  moneda: CodigoMoneda;
  deshabilitado: boolean;
  onConfirmar: (monto: string) => void;
}) {
  const [monto, setMonto] = useState(plantilla.monto);

  return (
    <Card className="space-y-2.5 border-caution/40 p-3.5">
      <div className="flex items-start gap-3">
        <IconTile
          name={plantilla.categoria?.icono ?? "CalendarClock"}
          color={plantilla.categoria?.color ?? "chart-4"}
          className="size-10 shrink-0 rounded-full"
          iconClassName="size-5"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-bold leading-tight">{plantilla.descripcion}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Tocaba el {formatFecha(parseFechaLocal(plantilla.proxima_fecha))} ·{" "}
            {ETIQUETA_FRECUENCIA[plantilla.frecuencia]}
          </p>
        </div>
      </div>

      <div className="flex items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground/80">
            ¿Cuánto fue esta vez? ({moneda})
          </span>
          <Input
            inputMode="decimal"
            value={monto}
            onChange={(e) => setMonto(e.target.value.replace(",", ".").replace(/[^0-9.]/g, ""))}
            className="h-10"
          />
        </label>
        <Button
          onClick={() => onConfirmar(monto)}
          disabled={deshabilitado || !monto}
          className="h-10 shrink-0 gap-1.5 px-3 text-xs font-bold"
        >
          {deshabilitado ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
          Registrar
        </Button>
      </div>
    </Card>
  );
}

function NuevaProgramadaSheet({
  categoriasDB,
  cuentasDB,
}: {
  categoriasDB: CategoriaDB[];
  cuentasDB: CuentaDB[];
}) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const hoy = new Date().toISOString().slice(0, 10);

  const [tipo, setTipo] = useState("gasto");
  const [descripcion, setDescripcion] = useState("");
  const [monto, setMonto] = useState("");
  const [frecuencia, setFrecuencia] = useState<Frecuencia>("mensual");
  const [fechaInicio, setFechaInicio] = useState(hoy);
  const [fechaFin, setFechaFin] = useState("");
  const [modo, setModo] = useState<ModoGeneracion>("sugerida");
  const [categoriaId, setCategoriaId] = useState("");
  const [cuentaId, setCuentaId] = useState(cuentasDB[0]?.id ?? "");

  // Solo subcategorías (hojas) del tipo elegido: es lo que guarda el
  // movimiento, igual que en el formulario de registro.
  const categorias = categoriasDB.filter(
    (c) => c.categoria_padre_id !== null && c.tipo === (tipo === "ingreso" ? "ingreso" : "gasto"),
  );

  function guardar() {
    setError(null);
    startTransition(async () => {
      const res = await crearPlantillaRecurrente({
        tipo,
        descripcion,
        monto,
        frecuencia,
        intervalo: 1,
        fechaInicio,
        fechaFin: fechaFin || null,
        modoGeneracion: modo,
        categoriaId: categoriaId || null,
        // Un ingreso entra a una cuenta; un gasto sale de ella.
        cuentaOrigenId: tipo === "ingreso" ? null : cuentaId,
        cuentaDestinoId: tipo === "ingreso" ? cuentaId : null,
      });

      if (!res.ok) {
        setError(res.error);
        return;
      }

      setDescripcion("");
      setMonto("");
      setAbierto(false);
      router.refresh();
    });
  }

  return (
    <Sheet open={abierto} onOpenChange={setAbierto}>
      <SheetTrigger
        aria-label="Nueva programación"
        className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-bold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
      >
        <Plus className="size-4" />
        Nueva
      </SheetTrigger>
      <SheetContent
        title="Programar una transacción"
        description="Se repetirá sola según la frecuencia que elijas"
      >
        <div className="space-y-4 pb-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
              Tipo
            </span>
            <Select value={tipo} onChange={(e) => setTipo(e.target.value)}>
              <option value="gasto">Gasto</option>
              <option value="ingreso">Ingreso</option>
            </Select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
              Nombre
            </span>
            <Input
              placeholder="Ej: Alquiler, Netflix, Seguro del carro"
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
              Monto habitual
            </span>
            <Input
              inputMode="decimal"
              placeholder="0.00"
              value={monto}
              onChange={(e) => setMonto(e.target.value.replace(",", ".").replace(/[^0-9.]/g, ""))}
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
              Cuenta
            </span>
            <Select value={cuentaId} onChange={(e) => setCuentaId(e.target.value)}>
              {cuentasDB.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </Select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
              Categoría
            </span>
            <Select value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
              <option value="">Sin categoría</option>
              {categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </Select>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
                Cada cuánto
              </span>
              <Select
                value={frecuencia}
                onChange={(e) => setFrecuencia(e.target.value as Frecuencia)}
              >
                {FRECUENCIAS.map((f) => (
                  <option key={f.valor} value={f.valor}>
                    {f.etiqueta}
                  </option>
                ))}
              </Select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
                Empieza
              </span>
              <Input
                type="date"
                value={fechaInicio}
                onChange={(e) => setFechaInicio(e.target.value)}
              />
            </label>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
              Termina (opcional)
            </span>
            <Input
              type="date"
              value={fechaFin}
              min={fechaInicio}
              onChange={(e) => setFechaFin(e.target.value)}
            />
          </label>

          <fieldset className="space-y-2">
            <legend className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
              ¿Cómo se registra?
            </legend>
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-card p-3">
              <input
                type="radio"
                name="modo"
                checked={modo === "sugerida"}
                onChange={() => setModo("sugerida")}
                className="mt-0.5 size-4"
              />
              <span className="min-w-0">
                <span className="block text-[13px] font-bold">Me pregunta el monto</span>
                <span className="block text-[11px] leading-snug text-muted-foreground">
                  Para lo que cambia cada mes, como la luz o el agua.
                </span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-card p-3">
              <input
                type="radio"
                name="modo"
                checked={modo === "automatica"}
                onChange={() => setModo("automatica")}
                className="mt-0.5 size-4"
              />
              <span className="min-w-0">
                <span className="block text-[13px] font-bold">Se registra sola</span>
                <span className="block text-[11px] leading-snug text-muted-foreground">
                  Para lo que siempre es igual, como el alquiler o una suscripción.
                </span>
              </span>
            </label>
          </fieldset>

          {error && (
            <p className="rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-2.5 text-sm font-semibold text-destructive">
              {error}
            </p>
          )}

          <Button
            onClick={guardar}
            disabled={isPending || !descripcion || !monto}
            className="h-12 w-full gap-2 font-bold"
          >
            {isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <CalendarClock className="size-4" />
            )}
            Programar
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
