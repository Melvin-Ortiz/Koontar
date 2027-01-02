// Las cuentas del recorte: dónde está la foto dentro del círculo y qué trozo se guarda.

/** Lado de la imagen guardada: se ve nítida a 96 puntos en una pantalla de alta densidad. */
export const LADO = 256;
/** Lo más que pesa, en letras: la base no acepta más (ver la migración de avatares). */
export const TOPE = 80_000;
export const ZOOM_MAXIMO = 4;

/** Cuánto se movió la foto desde el centro, en puntos de pantalla, y cuánto se acercó. */
export type Encuadre = { x: number; y: number; zoom: number };
export const CENTRADA: Encuadre = { x: 0, y: 0, zoom: 1 };

type Medidas = { ancho: number; alto: number };

/** El tamaño al que se dibuja la foto: con zoom 1, su lado corto llena el círculo. */
export function dibujada({ ancho, alto }: Medidas, zoom: number, marco: number) {
  const escala = (marco / Math.min(ancho, alto)) * zoom;
  return { ancho: ancho * escala, alto: alto * escala, escala };
}

/** El mismo encuadre, sin dejar huecos: la foto siempre cubre el círculo. */
export function sujetar(foto: Medidas, e: Encuadre, marco: number): Encuadre {
  const zoom = Math.min(ZOOM_MAXIMO, Math.max(1, e.zoom));
  const d = dibujada(foto, zoom, marco);
  const mx = Math.max(0, (d.ancho - marco) / 2);
  const my = Math.max(0, (d.alto - marco) / 2);
  const entre = (v: number, m: number) => Math.min(m, Math.max(-m, v)) + 0;
  return { x: entre(e.x, mx), y: entre(e.y, my), zoom };
}

/** Acerca o aleja sin que se corra lo que está en el centro. */
export function acercar(foto: Medidas, e: Encuadre, veces: number, marco: number): Encuadre {
  const zoom = Math.min(ZOOM_MAXIMO, Math.max(1, e.zoom * veces));
  const k = zoom / e.zoom;
  return sujetar(foto, { x: e.x * k, y: e.y * k, zoom }, marco);
}

/** El cuadrado de la foto original que se ve en el círculo, en sus propios píxeles. */
export function trozoVisible(foto: Medidas, encuadre: Encuadre, marco: number) {
  const e = sujetar(foto, encuadre, marco);
  const { escala } = dibujada(foto, e.zoom, marco);
  const lado = marco / escala;
  return {
    x: foto.ancho / 2 - e.x / escala - lado / 2,
    y: foto.alto / 2 - e.y / escala - lado / 2,
    lado,
  };
}
