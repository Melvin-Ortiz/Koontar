import { createClient } from "@/lib/supabase/server";
import { ZONA_POR_DEFECTO } from "@/lib/zona-horaria";

/**
 * Id del espacio del usuario autenticado. La RLS ya restringe `espacios` a los
 * del usuario, así que basta tomar el primero (en el MVP hay uno por usuario).
 * Devuelve null si no hay sesión o el usuario aún no tiene espacio.
 */
export async function getEspacioId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("espacios")
    .select("id")
    .eq("estado", "activo")
    .limit(1)
    .maybeSingle();
  return data?.id ?? null;
}

/**
 * La zona horaria del espacio activo.
 *
 * Hace falta en toda consulta con rango de fechas: `movimientos.fecha` es un
 * `timestamptz` (un instante) y un rango de reporte son fechas de calendario,
 * que solo significan algo dentro de una zona. Sin esto, un gasto del 31 a las
 * 21:00 en RD sale del reporte de ese mes — el mismo fallo que el evaluador de
 * alertas tuvo hasta `20260824000000`.
 *
 * Cae a `ZONA_POR_DEFECTO` en dos casos, y los dos son correctos: un espacio
 * anterior al campo `timezone`, y un fallo de lectura. Es preferible a lanzar:
 * un reporte con las horas de RD es útil aunque el usuario esté en otra parte;
 * un reporte que no carga, no.
 */
export async function getZonaHorariaEspacio(): Promise<string> {
  const espacioId = await getEspacioId();
  if (!espacioId) return ZONA_POR_DEFECTO;

  const supabase = await createClient();
  const { data } = await supabase
    .from("espacios")
    .select("timezone")
    .eq("id", espacioId)
    .maybeSingle();

  return data?.timezone ?? ZONA_POR_DEFECTO;
}
