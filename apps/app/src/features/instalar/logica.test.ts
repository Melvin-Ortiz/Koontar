import { describe, expect, it } from 'vitest';

import type { Equipo } from '@/lib/equipo';

import { comoInstalar, seOfrece } from './logica';

const equipo = (e: Partial<Equipo>): Equipo => ({
  sistema: 'ios',
  tableta: false,
  navegador: 'safari',
  version: 26,
  ...e,
});
const no = { instalada: false, directo: false };
const textos = (e: Equipo) => {
  const i = comoInstalar(e, no);
  return 'pasos' in i ? i.pasos.map((p) => p.texto).join(' ') : '';
};

describe('instalar', () => {
  it('en iPhone explica dónde está cada botón', () => {
    expect(textos(equipo({}))).toContain('Abrir como app web');
    expect(textos(equipo({ version: 18.4 }))).not.toContain('Abrir como app web');
    expect(textos(equipo({}))).toContain('Agregar a Inicio');
  });
  it('avisa si el iPhone es muy viejo para las notificaciones', () => {
    expect(comoInstalar(equipo({ version: 16.3 }), no)).toHaveProperty(
      'nota',
      'Para recibir notificaciones, actualiza tu iPhone a iOS 16.4 o más.',
    );
    expect(comoInstalar(equipo({ version: 16.4 }), no)).toHaveProperty('nota', undefined);
  });
  it('dentro de otra app manda al navegador', () => {
    for (const sistema of ['ios', 'android'] as const) {
      const e = equipo({ sistema, navegador: 'dentro' });
      const i = comoInstalar(e, no);
      expect(i.modo).toBe('otro');
      expect(seOfrece(e, i)).toBe(false);
    }
  });
  it('con botón propio no hay pasos, e instalada no se ofrece', () => {
    const e = equipo({ sistema: 'android', navegador: 'chrome', version: null });
    expect(comoInstalar(e, { instalada: false, directo: true })).toEqual({ modo: 'boton' });
    expect(seOfrece(e, comoInstalar(e, { instalada: true, directo: true }))).toBe(false);
  });
  it('en la computadora no interrumpe si hay que seguir pasos', () => {
    const e = equipo({ sistema: 'mac', version: 18 });
    expect(textos(e)).toContain('Agregar al Dock');
    expect(seOfrece(e, comoInstalar(e, no))).toBe(false);
    const f = equipo({ sistema: 'otro', navegador: 'firefox', version: null });
    expect(comoInstalar(f, no).modo).toBe('otro');
  });
});
