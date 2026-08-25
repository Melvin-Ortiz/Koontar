"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { getEspacioId } from "./espacio";
import {
  BUCKET_ADJUNTOS,
  TAMANO_MAXIMO_BYTES,
  TIPOS_PERMITIDOS,
  SEGUNDOS_URL_FIRMADA,
} from "@/lib/adjuntos-config";

/**
 * Adjuntos de un movimiento (facturas, recibos, pólizas).
 *
 * Los bytes viven en el bucket privado `adjuntos`; aquí solo se gestionan los
 * metadatos y la firma temporal para verlos. Ninguna URL permanente sale nunca
 * del servidor.
 */

export interface AdjuntoDB {
  id: string;
  ruta: string;
  nombre_original: string;
  tipo_mime: string;
  tamano_bytes: number;
  created_at: string;
}

export type ResultadoAdjunto = { ok: true } | { ok: false; error: string };

export async function getAdjuntos(movimientoId: string): Promise<AdjuntoDB[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("movimiento_adjuntos")
    .select("id,ruta,nombre_original,tipo_mime,tamano_bytes,created_at")
    .eq("movimiento_id", movimientoId)
    .eq("estado", "activo")
    .order("created_at", { ascending: false });

  if (error) throw new Error(`getAdjuntos: ${error.message}`);
  return data ?? [];
}

/**
 * Calcula la ruta donde debe subirse un archivo.
 *
 * La devuelve el SERVIDOR, no la inventa el cliente: el primer segmento es el
 * `espacio_id` y es lo único que separa los archivos de un usuario de los de
 * otro en las policies del bucket. Si el cliente pudiera elegirlo, podría
 * escribir dentro de la carpeta de otro espacio (la policy lo rechazaría, pero
 * el fallo llegaría como un error opaco en vez de no ocurrir nunca).
 *
 * El nombre se sanea: se conserva la extensión y se sustituye todo lo demás
 * por caracteres seguros. Un nombre con `../` o con acentos raros rompería la
 * ruta o el `Content-Disposition` al descargar.
 */
export async function prepararSubidaAdjunto(
  movimientoId: string,
  nombreArchivo: string,
  tipoMime: string,
  tamanoBytes: number,
): Promise<{ ok: true; ruta: string } | { ok: false; error: string }> {
  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "No hay un espacio activo." };

  if (!(TIPOS_PERMITIDOS as readonly string[]).includes(tipoMime)) {
    return { ok: false, error: "Solo se admiten imágenes (JPG, PNG, WEBP, HEIC) y PDF." };
  }

  if (tamanoBytes <= 0 || tamanoBytes > TAMANO_MAXIMO_BYTES) {
    return { ok: false, error: "El archivo debe pesar menos de 10 MB." };
  }

  // El movimiento debe existir y ser del espacio: sin esta comprobación se
  // podrían crear carpetas para movimientos ajenos o inexistentes.
  const supabase = await createClient();
  const { data: movimiento } = await supabase
    .from("movimientos")
    .select("id")
    .eq("id", movimientoId)
    .eq("espacio_id", espacioId)
    .maybeSingle();

  if (!movimiento) return { ok: false, error: "El movimiento no existe en este espacio." };

  const punto = nombreArchivo.lastIndexOf(".");
  const extension =
    punto > 0 ? nombreArchivo.slice(punto + 1).toLowerCase().replace(/[^a-z0-9]/g, "") : "bin";
  const base = (punto > 0 ? nombreArchivo.slice(0, punto) : nombreArchivo)
    .normalize("NFD")
    // Quita las marcas diacríticas que NFD acaba de separar. Se usa la
    // categoría Unicode `\p{M}` y no un rango de caracteres: un rango como
    // [̀-ͯ] es invisible en el editor y cualquiera lo rompe sin
    // notarlo al reindentar.
    .replace(/\p{M}/gu, "")
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .slice(0, 60)
    .replace(/^-+|-+$/g, "");

  const unico = crypto.randomUUID();
  const ruta = `${espacioId}/${movimientoId}/${unico}-${base || "archivo"}.${extension}`;

  return { ok: true, ruta };
}

