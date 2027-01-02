// Reconoce las letras de una foto con dos redes pequeñas (PP-OCRv6, ver apps/app/lector): una
// encuentra los renglones y la otra los lee. Aquí va todo menos correr las redes, que entra por
// `Correr`: preparar la imagen, sacar las cajas, decidir hacia dónde se lee y armar las palabras.
import type { Grises } from './foto';
import type { PalabraVista } from './imagen';

export type Tensor = { datos: Float32Array; forma: readonly number[] };
export type Correr = (red: 'renglones' | 'letras', t: Tensor) => Promise<Tensor>;

/** Lo que puede salir en cada paso de la red de letras; la posición 0 es "nada". */
export const ABECEDARIO = [
  '',
  ...'!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz¢£©«®°±·º»¼½¾¿ÀÁÂÃÄÇÈÉÊËÌÍÎÏÑÒÓÔÕÖ×ÙÚÛÜàáâãäçèéêëìíîïñòóôõöùúûü–—‘’“”•…€→●★☐☑✓✔',
  ' ',
];

/** Un renglón en la foto: su centro, su largo y su alto, y hacia dónde va (en radianes). */
export type Caja = { cx: number; cy: number; largo: number; alto: number; giro: number };

/** Lado mayor con que se buscan los renglones. Las letras se leen de la foto completa. */
const LADO_RENGLONES = 1280;
const ALTO_LETRA = 48;
const LARGO_MAXIMO = 48 * 60;

// ------------------------------------------------------------------ encontrar los renglones

/** La foto al tamaño pedido, promediando: sin eso la letra fina desaparece al encoger. */
export function encoger(g: Grises, ancho: number, alto: number): Float32Array {
  const r = new Float32Array(ancho * alto);
  const fx = g.ancho / ancho;
  const fy = g.alto / alto;
  for (let y = 0; y < alto; y++) {
    const y0 = Math.floor(y * fy);
    const y1 = Math.max(y0 + 1, Math.min(g.alto, Math.round((y + 1) * fy)));
    for (let x = 0; x < ancho; x++) {
      const x0 = Math.floor(x * fx);
      const x1 = Math.max(x0 + 1, Math.min(g.ancho, Math.round((x + 1) * fx)));
      let s = 0;
      for (let j = y0; j < y1; j++)
        for (let i = x0, k = j * g.ancho + x0; i < x1; i++, k++) s += g.px[k]!;
      r[y * ancho + x] = s / ((y1 - y0) * (x1 - x0));
    }
  }
  return r;
}

/** Tres canales iguales, entre -1 y 1. */
function aTensor(px: Float32Array, ancho: number, alto: number): Tensor {
  const n = ancho * alto;
  const datos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) datos[i] = datos[i + n] = datos[i + 2 * n] = px[i]! / 127.5 - 1;
  return { datos, forma: [1, 3, alto, ancho] };
}

type Punto = readonly [number, number];

/** El contorno convexo de unos puntos (cadena monótona). */
function convexo(puntos: Punto[]): Punto[] {
  const p = puntos.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const gira = (o: Punto, a: Punto, b: Punto) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const mitad = (lista: Punto[]) => {
    const r: Punto[] = [];
    for (const q of lista) {
      while (r.length > 1 && gira(r.at(-2)!, r.at(-1)!, q) <= 0) r.pop();
      r.push(q);
    }
    r.pop();
    return r;
  };
  return [...mitad(p), ...mitad([...p].reverse())];
}

/** El rectángulo más pequeño, aunque esté torcido, que contiene los puntos. */
export function rectangulo(puntos: Punto[]): Caja {
  const c = convexo(puntos);
  let mejor: Caja = { cx: c[0]?.[0] ?? 0, cy: c[0]?.[1] ?? 0, largo: 0, alto: 0, giro: 0 };
  let area = Infinity;
  for (let i = 0; i < c.length; i++) {
    const a = c[i]!;
    const b = c[(i + 1) % c.length]!;
    const giro = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const cos = Math.cos(giro);
    const sen = Math.sin(giro);
    let u0 = Infinity;
    let u1 = -Infinity;
    let v0 = Infinity;
    let v1 = -Infinity;
    for (const [x, y] of c) {
      const u = x * cos + y * sen;
      const v = y * cos - x * sen;
      if (u < u0) u0 = u;
      if (u > u1) u1 = u;
      if (v < v0) v0 = v;
      if (v > v1) v1 = v;
    }
    const suya = (u1 - u0) * (v1 - v0);
    if (suya >= area) continue;
    area = suya;
    const u = (u0 + u1) / 2;
    const v = (v0 + v1) / 2;
    mejor = {
      cx: u * cos - v * sen,
      cy: u * sen + v * cos,
      largo: u1 - u0,
      alto: v1 - v0,
      giro,
    };
  }
  // El largo va primero: un renglón es más ancho que alto.
  return mejor.alto > mejor.largo
    ? { ...mejor, largo: mejor.alto, alto: mejor.largo, giro: mejor.giro + Math.PI / 2 }
    : mejor;
}

