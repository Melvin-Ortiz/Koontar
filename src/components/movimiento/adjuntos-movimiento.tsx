"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Paperclip, Loader2, X, FileText, Image as ImagenIcono, Upload } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  prepararSubidaAdjunto,
  registrarAdjunto,
  urlFirmadaAdjunto,
  eliminarAdjunto,
  getAdjuntos,
  type AdjuntoDB,
} from "@/lib/queries/adjuntos";
import {
  ACCEPT_ADJUNTOS,
  BUCKET_ADJUNTOS,
  TAMANO_MAXIMO_BYTES,
  TIPOS_PERMITIDOS,
  formatearTamano,
} from "@/lib/adjuntos-config";

/**
 * Adjuntos de un movimiento: facturas, recibos, pólizas.
 *
 * Los bytes suben del navegador DIRECTAMENTE a Supabase Storage, sin pasar por
 * el servidor de Next. Es lo correcto por dos razones: una Server Action tiene
 * un límite de tamaño de cuerpo que una foto de 8 MB revienta, y hacer que el
 * archivo viaje al servidor para que este lo reenvíe a Storage paga el ancho de
 * banda dos veces — en móvil, con datos del usuario.
 *
 * El servidor sí decide la RUTA (`prepararSubidaAdjunto`) y sí registra los
 * metadatos: el cliente nunca elige dónde escribe.
 */
export function AdjuntosMovimiento({
  movimientoId,
  adjuntosIniciales,
}: {
  movimientoId: string;
  adjuntosIniciales?: AdjuntoDB[];
}) {
  const [adjuntos, setAdjuntos] = useState<AdjuntoDB[]>(adjuntosIniciales ?? []);
  const [cargando, setCargando] = useState(adjuntosIniciales === undefined);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (adjuntosIniciales !== undefined) return;
    let vigente = true;
    getAdjuntos(movimientoId)
      .then((lista) => {
        if (vigente) setAdjuntos(lista);
      })
      .catch(() => {
        if (vigente) setError("No se pudieron cargar los adjuntos.");
      })
      .finally(() => {
        if (vigente) setCargando(false);
      });
    return () => {
      vigente = false;
    };
  }, [movimientoId, adjuntosIniciales]);

  async function subir(archivo: File) {
    setError(null);

    // Validar ANTES de subir: descubrir el rechazo tras enviar 10 MB por datos
    // móviles es la peor forma posible de enterarse.
    if (!(TIPOS_PERMITIDOS as readonly string[]).includes(archivo.type)) {
      setError("Solo se admiten imágenes (JPG, PNG, WEBP, HEIC) y PDF.");
      return;
    }
    if (archivo.size > TAMANO_MAXIMO_BYTES) {
      setError(`El archivo pesa ${formatearTamano(archivo.size)}; el máximo son 10 MB.`);
      return;
    }

    setSubiendo(true);

    const preparado = await prepararSubidaAdjunto(
      movimientoId,
      archivo.name,
      archivo.type,
      archivo.size,
    );
    if (!preparado.ok) {
      setError(preparado.error);
      setSubiendo(false);
      return;
    }

    const supabase = createClient();
    const { error: errorSubida } = await supabase.storage
      .from(BUCKET_ADJUNTOS)
      .upload(preparado.ruta, archivo, { contentType: archivo.type, upsert: false });

    if (errorSubida) {
      setError(`No se pudo subir el archivo: ${errorSubida.message}`);
      setSubiendo(false);
      return;
    }

    const registrado = await registrarAdjunto({
      movimientoId,
      ruta: preparado.ruta,
      nombreOriginal: archivo.name,
      tipoMime: archivo.type,
      tamanoBytes: archivo.size,
    });

    if (!registrado.ok) {
      // Los bytes ya están arriba pero no hay fila que los referencie. Se
      // retiran para no dejar basura invisible ocupando la cuota del usuario.
      await supabase.storage.from(BUCKET_ADJUNTOS).remove([preparado.ruta]);
      setError(registrado.error);
      setSubiendo(false);
      return;
    }

    setAdjuntos(await getAdjuntos(movimientoId));
    setSubiendo(false);
    if (inputRef.current) inputRef.current.value = "";
  }

  async function abrir(adjunto: AdjuntoDB) {
    setError(null);
    const res = await urlFirmadaAdjunto(adjunto.id);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    // `noopener` obligatorio: sin él, la pestaña abierta conserva una
    // referencia a `window.opener` sobre el dominio de la app.
    window.open(res.url, "_blank", "noopener,noreferrer");
  }

  function quitar(adjunto: AdjuntoDB) {
    if (!confirm(`¿Quitar "${adjunto.nombre_original}"? El archivo se borra definitivamente.`)) {
      return;
    }
    startTransition(async () => {
      const res = await eliminarAdjunto(adjunto.id);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setAdjuntos((previos) => previos.filter((a) => a.id !== adjunto.id));
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-muted-foreground/80">
          <Paperclip className="size-3.5" />
          Adjuntos
        </p>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={subiendo}
          className="flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-bold transition-colors hover:bg-muted disabled:opacity-40"
        >
          {subiendo ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Upload className="size-3.5" />
          )}
          {subiendo ? "Subiendo…" : "Añadir"}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT_ADJUNTOS}
          className="hidden"
          onChange={(e) => {
            const archivo = e.target.files?.[0];
            if (archivo) void subir(archivo);
          }}
        />
      </div>

      {error && (
        <p className="rounded-lg border border-destructive/20 bg-destructive/10 px-2.5 py-1.5 text-[11px] font-semibold text-destructive">
          {error}
        </p>
      )}

      {cargando ? (
        <p className="text-[11px] text-muted-foreground">Cargando…</p>
      ) : adjuntos.length === 0 ? (
        <p className="text-[11px] text-muted-foreground">
          Sin archivos. Guarda aquí la factura o el recibo.
        </p>
      ) : (
        <ul className="space-y-1.5">
          {adjuntos.map((a) => {
            const esImagen = a.tipo_mime.startsWith("image/");
            return (
              <li
                key={a.id}
                className="flex items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5"
              >
                <span className="shrink-0 text-muted-foreground">
                  {esImagen ? <ImagenIcono className="size-3.5" /> : <FileText className="size-3.5" />}
                </span>
                <button
                  type="button"
                  onClick={() => abrir(a)}
                  className="min-w-0 flex-1 text-left"
                >
                  <span className="block truncate text-[12px] font-semibold text-primary underline-offset-2 hover:underline">
                    {a.nombre_original}
                  </span>
                  <span className="block text-[10px] text-muted-foreground">
                    {formatearTamano(a.tamano_bytes)}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => quitar(a)}
                  disabled={isPending}
                  aria-label={`Quitar ${a.nombre_original}`}
                  className="shrink-0 rounded-full p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-destructive disabled:opacity-40"
                >
                  <X className="size-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
