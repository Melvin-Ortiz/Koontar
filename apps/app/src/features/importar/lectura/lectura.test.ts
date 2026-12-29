import { sumar } from '@koontar/core';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';

import { cuentaComun, htmlDePrueba, muestras } from '../muestras/estados';
import { pdfDePrueba } from '../muestras/pdf-de-prueba';
import { leerArchivo, leerTexto, type Entorno } from './leer';
import type { DocumentoPdf } from './pdf';
import { FalloLectura, type Estado, type Trozo } from './tipos';

const HOY = '2026-12-28';

/** El mismo pdf.js de la app, corriendo en Node. */
const entorno = (vistos: Trozo[] = []): Entorno => ({
  async abrirPdf(bytes, clave) {
    const tarea = pdfjs.getDocument({
      data: bytes.slice(),
      password: clave,
      verbosity: 0,
    });
    try {
      const doc = await tarea.promise;
      return Object.assign(doc as unknown as DocumentoPdf, {
        cerrar: () => void tarea.destroy(),
      });
    } catch (e) {
      const n = (e as Error).name;
      if (n !== 'PasswordException') throw new FalloLectura('danado');
      throw new FalloLectura(clave === undefined ? 'pide_clave' : 'clave_incorrecta');
    }
  },
  mirarPagina: async () => vistos,
  mirarImagen: async () => vistos,
});

const motivo = async (p: Promise<unknown>) => {
  try {
    await p;
    return 'leyó';
  } catch (e) {
    return e instanceof FalloLectura ? e.motivo : String(e);
  }
};

const suma = (e: Estado) => sumar(e.lineas.map((l) => l.monto));

describe('lee cada forma de estado de punta a punta', () => {
  it.each(muestras().map((m) => [m.archivo, m] as const))('%s', async (_n, m) => {
    const estados = await leerArchivo({ bytes: m.bytes, clave: m.clave, hoy: HOY }, entorno());
    expect(estados).toHaveLength(m.espera.length);
    m.espera.forEach((x) => {
      const e = estados.find((s) => s.moneda === x.moneda) ?? estados[0]!;
      expect({
        banco: e.banco,
        producto: e.producto,
        moneda: e.moneda,
        lineas: e.lineas.length,
        suma: suma(e),
        cuadra: e.comprobacion.cuadra,
      }).toEqual({
        banco: m.banco,
        producto: x.producto,
        moneda: x.moneda,
        lineas: x.lineas,
        suma: x.suma,
        cuadra: x.cuadra,
      });
      if (x.inicial !== undefined) expect(e.saldoInicial).toBe(x.inicial);
      if (x.final !== undefined) expect(e.saldoFinal).toBe(x.final);
      if (x.desde) expect(e.desde).toBe(x.desde);
      if (x.hasta) expect(e.hasta).toBe(x.hasta);
      if (x.ultimos4) expect(e.ultimos4).toBe(x.ultimos4);
      for (const [n, fecha, monto, texto] of x.algunas ?? []) {
        const l = e.lineas[n - 1]!;
        expect([l.fecha, l.monto]).toEqual([fecha, monto]);
        expect(l.descripcion).toContain(texto);
      }
      expect(e.lineas.every((l) => l.descripcion !== '')).toBe(true);
    });
  });
});

describe('datos de tarjeta', () => {
  it('saca límite, pago mínimo y fecha límite', async () => {
    const m = muestras().find((x) => x.archivo === 'bhd-tarjeta.pdf')!;
    const [dop, usd] = await leerArchivo({ bytes: m.bytes, hoy: HOY }, entorno());
    expect(dop!.tarjeta).toEqual({
      limite: '50000.00',
      pagoMinimo: '650.00',
      fechaLimite: '2026-12-15',
    });
    expect(usd!.tarjeta).toMatchObject({ limite: '1000.00', pagoMinimo: '5.00' });
  });
});

describe('cuotas aparte', () => {
  it('no suma el plan de cuotas en el balance de la tarjeta, y lo dice', async () => {
    const m = muestras().find((x) => x.archivo === 'bhd-tarjeta-cuotas.pdf')!;
    const [dop] = await leerArchivo({ bytes: m.bytes, hoy: HOY }, entorno());
    expect(dop!.omitidas.some((o) => /plan de cuotas/.test(o.motivo))).toBe(true);
    expect(dop!.tarjeta).toEqual({
      limite: '50000.00',
      pagoMinimo: '2650.00',
      fechaLimite: '2026-12-15',
    });
  });
});

it('la nota de una página no se pega al movimiento de la siguiente', async () => {
  const m = muestras().find((x) => x.archivo === 'bhd-cuenta.pdf')!;
  const [e] = await leerArchivo({ bytes: m.bytes, hoy: HOY }, entorno());
  expect(e!.lineas.some((l) => /tiene dudas/.test(l.descripcion))).toBe(false);
});