/** Del mapa de la red (qué tan probable es que ahí haya texto) a las cajas de los renglones. */
export function cajasDe(mapa: Float32Array, ancho: number, alto: number): Caja[] {
  const visto = new Uint8Array(ancho * alto);
  const pila: number[] = [];
  const cajas: Caja[] = [];
  for (let inicio = 0; inicio < mapa.length; inicio++) {
    if (visto[inicio] || mapa[inicio]! <= 0.3) continue;
    visto[inicio] = 1;
    pila.push(inicio);
    let suma = 0;
    let cuantos = 0;
    // De cada fila basta el primero y el último: el contorno sale de ahí.
    const filas = new Map<number, [number, number]>();
    while (pila.length > 0) {
      const k = pila.pop()!;
      const x = k % ancho;
      const y = (k - x) / ancho;
      suma += mapa[k]!;
      cuantos++;
      const f = filas.get(y);
      if (!f) filas.set(y, [x, x]);
      else if (x < f[0]) f[0] = x;
      else if (x > f[1]) f[1] = x;
      for (let j = Math.max(0, y - 1); j <= Math.min(alto - 1, y + 1); j++)
        for (let i = Math.max(0, x - 1); i <= Math.min(ancho - 1, x + 1); i++) {
          const q = j * ancho + i;
          if (visto[q] || mapa[q]! <= 0.3) continue;
          visto[q] = 1;
          pila.push(q);
        }
    }
    if (cuantos < 8 || suma / cuantos < 0.55) continue;
    const puntos: Punto[] = [];
    for (const [y, [a, b]] of filas) puntos.push([a, y], [a, y + 1], [b + 1, y], [b + 1, y + 1]);
    const r = rectangulo(puntos);
    if (r.alto < 2.5) continue;
    // La red marca el centro del renglón: se ensancha para no cortar las letras.
    const mas = ((r.largo * r.alto * 1.6) / (2 * (r.largo + r.alto))) * 2;
    cajas.push({ ...r, largo: r.largo + mas, alto: r.alto + mas });
  }
  return cajas;
}

// ------------------------------------------------------------------ leer cada renglón

/** El renglón derecho y a la altura que espera la red. */
function recortar(g: Grises, c: Caja, vuelta: number): Tensor {
  const largo = Math.max(
    16,
    Math.min(LARGO_MAXIMO, Math.ceil((ALTO_LETRA * c.largo) / Math.max(1, c.alto))),
  );
  const giro = c.giro + vuelta;
  const cos = Math.cos(giro);
  const sen = Math.sin(giro);
  const fx = c.largo / largo;
  const fy = c.alto / ALTO_LETRA;
  // Si la letra es más grande que lo que pide la red se promedian varios puntos.
  const n = Math.max(1, Math.min(4, Math.round(fy)));
  const r = new Float32Array(largo * ALTO_LETRA);
  for (let y = 0; y < ALTO_LETRA; y++)
    for (let x = 0; x < largo; x++) {
      let s = 0;
      for (let k = 0; k < n * n; k++) {
        const u = (x + ((k % n) + 0.5) / n) * fx - c.largo / 2;
        const v = (y + (Math.floor(k / n) + 0.5) / n) * fy - c.alto / 2;
        const px = Math.min(g.ancho - 1.001, Math.max(0, c.cx + u * cos - v * sen - 0.5));
        const py = Math.min(g.alto - 1.001, Math.max(0, c.cy + u * sen + v * cos - 0.5));
        const i = px | 0;
        const j = py | 0;
        const a = px - i;
        const b = py - j;
        const q = j * g.ancho + i;
        s +=
          (g.px[q]! * (1 - a) + g.px[q + 1]! * a) * (1 - b) +
          (g.px[q + g.ancho]! * (1 - a) + g.px[q + g.ancho + 1]! * a) * b;
      }
      r[y * largo + x] = s / (n * n);
    }
  return aTensor(r, largo, ALTO_LETRA);
}

