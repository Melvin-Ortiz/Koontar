// Notificaciones en este equipo: pedir permiso, suscribir el navegador y decirle al servidor
// a dónde escribir. El envío vive en supabase/functions/notificar.
import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { almacen } from '@/lib/almacen';
import { clienteConsultas } from '@/lib/consultas';
import { equipo, estaInstalada } from '@/lib/equipo';
import { useSesion } from '@/lib/sesion';
import { supabase } from '@/lib/supabase';
import { useEmergente } from '@/ui/estructura';

import { rutaAviso } from './logica';
import { useQuery } from '@/lib/lectura';

/**
 * - `instalar`: en iPhone y iPad solo funciona con Koontar en la pantalla de inicio.
 * - `actualizar`: el iPhone es de antes de iOS 16.4 y no las recibe de ninguna forma.
 * - `bloqueadas`: la persona dijo que no en el navegador, y solo ahí se cambia.
 * - `no_hay`: este navegador, o el servidor, todavía no puede.
 */
export type EstadoNotificaciones =
  'encendidas' | 'apagadas' | 'bloqueadas' | 'instalar' | 'actualizar' | 'no_hay';

const ARCHIVO = '/avisos-sw.js';
const ALCANCE = '/avisos-sw';
const CLAVE = ['notificaciones'] as const;
/** Quién las encendió en este equipo: si el navegador pierde la suscripción, se rehace sola. */
const GUARDADA = 'koontar.avisos.v1';
/** Donde avisos-sw.js deja la ruta del aviso que se tocó. */
const CAJA = 'koontar-avisos';
const PENDIENTE = '/avisos-sw/pendiente';
const VALE_PENDIENTE = 10 * 60_000;
const VALE_OFRECER = 12 * 60 * 60_000;

const puede = () =>
  Platform.OS === 'web' &&
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window;

function recordar(usuario: string | null) {
  try {
    if (usuario) almacen.setItem(GUARDADA, usuario);
    else almacen.removeItem(GUARDADA);
  } catch {
    // Sin almacenamiento no se rehace sola: se enciende otra vez a mano.
  }
}

const suscripcion = async () => {
  const r = await navigator.serviceWorker.getRegistration(ALCANCE);
  return r?.scope.endsWith(ALCANCE) ? await r.pushManager.getSubscription() : null;
};

/**
 * La llave leída al mirar el estado: Safari quiere que entre el toque y la suscripción no haya
 * esperas a la red.
 */
let llaveLeida: string | null = null;
async function llavePublica(): Promise<string | null> {
  const { data, error } = await supabase.rpc('llave_notificaciones');
  // El servidor puede no tener todavía esta función: es lo mismo que no poder.
  if (!error) llaveLeida = (data as string | null) ?? null;
  return error ? null : llaveLeida;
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
  if (!puede()) {
    const e = equipo();
    if (e?.sistema !== 'ios' || !(await llavePublica())) return 'no_hay';
    return estaInstalada() || (e.version !== null && e.version < 16.4) ? 'actualizar' : 'instalar';
  }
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

const mismaLlave = (s: PushSubscription, llave: string) => {
  const suya = s.options?.applicationServerKey;
  if (!suya) return true;
  const texto = btoa(String.fromCharCode(...new Uint8Array(suya)));
  return texto.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') === llave;
};

/** Suscribe el navegador y se lo dice al servidor. Se puede repetir sin que nada salga doble. */
async function suscribir(usuario: string, yaLeida?: string | null): Promise<boolean> {
  const llave = yaLeida ?? (await llavePublica());
  if (!llave) return false;
  const r = await activo(
    await navigator.serviceWorker.register(ARCHIVO, { scope: ALCANCE, updateViaCache: 'none' }),
  );
  const vieja = await r.pushManager.getSubscription();
  // Con otra llave el servidor ya no le puede escribir, y el navegador no deja cambiarla.
  if (vieja && !mismaLlave(vieja, llave)) await vieja.unsubscribe();
  const s = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: llave });
  try {
    await registrar(s);
  } catch (e) {
    if (!vieja) await s.unsubscribe();
    throw e;
  }
  recordar(usuario);
  return true;
}

/** Una de este mismo equipo, para ver cómo llegan y que el teléfono no las tenga escondidas. */
export async function mostrarPrueba() {
  const r = await navigator.serviceWorker.getRegistration(ALCANCE);
  await r?.showNotification('Así te avisa Koontar', {
    body: 'Tócala para ver tus avisos.',
    icon: '/iconos/koontar-192.png',
    badge: '/iconos/aviso-96.png',
    lang: 'es',
    tag: 'prueba',
    data: { ruta: '/avisos' },
  });
}

async function encender(usuario: string) {
  // El permiso va primero: algunos navegadores solo lo piden pegado al toque.
  if ((await Notification.requestPermission()) !== 'granted') return;
  if (await suscribir(usuario, llaveLeida)) await mostrarPrueba().catch(() => undefined);
}

/** Este equipo deja de recibir. */
async function apagarNotificaciones() {
  recordar(null);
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
  const usuario = useSesion().sesion?.user.id;
  const q = useQuery({ queryKey: CLAVE, queryFn: leerEstado, staleTime: 0 });
  const cambiar = useMutation({
    mutationFn: (si: boolean) =>
      si ? (usuario ? encender(usuario) : Promise.resolve()) : apagarNotificaciones(),
    onSettled: () => clienteConsultas.invalidateQueries({ queryKey: CLAVE }),
  });
  return { estado: q.data ?? null, cambiar };
}

