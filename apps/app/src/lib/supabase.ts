import 'react-native-url-polyfill/auto';

import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { leerEntorno } from '@/config/entorno';

import { almacen } from './almacen';
import { conDecimalesEnTexto } from './decimales';
import { segundoPlano } from './segundoPlano';
import { conTiempo } from './tiempo';

const env = leerEntorno();

/** Variables que faltan; el layout raíz las muestra en vez de una pantalla rota. */
export const faltaConfiguracion: string[] = env.ok ? [] : env.faltan;

export const supabase = createClient(
  env.ok ? env.entorno.supabaseUrl : 'http://localhost.invalid',
  env.ok ? env.entorno.supabaseKey : 'falta',
  {
    auth: {
      storage: segundoPlano.envuelve(almacen),
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: Platform.OS === 'web',
      flowType: 'pkce',
    },
    // Los reintentos los decide TanStack Query (lib/red.ts). Con los del cliente encima,
    // sin conexión la app se quedaba cargando casi un minuto antes de decir qué pasaba.
    db: { retry: false },
    global: { fetch: conDecimalesEnTexto(conTiempo(fetch)) },
  },
);

if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (estado) => {
    if (estado === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/** Llama una función del servidor y devuelve su resultado o lanza su error. */
export async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw error;
  return data as T;
}

/** Proveedores de acceso (Google, Apple) que el proyecto de Supabase tiene encendidos. */
export async function proveedoresActivos(): Promise<{ google: boolean; apple: boolean }> {
  if (!env.ok) return { google: false, apple: false };
  try {
    const r = await fetch(`${env.entorno.supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: env.entorno.supabaseKey },
    });
    const s = (await r.json()) as { external?: { google?: boolean; apple?: boolean } };
    return { google: s.external?.google === true, apple: s.external?.apple === true };
  } catch {
    return { google: false, apple: false };
  }
}
