// Cola de envíos sin conexión. Registrar un gasto nunca se pierde: se guarda aquí con su
// identificador de solicitud y se envía al volver la red. El servidor descarta repetidos
// por ese identificador, así que reintentar nunca duplica.
//
// Tres reglas que cuidan el dinero:
//  - Cada envío es de quien lo anotó. Otra persona que entre en este equipo no lo ve ni lo manda.
//  - Cada cambio parte de lo que hay guardado, no de lo que esta pestaña recuerda: dos pestañas
//    abiertas no se pisan.
//  - Solo se marca como rechazado lo que el servidor rechazó. Una caída, una sesión vencida o la
//    falta de red se reintentan solas.
import { tipoError } from '@koontar/core';
import { onlineManager } from '@tanstack/react-query';
import { useMemo, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';

import { almacen } from './almacen';
import { releerTodo } from './consultas';
import { alCambiarRed } from './red';
import { segundoPlano } from './segundoPlano';
import { rpc } from './supabase';
import { usuarioActual, useUsuarioActual } from './usuario';

export type Pendiente = {
  solicitud_id: string;
  espacio_id: string;
  /** Quién lo anotó. Los de antes de la 2.4.0 no lo traen: son de quien esté dentro. */
  usuario_id?: string;
  /** El movimiento, o lo que se enseña de él en la lista si va a otra función. */
  cuerpo: Record<string, unknown>;
  /** Qué función del servidor lo guarda. Sin esto, registrar_movimiento con el cuerpo. */
  fn?: string;
  args?: Record<string, unknown>;
  /** El rechazo que quiere decir que ya estaba guardado de un envío anterior. */
  hechoSi?: string;
  creado: string;
  error?: string;
};

export const CLAVE_COLA = 'koontar.cola.v1';
/** Cada cuánto se reintenta mientras quede algo por enviar. */
const REINTENTO = 45_000;

let cola: Pendiente[] = leer() ?? [];
const oyentes = new Set<() => void>();

/** Lo guardado, o null si este equipo no deja guardar (entonces manda la memoria). */
function leer(): Pendiente[] | null {
  try {
    const x = JSON.parse(almacen.getItem(CLAVE_COLA) ?? '[]') as unknown;
    return Array.isArray(x) ? (x as Pendiente[]) : [];
  } catch {
    return null;
  }
}

/** Cambia la cola a partir de lo guardado. Dice si quedó escrita en el equipo. */
function cambiar(f: (actual: Pendiente[]) => Pendiente[]): boolean {
  cola = f(leer() ?? cola);
  let escrita = true;
  try {
    almacen.setItem(CLAVE_COLA, JSON.stringify(cola));
  } catch {
    escrita = false;
  }
  oyentes.forEach((o) => o());
  segundoPlano.preparar(cola);
  return escrita;
}

const esDe = (p: Pendiente, usuario: string | null) =>
  usuario !== null && (p.usuario_id === undefined || p.usuario_id === usuario);

/** Lo que falta por enviar de quien está dentro. */
export function usePendientes(): Pendiente[] {
  const todos = useSyncExternalStore(
    (o) => {
      oyentes.add(o);
      return () => oyentes.delete(o);
    },
    () => cola,
    () => cola,
  );
  const usuario = useUsuarioActual();
  return useMemo(() => todos.filter((p) => esDe(p, usuario)), [todos, usuario]);
}

export type Envio = Pick<Pendiente, 'solicitud_id' | 'espacio_id' | 'cuerpo'> &
  Pick<Pendiente, 'fn' | 'args' | 'hechoSi'>;

const alServidor = <T>(p: Envio) =>
  rpc<T>(p.fn ?? 'registrar_movimiento', p.args ?? { p: p.cuerpo });

/**
 * Guarda algo que se anota. Devuelve 'enviado' si el servidor lo guardó, 'en_cola' si no hay red
 * (se enviará solo), o lanza si el servidor lo rechazó (monto inválido, etc.) o si no hay red y
 * este equipo no deja guardar nada: decir "guardado" sería mentira.
 */
export async function mandar<T>(
  envio: Envio,
): Promise<{ estado: 'enviado'; r: T } | { estado: 'en_cola' }> {
  const aLaCola = (): { estado: 'en_cola' } | null => {
    const escrita = cambiar((c) => [
      ...c.filter((p) => p.solicitud_id !== envio.solicitud_id),
      { ...envio, usuario_id: usuarioActual() ?? undefined, creado: new Date().toISOString() },
    ]);
    if (escrita) return { estado: 'en_cola' };
    descartarPendiente(envio.solicitud_id);
    return null;
  };
  // Se sabe que no hay red: se guarda en el acto, sin esperar a que el envío falle.
  if (!onlineManager.isOnline()) {
    const guardado = aLaCola();
    if (guardado) return guardado;
  }
  try {
    const r = await alServidor<T>(envio);
    releerTodo();
    return { estado: 'enviado', r };
  } catch (e) {
    const tipo = tipoError(e);
    if (tipo !== 'sin_conexion' && tipo !== 'servidor') throw e;
    const guardado = aLaCola();
    if (!guardado) throw e;
    return guardado;
  }
}

/** Registra un movimiento. */
export async function registrar(
  cuerpo: Record<string, unknown> & { solicitud_id: string; espacio_id: string },
): Promise<{ estado: 'enviado'; id: string } | { estado: 'en_cola' }> {
  const { solicitud_id, espacio_id } = cuerpo;
  const x = await mandar<string>({ solicitud_id, espacio_id, cuerpo });
  return x.estado === 'enviado' ? { estado: 'enviado', id: x.r } : x;
}

/** Lo que se agrega al aviso de guardado cuando quedó en la cola. */
export const siEspera = (r: { estado: 'enviado' | 'en_cola' }): string =>
  r.estado === 'en_cola' ? '. Se envía al volver el internet.' : '';

let enviando = false;
export async function vaciarCola() {
  const usuario = usuarioActual();
  if (enviando || !usuario) return;
  enviando = true;
  try {
    await segundoPlano.turno(() => vaciar(usuario));
  } finally {
    enviando = false;
  }
}

async function vaciar(usuario: string) {
  for (const p of (leer() ?? cola).filter((x) => esDe(x, usuario))) {
    if (usuarioActual() !== usuario) break;
    try {
      await alServidor(p);
      cambiar((c) => c.filter((x) => x.solicitud_id !== p.solicitud_id));
      releerTodo();
    } catch (e) {
      const tipo = tipoError(e);
      if (tipo === 'sin_conexion' || tipo === 'servidor' || tipo === 'sesion') break;
      const mensaje = String((e as Error).message ?? e);
      if (mensaje === p.hechoSi) {
        cambiar((c) => c.filter((x) => x.solicitud_id !== p.solicitud_id));
        continue;
      }
      // Rechazo del servidor: queda marcado para que la persona lo revise o lo descarte.
      cambiar((c) =>
        c.map((x) => (x.solicitud_id === p.solicitud_id ? { ...x, error: mensaje } : x)),
      );
    }
  }
}

/** Con un permiso nuevo, la copia para enviar con la app cerrada tiene que llevarlo. */
export function prepararPendientes() {
  if (cola.some((p) => !p.error)) segundoPlano.preparar(cola);
}

/** Pone al día la lista con lo que se envió mientras la app estaba cerrada o dormida. */
async function recogerEnviados() {
  const hechos = new Map((await segundoPlano.recoger()).map((h) => [h.id, h]));
  if (hechos.size === 0) return;
  cambiar((c) =>
    c.flatMap((p) => {
      const h = hechos.get(p.solicitud_id);
      return !h ? [p] : h.error ? [{ ...p, error: h.error }] : [];
    }),
  );
  releerTodo();
}

export function descartarPendiente(solicitud: string) {
  cambiar((c) => c.filter((x) => x.solicitud_id !== solicitud));
}

/** Se vacía al volver la red, al volver a la app y, mientras quede algo, cada cierto tiempo. */
export function vigilarCola() {
  const ponerAlDia = () => recogerEnviados().then(vaciarCola);
  void ponerAlDia();
  const quitarEnviados = segundoPlano.alEnviar(() => void recogerEnviados());
  const quitarRed = alCambiarRed((conectado) => {
    if (conectado) void vaciarCola();
  });
  const app = AppState.addEventListener('change', (e) => {
    if (e === 'active') void ponerAlDia();
    // Al irse queda pedido el turno, por si no vuelve antes que la red.
    else prepararPendientes();
  });
  const reloj = setInterval(() => {
    if (cola.some((p) => !p.error)) void vaciarCola();
  }, REINTENTO);
  // Lo que otra pestaña anotó o envió.
  const otraPestana = (e: StorageEvent) => {
    if (e.key !== CLAVE_COLA && e.key !== null) return;
    cola = leer() ?? cola;
    oyentes.forEach((o) => o());
  };
  const web = Platform.OS === 'web' && typeof window !== 'undefined';
  if (web) window.addEventListener('storage', otraPestana);
  return () => {
    quitarRed();
    quitarEnviados();
    app.remove();
    clearInterval(reloj);
    if (web) window.removeEventListener('storage', otraPestana);
  };
}