/**
 * Registra el adjunto una vez los bytes ya están en el bucket.
 *
 * Se separa de la subida a propósito: el archivo sube del navegador
 * directamente a Storage (sin pasar por el servidor de Next, que tiene límite
 * de tamaño de cuerpo y cobraría el ancho de banda dos veces), y esta acción
 * solo deja constancia de lo que se subió.
 */
export async function registrarAdjunto(payload: {
  movimientoId: string;
  ruta: string;
  nombreOriginal: string;
  tipoMime: string;
  tamanoBytes: number;
}): Promise<ResultadoAdjunto> {
  const supabase = await createClient();

  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "No hay un espacio activo." };

  // La ruta tiene que empezar por el espacio del usuario: es la comprobación
  // que impide registrar como propio un objeto subido a otra carpeta.
  if (!payload.ruta.startsWith(`${espacioId}/`)) {
    return { ok: false, error: "La ruta del archivo no corresponde a este espacio." };
  }

  const { data: auth } = await supabase.auth.getUser();

  const { error } = await supabase.from("movimiento_adjuntos").insert({
    espacio_id: espacioId,
    movimiento_id: payload.movimientoId,
    ruta: payload.ruta,
    nombre_original: payload.nombreOriginal.slice(0, 200),
    tipo_mime: payload.tipoMime,
    tamano_bytes: payload.tamanoBytes,
    subido_por: auth.user?.id ?? null,
  });

  if (error) return { ok: false, error: `No se pudo registrar el adjunto: ${error.message}` };

  revalidatePath("/transacciones");
  return { ok: true };
}

/** Firma una URL temporal para ver o descargar el archivo. */
export async function urlFirmadaAdjunto(
  adjuntoId: string,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const supabase = await createClient();

  // Se lee por id y no se acepta la ruta desde el cliente: pasar por la tabla
  // hace que RLS decida, en vez de fiarse de un texto que llega del navegador.
  const { data: adjunto } = await supabase
    .from("movimiento_adjuntos")
    .select("ruta")
    .eq("id", adjuntoId)
    .eq("estado", "activo")
    .maybeSingle();

  if (!adjunto) return { ok: false, error: "El adjunto ya no existe." };

  const { data, error } = await supabase.storage
    .from(BUCKET_ADJUNTOS)
    .createSignedUrl(adjunto.ruta, SEGUNDOS_URL_FIRMADA);

  if (error || !data) {
    return { ok: false, error: `No se pudo abrir el archivo: ${error?.message ?? "sin URL"}` };
  }

  return { ok: true, url: data.signedUrl };
}

/**
 * Quita un adjunto de un movimiento.
 *
 * Soft delete en la tabla y borrado de los bytes en el bucket. Aquí SÍ se
 * borran los bytes, a diferencia del resto del proyecto, porque un archivo que
 * el usuario retiró y que sigue ocupando su cuota de almacenamiento es una
 * factura suya guardada sin su permiso. El registro de que existió permanece.
 */
export async function eliminarAdjunto(adjuntoId: string): Promise<ResultadoAdjunto> {
  const supabase = await createClient();

  const { data: adjunto } = await supabase
    .from("movimiento_adjuntos")
    .select("ruta")
    .eq("id", adjuntoId)
    .eq("estado", "activo")
    .maybeSingle();

  if (!adjunto) return { ok: false, error: "El adjunto ya no existe." };

  const { error } = await supabase
    .from("movimiento_adjuntos")
    .update({
      estado: "anulado",
      fecha_estado: new Date().toISOString(),
      motivo_estado: "Retirado por el usuario",
    })
    .eq("id", adjuntoId);

  if (error) return { ok: false, error: `No se pudo quitar el adjunto: ${error.message}` };

  // Si el borrado de los bytes falla, la fila ya quedó anulada y el archivo no
  // se muestra. Es un huérfano en el bucket, no un dato visible de más: se
  // prefiere eso a dejar la fila viva apuntando a bytes que ya no están.
  await supabase.storage.from(BUCKET_ADJUNTOS).remove([adjunto.ruta]);

  revalidatePath("/transacciones");
  return { ok: true };
}
