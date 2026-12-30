import { describe, expect, it } from 'vitest';

import { AVATARES, dibujoDe, imagenDe } from './avatares';
import { acercar, CENTRADA, sujetar, trozoVisible, ZOOM_MAXIMO } from './recorte';

const apaisada = { ancho: 4000, alto: 3000 };

describe('el recorte de la foto', () => {
  it('sin tocar nada guarda el cuadrado del centro', () => {
    expect(trozoVisible(apaisada, CENTRADA, 240)).toEqual({ x: 500, y: 0, lado: 3000 });
  });
  it('nunca deja un hueco: la foto cubre el círculo aunque se arrastre lejos', () => {
    const e = sujetar(apaisada, { x: 900, y: 900, zoom: 1 }, 240);
    expect(e).toEqual({ x: 40, y: 0, zoom: 1 });
    expect(trozoVisible(apaisada, { x: 900, y: 0, zoom: 1 }, 240).x).toBe(0);
  });
  it('mover a la derecha enseña lo de la izquierda', () => {
    expect(trozoVisible(apaisada, { x: 20, y: 0, zoom: 1 }, 240).x).toBe(250);
  });
  it('acercar guarda un trozo más pequeño y respeta el tope', () => {
    expect(trozoVisible(apaisada, acercar(apaisada, CENTRADA, 2, 240), 240)).toEqual({
      x: 1250,
      y: 750,
      lado: 1500,
    });
    expect(acercar(apaisada, CENTRADA, 99, 240).zoom).toBe(ZOOM_MAXIMO);
    expect(acercar(apaisada, CENTRADA, 0.1, 240).zoom).toBe(1);
  });
});

describe('los avatares', () => {
  it('cada uno tiene clave, nombre y dibujo propios', () => {
    expect(new Set(AVATARES.map((a) => a.clave)).size).toBe(AVATARES.length);
    expect(new Set(AVATARES.map((a) => a.nombre)).size).toBe(AVATARES.length);
    // La base solo acepta claves con esta forma.
    for (const a of AVATARES) {
      expect(a.clave).toMatch(/^[a-z]{3,20}-[0-9]{1,2}$/);
      expect(dibujoDe(a.clave)).toMatch(/^data:image\/svg/);
    }
  });
  it('sin nada o con una clave que ya no existe, van las iniciales', () => {
    expect(imagenDe(null)).toBeNull();
    expect(imagenDe(undefined)).toBeNull();
    expect(imagenDe('persona-99')).toBeNull();
    expect(imagenDe('data:image/webp;base64,AAAA')).toBe('data:image/webp;base64,AAAA');
  });
});
