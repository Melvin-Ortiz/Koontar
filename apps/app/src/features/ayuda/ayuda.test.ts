import { describe, expect, it } from 'vitest';

import type { Guia } from '@/ui/componentes';

import { GUIAS } from './guias';
import { primerosPasos, type DatosPasos } from './pasos';
import { buscarTemas, GLOSARIO, TEMAS } from './temas';

const NADA: DatosPasos = {
  objetivo: null,
  conSaldo: false,
  conGasto: false,
  conSueldo: false,
  conFijos: false,
  conLimite: false,
  conMeta: false,
  conDeuda: false,
};

describe('primeros pasos', () => {
  it('empieza por el saldo, y quien quiere salir de deudas las anota enseguida', () => {
    for (const objetivo of [null, 'ahorrar', 'deudas', 'control', 'todo']) {
      const p = primerosPasos({ ...NADA, objetivo });
      expect(p[0]!.id).toBe('saldo');
      expect(p[1]!.id).toBe(objetivo === 'deudas' ? 'deuda' : 'gasto');
      expect(new Set(p.map((x) => x.id)).size).toBe(p.length);
    }
  });

  it('un paso está hecho cuando los datos lo dicen', () => {
    const p = primerosPasos({ ...NADA, conGasto: true });
    expect(p.find((x) => x.id === 'gasto')!.hecho).toBe(true);
    expect(p.find((x) => x.id === 'saldo')!.hecho).toBe(false);
  });

  it('con una sola cuenta, poner el saldo abre esa cuenta', () => {
    expect(primerosPasos({ ...NADA, cuenta: 'c1' })[0]!.ruta).toBe('/cuenta/c1?ajustar=1');
  });

  it('lo que se dejó para después cuenta como resuelto', () => {
    const p = primerosPasos({ ...NADA, saltados: ['fijos'] });
    expect(p.find((x) => x.id === 'fijos')!.hecho).toBe(true);
  });
});

describe('ayuda', () => {
  const primero = (texto: string) => buscarTemas(texto)[0]?.id;

  it('encuentra con las palabras de la gente, con o sin acentos', () => {
    expect(primero('borrar')).toBe('corregir');
    expect(primero('dólares')).toBe(primero('dolares'));
    expect(buscarTemas('san').length).toBeGreaterThan(0);
    expect(buscarTemas('xyzxyz')).toEqual([]);
  });

  it('ningún tema se repite y todos dicen qué hacer', () => {
    const temas = TEMAS.flatMap((g) => g.temas);
    expect(new Set(temas.map((x) => x.id)).size).toBe(temas.length);
    for (const x of temas) {
      expect(x.pasos.length).toBeGreaterThan(0);
      expect(x.pasos.length).toBeLessThanOrEqual(4);
      if (x.ir) expect(x.ir.ruta.startsWith('/')).toBe(true);
    }
    expect(GLOSARIO.length).toBeGreaterThan(5);
  });

  it('las guías de los campos se leen de un vistazo', () => {
    for (const [clave, g] of Object.entries(GUIAS) as [string, Guia][]) {
      expect(g.texto || g.puntos, clave).toBeTruthy();
      expect(g.texto?.length ?? 0, clave).toBeLessThanOrEqual(120);
      expect(g.puntos?.length ?? 0, clave).toBeLessThanOrEqual(3);
      for (const [, dice] of g.puntos ?? []) expect(dice.length, clave).toBeLessThanOrEqual(75);
    }
  });
});
