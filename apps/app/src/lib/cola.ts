// Cola de envíos sin conexión. Registrar un gasto nunca se pierde: se guarda aquí con su
// identificador de solicitud y se envía al volver la red. El servidor descarta repetidos
// por ese identificador, así que reintentar nunca duplica.
import { tipoError } from '@koontar/core';
import NetInfo from '@react-native-community/netinfo';
import { useSyncExternalStore } from 'react';

import { almacen } from './almacen';
import { invalidarDinero } from './consultas';
import { rpc } from './supabase';

export type Pendiente = {
  solicitud_id: string;
  espacio_id: string;
  cuerpo: Record<string, unknown>;
  creado: string;
  error?: string;
};

const CLAVE = 'koontar.cola.v1';
let cola: Pendiente[] = leer();
const oyentes = new Set<() => void>();

function leer(): Pendiente[] {
  try {
    return JSON.parse(almacen.getItem(CLAVE) ?? '[]') as Pendiente[];
  } catch {
    return [];
  }
}
function guardar() {
  try {
    almacen.setItem(CLAVE, JSON.stringify(cola));
  } catch {
    // sin almacenamiento: queda en memoria
  }
  oyentes.forEach((o) => o());
}

export function usePendientes(): Pendiente[] {
  return useSyncExternalStore(
    (o) => {
      oyentes.add(o);
      return () => oyentes.delete(o);
    },
    () => cola,
    () => cola,
  );
}

/**
 * Registra un movimiento. Devuelve 'enviado' si el servidor lo guardó, 'en_cola' si no hay
 * red (se enviará solo), o lanza si el servidor lo rechazó (monto inválido, etc.).
 */
export async function registrar(
  cuerpo: Record<string, unknown> & { solicitud_id: string; espacio_id: string },
): Promise<{ estado: 'enviado'; id: string } | { estado: 'en_cola' }> {
  try {
    const id = await rpc<string>('registrar_movimiento', { p: cuerpo });
    invalidarDinero(cuerpo.espacio_id);
    return { estado: 'enviado', id };
  } catch (e) {
    if (tipoError(e) === 'sin_conexion') {
      cola = [
        ...cola.filter((p) => p.solicitud_id !== cuerpo.solicitud_id),
        {
          solicitud_id: cuerpo.solicitud_id,
          espacio_id: cuerpo.espacio_id,
          cuerpo,
          creado: new Date().toISOString(),
        },
      ];
      guardar();
      return { estado: 'en_cola' };
    }
    throw e;
  }
}

let enviando = false;
export async function vaciarCola() {
  if (enviando || cola.length === 0) return;
  enviando = true;
  try {
    for (const p of [...cola]) {
      try {
        await rpc('registrar_movimiento', { p: p.cuerpo });
        cola = cola.filter((x) => x.solicitud_id !== p.solicitud_id);
        guardar();
        invalidarDinero(p.espacio_id);
      } catch (e) {
        if (tipoError(e) === 'sin_conexion') break;
        // Rechazo del servidor: queda marcado para que la persona lo revise o lo descarte.
        cola = cola.map((x) =>
          x.solicitud_id === p.solicitud_id
            ? { ...x, error: String((e as Error).message ?? e) }
            : x,
        );
        guardar();
      }
    }
  } finally {
    enviando = false;
  }
}

export function descartarPendiente(solicitud: string) {
  cola = cola.filter((x) => x.solicitud_id !== solicitud);
  guardar();
}

/** Al volver la red, se vacía la cola. */
export function vigilarCola() {
  void vaciarCola();
  return NetInfo.addEventListener((s) => {
    if (s.isConnected) void vaciarCola();
  });
}
