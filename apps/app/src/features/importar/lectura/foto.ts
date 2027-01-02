// Una foto de un papel, lista para reconocer sus letras: luz pareja, derecha y con contraste.
// Trabaja con los grises de la imagen, sin nada del navegador. Lógica pura.

export type Grises = { px: Uint8ClampedArray; ancho: number; alto: number };

/** Los grises de una imagen RGBA. */
export function grisesDe(rgba: Uint8ClampedArray, ancho: number, alto: number): Grises {
  const px = new Uint8ClampedArray(ancho * alto);
  for (let i = 0, j = 0; i < px.length; i++, j += 4)
    px[i] = (rgba[j]! * 77 + rgba[j + 1]! * 150 + rgba[j + 2]! * 29) >> 8;
  return { px, ancho, alto };
}

const percentil = (cuenta: Uint32Array, total: number, p: number) => {
  let falta = total * p;
  for (let v = 0; v < 256; v++) if ((falta -= cuenta[v]!) < 0) return v;
  return 255;
};
function histograma({ px }: Grises, paso = 7): { cuenta: Uint32Array; total: number } {
  const cuenta = new Uint32Array(256);
  let total = 0;
  for (let i = 0; i < px.length; i += paso, total++) cuenta[px[i]!]!++;
  return { cuenta, total };
}

/**
 * Cada punto, negro o blanco según la media de su vecindad: así el borde de una sombra que cruza
 * un código QR no le cambia los cuadros.
 */
export function blancoYNegro({ px, ancho, alto }: Grises, radio: number): Grises {
  const w = ancho + 1;
  const acumulada = new Float64Array(w * (alto + 1));
  for (let y = 0; y < alto; y++) {
    let fila = 0;
    for (let x = 0; x < ancho; x++) {
      fila += px[y * ancho + x]!;
      acumulada[(y + 1) * w + x + 1] = acumulada[y * w + x + 1]! + fila;
    }
  }
  const salida = new Uint8ClampedArray(px.length);
  for (let y = 0; y < alto; y++) {
    const y0 = Math.max(0, y - radio) * w;
    const y1 = Math.min(alto, y + radio + 1) * w;
    for (let x = 0; x < ancho; x++) {
      const x0 = Math.max(0, x - radio);
      const x1 = Math.min(ancho, x + radio + 1);
      const suma =
        acumulada[y1 + x1]! - acumulada[y0 + x1]! - acumulada[y1 + x0]! + acumulada[y0 + x0]!;
      const media = suma / ((x1 - x0) * ((y1 - y0) / w));
      salida[y * ancho + x] = px[y * ancho + x]! < media * 0.88 ? 0 : 255;
    }
  }
  return { px: salida, ancho, alto };
}

/**
 * Quita sombras y oscuridad: cada punto se compara con lo claro que es el papel a su alrededor.
 * Una captura en modo oscuro se voltea primero, para que la letra quede negra sobre blanco.
 */
