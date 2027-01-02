import { describe, expect, it } from 'vitest';
import {
  claseVentana,
  claro,
  contraste,
  deuteranopia,
  fondoLateral,
  lateral,
  luminancia,
  oscuro,
  tipo,
  type Paleta,
} from './index';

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
  // Lo que se toca va sobre cualquier fondo, y su texto se lee en todos.
  for (const [tn, t] of textos) out.push([tn, t, 'control', p.control, 4.5]);
  // Bordes de controles: 3:1 contra lo que tienen detrás (WCAG 1.4.11).
  for (const [fn, f] of fondos) out.push(['bordeFuerte', p.bordeFuerte, fn, f, 3]);
  for (const [n, [fondo, icono]] of Object.entries(p.tintes)) {
    out.push([`tinte ${n}`, icono, 'su fondo', fondo, 4.5]);
    out.push([`tinte ${n}`, icono, 'superficie', p.superficie, 4.5]);
  }
  for (const [n, [arriba, abajo, medio]] of Object.entries(p.paneles))
    for (const fondo of [arriba, abajo, medio]) {
      out.push(['sobreTinta', p.sobreTinta, `panel ${n}`, fondo, 4.5]);
      out.push(['sobreTintaSuave', p.sobreTintaSuave, `panel ${n}`, fondo, 4.5]);
      out.push(['peligroSobreTinta', p.peligroSobreTinta, `panel ${n}`, fondo, 4.5]);
    }
  out.push(['foco', p.foco, 'superficie', p.superficie, 3]);
  return out;
}

describe.each([
  ['claro', claro],
  ['oscuro', oscuro],
  ['panel lateral', lateral],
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
  // Los escalones del fondo a la tarjeta y de la tarjeta a un control: si se acercan, la
  // pantalla se vuelve una sola mancha. Se midió en las 41 pantallas (docs/jerarquia-visual.md).
  it('cada capa se distingue de la de atrás', () => {
    expect(contraste(p.superficie, p.fondo)).toBeGreaterThanOrEqual(1.13);
    expect(contraste(p.elevada, p.fondo)).toBeGreaterThanOrEqual(1.13);
    expect(contraste(p.superficieAlt, p.superficie)).toBeGreaterThanOrEqual(1.2);
    expect(contraste(p.control, p.superficie)).toBeGreaterThanOrEqual(1.24);
    for (const [f] of Object.values(p.tintes))
      expect(contraste(f, p.superficie)).toBeGreaterThanOrEqual(1.1);
  });
  // Lo secundario se lee de un vistazo, no solo «cumple»: por encima de 7 sobre su tarjeta.
  it('los textos grises se distinguen con claridad', () => {
    for (const f of [p.fondo, p.superficie, p.elevada]) {
      expect(contraste(p.textoSuave, f)).toBeGreaterThanOrEqual(7);
      expect(contraste(p.textoTenue, f)).toBeGreaterThanOrEqual(p === oscuro ? 7 : 5.8);
    }
  });
  it('el gasto no es rojo', () => {
    expect(p.salida).toBe(p.texto);
  });
});

// El panel lateral no entra aquí: es una franja de color, nunca el fondo de una pantalla.
describe.each([
  ['claro', claro],
  ['oscuro', oscuro],
])('fondo de pantalla en %s', (_, p) => {
  it('no es negro ni blanco puro', () => {
    expect(luminancia(p.fondo)).toBeGreaterThan(0.014);
    expect(luminancia(p.fondo)).toBeLessThan(0.92);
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
