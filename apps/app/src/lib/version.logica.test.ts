import { describe, expect, it } from 'vitest';

import { ABRIENDO, esDeTrabajo, OTRA_VEZ, pasaSola } from './version.logica';

const base = { ahora: 1e6, abierta: 1e6 - 3000, toco: false, ocupada: false, ultimaRecarga: 0 };

describe('versión nueva', () => {
  it('pasa sola al abrir la app', () => {
    expect(pasaSola(base)).toBe(true);
  });
  it('pregunta si la persona ya empezó', () => {
    expect(pasaSola({ ...base, toco: true })).toBe(false);
    expect(pasaSola({ ...base, ocupada: true })).toBe(false);
    expect(pasaSola({ ...base, abierta: base.ahora - ABRIENDO })).toBe(false);
  });
  it('no da vueltas recargando', () => {
    expect(pasaSola({ ...base, ultimaRecarga: base.ahora - OTRA_VEZ + 1 })).toBe(false);
  });
  it('sabe en qué pantallas hay algo a medias', () => {
    for (const r of ['/anotar', '/registrar', '/importar', '/cuenta/nueva', '/san/nuevo'])
      expect(esDeTrabajo(r), r).toBe(true);
    for (const r of ['/', '/movimientos', '/cuenta/1', '/avisos', '/entrar'])
      expect(esDeTrabajo(r), r).toBe(false);
  });
});