export function emparejarLuz(g: Grises): Grises {
  const { ancho, alto } = g;
  const h = histograma(g);
  const oscura = percentil(h.cuenta, h.total, 0.5) < 60 && percentil(h.cuenta, h.total, 0.99) > 175;
  const px = oscura ? g.px.map((v) => 255 - v) : g.px;

  // Lo claro del papel, en una cuadrícula: el percentil alto aguanta las letras de cada cuadro.
  const lado = Math.max(16, Math.round(ancho / 40));
  const nx = Math.ceil(ancho / lado);
  const ny = Math.ceil(alto / lado);
  const papel = new Float32Array(nx * ny);
  const cuenta = new Uint32Array(256);
  for (let by = 0; by < ny; by++)
    for (let bx = 0; bx < nx; bx++) {
      cuenta.fill(0);
      let total = 0;
      for (let y = by * lado; y < Math.min(alto, (by + 1) * lado); y += 2)
        for (let x = bx * lado; x < Math.min(ancho, (bx + 1) * lado); x += 2, total++)
          cuenta[px[y * ancho + x]!]!++;
      papel[by * nx + bx] = Math.max(24, percentil(cuenta, total, 0.85));
    }
  // Suave, para que el borde de una sombra no deje una raya.
  const suave = new Float32Array(papel.length);
  for (let y = 0; y < ny; y++)
    for (let x = 0; x < nx; x++) {
      let suma = 0;
      let n = 0;
      for (let j = Math.max(0, y - 1); j <= Math.min(ny - 1, y + 1); j++)
        for (let i = Math.max(0, x - 1); i <= Math.min(nx - 1, x + 1); i++, n++)
          suma += papel[j * nx + i]!;
      suave[y * nx + x] = suma / n;
    }

  const salida = new Uint8ClampedArray(px.length);
  for (let y = 0; y < alto; y++) {
    const fy = Math.min(ny - 1, Math.max(0, y / lado - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(ny - 1, y0 + 1);
    const ty = fy - y0;
    for (let x = 0; x < ancho; x++) {
      const fx = Math.min(nx - 1, Math.max(0, x / lado - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(nx - 1, x0 + 1);
      const tx = fx - x0;
      const aqui =
        (suave[y0 * nx + x0]! * (1 - tx) + suave[y0 * nx + x1]! * tx) * (1 - ty) +
        (suave[y1 * nx + x0]! * (1 - tx) + suave[y1 * nx + x1]! * tx) * ty;
      salida[y * ancho + x] = (px[y * ancho + x]! / aqui) * 245;
    }
  }
  // La letra desvaída de un recibo viejo se lleva a negro.
  const s = histograma({ px: salida, ancho, alto });
  const tinta = Math.min(140, percentil(s.cuenta, s.total, 0.02));
  const claro = 225;
  for (let i = 0; i < salida.length; i++)
    salida[i] = ((salida[i]! - tinta) * 255) / (claro - tinta);

  // Fuera del papel no hay nada que leer, y el recorte deja las letras más grandes.
  const hoja = oscura ? null : hallarPapel(papel, nx, ny);
  if (!hoja) {
    blanquearManchas(salida, ancho, alto);
    return { px: salida, ancho, alto };
  }
  const [cx0, cy0, cx1, cy1] = hoja.caja;
  const x0 = cx0 * lado;
  const y0 = cy0 * lado;
  const w = Math.min(ancho, (cx1 + 1) * lado) - x0;
  const h2 = Math.min(alto, (cy1 + 1) * lado) - y0;
  const recorte = new Uint8ClampedArray(w * h2).fill(255);
  for (let y = 0; y < h2; y++) {
    const f = hoja.filas[Math.floor((y + y0) / lado)];
    if (!f) continue;
    const a = f[0] * lado;
    const b = Math.min(ancho, (f[1] + 1) * lado);
    recorte.set(salida.subarray((y + y0) * ancho + a, (y + y0) * ancho + b), y * w + a - x0);
  }
  return { px: recorte, ancho: w, alto: h2 };
}

/** Cuando el papel no se distingue, la mesa y los bordes quedan como manchas: ningún texto es casi
 * todo tinta. */
function blanquearManchas(px: Uint8ClampedArray, ancho: number, alto: number) {
  const lado = Math.max(8, Math.round(ancho / 90));
  const nx = Math.ceil(ancho / lado);
  const ny = Math.ceil(alto / lado);
  const tinta = new Float32Array(nx * ny);
  for (let by = 0; by < ny; by++)
    for (let bx = 0; bx < nx; bx++) {
      let n = 0;
      let total = 0;
      for (let y = by * lado; y < Math.min(alto, (by + 1) * lado); y += 2)
        for (let x = bx * lado; x < Math.min(ancho, (bx + 1) * lado); x += 2, total++)
          if (px[y * ancho + x]! < 170) n++;
      tinta[by * nx + bx] = n / total;
    }
  for (let by = 0; by < ny; by++)
    for (let bx = 0; bx < nx; bx++) {
      let suma = 0;
      let n = 0;
      for (let j = Math.max(0, by - 2); j <= Math.min(ny - 1, by + 2); j++)
        for (let i = Math.max(0, bx - 2); i <= Math.min(nx - 1, bx + 2); i++, n++)
          suma += tinta[j * nx + i]!;
      if (suma / n < 0.45) continue;
      for (let y = by * lado; y < Math.min(alto, (by + 1) * lado); y++)
        px.fill(255, y * ancho + bx * lado, y * ancho + Math.min(ancho, (bx + 1) * lado));
    }
}

/**
 * Dónde está el papel sobre la mesa: lo más claro, de una pieza y con forma de hoja. Devuelve por
 * cada fila de la cuadrícula de dónde a dónde llega, o null si no se distingue (una sombra que
 * parte el papel, una captura de pantalla).
 */
function hallarPapel(
  papel: Float32Array,
  nx: number,
  ny: number,
): { filas: ([number, number] | null)[]; caja: [number, number, number, number] } | null {
  const orden = Float32Array.from(papel).sort();
  const total = orden.reduce((a, b) => a + b, 0);
  // El corte que mejor separa lo claro de lo oscuro (Otsu).
  let corte = 0;
  let mejor = 0;
  let suma = 0;
  let razon = 1;
  for (let i = 1; i < orden.length; i++) {
    suma += orden[i - 1]!;
    const a = suma / i;
    const b = (total - suma) / (orden.length - i);
    const v = i * (orden.length - i) * (b - a) ** 2;
    if (v > mejor) [mejor, corte, razon] = [v, (orden[i - 1]! + orden[i]!) / 2, b / a];
  }
  if (razon < 1.35) return null;
  const visto = new Uint8Array(papel.length);
  let pieza: number[] = [];
  for (let k = 0; k < papel.length; k++) {
    if (visto[k] || papel[k]! < corte) continue;
    const esta = [k];
    visto[k] = 1;
    for (let q = 0; q < esta.length; q++) {
      const c = esta[q]!;
      const x = c % nx;
      for (const d of [x > 0 ? c - 1 : -1, x < nx - 1 ? c + 1 : -1, c - nx, c + nx])
        if (d >= 0 && d < papel.length && !visto[d] && papel[d]! >= corte) {
          visto[d] = 1;
          esta.push(d);
        }
    }
    if (esta.length > pieza.length) pieza = esta;
  }
  const n = pieza.length;
  if (n < papel.length * 0.06 || n > papel.length * 0.97) return null;
  // Un rectángulo, aunque esté girado, mide 12 veces la raíz del determinante de su dispersión.
  const mx = pieza.reduce((a, c) => a + (c % nx), 0) / n;
  const my = pieza.reduce((a, c) => a + Math.floor(c / nx), 0) / n;
  let xx = 1 / 12;
  let yy = 1 / 12;
  let xy = 0;
  for (const c of pieza) {
    const x = (c % nx) - mx;
    const y = Math.floor(c / nx) - my;
    xx += (x * x) / n;
    yy += (y * y) / n;
    xy += (x * y) / n;
  }
  if (n / (12 * Math.sqrt(xx * yy - xy * xy)) < 0.95) return null;
  const filas: ([number, number] | null)[] = Array.from({ length: ny }, () => null);
  for (const c of pieza) {
    const x = c % nx;
    const y = Math.floor(c / nx);
    const f = filas[y];
    if (f) filas[y] = [Math.min(f[0], x), Math.max(f[1], x)];
    else filas[y] = [x, x];
  }
  const con = filas.flatMap((f, y) => (f ? [[f[0], f[1], y] as const] : []));
  return {
    filas,
    caja: [
      Math.min(...con.map((f) => f[0])),
      con[0]![2],
      Math.max(...con.map((f) => f[1])),
      con.at(-1)![2],
    ],
  };
}

/** La imagen más pequeña, para medir sin gastar: promedia cuadros. */
function reducir({ px, ancho, alto }: Grises, a: number): Grises {
  const k = Math.max(1, Math.floor(Math.max(ancho, alto) / a));
  const w = Math.floor(ancho / k);
  const h = Math.floor(alto / k);
  const r = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let suma = 0;
      for (let j = 0; j < k; j++)
        for (let i = 0; i < k; i++) suma += px[(y * k + j) * ancho + x * k + i]!;
      r[y * w + x] = suma / (k * k);
    }
  return { px: r, ancho: w, alto: h };
}

/** Qué tan marcados quedan los renglones mirando la imagen con esa inclinación. */
function renglonesCon(puntos: readonly [number, number][], grados: number, largo: number): number {
  const a = (grados * Math.PI) / 180;
  const sen = Math.sin(a);
  const cos = Math.cos(a);
  const filas = new Float64Array(largo * 2);
  for (const [x, y] of puntos) filas[Math.round(y * cos - x * sen) + (largo >> 1)]!++;
  let total = 0;
  for (let i = 1; i < filas.length; i++) total += (filas[i]! - filas[i - 1]!) ** 2;
  return total;
}

const TOPE_GIRO = 25;

/**
 * Cuántos grados hay que enderezar la foto y si está acostada. Con los renglones derechos, las
 * filas con letras y los blancos entre ellas se distinguen más que con cualquier otro giro.
 */
export function inclinacion(
  g: Grises,
  /** Ya se sabe que no está acostada: solo falta cuánto girarla. */
  dePie = false,
): { grados: number; acostada: boolean } {
  const r = reducir(g, 700);
  // Solo el medio: alrededor está la mesa.
  const puntos: [number, number][] = [];
  const acostados: [number, number][] = [];
  const mx = r.ancho * 0.12;
  const my = r.alto * 0.08;
  for (let y = Math.ceil(my); y < r.alto - my; y++)
    for (let x = Math.ceil(mx); x < r.ancho - mx; x++)
      if (r.px[y * r.ancho + x]! < 150) {
        puntos.push([x - r.ancho / 2, y - r.alto / 2]);
        acostados.push([y - r.alto / 2, r.ancho / 2 - x]);
      }
  if (puntos.length < 200) return { grados: 0, acostada: false };
  const largo = Math.ceil(Math.hypot(r.ancho, r.alto)) + 4;
  const mejor = (p: readonly [number, number][]) => {
    let grados = 0;
    let marca = -1;
    const probar = (d: number) => {
      const v = renglonesCon(p, d, largo);
      if (v > marca) [marca, grados] = [v, d];
    };
    for (let d = -TOPE_GIRO; d <= TOPE_GIRO; d += 1) probar(d);
    const cerca = grados;
    for (let d = cerca - 0.75; d <= cerca + 0.75; d += 0.25) probar(d);
    return { grados, marca };
  };
  const derecha = mejor(puntos);
  const lado = dePie ? { grados: 0, marca: 0 } : mejor(acostados);
  return lado.marca > derecha.marca * 1.25
    ? { grados: lado.grados, acostada: true }
    : { grados: derecha.grados, acostada: false };
}
