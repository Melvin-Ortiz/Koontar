import { createHash } from 'node:crypto';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { almacen } from '@/lib/almacen';

import {
  estadoAceptacion,
  leerAceptacion,
  recordarAceptacion,
  tomarAceptacion,
  type Aceptada,
} from './aceptacion';
import { DOCUMENTOS, VERSION_LEGAL } from './documentos';

vi.mock('@/lib/supabase', () => ({ supabase: { from: () => tabla } }));

let guardadas: Aceptada[] = [];
let falla = false;
const tabla = {
  upsert: async (filas: Aceptada[]) => {
    if (falla) return { error: new Error('sin red') };
    guardadas.push(...filas);
    return { error: null };
  },
  select: () => ({ eq: async () => ({ data: guardadas, error: null }) }),
};
const todas = (version: string): Aceptada[] =>
  ['terminos', 'privacidad', 'transferencia_datos'].map((documento) => ({ documento, version }));

beforeEach(() => {
  guardadas = [];
  falla = false;
  almacen.removeItem('koontar.acepta.v1');
});

describe('aceptar los términos', () => {
  it('compara con la versión de hoy', () => {
    expect(estadoAceptacion(todas(VERSION_LEGAL))).toBe('al_dia');
    expect(estadoAceptacion([])).toBe('nueva');
    expect(estadoAceptacion(todas('2025-01'))).toBe('cambio');
    expect(estadoAceptacion(todas(VERSION_LEGAL).slice(1))).toBe('cambio');
  });

  it('al volver de Google queda guardada lo que marcó antes de salir', async () => {
    recordarAceptacion();
    expect(await leerAceptacion('u1')).toBe('al_dia');
    expect(guardadas).toHaveLength(3);
    expect(guardadas.every((x) => x.version === VERSION_LEGAL)).toBe(true);
  });

  it('sin haberla marcado, la pide', async () => {
    expect(await leerAceptacion('u1')).toBe('nueva');
    expect(guardadas).toHaveLength(0);
  });

  it('si no se pudo guardar, no se pierde', async () => {
    recordarAceptacion();
    falla = true;
    expect(await leerAceptacion('u1')).toBe('nueva');
    falla = false;
    expect(await leerAceptacion('u1')).toBe('al_dia');
  });

  it('vale una hora y una sola vez', () => {
    recordarAceptacion(0);
    expect(tomarAceptacion(2 * 60 * 60_000)).toBe(false);
    recordarAceptacion(0);
    expect(tomarAceptacion(1000)).toBe(true);
    expect(tomarAceptacion(1000)).toBe(false);
  });

  it('cambiar el texto obliga a subir la versión', () => {
    const texto = JSON.stringify([DOCUMENTOS.terminos, DOCUMENTOS.privacidad]);
    const huella = createHash('sha256').update(texto).digest('hex').slice(0, 16);
    // Si esto falla porque cambiaste un documento: sube VERSION_LEGAL y pon aquí las dos cosas.
    expect({ version: VERSION_LEGAL, huella }).toEqual({
      version: '2026-12-31',
      huella: '0e8327e31b3bb0dc',
    });
  });
});
