"use client";

import { useState } from "react";
import { Download, Loader2, FileSpreadsheet, Check } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { exportarTodoCsvAction, type ArchivoExportado } from "./actions";

/**
 * Descarga los datos del usuario en CSV, una hoja por entidad.
 *
 * Los archivos se construyen en el servidor y se entregan como texto; aquí solo
 * se envuelven en un Blob y se dispara la descarga. No se genera una URL en el
 * servidor a propósito: sería un enlace con las finanzas de alguien dentro,
 * fácil de compartir sin querer.
 */
function descargar(archivo: ArchivoExportado) {
  // `text/csv;charset=utf-8` + el BOM que ya trae el contenido hacen que Excel
  // abra los acentos correctamente en Windows.
  const blob = new Blob([archivo.csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = archivo.nombre;
  document.body.appendChild(enlace);
  enlace.click();
  document.body.removeChild(enlace);
  // Liberar el objeto: sin esto el Blob queda retenido hasta recargar.
  URL.revokeObjectURL(url);
}

export function ExportarDatosTile() {
  const [abierto, setAbierto] = useState(false);
  const [estado, setEstado] = useState<"inicial" | "generando" | "listo" | "error">("inicial");
  const [error, setError] = useState<string | null>(null);
  const [archivos, setArchivos] = useState<ArchivoExportado[]>([]);
  const [descargados, setDescargados] = useState<Set<string>>(new Set());

  async function generar() {
    setEstado("generando");
    setError(null);

    const res = await exportarTodoCsvAction();

    if (!res.ok) {
      setEstado("error");
      setError(res.error);
      return;
    }

    setArchivos(res.archivos);
    setDescargados(new Set());
    setEstado("listo");
  }

  function descargarUno(archivo: ArchivoExportado) {
    descargar(archivo);
    setDescargados((previos) => new Set(previos).add(archivo.clave));
  }

  function descargarTodo() {
    // Secuencial con una pausa mínima entre archivos: los navegadores tratan
    // varias descargas disparadas en el mismo tick como "descargas múltiples" y
    // bloquean todas menos la primera.
    const conDatos = archivos.filter((a) => a.filas > 0);
    conDatos.forEach((archivo, i) => {
      setTimeout(() => descargarUno(archivo), i * 350);
    });
  }

  const totalFilas = archivos.reduce((suma, a) => suma + a.filas, 0);
  const conDatos = archivos.filter((a) => a.filas > 0);

  return (
    <Sheet open={abierto} onOpenChange={setAbierto}>
      <SheetTrigger className="flex flex-col items-start gap-2 rounded-2xl border border-border bg-card p-3.5 text-left shadow-sm transition-colors hover:bg-muted/40">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--chart-3)] text-white">
          <Download className="size-4" />
        </span>
        <span className="min-w-0">
          <span className="block text-[13px] font-bold leading-tight">Exportar datos</span>
          <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
            Movimientos, cuentas, deudas, metas y presupuesto
          </span>
        </span>
      </SheetTrigger>

      <SheetContent
        title="Exportar datos"
        description="Una hoja de cálculo por cada tipo de dato. Son tuyos: puedes llevártelos cuando quieras."
      >
        <div className="space-y-3 pb-2">
          {estado === "inicial" && (
            <button
              type="button"
              onClick={generar}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-bold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
            >
              <FileSpreadsheet className="size-4" />
              Preparar mis archivos
            </button>
          )}

          {estado === "generando" && (
            <p className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Reuniendo tus datos…
            </p>
          )}

          {estado === "error" && (
            <div className="space-y-3">
              <p className="rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-2.5 text-sm font-semibold text-destructive">
                {error}
              </p>
              <button
                type="button"
                onClick={generar}
                className="h-11 w-full rounded-xl border border-border bg-card text-sm font-bold"
              >
                Reintentar
              </button>
            </div>
          )}

          {estado === "listo" && (
            <>
              {totalFilas === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Todavía no hay nada que exportar. Registra tu primer movimiento y vuelve.
                </p>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={descargarTodo}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-bold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
                  >
                    <Download className="size-4" />
                    Descargar todo ({conDatos.length}{" "}
                    {conDatos.length === 1 ? "archivo" : "archivos"})
                  </button>

                  <ul className="space-y-2">
                    {archivos.map((a) => {
                      const vacio = a.filas === 0;
                      return (
                        <li
                          key={a.clave}
                          className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold">{a.etiqueta}</p>
                            <p className="text-[11px] text-muted-foreground">
                              {vacio
                                ? "Sin registros"
                                : `${a.filas} ${a.filas === 1 ? "fila" : "filas"}`}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => descargarUno(a)}
                            disabled={vacio}
                            className="flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-[11px] font-bold transition-colors hover:bg-muted disabled:opacity-40"
                          >
                            {descargados.has(a.clave) ? (
                              <>
                                <Check className="size-3.5 text-positive" />
                                Descargado
                              </>
                            ) : (
                              <>
                                <Download className="size-3.5" />
                                CSV
                              </>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
