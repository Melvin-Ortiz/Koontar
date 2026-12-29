// Las formas con que se dibujan los iconos de Koontar: devuelven el texto de un trazado SVG sobre
// una cuadrícula de 24. Se calculan una vez, al abrir la app.

type P = readonly [number, number];
const n = (x: number) => String(Math.round(x * 100) / 100);
const p = (x: number, y: number) => `${n(x)} ${n(y)}`;
const rad = (g: number) => (g * Math.PI) / 180;

/** Rectángulo de esquinas redondas. */
export function caja(x: number, y: number, w: number, h: number, r = 0): string {
  const k = Math.min(r, w / 2, h / 2);
  if (k === 0) return `M${p(x, y)}h${n(w)}v${n(h)}h${n(-w)}z`;
  const a = (dx: number, dy: number) => `a${n(k)} ${n(k)} 0 0 1 ${p(dx, dy)}`;
  return (
    `M${p(x + k, y)}h${n(w - 2 * k)}${a(k, k)}v${n(h - 2 * k)}${a(-k, k)}` +
    `h${n(2 * k - w)}${a(-k, -k)}v${n(2 * k - h)}${a(k, -k)}z`
  );
}

export function elipse(cx: number, cy: number, rx: number, ry = rx): string {
  return `M${p(cx - rx, cy)}a${n(rx)} ${n(ry)} 0 1 0 ${n(2 * rx)} 0a${n(rx)} ${n(ry)} 0 1 0 ${n(-2 * rx)} 0z`;
}
export const disco = (cx: number, cy: number, r: number) => elipse(cx, cy, r);
export const aro = (cx: number, cy: number, r: number, hueco: number) =>
  disco(cx, cy, r) + disco(cx, cy, hueco);

/** Polígono con las esquinas suavizadas. */
export function poligono(puntos: readonly P[], r = 0.8): string {
  const m = puntos.length;
  let d = '';
  puntos.forEach((b, i) => {
    const a = puntos[(i + m - 1) % m]!;
    const c = puntos[(i + 1) % m]!;
    const hacia = (q: P): P => {
      const l = Math.hypot(q[0] - b[0], q[1] - b[1]) || 1;
      const k = Math.min(r, l / 2) / l;
      return [b[0] + (q[0] - b[0]) * k, b[1] + (q[1] - b[1]) * k];
    };
    const e = hacia(a);
    const s = hacia(c);
    d += `${i ? 'L' : 'M'}${p(...e)}Q${p(...b)} ${p(...s)}`;
  });
  return `${d}z`;
}

/** Una línea gruesa de puntas y esquinas redondas, como contorno: así también sirve para calar. */
export function linea(puntos: readonly P[], w: number): string {
  const h = w / 2;
  // Se recorre un lado de ida y el otro de vuelta. En cada esquina, el lado de fuera gira con un
  // arco y el de dentro se corta donde se cruzan las dos rectas.
  const lado = (pts: readonly P[]): string => {
    let d = '';
    for (let i = 1; i < pts.length - 1; i++) {
      const b = pts[i]!;
      const u = unidad(pts[i - 1]!, b)!;
      const v = unidad(b, pts[i + 1]!)!;
      const giro = u[0] * v[1] - u[1] * v[0];
      const n1: P = [b[0] + u[1] * h, b[1] - u[0] * h];
      const n2: P = [b[0] + v[1] * h, b[1] - v[0] * h];
      if (giro > 0.001) d += `L${p(...n1)}A${n(h)} ${n(h)} 0 0 1 ${p(...n2)}`;
      else {
        const nx = u[1] + v[1];
        const ny = -(u[0] + v[0]);
        const l = Math.hypot(nx, ny) || 1;
        const k = Math.min(h / Math.max(0.35, (nx * u[1] - ny * u[0]) / l), w * 1.2) / l;
        d += `L${p(b[0] + nx * k, b[1] + ny * k)}`;
      }
    }
    return d;
  };
  const vuelta = [...puntos].reverse();
  const extremo = (a: P, b: P): [P, P] => {
    const u = unidad(a, b)!;
    return [
      [b[0] + u[1] * h, b[1] - u[0] * h],
      [b[0] - u[1] * h, b[1] + u[0] * h],
    ];
  };
  const fin = extremo(puntos[puntos.length - 2]!, puntos[puntos.length - 1]!);
  const ini = extremo(vuelta[vuelta.length - 2]!, vuelta[vuelta.length - 1]!);
  const tapa = (q: P) => `A${n(h)} ${n(h)} 0 0 1 ${p(...q)}`;
  return `M${p(...ini[1])}${lado(puntos)}L${p(...fin[0])}${tapa(fin[1])}${lado(vuelta)}L${p(...ini[0])}${tapa(ini[1])}z`;
}
function unidad(a: P, b: P): P | null {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return l < 1e-6 ? null : [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
}

/** Arco grueso. Los grados van como en el reloj desde la derecha: 270 es arriba. */
export function arco(
  cx: number,
  cy: number,
  r: number,
  desde: number,
  hasta: number,
  w: number,
  recto = false,
): string {
  const e = r + w / 2;
  const i = r - w / 2;
  const q = (radio: number, g: number) =>
    p(cx + radio * Math.cos(rad(g)), cy + radio * Math.sin(rad(g)));
  const largo = hasta - desde > 180 ? 1 : 0;
  const punta = (donde: string) =>
    recto ? `L${donde}` : `A${n(w / 2)} ${n(w / 2)} 0 0 1 ${donde}`;
  return (
    `M${q(e, desde)}A${n(e)} ${n(e)} 0 ${largo} 1 ${q(e, hasta)}${punta(q(i, hasta))}` +
    `A${n(i)} ${n(i)} 0 ${largo} 0 ${q(i, desde)}${punta(q(e, desde))}z`
  );
}

/** La flecha del logo: cinta ancha y punta de triángulo. */
export function flecha(a: P, b: P, w = 2.8, punta = 7.4): string {
  const u = unidad(a, b)!;
  const v: P = [-u[1], u[0]];
  const largo = punta * 0.62;
  const c: P = [b[0] - u[0] * largo, b[1] - u[1] * largo];
  const q = (o: P, k: number): P => [o[0] + v[0] * k, o[1] + v[1] * k];
  return poligono(
    [q(a, w / 2), q(c, w / 2), q(c, punta / 2), b, q(c, -punta / 2), q(c, -w / 2), q(a, -w / 2)],
    0.7,
  );
}

/** Rueda de dientes suaves (ajustes) o de ondas (el sello). */
export function rueda(
  cx: number,
  cy: number,
  alto: number,
  bajo: number,
  dientes: number,
  r = 1.1,
): string {
  const pts: P[] = [];
  const paso = 360 / dientes;
  for (let i = 0; i < dientes; i++) {
    const g = i * paso - 90;
    const en = (radio: number, q: number): P => [
      cx + radio * Math.cos(rad(q)),
      cy + radio * Math.sin(rad(q)),
    ];
    pts.push(
      en(bajo, g - paso * 0.32),
      en(alto, g - paso * 0.17),
      en(alto, g + paso * 0.17),
      en(bajo, g + paso * 0.32),
    );
  }
  return poligono(pts, r);
}

export function estrella(cx: number, cy: number, r: number, dentro = 0.5, puntas = 5): string {
  const pts: P[] = [];
  for (let i = 0; i < puntas * 2; i++) {
    const k = i % 2 ? r * dentro : r;
    const g = rad((i * 180) / puntas - 90);
    pts.push([cx + k * Math.cos(g), cy + k * Math.sin(g)]);
  }
  return poligono(pts, r * 0.14);
}
