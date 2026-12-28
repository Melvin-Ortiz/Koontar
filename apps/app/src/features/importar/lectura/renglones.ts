// De pedazos de texto sueltos a renglones con celdas, como los ve una persona en el papel.
import type { Celda, Renglon, Trozo } from './tipos';
import { leerMontoImpreso } from './valores';

export function mediana(n: readonly number[]): number {
  if (n.length === 0) return 0;
  const o = [...n].sort((a, b) => a - b);
  return o[Math.floor(o.length / 2)]!;
}

const SOLO_MONEDA = /^(?:RD\$|US\$|U\$S|DOP|USD|EUR|€|\$)$/;
const SOLO_SIGNO = /^[+-]$/;
const COLA_DE_MONTO = /^(?:[+-]|CR|DB|DR|RD\$|US\$|DOP|USD)$/;

/** ¿Van juntos en la misma celda? `em` es el alto de la letra. */
function seUnen(a: Celda, b: Celda, em: number): boolean {
  const hueco = b.x - a.fin;
  const aMonto = leerMontoImpreso(a.texto) !== null;
  const bMonto = leerMontoImpreso(b.texto) !== null;
  // "RD$" suele ir alineado a la izquierda de su columna, lejos del número.
  if (bMonto && SOLO_MONEDA.test(a.texto)) return hueco < em * 8;
  if (bMonto && SOLO_SIGNO.test(a.texto)) return hueco < em * 2;
  if (aMonto && COLA_DE_MONTO.test(b.texto)) return hueco < em * 2;
  if (aMonto || bMonto) return false;
  return hueco < em * 0.62;
}

/** Agrupa por altura en la página y une las palabras de una misma celda. */
export function agruparRenglones(trozos: readonly Trozo[]): Renglon[] {
  const paginas = new Map<number, Trozo[]>();
  for (const t of trozos) {
    const p = paginas.get(t.pagina);
    if (p) p.push(t);
    else paginas.set(t.pagina, [t]);
  }
  const salida: Renglon[] = [];
  for (const [pagina, lista] of [...paginas].sort((a, b) => a[0] - b[0])) {
    const em = mediana(lista.map((t) => t.alto)) || 8;
    const orden = [...lista].sort((a, b) => a.y - b.y || a.x - b.x);
    let grupo: Trozo[] = [];
    let y = 0;
    const cerrar = () => {
      if (grupo.length === 0) return;
      const celdas: Celda[] = [];
      for (const t of grupo.sort((a, b) => a.x - b.x)) {
        const nueva: Celda = { x: t.x, fin: t.x + t.ancho, texto: t.texto };
        const ultima = celdas.at(-1);
        if (ultima && seUnen(ultima, nueva, Math.max(em, t.alto))) {
          const pegado = nueva.x - ultima.fin < Math.max(em, t.alto) * 0.12;
          ultima.texto = `${ultima.texto}${pegado ? '' : ' '}${nueva.texto}`;
          ultima.fin = Math.max(ultima.fin, nueva.fin);
        } else celdas.push(nueva);
      }
      salida.push({ pagina, y, celdas });
      grupo = [];
    };
    for (const t of orden) {
      if (grupo.length > 0 && t.y - y > em * 0.5) cerrar();
      // La altura del renglón es la media: así aguanta una foto un poco torcida.
      y = grupo.length === 0 ? t.y : (y * grupo.length + t.y) / (grupo.length + 1);
      grupo.push(t);
    }
    cerrar();
  }
  return salida;
}

/** Un archivo de texto con columnas alineadas con espacios. */
export function renglonesDeTexto(texto: string): Renglon[] {
  const paginas = texto.split('\f');
  const salida: Renglon[] = [];
  paginas.forEach((p, n) => {
    p.split(/\r\n|\n|\r/).forEach((linea, i) => {
      const celdas: Celda[] = [];
      const plano = linea.replace(/\t/g, '        ');
      for (const g of plano.matchAll(/\S+(?: \S+)*/g)) {
        celdas.push({ x: g.index * 6, fin: (g.index + g[0].length) * 6, texto: g[0] });
      }
      if (celdas.length > 0) salida.push({ pagina: n + 1, y: i * 12, celdas });
    });
  });
  return salida;
}

/** Filas de una hoja de cálculo o de un CSV: cada columna ocupa un lugar fijo. */
export function renglonesDeHoja(filas: readonly (readonly string[])[]): Renglon[] {
  return filas
    .map((f, i) => ({
      pagina: 1,
      y: i * 12,
      celdas: f
        .map((t, c) => ({ x: c * 100, fin: c * 100 + 80, texto: t.replace(/\s+/g, ' ').trim() }))
        .filter((c) => c.texto !== ''),
    }))
    .filter((r) => r.celdas.length > 0);
}
