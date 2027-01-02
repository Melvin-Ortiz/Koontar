// Lo que devuelve el reconocimiento de letras (tesseract) convertido en pedazos de texto como
// los de un PDF, con los errores típicos en montos ya corregidos.
import type { Trozo } from './tipos';

export type PalabraVista = {
  texto: string;
  confianza: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
};

const PARECIDAS: Record<string, string> = { O: '0', o: '0', l: '1', I: '1', S: '5', B: '8' };

/** "1.250.00", "1,25O.00" y "RDS" son lecturas normales de "1,250.00" y "RD$". */
export function repararPalabra(texto: string): string {
  let t = texto.trim().replace(/^[|[\]{}_~'"`]+|[|[\]{}_~'"`]+$/g, '');
  t = t
    .replace(/^([-+]?)R[DO0][S5§$]{1,2}(?=$|[-\d])/i, '$1RD$')
    .replace(/^([-+]?)U[S5§]{1,2}[S5§$](?=$|[-\d])/i, '$1US$');
  const g = /^([-+(]?(?:RD\$|US\$|\$)?[-+]?)([\dOolISB.,]+)([)+-]?)$/.exec(t);
  if (!g) return t;
  const cuerpo = g[2]!;
  const cifras = cuerpo.replace(/[.,]/g, '');
  if (
    !/[.,][\dOolISB]{2}$/.test(cuerpo) ||
    (cifras.match(/\d/g) ?? []).length * 2 < cifras.length
  ) {
    return t;
  }
  const n = cifras.replace(/[OolISB]/g, (c) => PARECIDAS[c]!);
  const entero = n.slice(0, -2) || '0';
  // Con más de un separador se rehace; "31.12" suelto puede ser otra cosa y se deja igual.
  const grupos = entero.replace(/\B(?=(\d{3})+$)/g, ',');
  return `${g[1]}${grupos}.${n.slice(-2)}${g[3]}`;
}

export function trozosDePalabras(
  palabras: readonly PalabraVista[],
  pagina: number,
  /** Puntos por pixel, para que las medidas se parezcan a las de un PDF. */
  escala: number,
): Trozo[] {
  return palabras.flatMap((p) => {
    const texto = repararPalabra(p.texto);
    // Rayas de la tabla y manchas: sin letras ni números no dicen nada.
    // Los asteriscos de una tarjeta ("**** 1234") sí dicen algo.
    if (!/[\p{L}\p{N}$+-]|[*•]{2}/u.test(texto) || p.confianza < 20) return [];
    return [
      {
        pagina,
        x: p.x0 * escala,
        // La base de la letra, como en un PDF. El centro aguanta mejor las que bajan (g, p).
        y: ((p.y0 + p.y1) / 2) * escala,
        ancho: (p.x1 - p.x0) * escala,
        alto: (p.y1 - p.y0) * escala,
        texto,
        confianza: p.confianza,
      },
    ];
  });
}