export type Letra = {
  letra: string;
  seguro: number;
  /** De 0 a 1 a lo largo del renglón. */ en: number;
};

/** La salida de la red: en cada paso, la letra más probable; repetida es la misma. */
export function letrasDe(t: Tensor, abecedario: readonly string[] = ABECEDARIO): Letra[] {
  const pasos = t.forma.at(-2)!;
  const clases = t.forma.at(-1)!;
  const r: Letra[] = [];
  let antes = 0;
  for (let p = 0; p < pasos; p++) {
    let mejor = 0;
    let valor = -Infinity;
    for (let c = 0, k = p * clases; c < clases; c++, k++)
      if (t.datos[k]! > valor) {
        valor = t.datos[k]!;
        mejor = c;
      }
    if (mejor !== 0 && mejor !== antes)
      r.push({ letra: abecedario[mejor] ?? '', seguro: valor, en: (p + 0.5) / pasos });
    antes = mejor;
  }
  return r;
}

const seguridad = (l: readonly Letra[]) =>
  l.length === 0 ? 0 : l.reduce((s, x) => s + x.seguro, 0) / l.length;

/** Las palabras de un renglón con su lugar. Un hueco grande también separa, aunque no haya espacio. */
export function palabrasDe(letras: readonly Letra[], proporcion: number) {
  const r: { texto: string; desde: number; hasta: number; seguro: number }[] = [];
  // El ancho de una letra, medido en lo largo del renglón.
  const saltos = letras.slice(1).map((l, i) => l.en - letras[i]!.en);
  const paso = Math.max(
    [...saltos].sort((a, b) => a - b)[Math.floor(saltos.length / 2)] ?? 0,
    0.25 / Math.max(1, proporcion),
  );
  let actual: Letra[] = [];
  const cerrar = () => {
    if (actual.length > 0)
      r.push({
        texto: actual.map((l) => l.letra).join(''),
        desde: Math.max(0, actual[0]!.en - paso / 2),
        hasta: Math.min(1, actual.at(-1)!.en + paso / 2),
        // La menos segura manda: una sola cifra dudosa hace dudoso el monto.
        seguro: Math.min(...actual.map((l) => l.seguro)),
      });
    actual = [];
  };
  for (const l of letras) {
    if (l.letra === ' ') cerrar();
    else {
      if (actual.length > 0 && l.en - actual.at(-1)!.en > paso * 3.2) cerrar();
      actual.push(l);
    }
  }
  cerrar();
  return r;
}

// ------------------------------------------------------------------ todo junto

const vueltaCorta = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Hacia dónde corren los renglones: el giro de los largos, que pesan más. Entre 0 y 180 grados. */
export function girosDe(cajas: readonly Caja[]): number {
  let x = 0;
  let y = 0;
  for (const c of cajas) {
    const peso = c.largo * Math.max(0, c.largo / c.alto - 1.5);
    // Al doble del ángulo, un renglón al derecho y otro al revés son el mismo.
    x += Math.cos(2 * c.giro) * peso;
    y += Math.sin(2 * c.giro) * peso;
  }
  return Math.atan2(y, x) / 2;
}

/** Cuánto cae cada renglón según su altura: un papel visto de lado los abre como un abanico. */
function abanico(cajas: readonly { y: number; cae: number; peso: number }[]) {
  let s = 0;
  let sy = 0;
  let syy = 0;
  let sc = 0;
  let scy = 0;
  for (const { y, cae, peso } of cajas) {
    s += peso;
    sy += y * peso;
    syy += y * y * peso;
    sc += cae * peso;
    scy += cae * y * peso;
  }
  if (s === 0) return () => 0;
  const det = s * syy - sy * sy;
  const b = cajas.length > 3 && det > 1e-6 * s * s ? (s * scy - sy * sc) / det : 0;
  const a = (sc - b * sy) / s;
  return (y: number) => Math.max(-0.35, Math.min(0.35, a + b * y));
}

export type Leido = { palabras: PalabraVista[]; ancho: number; alto: number };

