// La aceptación de los términos: se guarda al entrar por cualquier camino y se vuelve a pedir
// cuando cambia VERSION_LEGAL.
import { almacen } from '@/lib/almacen';
import { supabase } from '@/lib/supabase';

import { VERSION_LEGAL } from './documentos';

export const DOCUMENTOS_ACEPTADOS = ['terminos', 'privacidad', 'transferencia_datos'] as const;

export type Aceptada = { documento: string; version: string };

/** al_dia: nada que pedir. nueva: nunca aceptó. cambio: aceptó una versión anterior. */
export function estadoAceptacion(
  filas: readonly Aceptada[],
  version = VERSION_LEGAL,
): 'al_dia' | 'nueva' | 'cambio' {
  const falta = DOCUMENTOS_ACEPTADOS.some(
    (d) => !filas.some((f) => f.documento === d && f.version === version),
  );
  return !falta ? 'al_dia' : filas.length > 0 ? 'cambio' : 'nueva';
}

// Marcó la casilla y se fue a Google, a Apple o a su correo: al volver, la página es otra y la
// casilla ya no existe. Se anota aquí antes de salir y se guarda apenas haya sesión.
const CLAVE = 'koontar.acepta.v1';
const VALE = 60 * 60_000;

export function recordarAceptacion(ahora = Date.now()) {
  try {
    almacen.setItem(CLAVE, JSON.stringify({ version: VERSION_LEGAL, ahora }));
  } catch {
    // sin almacenamiento: al entrar se le vuelve a pedir
  }
}

/** ¿Aceptó esta misma versión hace un momento, antes de salir a entrar? Se usa una sola vez. */
export function tomarAceptacion(ahora = Date.now()): boolean {
  try {
    const x = JSON.parse(almacen.getItem(CLAVE) ?? 'null') as {
      version?: string;
      ahora?: number;
    } | null;
    almacen.removeItem(CLAVE);
    return (
      x?.version === VERSION_LEGAL &&
      typeof x.ahora === 'number' &&
      Math.abs(ahora - x.ahora) < VALE
    );
  } catch {
    return false;
  }
}

export async function guardarAceptacion(usuario: string): Promise<void> {
  const { error } = await supabase.from('aceptaciones_legales').upsert(
    DOCUMENTOS_ACEPTADOS.map((documento) => ({
      usuario_id: usuario,
      documento,
      version: VERSION_LEGAL,
    })),
    { onConflict: 'usuario_id,documento,version', ignoreDuplicates: true },
  );
  if (error) throw error;
}

/** Lo aceptado hasta ahora. Si venía de marcar la casilla, primero la guarda. */
export async function leerAceptacion(usuario: string): Promise<'al_dia' | 'nueva' | 'cambio'> {
  if (tomarAceptacion()) {
    try {
      await guardarAceptacion(usuario);
      return 'al_dia';
    } catch {
      recordarAceptacion();
    }
  }
  const { data, error } = await supabase
    .from('aceptaciones_legales')
    .select('documento, version')
    .eq('usuario_id', usuario);
  if (error) throw error;
  return estadoAceptacion((data ?? []) as Aceptada[]);
}
