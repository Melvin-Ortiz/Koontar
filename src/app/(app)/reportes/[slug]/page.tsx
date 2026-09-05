import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { definicionReporte, rangoDesdePreset, rangoValido, type PresetRango, type SlugReporte } from "@/lib/reportes";
import { getDatosReporte } from "@/lib/queries/reportes";
import { getZonaHorariaEspacio } from "@/lib/queries/espacio";
import { hoyEnZona } from "@/lib/zona-horaria";
import { ReporteClient } from "./reporte-client";

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ desde?: string; hasta?: string; preset?: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const definicion = definicionReporte(slug);
  return { title: definicion ? definicion.titulo : "Reporte" };
}

const PRESETS_VALIDOS: PresetRango[] = ["mes-actual", "mes-anterior", "trimestre", "anio", "12-meses"];

/**
 * Un reporte cualquiera de §5.14.
 *
 * El rango vive en la URL y no en estado de cliente, a propósito: así un
 * reporte con su filtro puesto es un enlace que se puede compartir, guardar en
 * marcadores o abrir en otra pestaña. Un selector que solo existe en memoria
 * obliga a rehacer el filtro cada vez que se entra.
 */
export default async function ReportePage({ params, searchParams }: Props) {
  const { slug } = await params;
  const definicion = definicionReporte(slug);
  if (!definicion) notFound();

  const sp = await searchParams;

  // Precedencia: un rango explícito manda sobre el preset, y ambos sobre el
  // valor por defecto. Un rango inválido (invertido, malformado, o inyectado a
  // mano en la URL) NO se corrige en silencio: se cae al preset por defecto,
  // que es visible en el selector.
  const preset: PresetRango = PRESETS_VALIDOS.includes(sp.preset as PresetRango)
    ? (sp.preset as PresetRango)
    : "mes-actual";

  const rangoExplicito =
    sp.desde && sp.hasta ? { desde: sp.desde, hasta: sp.hasta } : null;

  // "Este mes" es el mes en la zona del ESPACIO, no en UTC: el día 31 a las
  // 20:00 en RD, UTC ya cree que empezó el siguiente.
  const zona = await getZonaHorariaEspacio();

  const rango =
    rangoExplicito && rangoValido(rangoExplicito)
      ? rangoExplicito
      : rangoDesdePreset(preset, hoyEnZona(zona));

  const datos = await getDatosReporte(slug as SlugReporte, rango);

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <Link
          href="/reportes"
          aria-label="Volver a reportes"
          className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <div className="min-w-0">
          <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">
            {definicion.titulo}
          </h1>
          <p className="text-sm text-muted-foreground">{definicion.pregunta}</p>
        </div>
      </div>

      {datos ? (
        <ReporteClient datos={datos} presetActivo={rangoExplicito ? null : preset} />
      ) : (
        <p className="text-sm text-muted-foreground">
          No se pudo construir el reporte. Comprueba que tu espacio esté configurado.
        </p>
      )}
    </div>
  );
}
