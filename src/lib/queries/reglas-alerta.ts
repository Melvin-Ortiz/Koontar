"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { getEspacioId } from "./espacio";
import {
  esEditable,
  leerEsquema,
  normalizarCanales,
  normalizarParametros,
  type EsquemaParametros,
} from "@/lib/reglas-alerta";
import type { SeveridadAlerta } from "./alertas";

/**
 * Reglas de alerta del espacio (§5.13).
 *
 * `alerta_condiciones` es el catálogo global —lo que el producto sabe vigilar—
 * y `reglas_alerta` es lo que ESTE espacio quiere vigilar, con qué umbral y por
 * qué canal. La separación es de `DESIGN-produccion-v3.md` §3.3 y es la que
 * hace que añadir una condición sea una fila y no una pantalla.
 *
 * Aquí solo se editan reglas. Los avisos los sigue creando el evaluador SQL:
 * si esta capa pudiera insertarlos, un cliente podría fabricarse un aviso.
 */

export interface CondicionCatalogo {
  codigo: string;
  etiqueta: string;
  descripcion: string;
  severidad_default: SeveridadAlerta;
  ruta: string;
  requiere_historial: boolean;
  parametros_schema: unknown;
  orden: number;
}

export interface ReglaAlertaDB {
  id: string;
  codigo: string;
  nombre: string;
  parametros: Record<string, unknown> | null;
  canal: string[];
  activa: boolean;
  updated_at: string;
  catalogo: CondicionCatalogo | null;
}

/** Lo que la pantalla necesita para pintar una regla: la regla y su esquema. */
export interface ReglaConEsquema {
  id: string;
  codigo: string;
  etiqueta: string;
  descripcion: string;
  severidad: SeveridadAlerta;
  ruta: string;
  requiereHistorial: boolean;
  esquema: EsquemaParametros;
  parametros: Record<string, unknown>;
  canal: string[];
  activa: boolean;
}

/**
 * El resultado de guardar lleva la fila TAL COMO QUEDÓ en la base.
 *
 * No es un detalle: `normalizarParametros` transforma lo que el formulario
 * envía, así que un `{ok:true}` a secas dejaba a la pantalla creyendo que lo
 * guardado era su borrador. La revisión adversarial encontró ahí el fallo con
 * peor cara de esta pantalla — decía "Guardado" sobre un valor que la base no
 * tenía — y es el mismo patrón de §0: "no hubo error" leído como "se guardó lo
 * que ves".
 */
export type ResultadoRegla =
  | { ok: true; regla: { parametros: Record<string, unknown>; canal: string[]; activa: boolean } }
  | { ok: false; error: string };

const SELECT_REGLA = `
  id,codigo,nombre,parametros,canal,activa,updated_at,
  catalogo:alerta_condiciones!reglas_alerta_codigo_fkey(
    codigo,etiqueta,descripcion,severidad_default,ruta,requiere_historial,parametros_schema,orden
  )
`;

async function leerReglas(espacioId: string): Promise<ReglaAlertaDB[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("reglas_alerta")
    .select(SELECT_REGLA)
    .eq("espacio_id", espacioId)
    .eq("estado", "activo");

  if (error) throw new Error(`getReglasAlerta: ${error.message}`);
  return (data ?? []) as unknown as ReglaAlertaDB[];
}

/**
 * Las reglas del espacio, en el orden del catálogo.
 *
 * **Lanza si la lectura falla, y esa es la decisión.** La versión anterior lo
 * envolvía en un `.catch(() => [])` desde `page.tsx`, y eso convertía un embed
 * roto, una sesión caducada o una migración sin aplicar en la MISMA pantalla
 * que un espacio recién creado: "Todavía no hay reglas, abre la bandeja de
 * avisos y se crearán". El consejo era además imposible de seguir, porque esta
 * misma función ya había llamado al evaluador y descartado su error. Un fallo
 * de lectura tiene que llegar a `(app)/error.tsx`, que existe para eso.
 *
 * Si no hay ninguna regla se llama al evaluador y se vuelve a leer. Puede
 * parecer un rodeo —lo natural sería sembrar aquí—, pero
 * `fn_sembrar_reglas_alerta` está revocada para `authenticated` desde
 * `20260905006000`: acepta un `espacio_id` por parámetro y es `SECURITY
 * DEFINER`, así que expuesta dejaría a cualquiera reactivar avisos en el
 * espacio de otro. `fn_evaluar_alertas` sí exige membresía y siembra como red
 * de seguridad, y es idempotente.
 *
 * Solo se llama cuando la lista viene vacía: un espacio con reglas no paga una
 * evaluación entera por abrir su pantalla de configuración. No hace falta para
 * que una condición NUEVA del catálogo llegue a los espacios existentes — de
 * eso se encarga la misma siembra cada vez que se abre `/alertas`.
 */
