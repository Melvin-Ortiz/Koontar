"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { exportarMovimientosCsvAction } from "./actions";

/**
 * Descarga los movimientos del usuario en CSV.
 *
 * El archivo se construye en el servidor y se entrega como texto; aquí solo se
 * envuelve en un Blob y se dispara la descarga. No se genera una URL en el
 * servidor a propósito: sería un enlace con los movimientos de alguien dentro,
 * fácil de compartir sin querer.
 */
export function ExportarDatosTile() {
  const [estado, setEstado] = useState<"listo" | "generando" | "error">("listo");
  const [mensaje, setMensaje] = useState<string | null>(null);

  async function exportar() {
    setEstado("generando");
    setMensaje(null);

    const res = await exportarMovimientosCsvAction();

    if (!res.ok) {
      setEstado("error");
      setMensaje(res.error);
      return;
    }

    if (res.filas === 0) {
      setEstado("listo");
      setMensaje("Todavía no tienes movimientos que exportar.");
      return;
    }

    // `text/csv;charset=utf-8` + el BOM que ya trae el contenido hacen que
    // Excel abra los acentos correctamente en Windows.
    const blob = new Blob([res.csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = res.nombre;
    document.body.appendChild(enlace);
    enlace.click();
    document.body.removeChild(enlace);
    // Liberar el objeto: sin esto el Blob queda retenido hasta recargar.
    URL.revokeObjectURL(url);

    setEstado("listo");
    setMensaje(`${res.filas} movimiento${res.filas === 1 ? "" : "s"} exportado${res.filas === 1 ? "" : "s"}.`);
  }

  return (
    <button
      type="button"
      onClick={exportar}
      disabled={estado === "generando"}
      className="flex flex-col items-start gap-2 rounded-2xl border border-border bg-card p-3.5 text-left shadow-sm transition-colors hover:bg-muted/40 disabled:opacity-60"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--chart-3)] text-white">
        {estado === "generando" ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Download className="size-4" />
        )}
      </span>
      <span className="min-w-0">
        <span className="block text-[13px] font-bold leading-tight">Exportar datos</span>
        <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
          {mensaje ?? "Descarga tus movimientos en CSV"}
        </span>
      </span>
    </button>
  );
}
