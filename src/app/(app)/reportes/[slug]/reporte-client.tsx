"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useState } from "react";
import { Download, Info } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { cn } from "@/lib/utils";
import { formatMoney } from "@/lib/format";
import { construirCsv, conBomUtf8 } from "@/lib/exportar-csv";
import type { DatosReporte } from "@/lib/queries/reportes";
import type { PresetRango } from "@/lib/reportes";

const PRESETS: { valor: PresetRango; etiqueta: string }[] = [
  { valor: "mes-actual", etiqueta: "Este mes" },
  { valor: "mes-anterior", etiqueta: "Mes pasado" },
  { valor: "trimestre", etiqueta: "Trimestre" },
  { valor: "anio", etiqueta: "Año" },
  { valor: "12-meses", etiqueta: "12 meses" },
];

/**
 * El cuerpo de cualquier reporte de §5.14.
 *
 * Es UNO para los diez a propósito. §5.14 remata su tabla con una regla —"todo
 * reporte es exportable y filtrable por rango"— que con diez componentes se
 * implementa diez veces y se rompe en el undécimo. Aquí el rango y la
 * exportación existen antes que cualquier reporte concreto, así que ninguno
 * puede nacer sin ellos.
 *
 * Lo que cambia entre reportes son los datos y el tipo de gráfico, y eso viaja
 * en `DatosReporte`.
 */
export function ReporteClient({
  datos,
  presetActivo,
}: {
  datos: DatosReporte;
  presetActivo: PresetRango | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [descargando, setDescargando] = useState(false);

  function aplicarPreset(preset: PresetRango) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("preset", preset);
    // Un preset sustituye al rango explícito; dejar los dos daría un selector
    // que dice una cosa y una tabla que muestra otra.
    params.delete("desde");
    params.delete("hasta");
    router.push(`${pathname}?${params.toString()}`);
  }

  function exportar() {
    setDescargando(true);
    try {
      // El CSV se arma con las MISMAS filas que se están viendo. No se vuelve a
      // consultar: si el archivo saliera de una segunda consulta, podría no
      // coincidir con lo que el usuario tiene delante.
      const csv = conBomUtf8(
        construirCsv(
          datos.columnas,
          datos.filas.map((fila) => fila.map((celda) => celda ?? "")),
        ),
      );
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const enlace = document.createElement("a");
      enlace.href = url;
      enlace.download = `koontar-${datos.slug}-${datos.rango.desde}_${datos.rango.hasta}.csv`;
      document.body.appendChild(enlace);
      enlace.click();
      document.body.removeChild(enlace);
      URL.revokeObjectURL(url);
    } finally {
      setDescargando(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Rango */}
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {PRESETS.map((p) => (
          <button
            key={p.valor}
            onClick={() => aplicarPreset(p.valor)}
            className={cn(
              "shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition-colors",
              presetActivo === p.valor
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:bg-muted",
            )}
          >
            {p.etiqueta}
          </button>
        ))}
      </div>

      <p className="text-xs text-muted-foreground">
        Del {datos.rango.desde} al {datos.rango.hasta}
      </p>

      {/* Cifras destacadas */}
      {datos.destacados.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {datos.destacados.map((d) => (
            <Card key={d.etiqueta} className="p-3.5">
              <p className="truncate text-xs font-medium text-muted-foreground">{d.etiqueta}</p>
              {d.tipo === "dinero" ? (
                <Money monto={d.valor} decimales={false} className="text-lg font-extrabold" />
              ) : (
                <p className="truncate text-lg font-extrabold">{d.valor}</p>
              )}
            </Card>
          ))}
        </div>
      )}

      {datos.aviso && (
        <Card className="flex items-start gap-3 border-border/60 bg-muted/40 p-4 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0 text-primary" />
          <span>{datos.aviso}</span>
        </Card>
      )}

      {/* Gráfico */}
      {datos.serie && datos.serie.length > 0 && (
        <Card className="p-4 sm:p-5">
          <GraficoReporte datos={datos} />
        </Card>
      )}

      {/* Tabla + exportación */}
      {datos.filas.length > 0 && (
        <Card className="p-0">
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
            <h2 className="text-[15px] font-bold">Detalle</h2>
            <button
              onClick={exportar}
              disabled={descargando}
              className="flex shrink-0 items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-muted disabled:opacity-50"
            >
              <Download className="size-3.5" />
              Exportar CSV
            </button>
          </div>

          {/*
            La tabla desborda a lo ancho en cuanto tiene seis columnas y el
            viewport son 320 px. Se le da su propio contenedor con scroll: la
            regla del proyecto es que el contenido ancho se desplaza dentro de sí
            mismo, nunca la página entera.
          */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  {datos.columnas.map((c) => (
                    <th
                      key={c}
                      className="whitespace-nowrap px-4 py-2.5 text-xs font-bold text-muted-foreground"
                    >
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {datos.filas.map((fila, i) => (
                  <tr key={i}>
                    {fila.map((celda, j) => (
                      <td key={j} className="whitespace-nowrap px-4 py-2.5">
                        {/* Una celda vacía se marca con un guion: una celda en
                            blanco no distingue "no hay dato" de "hay un cero". */}
                        {celda === null || celda === "" ? (
                          <span className="text-muted-foreground">—</span>
                        ) : (
                          celda
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

const EJE = { fontSize: 11, fill: "var(--muted-foreground)" } as const;
const REJILLA = "color-mix(in oklch, var(--foreground) 8%, transparent)";
const TOOLTIP = {
  background: "var(--popover)",
  border: "1px solid var(--border)",
  borderRadius: "0.75rem",
  fontSize: "12px",
} as const;

function GraficoReporte({ datos }: { datos: DatosReporte }) {
  const data = datos.serie ?? [];
  const formato = (v: unknown) =>
    formatMoney(typeof v === "number" ? v : 0, "DOP", { decimales: false });
  const formatoEje = (v: number) =>
    formatMoney(v, "DOP", { decimales: false, compacto: true });

  const comun = (
    <>
      <CartesianGrid stroke={REJILLA} strokeDasharray="3 4" vertical={false} />
      <XAxis dataKey="clave" tickLine={false} axisLine={false} tick={EJE} />
      <YAxis tickLine={false} axisLine={false} width={44} tick={EJE} tickFormatter={formatoEje} />
      <Tooltip formatter={formato} contentStyle={TOOLTIP} labelStyle={{ fontWeight: 700 }} />
    </>
  );

  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        {datos.tipoGrafico === "linea" ? (
          <LineChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
            {comun}
            <Line type="monotone" dataKey="valor" stroke="var(--chart-1)" strokeWidth={2} dot={false} />
            {/* `connectNulls` a false: los primeros puntos no tienen media móvil
                y unirlos dibujaría una línea que no existe. */}
            <Line
              type="monotone"
              dataKey="media"
              stroke="var(--chart-3)"
              strokeWidth={2}
              strokeDasharray="4 4"
              dot={false}
              connectNulls={false}
            />
          </LineChart>
        ) : datos.tipoGrafico === "area" ? (
          <AreaChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
            {comun}
            <Area type="monotone" dataKey="valor" stroke="var(--primary)" fill="var(--primary)" fillOpacity={0.18} />
          </AreaChart>
        ) : (
          <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
            {comun}
            <Bar dataKey="valor" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
            {data.some((p) => p.valor2 !== undefined) && (
              <Bar dataKey="valor2" fill="var(--chart-3)" radius={[4, 4, 0, 0]} />
            )}
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
