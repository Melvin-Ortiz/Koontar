// Texto pegado, con las formas en que sale al copiar: de una tabla web, de un PDF, de una app en el
// teléfono. Los datos son inventados; lo que se prueba es la forma.
import { sumar } from '@koontar/core';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';

import { muestras, type Muestra } from '../muestras/estados';
import { decodificar, filasDeCsv, filasDeHtml, hojasDeExcel, hojasDeXls } from './hojas';
import { leerTexto } from './leer';
import { trozosDePdf, type DocumentoPdf } from './pdf';
import { agruparRenglones } from './renglones';
import { FalloLectura } from './tipos';

const HOY = '2026-12-28';

/** [fecha, monto con signo, parte de la descripción] de los mismos cinco movimientos. */
const MOVS: [string, string, string][] = [
  ['2026-12-05', '-1234.50', 'SUPERMERCADO NACIONAL'],
  ['2026-12-08', '-500.00', 'RETIRO CAJERO'],
  ['2026-12-15', '42500.00', 'NOMINA'],
  ['2026-12-18', '-695.00', 'NETFLIX'],
  ['2026-12-20', '-2200.00', 'ESTACION TOTAL'],
];
const T = '\t';

const FORMAS: Record<string, string> = {
  'tabla web con títulos y casillas vacías': `Fecha${T}Referencia${T}Descripción${T}Débito${T}Crédito${T}Balance
05/12/2026${T}100234${T}SUPERMERCADO NACIONAL${T}1,234.50${T}${T}8,765.50
08/12/2026${T}100235${T}RETIRO CAJERO 24H${T}500.00${T}${T}8,265.50
15/12/2026${T}100236${T}NOMINA EMPRESA SRL${T}${T}42,500.00${T}50,765.50
18/12/2026${T}100237${T}NETFLIX COM${T}695.00${T}${T}50,070.50
20/12/2026${T}100238${T}ESTACION TOTAL${T}2,200.00${T}${T}47,870.50`,
  'tabla web sin títulos': `05/12/2026${T}SUPERMERCADO NACIONAL${T}1,234.50${T}0.00${T}8,765.50
08/12/2026${T}RETIRO CAJERO 24H${T}500.00${T}0.00${T}8,265.50
15/12/2026${T}NOMINA EMPRESA SRL${T}0.00${T}42,500.00${T}50,765.50
18/12/2026${T}NETFLIX COM${T}695.00${T}0.00${T}50,070.50
20/12/2026${T}ESTACION TOTAL${T}2,200.00${T}0.00${T}47,870.50`,
  'tabla web con montos con signo y sin decimales, del más nuevo al más viejo': `Fecha${T}Concepto${T}Monto${T}Saldo
20-dic-2026${T}ESTACION TOTAL${T}-RD$ 2,200${T}RD$ 47,870.50
18-dic-2026${T}NETFLIX COM${T}-RD$ 695${T}RD$ 50,070.50
15-dic-2026${T}NOMINA EMPRESA SRL${T}RD$ 42,500${T}RD$ 50,765.50
08-dic-2026${T}RETIRO CAJERO 24H${T}-RD$ 500${T}RD$ 8,265.50
05-dic-2026${T}SUPERMERCADO NACIONAL${T}-RD$ 1,234.50${T}RD$ 8,765.50`,
  'PDF copiado: un espacio entre todo, con balance': `Fecha Descripción Débito Crédito Balance
Balance anterior 10,000.00
05/12/2026 SUPERMERCADO NACIONAL 1,234.50 8,765.50
08/12/2026 RETIRO CAJERO 24H 500.00 8,265.50
15/12/2026 NOMINA EMPRESA SRL 42,500.00 50,765.50
18/12/2026 NETFLIX COM 695.00 50,070.50
20/12/2026 ESTACION TOTAL 2,200.00 47,870.50`,
  'PDF copiado: dos fechas y referencia': `05/12/2026 06/12/2026 100234 SUPERMERCADO NACIONAL 1,234.50 8,765.50
08/12/2026 08/12/2026 100235 RETIRO CAJERO 24H 500.00 8,265.50
15/12/2026 15/12/2026 100236 NOMINA EMPRESA SRL 42,500.00 50,765.50
18/12/2026 19/12/2026 100237 NETFLIX COM 695.00 50,070.50
20/12/2026 21/12/2026 100238 ESTACION TOTAL 2,200.00 47,870.50`,
  'una casilla por línea, con títulos': `Fecha
Descripción
Débito
Crédito
Balance
05/12/2026
SUPERMERCADO NACIONAL
1,234.50
0.00
8,765.50
08/12/2026
RETIRO CAJERO 24H
500.00
0.00
8,265.50
15/12/2026
NOMINA EMPRESA SRL
0.00
42,500.00
50,765.50
18/12/2026
NETFLIX COM
695.00
0.00
50,070.50
20/12/2026
ESTACION TOTAL
2,200.00
0.00
47,870.50`,
  'una casilla por línea, sin casillas vacías': `05/12/2026
SUPERMERCADO NACIONAL
1,234.50
8,765.50
08/12/2026
RETIRO CAJERO 24H
500.00
8,265.50
15/12/2026
NOMINA EMPRESA SRL
42,500.00
50,765.50
18/12/2026
NETFLIX COM
695.00
50,070.50
20/12/2026
ESTACION TOTAL
2,200.00
47,870.50`,
  'app: nombre, fecha y monto': `SUPERMERCADO NACIONAL
05 dic 2026
-RD$ 1,234.50
RETIRO CAJERO 24H
08 dic 2026
-RD$ 500.00
NOMINA EMPRESA SRL
15 dic 2026
+RD$ 42,500.00
NETFLIX COM
18 dic 2026
-RD$ 695.00
ESTACION TOTAL
20 dic 2026
-RD$ 2,200.00`,
  'app: nombre, monto y fecha con hora': `ESTACION TOTAL
- RD$ 2,200.00
20/12/2026 10:45 AM

NETFLIX COM
- RD$ 695.00
18/12/2026 03:12 PM

NOMINA EMPRESA SRL
RD$ 42,500.00
15/12/2026 08:00 AM

RETIRO CAJERO 24H
- RD$ 500.00
08/12/2026 06:30 PM

SUPERMERCADO NACIONAL
- RD$ 1,234.50
05/12/2026 11:20 AM`,
  'app: el día arriba y debajo sus movimientos': `Domingo, 20 de diciembre de 2026
ESTACION TOTAL
-RD$ 2,200.00
Viernes, 18 de diciembre de 2026
NETFLIX COM
-RD$ 695.00
Martes, 15 de diciembre de 2026
NOMINA EMPRESA SRL
RD$ 42,500.00
Martes, 8 de diciembre de 2026
RETIRO CAJERO 24H
-RD$ 500.00
Sábado, 5 de diciembre de 2026
SUPERMERCADO NACIONAL
-RD$ 1,234.50`,
  'app: el día sin año arriba': `20 dic
ESTACION TOTAL -RD$ 2,200.00
18 dic
NETFLIX COM -RD$ 695.00
15 dic
NOMINA EMPRESA SRL RD$ 42,500.00
8 dic
RETIRO CAJERO 24H -RD$ 500.00
5 dic
SUPERMERCADO NACIONAL -RD$ 1,234.50`,
  'app: con la palabra débito o crédito': `05/12/2026
SUPERMERCADO NACIONAL
Débito
RD$ 1,234.50
08/12/2026
RETIRO CAJERO 24H
Débito
RD$ 500.00
15/12/2026
NOMINA EMPRESA SRL
Crédito
RD$ 42,500.00
18/12/2026
NETFLIX COM
Débito
RD$ 695.00
20/12/2026
ESTACION TOTAL
Débito
RD$ 2,200.00`,
  'separado con punto y coma': `Fecha;Descripción;Monto
2026-12-05;SUPERMERCADO NACIONAL;-1234.50
2026-12-08;RETIRO CAJERO 24H;-500.00
2026-12-15;NOMINA EMPRESA SRL;42500.00
2026-12-18;NETFLIX COM;-695.00
2026-12-20;ESTACION TOTAL;-2200.00`,
  'columnas separadas con espacios': `05/12/2026   SUPERMERCADO NACIONAL      1,234.50                 8,765.50
08/12/2026   RETIRO CAJERO 24H            500.00                 8,265.50
15/12/2026   NOMINA EMPRESA SRL                    42,500.00    50,765.50
18/12/2026   NETFLIX COM                  695.00                50,070.50
20/12/2026   ESTACION TOTAL             2,200.00                47,870.50`,
};

