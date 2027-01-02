import { describe, expect, it } from 'vitest';

import type { Equipo } from '@/lib/equipo';

import { comoOir, comoPermitir, falloDeVoz, modoDictado, sumarDicho } from './dictado';

const e = (x: Partial<Equipo>): Equipo => ({
  sistema: 'android',
  tableta: false,
  navegador: 'chrome',
  version: null,
  ...x,
});
const modo = (x: Partial<Equipo>, y: Partial<Parameters<typeof modoDictado>[0]> = {}) =>
  modoDictado({ tieneReconocedor: true, equipo: e(x), instalada: false, noPuede: false, ...y });

describe('dónde se ofrece dictar', () => {
  it('escucha donde el navegador puede', () => {
    expect(modo({})).toBe('navegador');
    expect(modo({}, { instalada: true })).toBe('navegador');
    expect(modo({ sistema: 'ios', navegador: 'safari' })).toBe('navegador');
    expect(modo({ sistema: 'otro' })).toBe('navegador');
  });

  it('en el teléfono, si no puede, lleva al micrófono del teclado', () => {
    expect(modo({ sistema: 'ios', navegador: 'safari' }, { instalada: true })).toBe('teclado');
    expect(modo({ navegador: 'dentro' })).toBe('teclado');
    expect(modo({ navegador: 'firefox' }, { tieneReconocedor: false })).toBe('teclado');
    expect(modo({}, { noPuede: true })).toBe('teclado');
  });

  it('en la computadora, si no puede, no sale', () => {
    expect(modo({ sistema: 'otro' }, { tieneReconocedor: false })).toBeNull();
    expect(modo({ sistema: 'mac' }, { noPuede: true })).toBeNull();
    expect(
      modoDictado({ tieneReconocedor: true, equipo: null, instalada: false, noPuede: false }),
    ).toBeNull();
  });
});

describe('qué pasó cuando falla', () => {
  const de = (error: string, x: Partial<Parameters<typeof falloDeVoz>[1]> = {}) =>
    falloDeVoz(error, { sistema: 'otro', conRed: true, permiso: 'prompt', seguidos: 1, ...x });

  it('distingue el permiso negado de un navegador sin el servicio', () => {
    expect(de('not-allowed', { permiso: 'denied' })).toBe('permiso');
    expect(de('not-allowed', { permiso: 'granted' })).toBe('no_puede');
    expect(de('service-not-allowed')).toBe('no_puede');
    expect(de('service-not-allowed', { sistema: 'android' })).toBe('teclado');
    expect(de('service-not-allowed', { sistema: 'ios' })).toBe('dictado');
  });

  it('un fallo de red es la red, hasta que se repite con conexión', () => {
    expect(de('network')).toBe('red');
    expect(de('network', { seguidos: 2 })).toBe('no_puede');
    expect(de('network', { seguidos: 5, conRed: false })).toBe('red');
  });

  it('si el iPhone oye pero no entrega nada, a la segunda lleva al teclado', () => {
    expect(de('mudo', { sistema: 'ios' })).toBe('silencio');
    expect(de('mudo', { sistema: 'ios', seguidos: 2 })).toBe('teclado');
    expect(de('mudo', { sistema: 'android', seguidos: 2 })).toBe('silencio');
  });

  it('sin micrófono y sin voz', () => {
    expect(de('audio-capture')).toBe('microfono');
    expect(de('no-speech')).toBe('silencio');
  });

  it('dice dónde se devuelve el permiso en cada equipo', () => {
    expect(comoPermitir(e({ sistema: 'ios', navegador: 'safari' }), false)).toMatch(/Safari/);
    expect(comoPermitir(e({ sistema: 'ios', navegador: 'chrome' }), false)).toMatch(/Ajustes/);
    expect(comoPermitir(e({}), true)).toMatch(/navegador/);
    expect(comoPermitir(e({}), false)).toMatch(/izquierda/);
  });
});

describe('dictar una nota larga', () => {
  it('una pausa no la corta, salvo en el iPhone', () => {
    expect(comoOir('otro')).toBe('corrido');
    expect(comoOir('mac')).toBe('corrido');
    expect(comoOir('android')).toBe('tandas');
    expect(comoOir('ios')).toBe('una');
  });
  it('seguir dictando suma a lo que ya estaba', () => {
    expect(sumarDicho('', '500 de comida')).toBe('500 de comida');
    expect(sumarDicho('500 de comida', '200 de pasaje')).toBe('500 de comida\n200 de pasaje');
  });
});