export async function leerLetras(
  g: Grises,
  correr: Correr,
  avance: (parte: number) => void = () => {},
  /** Cuántos renglones se pueden leer a la vez. */
  aLaVez = 1,
): Promise<Leido> {
  // 1. Dónde hay renglones.
  const escala = Math.min(1, LADO_RENGLONES / Math.max(g.ancho, g.alto));
  const multiplo = (n: number) => Math.max(32, Math.round((n * escala) / 32) * 32);
  const ancho = multiplo(g.ancho);
  const alto = multiplo(g.alto);
  const mapa = await correr('renglones', aTensor(encoger(g, ancho, alto), ancho, alto));
  avance(0.3);
  const fx = g.ancho / ancho;
  const fy = g.alto / alto;
  const cajas = cajasDe(mapa.datos, ancho, alto).map((c) => {
    const f = Math.sqrt(fx * fy);
    return { ...c, cx: c.cx * fx, cy: c.cy * fy, largo: c.largo * f, alto: c.alto * f };
  });
  if (cajas.length === 0) return { palabras: [], ancho: g.ancho, alto: g.alto };

  // 2. Hacia dónde se lee: derecho o al revés, probando con los renglones más largos.
  const base = girosDe(cajas);
  const puestas = cajas.map((c) => {
    // Una caja casi cuadrada no dice hacia dónde va: se pone como las demás.
    const giros = [0, Math.PI, Math.PI / 2, -Math.PI / 2].map((v) =>
      vueltaCorta(c.giro + v - base),
    );
    const d = giros.reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a));
    const cruzada = Math.abs(Math.cos(c.giro - base)) < Math.SQRT1_2;
    return {
      ...c,
      giro: base + d,
      ...(cruzada ? { largo: c.alto, alto: c.largo } : null),
    };
  });
  const leidas = new Map<Caja, Letra[]>();
  const leer = async (c: Caja, vuelta: number) =>
    letrasDe(await correr('letras', recortar(g, c, vuelta)));
  const muestra = [...puestas].sort((a, b) => b.largo / b.alto - a.largo / a.alto).slice(0, 4);
  const alReves = new Map<Caja, Letra[]>();
  let derechas = 0;
  for (const c of muestra) {
    const a = await leer(c, 0);
    leidas.set(c, a);
    // Leído con seguridad no está al revés: no hace falta probar.
    if (a.length > 8 && seguridad(a) > 0.93) derechas += a.length;
    else {
      const b = await leer(c, Math.PI);
      alReves.set(c, b);
      derechas += seguridad(a) * a.length - seguridad(b) * b.length;
    }
  }
  // `base` va de -90 a 90 grados: dada la vuelta es la misma recta, leída al revés.
  const vuelta = derechas >= 0 ? 0 : Math.PI;
  if (vuelta) {
    leidas.clear();
    for (const [c, l] of alReves) leidas.set(c, l);
  }
  const giro = base + vuelta;

  // 3. Cada renglón.
  const faltan = puestas.filter((c) => !leidas.has(c));
  let hechas = 0;
  await Promise.all(
    Array.from({ length: aLaVez }, async () => {
      for (let c = faltan.shift(); c; c = faltan.shift()) {
        leidas.set(c, await leer(c, vuelta));
        avance(0.35 + (0.65 * ++hechas) / puestas.length);
      }
    }),
  );

  // 4. De la foto a la hoja derecha: mismo giro para todos y los renglones a nivel.
  const cos = Math.cos(giro);
  const sen = Math.sin(giro);
  const W = Math.abs(g.ancho * cos) + Math.abs(g.alto * sen);
  const H = Math.abs(g.ancho * sen) + Math.abs(g.alto * cos);
  const aHoja = (x: number, y: number) => {
    const u = x - g.ancho / 2;
    const v = y - g.alto / 2;
    return [u * cos + v * sen + W / 2, v * cos - u * sen + H / 2] as const;
  };
  const enHoja = puestas.map((c) => {
    const [x, y] = aHoja(c.cx, c.cy);
    return { c, x, y, cae: Math.tan(vueltaCorta(c.giro + vuelta - giro)) };
  });
  const cae = abanico(
    enHoja
      .filter(({ c }) => c.largo > c.alto * 4)
      .map(({ c, y, cae: k }) => ({ y: y / H, cae: k, peso: c.largo })),
  );
  const palabras = enHoja.flatMap(({ c, x, y }) => {
    const pendiente = cae(y / H);
    const centro = y + pendiente * (W / 2 - x);
    return palabrasDe(leidas.get(c)!, c.largo / c.alto).map((p) => ({
      texto: p.texto,
      confianza: Math.round(p.seguro * 100),
      x0: x + (p.desde - 0.5) * c.largo,
      x1: x + (p.hasta - 0.5) * c.largo,
      // La caja trae aire alrededor: la letra ocupa unas tres cuartas partes.
      y0: centro - c.alto * 0.36,
      y1: centro + c.alto * 0.36,
    }));
  });
  return { palabras, ancho: W, alto: H };
}
