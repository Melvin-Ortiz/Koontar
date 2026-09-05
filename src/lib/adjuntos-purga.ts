import type { SupabaseClient } from "@supabase/supabase-js";
import { BUCKET_ADJUNTOS } from "./adjuntos-config";

/**
 * Borrado de los bytes de adjuntos en Supabase Storage.
 *
 * Vive en un módulo aparte —y no en `queries/adjuntos.ts`— porque ese archivo
 * es `"use server"`: cada export suyo se publica como Server Action con su
 * propio endpoint. Una función que recibe un cliente de Supabase por parámetro
 * no puede ser una Server Action, y publicarla como tal sería exponer un
 * borrado de almacenamiento a cualquiera que sepa invocar el endpoint.
 *
 * ── Por qué hay que recorrer carpetas ────────────────────────────────────
 *
 * Las rutas son `<espacio_id>/<movimiento_id>/<uuid>-<nombre>.<ext>`: dos
 * niveles. `storage.list()` NO es recursivo, así que borrar "la carpeta del
 * espacio" no existe como operación — hay que bajar nivel por nivel y borrar
 * archivos concretos. Un `remove(['<espacio_id>'])` no falla ni borra nada:
 * otra operación que devuelve verde sin hacer nada.
 */

/** Página de `list()`. 100 es el default de Supabase; se pide el máximo. */
const TAMANO_PAGINA = 1000;

interface EntradaStorage {
  name: string;
  id: string | null;
}

/**
 * Una entrada de `list()` es una CARPETA cuando su `id` es null.
 *
 * No hay campo "es carpeta" en la API. Las carpetas son sintéticas: Storage las
 * deriva de los prefijos de las rutas, así que no tienen fila propia y por eso
 * llegan sin `id`. Comprobar la extensión del nombre en vez de esto fallaría
 * con un archivo sin extensión y con una carpeta que lleve un punto.
 */
function esCarpeta(entrada: EntradaStorage): boolean {
  return entrada.id === null;
}

/** Lista una carpeta entera, paginando hasta agotarla. */
async function listarTodo(
  cliente: SupabaseClient,
  prefijo: string,
): Promise<EntradaStorage[]> {
  const todas: EntradaStorage[] = [];

  for (let pagina = 0; ; pagina++) {
    const { data, error } = await cliente.storage
      .from(BUCKET_ADJUNTOS)
      .list(prefijo, { limit: TAMANO_PAGINA, offset: pagina * TAMANO_PAGINA });

    if (error) throw new Error(`No se pudo listar ${prefijo}: ${error.message}`);
    if (!data || data.length === 0) break;

    todas.push(...(data as EntradaStorage[]));
    if (data.length < TAMANO_PAGINA) break;
  }

  return todas;
}

/**
 * Devuelve todas las rutas de archivo bajo un prefijo, bajando por las
 * subcarpetas.
 */
export async function listarRutasBajo(
  cliente: SupabaseClient,
  prefijo: string,
): Promise<string[]> {
  const entradas = await listarTodo(cliente, prefijo);
  const rutas: string[] = [];

  for (const entrada of entradas) {
    const ruta = `${prefijo}/${entrada.name}`;
    if (esCarpeta(entrada)) {
      rutas.push(...(await listarRutasBajo(cliente, ruta)));
    } else {
      rutas.push(ruta);
    }
  }

  return rutas;
}

export interface ResultadoPurga {
  /** Cuántos archivos se borraron de verdad. */
  borrados: number;
  /** Rutas que seguían presentes después de intentarlo. Vacío = todo limpio. */
  supervivientes: string[];
}

/**
 * Borra todos los bytes bajo un prefijo y COMPRUEBA que ya no están.
 *
 * La comprobación no es paranoia: `storage.remove()` devuelve `error: null` y
 * `data: []` cuando la RLS deniega el borrado, indistinguible del éxito. Ese
 * detalle mantuvo el borrado de adjuntos roto durante toda una fase mientras
 * `qa:adjuntos` daba verde. Aquí se mira el estado real del bucket y se
 * devuelve lo que sobrevivió, para que el llamador pueda decidir en vez de
 * suponer.
 */
export async function purgarRutas(
  cliente: SupabaseClient,
  rutas: string[],
): Promise<ResultadoPurga> {
  if (rutas.length === 0) return { borrados: 0, supervivientes: [] };

  // `remove()` admite lotes; se trocea para no construir peticiones enormes.
  const LOTE = 100;
  for (let i = 0; i < rutas.length; i += LOTE) {
    await cliente.storage.from(BUCKET_ADJUNTOS).remove(rutas.slice(i, i + LOTE));
  }

  const supervivientes: string[] = [];
  const porCarpeta = new Map<string, string[]>();

  for (const ruta of rutas) {
    const barra = ruta.lastIndexOf("/");
    const carpeta = barra === -1 ? "" : ruta.slice(0, barra);
    porCarpeta.set(carpeta, [...(porCarpeta.get(carpeta) ?? []), ruta.slice(barra + 1)]);
  }

  for (const [carpeta, nombres] of porCarpeta) {
    const presentes = new Set((await listarTodo(cliente, carpeta)).map((e) => e.name));
    for (const nombre of nombres) {
      if (presentes.has(nombre)) supervivientes.push(`${carpeta}/${nombre}`);
    }
  }

  return { borrados: rutas.length - supervivientes.length, supervivientes };
}

/**
 * Purga todos los adjuntos de un espacio. Se usa al eliminar la cuenta.
 *
 * Requiere un cliente que pueda borrar en ese espacio: el del propio usuario
 * mientras siga siendo miembro activo, o el de servicio.
 */
export async function purgarAdjuntosDelEspacio(
  cliente: SupabaseClient,
  espacioId: string,
): Promise<ResultadoPurga> {
  const rutas = await listarRutasBajo(cliente, espacioId);
  return purgarRutas(cliente, rutas);
}