it('lo que el banco dice que no se aplicó se deja fuera', async () => {
  const m = muestras().find((x) => x.archivo === 'apap-historico.csv')!;
  const [e] = await leerArchivo({ bytes: m.bytes, hoy: HOY }, entorno());
  expect(e!.omitidas).toHaveLength(2);
});

describe('archivos con problemas', () => {
  const popular = muestras().find((x) => x.archivo === 'popular-cuenta.pdf')!;

  it('pide la clave, y distingue una incorrecta', async () => {
    expect(await motivo(leerArchivo({ bytes: popular.bytes, hoy: HOY }, entorno()))).toBe(
      'pide_clave',
    );
    expect(
      await motivo(leerArchivo({ bytes: popular.bytes, clave: 'otra', hoy: HOY }, entorno())),
    ).toBe('clave_incorrecta');
  });

  it('dice cuando está dañado, vacío o no es un estado', async () => {
    const leer = (bytes: Uint8Array) => motivo(leerArchivo({ bytes, hoy: HOY }, entorno()));
    const t = new TextEncoder();
    expect(await leer(new Uint8Array())).toBe('vacio');
    expect(await leer(t.encode('%PDF-1.4\nesto no es un pdf'))).toBe('danado');
    expect(await leer(Uint8Array.from([0x50, 0x4b, 3, 4, 9, 9, 9]))).toBe('danado');
    expect(await leer(Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1]))).toBe('danado');
    expect(await leer(Uint8Array.from({ length: 400 }, (_, i) => (i * 7) % 23))).toBe(
      'formato_desconocido',
    );
    expect(await leer(t.encode('Hola, esto es una carta sin movimientos.'))).toBe(
      'sin_movimientos',
    );
    expect(
      await leer(
        pdfDePrueba([
          [
            {
              x: 60,
              y: 60,
              t: 'Contrato de alquiler firmado entre las partes, sin montos ni movimientos.',
            },
          ],
        ]),
      ),
    ).toBe('sin_movimientos');
  });

  it('reconoce la página de error que el banco baja con nombre de estado', async () => {
    const t = new TextEncoder().encode(
      '<!DOCTYPE html><html><body>Cargando información favor espere</body></html>',
    );
    expect(await motivo(leerArchivo({ bytes: t, hoy: HOY }, entorno()))).toBe('pagina_web');
  });

  it('avisa si falta un movimiento en medio', async () => {
    const texto = [
      'Fecha,Descripción,Débito,Crédito,Balance',
      '02/11/2026,A,100.00,,900.00',
      '03/11/2026,B,50.00,,850.00',
      '05/11/2026,D,10.00,,770.00',
      '06/11/2026,E,20.00,,750.00',
    ].join('\n');
    const [e] = leerTexto(texto, HOY);
    expect(e!.comprobacion.cuadra).toBe(false);
    expect(e!.lineas.map((l) => l.noCuadra)).toEqual([false, false, true, false]);
  });
});

describe('escaneados', () => {
  /** Las palabras de un PDF, un poco torcidas y con los errores típicos de reconocer letras. */
  const escanear = async (bytes: Uint8Array, ensuciar: (t: string) => string) => {
    const { trozosDePdf } = await import('./pdf');
    const { trozosDePalabras } = await import('./imagen');
    const doc = await entorno().abrirPdf(bytes, undefined);
    const { trozos } = await trozosDePdf(doc);
    return trozosDePalabras(
      trozos.flatMap((t) => {
        const porLetra = t.ancho / t.texto.length;
        return [...t.texto.matchAll(/\S+/g)].map((g) => {
          const x0 = t.x + g.index * porLetra;
          const y0 = t.y - t.alto + x0 * 0.004;
          return {
            texto: ensuciar(g[0]),
            confianza: 80,
            x0,
            y0,
            x1: x0 + g[0].length * porLetra * 0.96,
            y1: y0 + t.alto,
          };
        });
      }),
      1,
      1,
    );
  };

  it('lee una página escaneada y lo deja dicho', async () => {
    const original = cuentaComun('Banco Múltiple Promerica', 'separadas');
    const vistos = await escanear(original, (t) =>
      t.replace(/^(\d+),(\d{3}\.\d\d)$/, '$1.$2').replace(/^RD\$/, 'RDS'),
    );
    const vacia = pdfDePrueba([[]]);
    const [e] = await leerArchivo({ bytes: vacia, hoy: HOY }, entorno(vistos));
    expect(e).toMatchObject({
      banco: 'do-promerica',
      deImagen: true,
      saldoFinal: '22450.92',
      comprobacion: { cuadra: true },
    });
    expect(e!.lineas).toHaveLength(12);
  });

  it('si la foto no tiene letras, lo dice', async () => {
    expect(await motivo(leerArchivo({ bytes: pdfDePrueba([[]]), hoy: HOY }, entorno()))).toBe(
      'imagen_ilegible',
    );
  });
});

it('una página web guardada como .xls se lee por su tabla', async () => {
  const [e] = await leerArchivo({ bytes: htmlDePrueba(), hoy: HOY }, entorno());
  expect(e!.banco).toBe('do-banreservas');
});
