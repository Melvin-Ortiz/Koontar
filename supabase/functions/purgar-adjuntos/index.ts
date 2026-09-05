/**
 * Purga de los bytes de adjuntos que ya no debe conservar nadie.
 *
 * ── Por qué una Edge Function y no SQL ───────────────────────────────────
 *
 * `fn_purgar_papelera` borra filas y eso lo hace bien. Los BYTES viven en
 * Supabase Storage, detrás de una API HTTP: plpgsql no puede llamarla, y
 * borrar la fila de `storage.objects` a mano dejaría el objeto en el almacén —
 * un huérfano invisible que se sigue facturando. Es el mismo reparto que el
 * despacho de alertas: Postgres razona sobre los datos, la función hace la
 * llamada externa.
 *
 * ── Qué purga ────────────────────────────────────────────────────────────
 *
 * Lo que diga `fn_adjuntos_purgables()`:
 *
 *   a) adjuntos que el usuario quitó y ya pasaron el plazo de retención —
 *      recoge los que quedaron atrás de antes de que existiera la policy de
 *      delete (`20260905000000`), que eran TODOS;
 *   b) adjuntos de movimientos anulados fuera de plazo.
 *
 * Nunca dentro de un periodo cerrado.
 *
 * ── El orden importa ─────────────────────────────────────────────────────
 *
 *   1. borrar los bytes
 *   2. COMPROBAR que ya no están
 *   3. solo entonces borrar la fila
 *
 * `storage.remove()` devuelve `error: null` y `data: []` cuando no borró nada
 * —así estuvo roto el borrado de adjuntos una fase entera—, así que el paso 2
 * no es opcional. Y borrar la fila antes que los bytes dejaría archivos que
 * ninguna fila nombra: imposibles de encontrar y de limpiar después.
 *
 * ── Qué hace falta para que funcione ─────────────────────────────────────
 *
 *   SUPABASE_URL                 ya la inyecta Supabase
 *   SUPABASE_SERVICE_ROLE_KEY    ya la inyecta Supabase
 *
 * No necesita nada más: ni VAPID, ni dominio, ni Resend. Es la única pieza de
 * esta fase que funciona en cuanto se despliega.
 */

import { createClient } from "jsr:@supabase/supabase-js@2";

const BUCKET = "adjuntos";

/** Tamaño de lote para `remove()`. Peticiones enormes no ayudan a nadie. */
const LOTE = 100;

interface AdjuntoPurgable {
  id: string;
  espacio_id: string;
  ruta: string;
}

Deno.serve(async (peticion) => {
  // Solo invocable con la service_role: recorre adjuntos de TODOS los espacios
  // y salta RLS por diseño.
  const autorizacion = peticion.headers.get("Authorization") ?? "";
  const servicio = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  if (autorizacion !== `Bearer ${servicio}`) {
    return new Response("No autorizado", { status: 401 });
  }

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, servicio, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: purgables, error: errorLista } = await supabase.rpc("fn_adjuntos_purgables");

  if (errorLista) {
    return Response.json({ error: `No se pudo listar: ${errorLista.message}` }, { status: 500 });
  }

  const lista = (purgables ?? []) as AdjuntoPurgable[];
  if (lista.length === 0) {
    return Response.json({ candidatos: 0, bytesBorrados: 0, filasPurgadas: 0 });
  }

  // 1. Borrar los bytes, por lotes.
  const rutas = lista.map((a) => a.ruta);
  const erroresRemove: string[] = [];
  for (let i = 0; i < rutas.length; i += LOTE) {
    const { error } = await supabase.storage.from(BUCKET).remove(rutas.slice(i, i + LOTE));
    if (error) erroresRemove.push(error.message);
  }

  // 2. Comprobar el estado REAL del bucket. Se agrupa por carpeta porque
  // `list()` trabaja sobre un prefijo, no sobre rutas sueltas.
  const porCarpeta = new Map<string, AdjuntoPurgable[]>();
  for (const adjunto of lista) {
    const carpeta = adjunto.ruta.slice(0, adjunto.ruta.lastIndexOf("/"));
    porCarpeta.set(carpeta, [...(porCarpeta.get(carpeta) ?? []), adjunto]);
  }

  const confirmados: string[] = [];
  const supervivientes: string[] = [];

  for (const [carpeta, adjuntos] of porCarpeta) {
    const { data: presentes } = await supabase.storage
      .from(BUCKET)
      .list(carpeta, { limit: 1000 });
    const nombres = new Set((presentes ?? []).map((o) => o.name));

    for (const adjunto of adjuntos) {
      const nombre = adjunto.ruta.slice(adjunto.ruta.lastIndexOf("/") + 1);
      if (nombres.has(nombre)) supervivientes.push(adjunto.ruta);
      else confirmados.push(adjunto.id);
    }
  }

  // 3. Borrar solo las filas cuyos bytes ya no están. Las que sobrevivieron se
  // quedan y se reintentan mañana: es preferible a perder el rastro de un
  // archivo que sigue ocupando espacio.
  let filasPurgadas = 0;
  if (confirmados.length > 0) {
    const { data, error } = await supabase.rpc("fn_purgar_adjuntos_confirmado", {
      p_ids: confirmados,
    });
    if (error) {
      return Response.json(
        { error: `Bytes borrados pero no se pudieron purgar las filas: ${error.message}` },
        { status: 500 },
      );
    }
    filasPurgadas = (data as number) ?? 0;
  }

  return Response.json({
    candidatos: lista.length,
    bytesBorrados: confirmados.length,
    filasPurgadas,
    supervivientes: supervivientes.slice(0, 10),
    erroresRemove: erroresRemove.slice(0, 5),
  });
});