export async function getReglasAlerta(): Promise<ReglaConEsquema[]> {
  const espacioId = await getEspacioId();
  if (!espacioId) return [];

  let filas = await leerReglas(espacioId);

  if (filas.length === 0) {
    const supabase = await createClient();
    const { error } = await supabase.rpc("fn_evaluar_alertas", { p_espacio_id: espacioId });
    // Si la siembra falla, no se disimula: sin ella la pantalla diría "todavía
    // no hay reglas" y el usuario no tendría forma de saber que hubo un error.
    if (error) throw new Error(`getReglasAlerta (siembra): ${error.message}`);
    filas = await leerReglas(espacioId);
  }

  return filas
    .filter((f) => f.catalogo !== null)
    .sort((a, b) => (a.catalogo!.orden ?? 0) - (b.catalogo!.orden ?? 0))
    .map((f) => {
      const c = f.catalogo!;
      return {
        id: f.id,
        codigo: f.codigo,
        etiqueta: c.etiqueta,
        descripcion: c.descripcion,
        severidad: c.severidad_default,
        ruta: c.ruta,
        requiereHistorial: c.requiere_historial,
        esquema: leerEsquema(c.parametros_schema),
        parametros: (f.parametros ?? {}) as Record<string, unknown>,
        canal: Array.isArray(f.canal) ? f.canal : [],
        activa: f.activa,
      };
    });
}

export interface CambioRegla {
  id: string;
  activa: boolean;
  /** Tal cual salen de los `<input>`: strings. Se validan aquí. */
  parametros: Record<string, unknown>;
  canal: string[];
}

/**
 * Guarda una regla.
 *
 * El esquema con el que se valida se relee de la base, nunca se acepta del
 * cliente: validar contra un esquema que envía quien está siendo validado no
 * valida nada. `codigo` no se toca — §4 lo declara inmutable, porque cambiarlo
 * reescribiría el significado de los avisos ya recibidos.
 *
 * Un aviso para quien lea esto buscando la barrera de seguridad: **no está
 * aquí**. `reglas_alerta` es escribible por PostgREST con la sesión del
 * usuario, así que cualquiera puede saltarse esta función y escribir el jsonb
 * que quiera en SUS reglas. Lo que impide tocar las de otro espacio es la RLS
 * (`0016_alertas_stub.sql`), y lo que impide un código inventado es la FK
 * contra el catálogo. Esta validación existe para que la PANTALLA no mienta.
 */
export async function actualizarReglaAlerta(cambio: CambioRegla): Promise<ResultadoRegla> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "No hay un espacio activo." };

  const { data: regla, error: errorLectura } = await supabase
    .from("reglas_alerta")
    .select(
      "id,codigo,parametros,catalogo:alerta_condiciones!reglas_alerta_codigo_fkey(parametros_schema)",
    )
    .eq("id", cambio.id)
    .eq("espacio_id", espacioId)
    .eq("estado", "activo")
    .maybeSingle();

  if (errorLectura) return { ok: false, error: errorLectura.message };
  if (!regla) return { ok: false, error: "Esa regla no existe en tu espacio." };

  const fila = regla as unknown as {
    parametros: Record<string, unknown> | null;
    catalogo: { parametros_schema: unknown } | null;
  };
  const esquema = leerEsquema(fila.catalogo?.parametros_schema);

  const validados = normalizarParametros(esquema, cambio.parametros);
  if (!validados.ok) return { ok: false, error: validados.error };

  /**
   * Los parámetros que esta pantalla no sabe editar se copian de lo que ya
   * había, no se pierden.
   *
   * Si el catálogo gana mañana un parámetro no numérico, el formulario no puede
   * pintarlo — pero borrarlo al guardar cambiaría el comportamiento del
   * evaluador (pasaría a usar el respaldo cableado de `fn_param_regla`) porque
   * alguien abrió una pantalla de configuración. Se conserva solo lo que el
   * catálogo declara: las claves que no están en el esquema siguen sin pasar.
   */
  const guardados = fila.parametros ?? {};
  const parametros: Record<string, unknown> = { ...validados.valores };
  for (const [clave, def] of Object.entries(esquema)) {
    if (!esEditable(def) && guardados[clave] !== undefined) {
      parametros[clave] = guardados[clave];
    }
  }

  // `.select()` no es cosmético: un `update` de PostgREST que la RLS filtra a
  // cero filas devuelve `error: null` y no escribe nada. Sin pedir las filas
  // afectadas, esta función devolvería éxito a una pantalla que enseñaría
  // "Guardado" sobre un cambio que no existe. Y se piden las COLUMNAS, no solo
  // el id, para que la pantalla se pinte con lo que quedó escrito.
  const { data: afectadas, error } = await supabase
    .from("reglas_alerta")
    .update({
      activa: cambio.activa,
      parametros,
      canal: normalizarCanales(cambio.canal),
    })
    .eq("id", cambio.id)
    .eq("espacio_id", espacioId)
    .select("parametros,canal,activa");

  if (error) return { ok: false, error: error.message };
  if ((afectadas ?? []).length === 0) {
    return { ok: false, error: "No se pudo guardar la regla. Vuelve a intentarlo." };
  }

  const escrita = afectadas![0] as unknown as {
    parametros: Record<string, unknown> | null;
    canal: string[] | null;
    activa: boolean;
  };

  revalidatePath("/configuracion/alertas");
  revalidatePath("/alertas");
  return {
    ok: true,
    regla: {
      parametros: escrita.parametros ?? {},
      canal: Array.isArray(escrita.canal) ? escrita.canal : [],
      activa: escrita.activa,
    },
  };
}
