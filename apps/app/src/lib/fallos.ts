// Avisa al servidor de Koontar cuando algo se rompe, sin decir a quién ni con qué cifras.
// Nada sale hacia un tercero. Los iguales se cuentan una vez por sesión.
import { aMensaje, ERROR_SIN_FRASE, tipoError } from '@koontar/core';
import { Platform } from 'react-native';

import { esTrozoPerdido } from './appSinRed';
import { limpiarFallo, pantallaSinDatos } from './fallos.logica';
import { supabase } from './supabase';
import { usuarioActual } from './usuario';
import versiones from './versiones.json';

const yaDichos = new Set<string>();
const MAXIMO = 10;

export function anotarFallo(error: unknown) {
  if (__DEV__ || !usuarioActual() || yaDichos.size >= MAXIMO) return;
  // La red, la sesión y los cambios de versión no son fallos de la app.
  if (['sin_conexion', 'sesion', 'servidor'].includes(tipoError(error)) || esTrozoPerdido(error))
    return;
  const pantalla = pantallaSinDatos(Platform.OS === 'web' ? window.location.pathname : 'telefono');
  const mensaje = limpiarFallo(error);
  if (!mensaje || yaDichos.has(pantalla + mensaje)) return;
  yaDichos.add(pantalla + mensaje);
  void supabase
    .rpc('anotar_fallo', {
      p_version: versiones[0]?.id ?? '',
      p_plataforma: Platform.OS,
      p_pantalla: pantalla,
      p_mensaje: mensaje,
    })
    .then(
      () => {},
      () => {},
    );
}

/** Un error de una lectura o de un envío que no tiene su propia frase. */
export function anotarInesperado(error: unknown) {
  if (aMensaje(error) === ERROR_SIN_FRASE) anotarFallo(error);
}

/** Lo que se rompe fuera de una pantalla: un toque, un temporizador, una promesa sin atender. */
export function vigilarFallos(): () => void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return () => {};
  const error = (e: ErrorEvent) => {
    // Las extensiones del navegador también fallan aquí: solo cuenta lo que es de Koontar.
    if (e.filename.startsWith(window.location.origin)) anotarFallo(e.error ?? e.message);
  };
  const promesa = (e: PromiseRejectionEvent) => {
    const pila = e.reason instanceof Error ? (e.reason.stack ?? '') : '';
    if (pila.includes(window.location.origin)) anotarFallo(e.reason);
  };
  window.addEventListener('error', error);
  window.addEventListener('unhandledrejection', promesa);
  return () => {
    window.removeEventListener('error', error);
    window.removeEventListener('unhandledrejection', promesa);
  };
}
