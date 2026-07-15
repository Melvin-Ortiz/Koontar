"use client";

import { use, useState } from "react";
import { notFound, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Edit, EllipsisVertical } from "lucide-react";
import { objetivos } from "@/lib/demo-data";
import { useDensity } from "@/components/providers/density-provider";
import { MetaImagen } from "@/components/metas/meta-imagen";
import { MetaDetailResumen } from "@/components/metas/meta-detail-resumen";
import { MetaDetailAportes } from "@/components/metas/meta-detail-aportes";
import { MetaDetailGraficos } from "@/components/metas/meta-detail-graficos";
import { MetaDetailProyecciones } from "@/components/metas/meta-detail-proyecciones";
import { RegistrarAporteSheet } from "@/components/metas/registrar-aporte-sheet";
import { cn } from "@/lib/utils";

/**
 * Detalle de meta.
 * Normal: muestra todas las secciones en scroll continuo.
 * Avanzado: divide en tabs (Resumen, Gráficos, Aportes, Proyecciones).
 */
export default function MetaDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { modo } = useDensity();
  const esAvanzado = modo === "avanzado";

  const meta = objetivos.find((o) => o.id === id);
  if (!meta) return notFound();

  const [tab, setTab] = useState<"resumen" | "graficos" | "aportes" | "proyecciones">("resumen");
  const [sheetAbierto, setSheetAbierto] = useState(false);

  return (
    <div className="space-y-4 pb-20">
      {/* Header (Top Nav) */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => router.back()}
          className="flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Atrás
        </button>
        <div className="flex items-center gap-2">
          <Link
            href={`/metas/${meta.id}/editar`}
            className="flex size-9 items-center justify-center rounded-full bg-muted text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground"
          >
            <Edit className="size-4" />
          </Link>
          <button
            type="button"
            className="flex size-9 items-center justify-center rounded-full bg-muted text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground"
          >
            <EllipsisVertical className="size-4" />
          </button>
        </div>
      </div>

      {/* Meta Header Info */}
      <div className="flex items-center gap-4 py-2">
        <MetaImagen
          imagenId={meta.imagen}
          icono={meta.icono}
          color={meta.color}
          size="lg"
        />
        <div>
          <h1 className="text-xl font-extrabold">{meta.nombre}</h1>
          {meta.descripcion && (
            <p className="mt-1 text-sm text-muted-foreground">
              {meta.descripcion}
            </p>
          )}
        </div>
      </div>

      {/* Tabs (solo en modo avanzado) */}
      {esAvanzado && (
        <div className="-mx-4 overflow-x-auto border-b border-border px-4 pb-0 scrollbar-hide">
          <div className="flex w-max min-w-full gap-6">
            {(["resumen", "graficos", "aportes", "proyecciones"] as const).map(
              (t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={cn(
                    "whitespace-nowrap border-b-2 pb-2.5 text-sm font-bold capitalize transition-colors",
                    tab === t
                      ? "border-primary text-primary"
                      : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t === "graficos" ? "Evolución" : t}
                </button>
              ),
            )}
          </div>
        </div>
      )}

      {/* Contenido (Normal = Scroll, Avanzado = Tabs) */}
      <div className="space-y-6">
        {(!esAvanzado || tab === "resumen") && (
          <MetaDetailResumen meta={meta} esAvanzado={esAvanzado} />
        )}
        {(!esAvanzado || tab === "aportes") && (
          <MetaDetailAportes
            meta={meta}
            esAvanzado={esAvanzado}
            onRegistrar={() => setSheetAbierto(true)}
          />
        )}
        {esAvanzado && tab === "graficos" && (
          <MetaDetailGraficos meta={meta} />
        )}
        {esAvanzado && tab === "proyecciones" && (
          <MetaDetailProyecciones meta={meta} />
        )}
      </div>

      {/* Sheet para registrar aporte */}
      <RegistrarAporteSheet
        meta={meta}
        open={sheetAbierto}
        onOpenChange={setSheetAbierto}
        onRegistrar={(data) => {
          console.log("Aporte registrado:", data);
          // En una app real, aquí se mutaría el estado o llamaría a la API
        }}
      />
    </div>
  );
}
