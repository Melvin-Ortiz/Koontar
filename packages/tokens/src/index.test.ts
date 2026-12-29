import { describe, expect, it } from 'vitest';
import { claseVentana, claro, contraste, deuteranopia, oscuro, tipo, type Paleta } from './index';

// Pares reales que usan los componentes: [texto, fondo, mínimo].
function pares(p: Paleta): [string, string, string, string, number][] {
  const fondos: [string, string][] = [
    ['fondo', p.fondo],
    ['superficie', p.superficie],
    ['superficieAlt', p.superficieAlt],
    ['elevada', p.elevada],
  ];
  const textos: [string, string][] = [
    ['texto', p.texto],
    ['textoSuave', p.textoSuave],
    ['textoTenue', p.textoTenue],
    ['primario', p.primario],
    ['entrada', p.entrada],
    ['peligro', p.peligro],
    ['aviso', p.aviso],
    ['exito', p.exito],
    ['acento', p.acento],
  ];
  const out: [string, string, string, string, number][] = [];
  for (const [tn, t] of textos) for (const [fn, f] of fondos) out.push([tn, t, fn, f, 4.5]);
  out.push(['sobrePrimario', p.sobrePrimario, 'primario', p.primario, 4.5]);
  out.push(['sobrePeligro', p.sobrePeligro, 'peligro', p.peligro, 4.5]);
  out.push(['sobreTinta', p.sobreTinta, 'tinta', p.tinta, 4.5]);
  out.push(['sobreTintaSuave', p.sobreTintaSuave, 'tinta', p.tinta, 4.5]);
  out.push(['sobreTintaSuave', p.sobreTintaSuave, 'tintaAlta', p.tintaAlta, 4.5]);
  out.push(['peligroSobreTinta', p.peligroSobreTinta, 'tintaAlta', p.tintaAlta, 4.5]);
  out.push(['sobreAccion', p.sobreAccion, 'accion', p.accion, 4.5]);
  out.push(['texto', p.texto, 'control', p.control, 4.5]);
  // El símbolo de sumar es un icono grande: 3:1 sobre la mitad de la cinta.
  out.push(['sobreCinta', p.sobreCinta, 'cinta', p.cinta[1], 3]);
  out.push(['primario', p.primario, 'primarioSuave', p.primarioSuave, 4.5]);
  out.push(['entrada', p.entrada, 'entradaSuave', p.entradaSuave, 4.5]);
  out.push(['peligro', p.peligro, 'peligroSuave', p.peligroSuave, 4.5]);
  out.push(['aviso', p.aviso, 'avisoSuave', p.avisoSuave, 4.5]);
  out.push(['exito', p.exito, 'exitoSuave', p.exitoSuave, 4.5]);
  out.push(['texto', p.texto, 'primarioSuave', p.primarioSuave, 4.5]);
  // Bordes de controles: 3:1 contra la superficie (WCAG 1.4.11).
  out.push(['bordeFuerte', p.bordeFuerte, 'superficie', p.superficie, 3]);
  out.push(['foco', p.foco, 'superficie', p.superficie, 3]);
  return out;
}

describe.each([
  ['claro', claro],
  ['oscuro', oscuro],
] as const)('paleta %s', (_n, p) => {
  it.each(pares(p))('%s sobre %s cumple AA', (tn, t, fn, f, minimo) => {
    expect(contraste(t, f), `${tn} sobre ${fn}`).toBeGreaterThanOrEqual(minimo);
  });
  it('mismos nombres en claro y oscuro', () => {
    expect(Object.keys(p).sort()).toEqual(Object.keys(claro).sort());
  });
  it('entrada y peligro se distinguen con daltonismo', () => {
    expect(contraste(deuteranopia(p.entrada), deuteranopia(p.peligro))).toBeGreaterThan(1.3);
  });
  it('el gasto no es rojo', () => {
    expect(p.salida).toBe(p.texto);
  });
});

describe('tipografía y ventanas', () => {
  it('nada por debajo de 13 px y cuerpo de 17', () => {
    for (const r of Object.values(tipo)) expect(r.tamano).toBeGreaterThanOrEqual(13);
    expect(tipo.cuerpo.tamano).toBe(17);
  });
  it('clase de ventana', () => {
    expect(claseVentana(375)).toBe('telefono');
    expect(claseVentana(768)).toBe('tablet');
    expect(claseVentana(1280)).toBe('escritorio');
    expect(claseVentana(1920)).toBe('ancho');
  });
});