const leer = (texto: string) => {
  try {
    return leerTexto(texto, HOY)
      .flatMap((e) => e.lineas.map((l) => ({ ...l, moneda: e.moneda })))
      .sort((a, b) => a.fecha.localeCompare(b.fecha));
  } catch (e) {
    return e instanceof FalloLectura ? e.motivo : String(e);
  }
};
const cortos = (texto: string) => {
  const r = leer(texto);
  return typeof r === 'string' ? r : r.map((l) => `${l.fecha} ${l.monto} ${l.descripcion}`);
};

describe('lee lo mismo, se copie de donde se copie', () => {
  it.each(Object.entries(FORMAS))('%s', (_n, texto) => {
    const r = leer(texto);
    if (typeof r === 'string') throw new Error(r);
    expect(r.map((l) => [l.fecha, l.monto])).toEqual(MOVS.map(([f, m]) => [f, m]));
    r.forEach((l, i) => expect(l.descripcion).toContain(MOVS[i]![2]));
  });
});

describe('detalles de las apps', () => {
  it('varios movimientos bajo el mismo día, con hoy y ayer', () => {
    expect(
      cortos(`Hoy
UBER TRIP
-RD$ 342.18
FARMACIA CAROL
-RD$ 812.40
Ayer
JUMBO LUPERON
-RD$ 2,350.50`),
    ).toEqual([
      '2026-12-27 -2350.50 JUMBO LUPERON',
      '2026-12-28 -812.40 FARMACIA CAROL',
      '2026-12-28 -342.18 UBER TRIP',
    ]);
  });

  it('el día y el mes en dos renglones, y la categoría debajo del monto', () => {
    expect(
      cortos(`20
DIC
ESTACION TOTAL
-RD$ 2,200.00
Transporte
18
DIC
NETFLIX COM
-RD$ 695.00
Suscripciones`),
    ).toEqual([
      '2026-12-18 -695.00 NETFLIX COM Suscripciones',
      '2026-12-20 -2200.00 ESTACION TOTAL Transporte',
    ]);
  });

  it('lo que el banco no ha aplicado queda fuera', () => {
    expect(
      cortos(`05/12/2026
SUPERMERCADO NACIONAL
Completado
-RD$ 1,234.50
08/12/2026
TIENDA EN LINEA
Rechazada
-RD$ 500.00`),
    ).toEqual(['2026-12-05 -1234.50 SUPERMERCADO NACIONAL']);
  });

  it('el balance de la cuenta y el de cada movimiento no son movimientos', () => {
    expect(
      cortos(`Cuenta de ahorros
Balance disponible
RD$ 7,570.50
Movimientos
UBER TRIP
18/12/2026
-RD$ 342.00
Balance: RD$ 7,570.50
JUMBO LUPERON
15/12/2026
-RD$ 2,000.00
Balance: RD$ 7,912.50`),
    ).toEqual(['2026-12-15 -2000.00 JUMBO LUPERON', '2026-12-18 -342.00 UBER TRIP']);
  });

  it('el signo tipográfico y los espacios raros', () => {
    expect(cortos('05/12/2026\tSUPERMERCADO\t\u2212RD$\u00a01,234.50')).toEqual([
      '2026-12-05 -1234.50 SUPERMERCADO',
    ]);
  });

  it('cada moneda con la suya', () => {
    const r = leer(`05/12/2026
APPLE COM BILL
-US$ 2.99
08/12/2026
UBER TRIP
-RD$ 342.18`);
    expect(typeof r === 'string' ? r : r.map((l) => [l.moneda, l.monto])).toEqual([
      ['USD', '-2.99'],
      ['DOP', '-342.18'],
    ]);
  });
});

