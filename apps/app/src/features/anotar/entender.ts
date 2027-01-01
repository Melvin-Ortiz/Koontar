// Un texto cualquiera → movimientos listos para revisar. Puede ser lo que la persona escribe o
// dicta, un aviso del banco, varios SMS juntos o un pedazo de estado de cuenta. Lógica pura.
import type { Fecha } from '@koontar/core';

import { leerTexto } from '../importar/lectura/leer';
import { fechaAlInicio } from '../importar/lectura/valores';

import { leerAviso, type AvisoBanco, type MotivoIgnorar } from './aviso';
import { deAviso, deFrase, type Borrador, type ContextoAnotar } from './borrador';
import { corrigeLoAnterior } from './charla';
import { diceQueNo, leerFrase } from './frase';

export type Entendido =
  | { tipo: 'nada' }
  | { tipo: 'ignorado'; motivo: MotivoIgnorar | 'no_paso' }
  /** Son muchos renglones de un estado: se importa entero, que además cuadra el saldo. */
  | { tipo: 'estado' }
  | { tipo: 'borradores'; borradores: Borrador[] };

/** ¿Se sabe que lo mandó un banco? Si no, es algo que la persona escribió. */
const esDeBanco = (a: AvisoBanco) => a.banco !== null || a.origen4 !== null || a.destino4 !== null;

function pareceEstado(texto: string, hoy: Fecha): boolean {
  const renglones = texto.split('\n');
  if (renglones.filter((r) => /\d[.,]\d{2}\b/.test(r)).length < 4) return false;
  if (
    renglones.filter((r) => fechaAlInicio(r) !== null && /\d[.,]\d{2}\b.*\d[.,]\d{2}\b/.test(r))
      .length >= 4
  ) {
    return true;
  }
  try {
    return leerTexto(texto, hoy).some((e) => e.lineas.length >= 4);
  } catch {
    return false;
  }
}

/** Avisos distintos del mismo texto: dos compras iguales el mismo día no son una repetida. */
export function borradoresDeAvisos(avisos: readonly AvisoBanco[], ctx: ContextoAnotar): Borrador[] {
  const vistos = new Map<string, number>();
  return avisos.flatMap((a) => {
    const k = `${a.monto}|${a.fecha}|${a.quien}|${a.origen4}`;
    const turno = vistos.get(k) ?? 0;
    vistos.set(k, turno + 1);
    return deAviso(a, ctx, turno);
  });
}

export function entender(
  texto: string,
  ctx: ContextoAnotar,
  /** Identificador para el movimiento número n, estable mientras la persona escribe. */
  solicitud: (n: number, monto: string) => string,
  asunto = '',
): Entendido {
  const t = texto.trim();
  if (!t) return { tipo: 'nada' };

  const renglones = t.split(/\n+/).map((r) => r.trim());
  if (!asunto && renglones.length > 1) {
    // Varios SMS o notificaciones pegados juntos, uno por renglón.
    const sueltos = renglones.map((r) => leerAviso(r, ctx.hoy));
    const avisos = sueltos.flatMap((r) => (r && 'avisos' in r ? r.avisos.filter(esDeBanco) : []));
    if (avisos.length > 1)
      return { tipo: 'borradores', borradores: borradoresDeAvisos(avisos, ctx) };
  }

  const uno = leerAviso(t, ctx.hoy, asunto);
  if (uno && 'ignorar' in uno) return { tipo: 'ignorado', motivo: uno.ignorar };
  if (uno && 'avisos' in uno && (asunto || uno.avisos.every(esDeBanco))) {
    const borradores = borradoresDeAvisos(uno.avisos, ctx);
    // Reversaron una compra que aquí no está: no hay nada que devolver.
    return borradores.length > 0
      ? { tipo: 'borradores', borradores }
      : { tipo: 'ignorado', motivo: 'rechazada' };
  }
  if (asunto) return { tipo: 'nada' };
  if (pareceEstado(t, ctx.hoy)) return { tipo: 'estado' };

  // Al seguir dictando, "no, perdón, fueron 600" llega en otro renglón.
  const dichos = renglones.reduce<string[]>((x, r) => {
    if (x.length > 0 && corrigeLoAnterior(r)) x.push(`${x.pop()!}, ${r}`);
    else x.push(r);
    return x;
  }, []);
  const leidas = dichos.flatMap((r) => leerFrase(r, ctx.cuentas, ctx.hoy));
  if (leidas.length === 0)
    return /\d|mil|cien/.test(t) && renglones.some(diceQueNo)
      ? { tipo: 'ignorado', motivo: 'no_paso' }
      : { tipo: 'nada' };
  let n = 0;
  return {
    tipo: 'borradores',
    borradores: deFrase(leidas, ctx, () => solicitud(n, leidas[n++]!.monto), t),
  };
}
