/**
 * Límites y constantes de los adjuntos.
 *
 * Viven aparte de `queries/adjuntos.ts` porque ese módulo es `"use server"` y
 * un módulo de Server Actions solo puede exportar funciones asíncronas. El
 * cliente necesita estos valores para validar ANTES de subir 10 MB por datos
 * móviles y descubrir el rechazo al final.
 *
 * Los mismos números están declarados en el bucket (migración
 * 20260823152000). El bucket es la autoridad — esto es la copia que permite
 * dar un mensaje decente en vez de un error de red.
 */

export const BUCKET_ADJUNTOS = "adjuntos";

/** 10 MB, igual que `file_size_limit` del bucket. */
export const TAMANO_MAXIMO_BYTES = 10 * 1024 * 1024;

export const TIPOS_PERMITIDOS = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "application/pdf",
] as const;

/**
 * Vida de la URL firmada, en segundos.
 *
 * Cinco minutos: suficiente para abrir o descargar el archivo, poco para que
 * una URL copiada por accidente en un chat siga sirviendo mañana.
 */
export const SEGUNDOS_URL_FIRMADA = 300;

/** Lo que se pone en el `accept` del input de archivo. */
export const ACCEPT_ADJUNTOS = TIPOS_PERMITIDOS.join(",");

export function formatearTamano(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
