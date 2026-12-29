// Notificaciones en este equipo: pedir permiso, suscribir el navegador y decirle al servidor
// a dónde escribir. El envío vive en supabase/functions/notificar.
import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { clienteConsultas } from '@/lib/consultas';
import { useSesion } from '@/lib/sesion';
import { supabase } from '@/lib/supabase';

import { rutaAviso } from './logica';
import { useQuery } from '@/lib/lectura';

/**
 * - `instalar`: en iPhone y iPad solo funciona con Koontar en la pantalla de inicio.
 * - `bloqueadas`: la persona dijo que no en el navegador, y solo ahí se cambia.
 * - `no_hay`: este navegador, o el servidor, todavía no puede.
 */
export type EstadoNotificaciones = 'encendidas' | 'apagadas' | 'bloqueadas' | 'instalar' | 'no_hay';

const ARCHIVO = '/avisos-sw.js';
const ALCANCE = '/avisos-sw';
const CLAVE = ['notificaciones'] as const;

const puede = () =>
  Platform.OS === 'web' &&
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window;

function esIOSSinInstalar(): boolean {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return false;
  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    // El iPad se presenta como Mac, pero con pantalla táctil.
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  return ios && !window.matchMedia('(display-mode: standalone)').matches;
}

const suscripcion = async () => {
  const r = await navigator.serviceWorker.getRegistration(ALCANCE);
  return r?.scope.endsWith(ALCANCE) ? await r.pushManager.getSubscription() : null;
};

async function llavePublica(): Promise<string | null> {
  const { data, error } = await supabase.rpc('llave_notificaciones');
  // El servidor puede no tener todavía esta función: es lo mismo que no poder.
  return error ? null : ((data as string | null) ?? null);
}

async function registrar(s: PushSubscription) {
  const { keys } = s.toJSON();
  const { error } = await supabase.rpc('registrar_dispositivo', {
    p_token: s.endpoint,
    p_plataforma: 'web',
    p_llaves: { p256dh: keys?.p256dh, auth: keys?.auth },
  });
  if (error) throw error;
}

async function leerEstado(): Promise<EstadoNotificaciones> {
  if (!puede()) return esIOSSinInstalar() && (await llavePublica()) ? 'instalar' : 'no_hay';
  if (Notification.permission === 'denied') return 'bloqueadas';
  if (Notification.permission === 'granted' && (await suscripcion())) return 'encendidas';
  return (await llavePublica()) ? 'apagadas' : 'no_hay';
}

/** El trabajador tiene que estar activo antes de suscribirse. */
async function activo(r: ServiceWorkerRegistration): Promise<ServiceWorkerRegistration> {
  const sw = r.active ? null : (r.installing ?? r.waiting);
  if (sw)
    await new Promise<void>((listo, fallo) => {
      const ver = () => {
        if (sw.state === 'activated') listo();
        else if (sw.state === 'redundant') fallo(new Error('sw'));
      };
      sw.addEventListener('statechange', ver);
      ver();
    });
  return r;
}

async function encender() {
  // El permiso va primero: algunos navegadores solo lo piden pegado al toque.
  if ((await Notification.requestPermission()) !== 'granted') return;
  const llave = await llavePublica();
  if (!llave) return;
  const r = await activo(await navigator.serviceWorker.register(ARCHIVO, { scope: ALCANCE }));
  const s = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: llave });
  try {
    await registrar(s);
  } catch (e) {
    await s.unsubscribe();
    throw e;
  }
}

/** Este equipo deja de recibir. */
async function apagarNotificaciones() {
  if (!puede()) return;
  const s = await suscripcion();
  if (!s) return;
  // Primero el navegador: aunque falle la red, este equipo ya no recibe nada.
  await s.unsubscribe();
  await supabase.from('dispositivos').delete().eq('token', s.endpoint);
  await clienteConsultas.invalidateQueries({ queryKey: CLAVE });
}

/** Antes de cerrar sesión: lo tuyo no le llega a quien use después este equipo. */
export async function dejarDeRecibir(todosLosEquipos: boolean) {
  try {
    if (todosLosEquipos) await supabase.from('dispositivos').delete().neq('token', '');
    await apagarNotificaciones();
  } catch {
    // Salir manda.
  }
}

export function useNotificaciones() {
  const q = useQuery({ queryKey: CLAVE, queryFn: leerEstado, staleTime: 0 });
  const cambiar = useMutation({
    mutationFn: (si: boolean) => (si ? encender() : apagarNotificaciones()),
    onSettled: () => clienteConsultas.invalidateQueries({ queryKey: CLAVE }),
  });
  return { estado: q.data ?? null, cambiar };
}

/** Al abrir la app: renueva el registro de este equipo y atiende los avisos que se tocan. */
export function useAtenderNotificaciones() {
  const usuario = useSesion().sesion?.user.id;
  useEffect(() => {
    if (!usuario || !puede()) return;
    if (Notification.permission === 'granted')
      void suscripcion()
        .then((s) => s && registrar(s))
        .catch(() => undefined);
    const abrir = (e: MessageEvent) => {
      const m = e.data as { koontar?: string; ruta?: string } | null;
      const ruta = m?.koontar === 'abrir' ? rutaAviso(m.ruta ?? null) : null;
      if (ruta) router.push(ruta as never);
    };
    navigator.serviceWorker.addEventListener('message', abrir);
    return () => navigator.serviceWorker.removeEventListener('message', abrir);
  }, [usuario]);
}
