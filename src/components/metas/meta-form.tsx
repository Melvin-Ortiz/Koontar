"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Camera,
  Bell,
  PieChart,
  Target,
  Flag,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Field } from "@/components/ui/input";
import { Textarea } from "@/components/ui/select";
import { Segmented } from "@/components/ui/segmented";
import { Badge } from "@/components/ui/badge";
import { Money } from "@/components/ui/money";
import { DynamicIcon } from "@/components/ui/icon";
import { MetaImagen } from "./meta-imagen";
import { GaleriaImagenes } from "./galeria-imagenes";
import { cn } from "@/lib/utils";
import {
  categoriasMeta,
  galeriaImagenesBase,
  type Objetivo,
  type CategoriaMeta,
  type PrioridadMeta,
} from "@/lib/demo-data";

const COLORES_DISPONIBLES = [
  "chart-1", "chart-2", "chart-3", "chart-4",
  "chart-5", "chart-6", "chart-7", "chart-8",
];

const ICONOS_DISPONIBLES = [
  "Home", "Plane", "GraduationCap", "Laptop", "Car",
  "Shield", "HeartPulse", "Trophy", "Gift", "PiggyBank",
  "Sparkles", "Star", "Target", "Flag",
];

interface MetaFormData {
  nombre: string;
  descripcion: string;
  objetivo: string;
  fechaObjetivo: string;
  aportesMensuales: string;
  imagen: string;
  icono: string;
  color: string;
  categoria: CategoriaMeta;
  prioridad: PrioridadMeta;
  recordatorios: boolean;
  incluirPatrimonio: boolean;
}

function initialData(meta?: Objetivo): MetaFormData {
  return {
    nombre: meta?.nombre ?? "",
    descripcion: meta?.descripcion ?? "",
    objetivo: meta?.objetivo ? String(meta.objetivo) : "",
    fechaObjetivo: meta?.fechaObjetivo ?? "",
    aportesMensuales: meta?.aportesMensuales ? String(meta.aportesMensuales) : "",
    imagen: meta?.imagen ?? "",
    icono: meta?.icono ?? "Target",
    color: meta?.color ?? "chart-1",
    categoria: meta?.categoria ?? "otro",
    prioridad: meta?.prioridad ?? "media",
    recordatorios: meta?.recordatorios ?? false,
    incluirPatrimonio: meta?.incluirPatrimonio ?? false,
  };
}

/**
 * Formulario reutilizable para crear y editar metas.
 * Normal: una sola página con campos esenciales.
 * Avanzado: multi-step wizard (3 pasos: Información, Detalles, Revisión).
 */