describe('si no se puede saber, no adivina', () => {
  it('cuando no se ve si la fecha es del monto de arriba o del de abajo', () => {
    expect(
      cortos(`RD$ 500.00
05/12/2026
RD$ 700.00
08/12/2026
RD$ 900.00`),
    ).toBe('sin_movimientos');
  });

  it('cuando hay columna de pesos y de dólares y se perdió cuál es cuál', () => {
    expect(
      cortos(`Fecha Descripción RD$ US$
05/12/2026 JUMBO LUPERON 2,350.50
08/12/2026 NETFLIX.COM 12.99`),
    ).toBe('sin_movimientos');
  });
});

/** Cómo queda cada estado al copiarlo: por renglones con un espacio, o una casilla debajo de otra. */
async function copiado(m: Muestra): Promise<string[][]> {
  if (m.archivo.endsWith('.pdf')) {
    const doc = await pdfjs.getDocument({ data: m.bytes.slice(), password: m.clave, verbosity: 0 })
      .promise;
    const { trozos } = await trozosDePdf(doc as unknown as DocumentoPdf, () => {});
    return agruparRenglones(trozos).map((r) => r.celdas.map((c) => c.texto));
  }
  if (m.bytes[0] === 0x50 && m.bytes[1] === 0x4b) return hojasDeExcel(m.bytes).flat();
  if (m.bytes[0] === 0xd0) return hojasDeXls(m.bytes).flat();
  const t = decodificar(m.bytes);
  if (m.archivo.endsWith('.txt')) return t.split('\n').map((l) => l.trim().split(/\s{2,}/));
  return /^\s*</.test(t) ? filasDeHtml(t) : filasDeCsv(t);
}