/** El aviso que se tocó con la app dormida o cerrada, una sola vez. */
async function tomarPendiente(): Promise<string | null> {
  try {
    if (!(await caches.has(CAJA))) return null;
    const caja = await caches.open(CAJA);
    const r = await caja.match(PENDIENTE);
    // Quien lo borra es quien lo abre: así dos lecturas a la vez no lo abren dos veces.
    if (!r || !(await caja.delete(PENDIENTE))) return null;
    const m = (await r.json()) as { ruta: string; cuando: number };
    return Date.now() - m.cuando < VALE_PENDIENTE ? m.ruta : null;
  } catch {
    return null;
  }
}

/** Al abrir la app: renueva el registro de este equipo y atiende los avisos que se tocan. */
export function useAtenderNotificaciones() {
  const usuario = useSesion().sesion?.user.id;
  const emergente = useEmergente();
  useEffect(() => {
    if (!usuario || !puede()) return;
    if (Notification.permission === 'granted')
      void suscripcion()
        .then((s) => (s || almacen.getItem(GUARDADA) === usuario ? suscribir(usuario) : false))
        .then((si) => (si ? clienteConsultas.invalidateQueries({ queryKey: CLAVE }) : undefined))
        .catch(() => undefined);

    // El aviso llega por dos caminos (el mensaje y lo guardado) y se abre una vez.
    let ultima = { ruta: '', cuando: 0 };
    const abrir = (cruda: string | null | undefined) => {
      const ruta = rutaAviso(cruda ?? null);
      if (!ruta) return;
      if (ruta === ultima.ruta && Date.now() - ultima.cuando < 4000) return;
      ultima = { ruta, cuando: Date.now() };
      if (`${location.pathname}${location.search}` !== ruta) router.push(ruta as never);
    };
    // El permiso también se da o se quita fuera de la app: en Chrome, desde la barra de la
    // dirección, que además deja la pregunta sin contestar si nadie la toca.
    let permiso: PermissionStatus | null = null;
    const alCambiarPermiso = () => {
      void (permiso?.state === 'granted' ? suscribir(usuario) : Promise.resolve(false))
        .catch(() => false)
        .then(() => clienteConsultas.invalidateQueries({ queryKey: CLAVE }));
    };
    let vivo = true;
    void navigator.permissions
      ?.query({ name: 'notifications' })
      .then((p) => {
        if (!vivo) return;
        permiso = p;
        p.addEventListener('change', alCambiarPermiso);
      })
      .catch(() => undefined);
    const mensaje = (e: MessageEvent) => {
      const m = e.data as { koontar?: string; ruta?: string } | null;
      if (m?.koontar === 'abrir') void tomarPendiente().then((r) => abrir(r ?? m.ruta));
    };
    // En iPhone, tocar un aviso con la app dormida a veces solo la trae al frente, en la pantalla
    // donde se quedó, y no dice cuál fue (bug 268797 de WebKit). Al volver se ofrece lo que llegó
    // mientras tanto.
    const iphone = equipo()?.sistema === 'ios' && estaInstalada();
    let oculta: number | null = null;
    const ofrecer = async (desde: number) => {
      const donde = location.href;
      const antes = ultima.cuando;
      await new Promise((r) => setTimeout(r, 1200));
      const { data } = await supabase
        .from('avisos')
        .select('titulo, ruta')
        .gt('enviado_en', new Date(Math.max(desde, Date.now() - VALE_OFRECER)).toISOString())
        .is('leido_en', null)
        .order('enviado_en', { ascending: false })
        .limit(10);
      const aviso = data?.[0] as { titulo: string; ruta: string | null } | undefined;
      // Si ya se abrió la pantalla del aviso, o la persona se movió, no hace falta.
      if (!vivo || !aviso || location.href !== donde || ultima.cuando !== antes) return;
      const varios = data!.length > 1;
      const ruta = (varios ? null : rutaAviso(aviso.ruta)) ?? '/avisos';
      if (`${location.pathname}${location.search}` === ruta) return;
      emergente(varios ? `Tienes ${data!.length} avisos nuevos` : aviso.titulo, {
        accion: { etiqueta: 'Ver', alPresionar: () => router.push(ruta as never) },
      });
    };
    const alVolver = () => {
      if (document.visibilityState !== 'visible') {
        oculta = Date.now();
        return;
      }
      const desde = oculta;
      oculta = null;
      void tomarPendiente().then((r) => {
        if (r) abrir(r);
        else if (iphone && desde && Notification.permission === 'granted')
          void ofrecer(desde).catch(() => undefined);
      });
    };
    alVolver();
    navigator.serviceWorker.addEventListener('message', mensaje);
    document.addEventListener('visibilitychange', alVolver);
    window.addEventListener('pageshow', alVolver);
    return () => {
      vivo = false;
      permiso?.removeEventListener('change', alCambiarPermiso);
      navigator.serviceWorker.removeEventListener('message', mensaje);
      document.removeEventListener('visibilitychange', alVolver);
      window.removeEventListener('pageshow', alVolver);
    };
  }, [usuario, emergente]);
}