export function MetaForm({
  meta,
  onGuardar,
}: {
  meta?: Objetivo;
  onGuardar?: (data: MetaFormData) => void;
}) {
  const router = useRouter();
  const esEdicion = !!meta;
  const [modoForm, setModoForm] = useState<"simple" | "avanzado">("simple");
  const [paso, setPaso] = useState(1);
  const [data, setData] = useState(() => initialData(meta));
  const [galeriaOpen, setGaleriaOpen] = useState(false);
  const [imagenesUsuario, setImagenesUsuario] = useState<string[]>([]);
  const [errores, setErrores] = useState<Record<string, string>>({});

  const set = useCallback(
    <K extends keyof MetaFormData>(key: K, val: MetaFormData[K]) =>
      setData((prev) => ({ ...prev, [key]: val })),
    [],
  );

  const validar = (): boolean => {
    const e: Record<string, string> = {};
    if (!data.nombre.trim()) e.nombre = "El nombre es requerido";
    if (!data.objetivo || Number(data.objetivo) <= 0)
      e.objetivo = "La meta total debe ser mayor a 0";
    setErrores(e);
    return Object.keys(e).length === 0;
  };

  const guardar = () => {
    if (!validar()) return;
    onGuardar?.(data);
    router.push("/metas");
  };

  const siguientePaso = () => {
    if (paso === 1 && !data.nombre.trim()) {
      setErrores({ nombre: "El nombre es requerido" });
      return;
    }
    setErrores({});
    setPaso((p) => Math.min(3, p + 1));
  };

  // ──────── Renderizado Normal ────────
  const renderNormal = () => (
    <div className="space-y-5">
      {/* Imagen */}
      <div className="flex flex-col items-center gap-3">
        <button
          type="button"
          onClick={() => setGaleriaOpen(true)}
          className="group relative"
        >
          <MetaImagen
            imagenId={data.imagen}
            icono={data.icono}
            color={data.color}
            size="lg"
          />
          <span className="absolute -bottom-1 -right-1 flex size-7 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md transition-transform group-hover:scale-110">
            <Camera className="size-3.5" />
          </span>
        </button>
      </div>

      {/* Nombre */}
      <Field label="Nombre de la meta *">
        <Input
          placeholder="Ej: Ahorro Casa"
          value={data.nombre}
          onChange={(e) => set("nombre", e.target.value)}
          className={errores.nombre ? "border-negative" : ""}
        />
        {errores.nombre && (
          <span className="text-xs text-negative">{errores.nombre}</span>
        )}
      </Field>

      {/* Meta total */}
      <Field label="Meta total *">
        <div className="relative">
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-extrabold text-muted-foreground">
            RD$
          </span>
          <Input
            inputMode="decimal"
            placeholder="0.00"
            value={data.objetivo}
            onChange={(e) =>
              set("objetivo", e.target.value.replace(/[^0-9.]/g, ""))
            }
            className={cn("pl-14", errores.objetivo ? "border-negative" : "")}
          />
        </div>
        {errores.objetivo && (
          <span className="text-xs text-negative">{errores.objetivo}</span>
        )}
      </Field>

      {/* Fecha objetivo + Aporte mensual */}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Fecha objetivo">
          <Input
            type="date"
            value={data.fechaObjetivo}
            onChange={(e) => set("fechaObjetivo", e.target.value)}
          />
        </Field>
        <Field label="Aporte mensual">
          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground">
              RD$
            </span>
            <Input
              inputMode="decimal"
              placeholder="0.00"
              value={data.aportesMensuales}
              onChange={(e) =>
                set("aportesMensuales", e.target.value.replace(/[^0-9.]/g, ""))
              }
              className="pl-12"
            />
          </div>
        </Field>
      </div>

      {/* Ícono y color */}
      <div className="space-y-3">
        <p className="text-sm font-semibold">Ícono y color</p>
        <div className="flex flex-wrap gap-2">
          {ICONOS_DISPONIBLES.slice(0, 8).map((ic) => (
            <button
              key={ic}
              type="button"
              onClick={() => set("icono", ic)}
              className={cn(
                "flex size-10 items-center justify-center rounded-xl border-2 transition-all",
                data.icono === ic
                  ? "border-primary bg-primary-subtle scale-105"
                  : "border-transparent bg-muted hover:bg-muted/80",
              )}
            >
              <DynamicIcon name={ic} className="size-5" />
            </button>
          ))}
          <button
            type="button"
            className="flex size-10 items-center justify-center rounded-xl border-2 border-transparent bg-muted text-muted-foreground hover:bg-muted/80"
          >
            …
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {COLORES_DISPONIBLES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => set("color", c)}
              className={cn(
                "size-8 rounded-full transition-all",
                data.color === c
                  ? "ring-2 ring-offset-2 ring-offset-background scale-110"
                  : "hover:scale-105",
              )}
              style={{
                background: `var(--${c})`,
                ...(data.color === c
                  ? { ringColor: `var(--${c})` }
                  : {}),
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );

  // ──────── Renderizado Avanzado Step 1: Información ────────
  const renderPaso1 = () => (
    <div className="space-y-5">
      <Card className="p-4 space-y-4">
        <h3 className="text-sm font-bold">Información básica</h3>

        <Field label="Nombre de la meta *">
          <Input
            placeholder="Ej: Ahorro Casa"
            value={data.nombre}
            onChange={(e) => set("nombre", e.target.value)}
            className={errores.nombre ? "border-negative" : ""}
          />
          {errores.nombre && (
            <span className="text-xs text-negative">{errores.nombre}</span>
          )}
        </Field>

        <Field label="Descripción (opcional)">
          <Textarea
            placeholder="Añade una descripción para tu meta..."
            value={data.descripcion}
            onChange={(e) => set("descripcion", e.target.value)}
            maxLength={150}
          />
          <span className="text-right text-[11px] text-muted-foreground">
            {data.descripcion.length}/150
          </span>
        </Field>
      </Card>

      {/* Ícono y color */}
      <Card className="p-4 space-y-3">
        <h3 className="text-sm font-bold">Ícono y color</h3>
        <div className="flex flex-wrap gap-2">
          {ICONOS_DISPONIBLES.map((ic) => (
            <button
              key={ic}
              type="button"
              onClick={() => set("icono", ic)}
              className={cn(
                "flex size-10 items-center justify-center rounded-xl border-2 transition-all",
                data.icono === ic
                  ? "border-primary bg-primary-subtle scale-105"
                  : "border-transparent bg-muted hover:bg-muted/80",
              )}
            >
              <DynamicIcon name={ic} className="size-5" />
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {COLORES_DISPONIBLES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => set("color", c)}
              className={cn(
                "size-8 rounded-full transition-all",
                data.color === c
                  ? "ring-2 ring-offset-2 ring-offset-background scale-110"
                  : "hover:scale-105",
              )}
              style={{ background: `var(--${c})` }}
            />
          ))}
        </div>

        {/* Imagen */}
        <button
          type="button"
          onClick={() => setGaleriaOpen(true)}
          className="flex w-full items-center gap-3 rounded-xl border border-dashed border-border bg-muted/50 p-3 text-sm font-semibold text-muted-foreground transition-colors hover:border-primary hover:text-primary"
        >
          <MetaImagen
            imagenId={data.imagen}
            icono={data.icono}
            color={data.color}
            size="sm"
          />
          {data.imagen ? "Cambiar imagen" : "Elegir imagen de portada"}
        </button>
      </Card>
    </div>
  );

  // ──────── Renderizado Avanzado Step 2: Detalles ────────
  const renderPaso2 = () => (
    <div className="space-y-5">
      <Card className="p-4 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Categoría *">
            <select
              value={data.categoria}
              onChange={(e) => set("categoria", e.target.value as CategoriaMeta)}
              className="h-11 w-full appearance-none rounded-xl border border-input bg-card pl-3.5 pr-9 text-sm font-medium"
            >
              {categoriasMeta.map((c) => (
                <option key={c.valor} value={c.valor}>
                  {c.etiqueta}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Prioridad">
            <select
              value={data.prioridad}
              onChange={(e) =>
                set("prioridad", e.target.value as PrioridadMeta)
              }
              className="h-11 w-full appearance-none rounded-xl border border-input bg-card pl-3.5 pr-9 text-sm font-medium"
            >
              <option value="alta">🔴 Alta</option>
              <option value="media">🟡 Media</option>
              <option value="baja">🟢 Baja</option>
            </select>
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Meta total *">
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground">
                RD$
              </span>
              <Input
                inputMode="decimal"
                placeholder="0.00"
                value={data.objetivo}
                onChange={(e) =>
                  set("objetivo", e.target.value.replace(/[^0-9.]/g, ""))
                }
                className={cn("pl-12", errores.objetivo ? "border-negative" : "")}
              />
            </div>
          </Field>
          <Field label="Fecha objetivo">
            <Input
              type="date"
              value={data.fechaObjetivo}
              onChange={(e) => set("fechaObjetivo", e.target.value)}
            />
          </Field>
        </div>
      </Card>

      <Card className="p-4 space-y-4">
        {/* Toggles */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="size-4 text-muted-foreground" />
            <span className="text-sm font-semibold">
              Recordatorios de aportes
            </span>
          </div>
          <button
            type="button"
            onClick={() => set("recordatorios", !data.recordatorios)}
            className={cn(
              "relative h-6 w-11 rounded-full transition-colors",
              data.recordatorios ? "bg-primary" : "bg-muted",
            )}
          >
            <span
              className={cn(
                "absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow-sm transition-transform",
                data.recordatorios && "translate-x-5",
              )}
            />
          </button>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PieChart className="size-4 text-muted-foreground" />
            <span className="text-sm font-semibold">
              Incluir en análisis de patrimonio
            </span>
          </div>
          <button
            type="button"
            onClick={() => set("incluirPatrimonio", !data.incluirPatrimonio)}
            className={cn(
              "relative h-6 w-11 rounded-full transition-colors",
              data.incluirPatrimonio ? "bg-primary" : "bg-muted",
            )}
          >
            <span
              className={cn(
                "absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow-sm transition-transform",
                data.incluirPatrimonio && "translate-x-5",
              )}
            />
          </button>
        </div>

        {/* Aporte mensual */}
        <Field label="Aporte mensual sugerido">
          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground">
              RD$
            </span>
            <Input
              inputMode="decimal"
              placeholder="0.00"
              value={data.aportesMensuales}
              onChange={(e) =>
                set("aportesMensuales", e.target.value.replace(/[^0-9.]/g, ""))
              }
              className="pl-12"
            />
          </div>
        </Field>
      </Card>
    </div>
  );

  // ──────── Renderizado Avanzado Step 3: Revisión ────────
  const renderPaso3 = () => {
    const catObj = categoriasMeta.find((c) => c.valor === data.categoria);
    return (
      <div className="space-y-4">
        <Card className="p-4">
          <h3 className="mb-3 text-sm font-bold">Revisión de tu meta</h3>
          <div className="flex items-center gap-4">
            <MetaImagen
              imagenId={data.imagen}
              icono={data.icono}
              color={data.color}
              size="lg"
            />
            <div>
              <p className="text-base font-bold">{data.nombre || "Sin nombre"}</p>
              {data.descripcion && (
                <p className="text-xs text-muted-foreground">
                  {data.descripcion}
                </p>
              )}
              <div className="mt-1 flex gap-1.5">
                {catObj && <Badge size="sm">{catObj.etiqueta}</Badge>}
                <Badge
                  size="sm"
                  variant={
                    data.prioridad === "alta"
                      ? "negative"
                      : data.prioridad === "media"
                        ? "caution"
                        : "positive"
                  }
                >
                  <Flag className="size-3" />
                  {data.prioridad}
                </Badge>
              </div>
            </div>
          </div>
        </Card>

        <Card className="divide-y divide-border p-0">
          {[
            ["Meta total", data.objetivo ? `RD$ ${Number(data.objetivo).toLocaleString("es-DO")}` : "—"],
            ["Fecha objetivo", data.fechaObjetivo || "Sin fecha"],
            ["Aporte mensual", data.aportesMensuales ? `RD$ ${Number(data.aportesMensuales).toLocaleString("es-DO")}` : "—"],
            ["Recordatorios", data.recordatorios ? "Sí" : "No"],
            ["Incluir en patrimonio", data.incluirPatrimonio ? "Sí" : "No"],
          ].map(([label, value]) => (
            <div
              key={label}
              className="flex items-center justify-between px-4 py-3"
            >
              <span className="text-sm text-muted-foreground">{label}</span>
              <span className="text-sm font-semibold">{value}</span>
            </div>
          ))}
        </Card>

        {/* Cálculo automático */}
        {data.objetivo && data.aportesMensuales && Number(data.aportesMensuales) > 0 && (
          <Card className="border-positive/25 bg-positive-subtle p-4">
            <p className="text-sm font-semibold text-positive">
              💡 Con aportes de RD${" "}
              {Number(data.aportesMensuales).toLocaleString("es-DO")} mensuales,
              alcanzarás tu meta en aproximadamente{" "}
              {Math.ceil(Number(data.objetivo) / Number(data.aportesMensuales))}{" "}
              meses.
            </p>
          </Card>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => (paso > 1 && modoForm === "avanzado" ? setPaso(paso - 1) : router.back())}
          className="flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="size-4" />
          {paso > 1 ? "Atrás" : ""}
        </button>
        <h1 className="text-base font-bold">
          {esEdicion ? "Editar meta" : "Crear nueva meta"}
        </h1>
        {modoForm === "simple" ? (
          <button
            type="button"
            onClick={guardar}
            className="text-sm font-bold text-primary hover:underline"
          >
            Guardar
          </button>
        ) : (
          <span className="w-12" /> // spacer
        )}
      </div>

      {/* Toggle Normal/Avanzado */}
      <Segmented
        opciones={[
          { valor: "simple" as const, etiqueta: "Normal" },
          { valor: "avanzado" as const, etiqueta: "Avanzado" },
        ]}
        valor={modoForm}
        onChange={(v) => {
          setModoForm(v);
          setPaso(1);
        }}
        size="sm"
      />

      {/* Step indicator (solo avanzado) */}
      {modoForm === "avanzado" && (
        <div className="flex items-center justify-center gap-2">
          {[
            { n: 1, label: "Información" },
            { n: 2, label: "Detalles" },
            { n: 3, label: "Revisión" },
          ].map(({ n, label }) => (
            <div key={n} className="flex items-center gap-1.5">
              <span
                className={cn(
                  "flex size-7 items-center justify-center rounded-full text-xs font-bold transition-colors",
                  paso === n
                    ? "bg-primary text-primary-foreground"
                    : paso > n
                      ? "bg-positive text-positive-foreground"
                      : "bg-muted text-muted-foreground",
                )}
              >
                {paso > n ? <Check className="size-3.5" /> : n}
              </span>
              <span
                className={cn(
                  "text-xs font-semibold",
                  paso === n ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {label}
              </span>
              {n < 3 && (
                <div className="mx-1 h-px w-6 bg-border" />
              )}
            </div>
          ))}
        </div>
      )}

      {/* Contenido */}
      {modoForm === "simple" ? (
        renderNormal()
      ) : paso === 1 ? (
        renderPaso1()
      ) : paso === 2 ? (
        renderPaso2()
      ) : (
        renderPaso3()
      )}

      {/* Botones de navegación / submit */}
      <div className="pb-4">
        {modoForm === "avanzado" ? (
          <div className="flex gap-3">
            {paso > 1 && (
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => setPaso((p) => p - 1)}
              >
                <ChevronLeft className="size-4" />
                Anterior
              </Button>
            )}
            {paso < 3 ? (
              <Button className="flex-1" onClick={siguientePaso}>
                Siguiente
                <ChevronRight className="size-4" />
              </Button>
            ) : (
              <Button className="flex-1" onClick={guardar}>
                <Check className="size-4" />
                {esEdicion ? "Guardar cambios" : "Crear meta"}
              </Button>
            )}
          </div>
        ) : (
          <Button className="w-full" onClick={guardar}>
            <Check className="size-4" />
            {esEdicion ? "Guardar cambios" : "Crear meta"}
          </Button>
        )}
      </div>

      {/* Galería de imágenes */}
      <GaleriaImagenes
        open={galeriaOpen}
        onOpenChange={setGaleriaOpen}
        valorActual={data.imagen}
        onSeleccionar={(id) => set("imagen", id)}
        imagenesUsuario={imagenesUsuario}
        onAgregarImagenUsuario={(url) =>
          setImagenesUsuario((prev) => [...prev, url])
        }
      />
    </div>
  );
}