/** Con pesos y dólares en dos columnas, al copiar se pierde cuál es cuál: se pide el archivo. */
const DOS_MONEDAS = ['bhd-tarjeta.pdf', 'bhd-tarjeta-cuotas.pdf'];
/** Estados sin la columna del balance o con otra que ayuda: solo se prueban con el archivo. */
const SOLO_ARCHIVO = ['apap-historico.csv', 'cualquiera.xls'];

describe('cada banco, copiado y pegado, da lo mismo que su archivo', () => {
  const lista = muestras().filter(
    (m) => !SOLO_ARCHIVO.includes(m.archivo) && !/OFX/.test(decodificar(m.bytes).slice(0, 200)),
  );
  it.each(lista.map((m) => [m.archivo, m] as const))('%s', async (_n, m) => {
    const filas = await copiado(m);
    const formas = [
      filas.map((f) => f.filter((x) => x.trim() !== '').join(' ')).join('\n'),
      filas.map((f) => f.join('\n')).join('\n'),
      filas.map((f) => f.filter((x) => x.trim() !== '').join('\n')).join('\n'),
    ];
    for (const texto of formas) {
      if (DOS_MONEDAS.includes(m.archivo)) {
        expect(leer(texto)).toBe('sin_movimientos');
        continue;
      }
      const estados = leerTexto(texto, HOY);
      expect(
        estados
          .map((e) => [e.moneda, e.lineas.length, sumar(e.lineas.map((l) => l.monto))].join(' '))
          .sort(),
      ).toEqual(m.espera.map((x) => [x.moneda, x.lineas, x.suma].join(' ')).sort());
      expect(estados.every((e) => e.lineas.every((l) => l.descripcion !== ''))).toBe(true);
    }
  });
});
