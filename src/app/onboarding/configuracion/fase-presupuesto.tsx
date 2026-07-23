"use client";

import { useState } from "react";
import { PieChart, Check, ArrowLeft, AlertTriangle, Loader2 } from "lucide-react";
import { Money } from "@/components/ui/money";
import {
  getPlantillasPorcentualesGlobales,
  crearPlantillaPersonalizada,
  generarBorradorPresupuestoAction,
  aplicarBorradorPresupuestoAction,
  type BorradorPresupuestoUI,
} from "@/lib/queries/presupuesto-plantillas";

interface FasePresupuestoProps {
  onCompletar?: () => void;
  onCancelar?: () => void;
}

type Metodo = "50-30-20" | "70-20-10" | "80-20" | "custom";

const NOMBRE_PLANTILLA_GLOBAL: Record<Exclude<Metodo, "custom">, string> = {
  "50-30-20": "50/30/20 (Elizabeth Warren)",
  "70-20-10": "70/20/10",
  "80-20": "80/20 (simplificado)",
};

/**
 * Fase de Presupuesto (Reubicado fuera del wizard).
 * Invocado desde banner-presupuesto.tsx en el Dashboard.
 * Ref: documento-maestro-diseno.md 5.2.2, 5.2.4, 5.2.7, 5.2.8.
 *
 * Flujo real: elegir método → generar borrador (consulta ingreso del período,
 * historial de gasto por categoría y metas activas) → previsualización
 * editable → confirmar → persiste (líneas de presupuesto + fondeo real de
 * metas). Nunca se guarda directo sin que el usuario vea el resultado
 * primero (5.2.8: "el sistema informa, el usuario decide").
 */
