/// <reference types="node" />
// Fabrica PDF mínimos para las pruebas: texto en el lugar que se pida, varias páginas y, si
// hace falta, con clave. Solo lo usan las pruebas y scripts/muestras.mjs; nunca la app.
import { createHash } from 'node:crypto';

export type Texto = {
  /** Borde izquierdo, o el derecho si `derecha` es true. */
  x: number;
  /** Desde arriba. */
  y: number;
  t: string;
  derecha?: boolean;
  tam?: number;
  /** Escrito de lado, como los avisos legales al margen. */
  vertical?: boolean;
};

// Anchos de Helvetica (milésimas) de lo que va alineado a la derecha.
const ANCHOS: Record<string, number> = {
  ' ': 278,
  '.': 278,
  ',': 278,
  '-': 333,
  '+': 584,
  $: 556,
  '/': 278,
  '(': 333,
  ')': 333,
  R: 722,
  D: 722,
  U: 722,
  S: 667,
  B: 667,
  C: 722,
};

const anchoDe = (t: string, tam: number) =>
  ([...t].reduce((s, c) => s + (ANCHOS[c] ?? (/\d/.test(c) ? 556 : 550)), 0) * tam) / 1000;

const latin1 = (s: string) => Buffer.from(s, 'latin1');

function rc4(clave: Buffer, datos: Buffer): Buffer {
  const s = Array.from({ length: 256 }, (_, i) => i);
  let j = 0;
  for (let i = 0; i < 256; i++) {
    j = (j + s[i]! + clave[i % clave.length]!) & 255;
    [s[i], s[j]] = [s[j]!, s[i]!];
  }
  const salida = Buffer.alloc(datos.length);
  let a = 0;
  let b = 0;
  for (let k = 0; k < datos.length; k++) {
    a = (a + 1) & 255;
    b = (b + s[a]!) & 255;
    [s[a], s[b]] = [s[b]!, s[a]!];
    salida[k] = datos[k]! ^ s[(s[a]! + s[b]!) & 255]!;
  }
  return salida;
}

const RELLENO = Buffer.from(
  '28bf4e5e4e758a4164004e56fffa01082e2e00b6d0683e802f0ca9fe6453697a',
  'hex',
);
const md5 = (...x: Buffer[]) => createHash('md5').update(Buffer.concat(x)).digest();

/** Cifrado estándar de PDF, revisión 2 (la más simple; el lector acepta también AES). */
function cifrador(clave: string, id: Buffer) {
  const larga = Buffer.concat([latin1(clave), RELLENO]).subarray(0, 32);
  const o = rc4(md5(larga).subarray(0, 5), larga);
  const permisos = Buffer.from([0xfc, 0xff, 0xff, 0xff]);
  const k = md5(larga, o, permisos, id).subarray(0, 5);
  return {
    diccionario: (n: number) =>
      `${n} 0 obj\n<< /Filter /Standard /V 1 /R 2 /O <${o.toString('hex')}> /U <${rc4(k, RELLENO).toString('hex')}> /P -4 >>\nendobj\n`,
    cifrar: (objeto: number, datos: Buffer) =>
      rc4(md5(k, Buffer.from([objeto & 255, objeto >> 8, 0, 0, 0])).subarray(0, 10), datos),
  };
}

export function pdfDePrueba(paginas: readonly (readonly Texto[])[], clave?: string): Uint8Array {
  const id = md5(latin1('koontar'));
  const c = clave === undefined ? null : cifrador(clave, id);
  const partes: Buffer[] = [latin1('%PDF-1.4\n')];
  const lugares: number[] = [];
  let largo = partes[0]!.length;
  const objeto = (n: number, cuerpo: Buffer) => {
    lugares[n] = largo;
    partes.push(cuerpo);
    largo += cuerpo.length;
  };
  const total = paginas.length;
  const deHoja = (i: number) => 4 + i * 2;
  objeto(1, latin1('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n'));
  objeto(
    2,
    latin1(
      `2 0 obj\n<< /Type /Pages /Count ${total} /Kids [${paginas.map((_, i) => `${deHoja(i)} 0 R`).join(' ')}] >>\nendobj\n`,
    ),
  );
  objeto(
    3,
    latin1(
      '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
    ),
  );
  paginas.forEach((textos, i) => {
    const n = deHoja(i);
    const dibujo = textos
      .map((x) => {
        const tam = x.tam ?? 8;
        const izq = x.derecha ? x.x - anchoDe(x.t, tam) : x.x;
        const t = x.t.replace(/[\\()]/g, '\\$&');
        const matriz = x.vertical
          ? `0 1 -1 0 ${x.x} ${842 - x.y}`
          : `1 0 0 1 ${izq.toFixed(2)} ${842 - x.y}`;
        return `BT /F1 ${tam} Tf ${matriz} Tm (${t}) Tj ET`;
      })
      .join('\n');
    const plano = latin1(dibujo);
    const datos = c ? c.cifrar(n + 1, plano) : plano;
    objeto(
      n,
      latin1(
        `${n} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${n + 1} 0 R >>\nendobj\n`,
      ),
    );
    objeto(
      n + 1,
      Buffer.concat([
        latin1(`${n + 1} 0 obj\n<< /Length ${datos.length} >>\nstream\n`),
        datos,
        latin1('\nendstream\nendobj\n'),
      ]),
    );
  });
  const nCifra = deHoja(total);
  if (c) objeto(nCifra, latin1(c.diccionario(nCifra)));
  const cuantos = lugares.length;
  const tabla = lugares
    .slice(1)
    .map((l) => `${String(l).padStart(10, '0')} 00000 n \n`)
    .join('');
  partes.push(
    latin1(
      `xref\n0 ${cuantos}\n0000000000 65535 f \n${tabla}trailer\n<< /Size ${cuantos} /Root 1 0 R /ID [<${id.toString('hex')}> <${id.toString('hex')}>]${c ? ` /Encrypt ${nCifra} 0 R` : ''} >>\nstartxref\n${largo}\n%%EOF\n`,
    ),
  );
  return new Uint8Array(Buffer.concat(partes));
}