export function FasePresupuesto({ onCompletar, onCancelar }: FasePresupuestoProps) {
  const [paso, setPaso] = useState<"metodo" | "previsualizacion">("metodo");
  const [metodo, setMetodo] = useState<Metodo>("50-30-20");
  const [necesidades, setNecesidades] = useState(50);
  const [deseos, setDeseos] = useState(30);
  const [ahorro, setAhorro] = useState(20);

  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [plantillaId, setPlantillaId] = useState<string | null>(null);
  const [plantillaNombre, setPlantillaNombre] = useState<string>("");
  const [borrador, setBorrador] = useState<BorradorPresupuestoUI | null>(null);
  const [lineasEditadas, setLineasEditadas] = useState<Record<string, string>>({});
  const [fondeosEditados, setFondeosEditados] = useState<Record<string, string>>({});

  const handleMetodoChange = (nuevo: Metodo) => {
    setMetodo(nuevo);
    if (nuevo === "50-30-20") {
      setNecesidades(50);
      setDeseos(30);
      setAhorro(20);
    } else if (nuevo === "70-20-10") {
      setNecesidades(70);
      setDeseos(0);
      setAhorro(30);
    } else if (nuevo === "80-20") {
      setNecesidades(80);
      setDeseos(0);
      setAhorro(20);
    }
  };

  const sumaPct = necesidades + deseos + ahorro;
  const sumaValida = metodo !== "custom" || sumaPct === 100;

  const handleGenerar = async () => {
    if (!sumaValida) return;
    setCargando(true);
    setError(null);

    let idPlantilla = plantillaId;
    let nombrePlantilla = "";

    if (metodo === "custom") {
      const res = await crearPlantillaPersonalizada({ necesidad: necesidades, deseo: deseos, ahorro_deuda: ahorro });
      if (!res.ok) {
        setCargando(false);
        setError(res.error);
        return;
      }
      idPlantilla = res.id;
      nombrePlantilla = "Personalizada";
    } else {
      nombrePlantilla = NOMBRE_PLANTILLA_GLOBAL[metodo];
      const plantillas = await getPlantillasPorcentualesGlobales();
      const encontrada = plantillas.find((p) => p.nombre === nombrePlantilla);
      if (!encontrada) {
        setCargando(false);
        setError(`No se encontró la plantilla "${nombrePlantilla}".`);
        return;
      }
      idPlantilla = encontrada.id;
    }

    const resBorrador = await generarBorradorPresupuestoAction(idPlantilla!);
    setCargando(false);

    if (!resBorrador.ok) {
      setError(resBorrador.error);
      return;
    }

    setPlantillaId(idPlantilla);
    setPlantillaNombre(nombrePlantilla);
    setBorrador(resBorrador.borrador);
    setLineasEditadas(Object.fromEntries(resBorrador.borrador.lineas.map((l) => [l.categoriaId, l.montoStr])));
    setFondeosEditados(Object.fromEntries(resBorrador.borrador.fondeos.map((f) => [f.metaId, f.montoStr])));
    setPaso("previsualizacion");
  };

  const handleConfirmar = async () => {
    if (!borrador || !plantillaId) return;
    setCargando(true);
    setError(null);

    const res = await aplicarBorradorPresupuestoAction({
      plantillaId,
      plantillaNombre,
      lineas: borrador.lineas.map((l) => ({ categoriaId: l.categoriaId, montoStr: lineasEditadas[l.categoriaId] ?? l.montoStr })),
      fondeos: borrador.fondeos.map((f) => ({ metaId: f.metaId, montoStr: fondeosEditados[f.metaId] ?? f.montoStr })),
    });

    setCargando(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onCompletar?.();
  };

  if (paso === "previsualizacion" && borrador) {
    const necesidadLineas = borrador.lineas.filter((l) => l.macroCategoria === "necesidad");
    const deseoLineas = borrador.lineas.filter((l) => l.macroCategoria === "deseo");

    return (
      <div className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-lg max-w-lg mx-auto">
        <div className="flex items-center gap-2.5 text-primary">
          <button
            type="button"
            onClick={() => setPaso("metodo")}
            aria-label="Volver"
            className="flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"
          >
            <ArrowLeft className="size-4" />
          </button>
          <div>
            <h2 className="text-base font-bold text-foreground">Revisa tu presupuesto</h2>
            <p className="text-xs text-muted-foreground">
              Ingreso del período: <Money monto={borrador.ingresoPeriodoStr} decimales={false} className="text-xs" />. Ajusta lo que necesites antes de confirmar.
            </p>
          </div>
        </div>

        {borrador.advertencias.map((a, i) => (
          <div key={i} className="flex items-start gap-2 rounded-lg border border-caution/30 bg-caution-subtle p-3 text-xs text-foreground/80">
            <AlertTriangle className="size-4 shrink-0 text-caution mt-0.5" />
            <p>{a}</p>
          </div>
        ))}

        {necesidadLineas.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-xs font-bold text-chart-1">
              Necesidades -- <Money monto={borrador.montoNecesidadStr} decimales={false} className="text-xs" />
            </h3>
            {necesidadLineas.map((l) => (
              <LineaEditable
                key={l.categoriaId}
                nombre={l.categoriaNombre}
                valor={lineasEditadas[l.categoriaId] ?? l.montoStr}
                sinHistorial={!l.tieneHistorial}
                onChange={(v) => setLineasEditadas((s) => ({ ...s, [l.categoriaId]: v }))}
              />
            ))}
          </section>
        )}

        {deseoLineas.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-xs font-bold text-chart-4">
              Deseos -- <Money monto={borrador.montoDeseoStr} decimales={false} className="text-xs" />
            </h3>
            {deseoLineas.map((l) => (
              <LineaEditable
                key={l.categoriaId}
                nombre={l.categoriaNombre}
                valor={lineasEditadas[l.categoriaId] ?? l.montoStr}
                sinHistorial={!l.tieneHistorial}
                onChange={(v) => setLineasEditadas((s) => ({ ...s, [l.categoriaId]: v }))}
              />
            ))}
          </section>
        )}

        {borrador.fondeos.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-xs font-bold text-positive">
              Ahorro / Deuda -- <Money monto={borrador.montoAhorroDeudaStr} decimales={false} className="text-xs" />
            </h3>
            {borrador.fondeos.map((f) => (
              <LineaEditable
                key={f.metaId}
                nombre={f.metaNombre}
                valor={fondeosEditados[f.metaId] ?? f.montoStr}
                onChange={(v) => setFondeosEditados((s) => ({ ...s, [f.metaId]: v }))}
              />
            ))}
          </section>
        )}

        {Number(borrador.excedenteSinAsignarStr) > 0 && (
          <div className="flex items-center justify-between rounded-lg bg-muted/60 p-3 text-xs font-semibold">
            <span className="text-muted-foreground">Excedente sin asignar</span>
            <Money monto={borrador.excedenteSinAsignarStr} decimales={false} className="text-xs" />
          </div>
        )}

        {error && <p className="text-xs font-semibold text-negative">{error}</p>}

        <div className="flex items-center justify-end gap-2 pt-2">
          {onCancelar && (
            <button
              type="button"
              onClick={onCancelar}
              className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-muted"
            >
              Ahora no
            </button>
          )}
          <button
            type="button"
            onClick={handleConfirmar}
            disabled={cargando}
            className="flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-extrabold text-primary-foreground shadow-sm hover:bg-primary/90 transition-all disabled:opacity-50 disabled:pointer-events-none"
          >
            {cargando ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
            Confirmar presupuesto
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 rounded-2xl border border-border bg-card p-5 shadow-lg max-w-lg mx-auto">
      <div className="flex items-center gap-2.5 text-primary">
        <span className="flex size-9 items-center justify-center rounded-xl bg-primary/10">
          <PieChart className="size-5" />
        </span>
        <div>
          <h2 className="text-base font-bold text-foreground">Configurar método de presupuesto</h2>
          <p className="text-xs text-muted-foreground">Distribuye tus ingresos para equilibrar tus finanzas.</p>
        </div>
      </div>

      {/* Selectores de regla */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => handleMetodoChange("50-30-20")}
          className={`rounded-xl p-3 text-center border transition-all ${
            metodo === "50-30-20"
              ? "bg-primary/15 border-primary text-primary font-bold"
              : "border-border/60 hover:bg-muted text-muted-foreground"
          }`}
        >
          <span className="block text-xs">50 / 30 / 20</span>
          <span className="block text-[10px] opacity-75">Recomendado</span>
        </button>

        <button
          type="button"
          onClick={() => handleMetodoChange("70-20-10")}
          className={`rounded-xl p-3 text-center border transition-all ${
            metodo === "70-20-10"
              ? "bg-primary/15 border-primary text-primary font-bold"
              : "border-border/60 hover:bg-muted text-muted-foreground"
          }`}
        >
          <span className="block text-xs">70 / 20 / 10</span>
          <span className="block text-[10px] opacity-75">Conservador</span>
        </button>

        <button
          type="button"
          onClick={() => handleMetodoChange("80-20")}
          className={`rounded-xl p-3 text-center border transition-all ${
            metodo === "80-20"
              ? "bg-primary/15 border-primary text-primary font-bold"
              : "border-border/60 hover:bg-muted text-muted-foreground"
          }`}
        >
          <span className="block text-xs">80 / 20</span>
          <span className="block text-[10px] opacity-75">Simplificado</span>
        </button>

        <button
          type="button"
          onClick={() => handleMetodoChange("custom")}
          className={`rounded-xl p-3 text-center border transition-all ${
            metodo === "custom"
              ? "bg-primary/15 border-primary text-primary font-bold"
              : "border-border/60 hover:bg-muted text-muted-foreground"
          }`}
        >
          <span className="block text-xs">Personalizado</span>
          <span className="block text-[10px] opacity-75">Tus reglas</span>
        </button>
      </div>

      {/* Barras de distribución */}
      <div className="space-y-4 rounded-xl bg-muted/40 p-4">
        <div className="space-y-1">
          <div className="flex justify-between text-xs font-semibold">
            <span className="text-chart-1">Necesidades básicas</span>
            <span>{necesidades}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={necesidades}
            disabled={metodo !== "custom"}
            onChange={(e) => setNecesidades(Number(e.target.value))}
            className="w-full accent-chart-1 cursor-pointer disabled:opacity-50"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-xs font-semibold">
            <span className="text-chart-4">Deseos y estilo de vida</span>
            <span>{deseos}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={deseos}
            disabled={metodo !== "custom"}
            onChange={(e) => setDeseos(Number(e.target.value))}
            className="w-full accent-chart-4 cursor-pointer disabled:opacity-50"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-xs font-semibold">
            <span className="text-positive">Ahorro y deuda</span>
            <span>{ahorro}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={ahorro}
            disabled={metodo !== "custom"}
            onChange={(e) => setAhorro(Number(e.target.value))}
            className="w-full accent-positive cursor-pointer disabled:opacity-50"
          />
        </div>
      </div>

      {!sumaValida && (
        <p className="text-xs font-semibold text-negative">
          La suma debe ser 100% (actualmente {sumaPct}%).
        </p>
      )}

      {error && <p className="text-xs font-semibold text-negative">{error}</p>}

      <div className="flex items-center justify-end gap-2 pt-2">
        {onCancelar && (
          <button
            type="button"
            onClick={onCancelar}
            className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-muted"
          >
            Ahora no
          </button>
        )}
        <button
          type="button"
          onClick={handleGenerar}
          disabled={!sumaValida || cargando}
          className="flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-extrabold text-primary-foreground shadow-sm hover:bg-primary/90 transition-all disabled:opacity-50 disabled:pointer-events-none"
        >
          {cargando ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
          Generar presupuesto
        </button>
      </div>
    </div>
  );
}

function LineaEditable({
  nombre,
  valor,
  sinHistorial,
  onChange,
}: {
  nombre: string;
  valor: string;
  sinHistorial?: boolean;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-border/60 px-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-semibold">{nombre}</p>
        {sinHistorial && <p className="text-[10px] text-muted-foreground">Sin historial -- reparto en partes iguales</p>}
      </div>
      <input
        type="number"
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        className="w-24 shrink-0 rounded-md border border-border bg-card px-2 py-1 text-right text-xs tabular"
      />
    </div>
  );
}
