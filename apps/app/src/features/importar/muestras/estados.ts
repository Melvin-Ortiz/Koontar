// Estados de cuenta INVENTADOS para las pruebas. Ninguno sale de una persona real: nombres,
// números y montos son ficticios. Lo que se copia es la forma: títulos, orden de columnas,
// signos y fechas, según guías públicas de los bancos y descripciones de sus archivos.
//
// `forma: 'conocida'` = la disposición se conoce. `forma: 'supuesta'` = no se ha visto un
// estado de ese banco y se prueba con una disposición común (ver docs/importar-estados.md).
import { gunzipSync, strToU8, zipSync } from 'fflate';

import type { IdBanco } from '../lectura/bancos';
import type { MonedaEstado, Producto } from '../lectura/tipos';
import { pdfDePrueba, type Texto } from './pdf-de-prueba';

export type Esperado = {
  producto: Producto | null;
  moneda: MonedaEstado | null;
  lineas: number;
  /** Suma con signo de los movimientos. */
  suma: string;
  inicial?: string | null;
  final?: string | null;
  cuadra: boolean | null;
  desde?: string;
  hasta?: string;
  ultimos4?: string;
  /** Algunas líneas que tienen que salir igual: [posición, fecha, monto, parte del texto]. */
  algunas?: [number, string, string, string][];
};

export type Muestra = {
  archivo: string;
  banco: IdBanco | null;
  forma: 'conocida' | 'supuesta';
  clave?: string;
  bytes: Uint8Array;
  espera: Esperado[];
};

const utf16 = (s: string, marca: boolean) => {
  const b = new Uint8Array((marca ? 2 : 0) + s.length * 2);
  if (marca) b.set([0xff, 0xfe]);
  for (let i = 0; i < s.length; i++) {
    const k = (marca ? 2 : 0) + i * 2;
    b[k] = s.charCodeAt(i) & 255;
    b[k + 1] = s.charCodeAt(i) >> 8;
  }
  return b;
};

const c = (n: string) => BigInt(n.replace(/[^\d-]/g, ''));
const m = (n: bigint) => {
  const s = (n < 0n ? -n : n).toString().padStart(3, '0');
  return `${n < 0n ? '-' : ''}${s.slice(0, -2).replace(/\B(?=(\d{3})+$)/g, ',')}.${s.slice(-2)}`;
};

/** [fecha, descripción, monto con signo]. El balance se calcula. */
type Mov = [string, string, string];

const MOVS: Mov[] = [
  ['02', 'Debito por Transferencia', '-1,500.00'],
  ['02', 'Imp. transferencia o cheque', '-2.25'],
  ['03', 'COMPRA SUPERMERCADO NACIONAL', '-3,245.75'],
  ['05', 'CLARO:8095550100', '-1,295.00'],
  ['07', 'Credito por Transferencia', '4,000.00'],
  ['10', 'RETIRO CAJERO ATH ZONA COLONIAL', '-2,000.00'],
  ['15', 'PAGO NOMINA EMPRESA FICTICIA SRL', '28,350.50'],
  ['16', 'COMPRA FARMACIA CAROL', '-812.40'],
  ['18', 'EDESUR DOMINICANA', '-2,110.33'],
  ['20', 'COMPRA ESTACION SHELL MELLA', '-1,800.00'],
  ['22', 'UBER TRIP', '-342.18'],
  ['28', 'Cargo Mensual Uso VD', '-125.00'],
];
const SUMA = '19117.59';

function conBalance(movs: readonly Mov[], inicial: string) {
  let b = c(inicial);
  return movs.map(([dia, texto, monto]) => {
    b += c(monto);
    return { dia, texto, monto: c(monto), balance: b };
  });
}

// ------------------------------------------------------------------ BHD

function bhdCuenta(): Muestra {
  const filas = conBalance([...MOVS, ...MOVS.map((x): Mov => x)], '12,400.10');
  const cabeza = (): Texto[] => [
    {
      x: 267,
      y: 48,
      t: 'Ave. Winston Churchill esq. 27 de Febrero, Sto. Dgo., Rep. Dom.',
      tam: 10,
    },
    { x: 57, y: 166, t: 'CALLE INVENTADA, NUMERO 0 /' },
    { x: 57, y: 209, t: 'PERSONA DE PRUEBA' },
    { x: 453, y: 114, t: 'Número de cuenta' },
    { x: 459, y: 128, t: '0000000-002-1' },
    { x: 440, y: 143, t: 'Número de cuenta regional' },
    { x: 425, y: 156, t: 'DO00BCBH00000000000000021234' },
    { x: 470, y: 171, t: 'Moneda' },
    { x: 477, y: 185, t: 'RD$' },
    { x: 460, y: 200, t: 'Fecha de corte' },
    { x: 466, y: 214, t: '30/11/2026' },
    { x: 57, y: 229, t: 'PERSONA DE PRUEBA' },
    { x: 460, y: 229, t: 'Balance inicial' },
    { x: 468, y: 242, t: '12,400.10' },
    { x: 451, y: 257, t: 'Cheques en tránsito' },
    { x: 475, y: 271, t: '0.00' },
    { x: 463, y: 286, t: 'Balance final' },
    { x: 475, y: 300, t: '0.00' },
    { x: 240, y: 341, t: 'Estado de Cuenta', tam: 15 },
    { x: 66, y: 430, t: 'Fecha', tam: 9 },
    { x: 120, y: 430, t: 'Ref.', tam: 9 },
    { x: 234, y: 430, t: 'Detalles', tam: 9 },
    { x: 365, y: 430, t: 'Débitos', tam: 9 },
    { x: 428, y: 430, t: 'Créditos', tam: 9 },
    { x: 494, y: 430, t: 'Balance', tam: 9 },
  ];
  const paginas = [filas.slice(0, 14), filas.slice(14)].map((parte, n) => {
    const t = cabeza();
    if (n === 0) t.push({ x: 154, y: 443, t: 'Balance inicial: 01/11/2026 12,400.10' });
    parte.forEach((f, i) => {
      const y = 458 + i * 12.3;
      t.push({ x: 55, y, t: `${f.dia}/11/2026` });
      t.push({ x: 109, y, t: String(1000001 + n * 14 + i) });
      t.push({ x: 154, y, t: f.texto });
      t.push({ x: 411, y, t: m(f.monto < 0n ? -f.monto : 0n), derecha: true });
      t.push({ x: 477, y, t: m(f.monto > 0n ? f.monto : 0n), derecha: true });
      t.push({ x: 541, y, t: m(f.balance), derecha: true });
    });
    const y = 458 + parte.length * 12.3;
    // La cabecera de cada página cierra con una nota: no es parte de ningún movimiento.
    t.push({
      x: 148,
      y: 395,
      t: 'revisar este estado de cuenta tiene dudas, llame al 000-000-0000',
    });
    if (n === 0) t.push({ x: 240, y: y + 6, t: '<CONTINUA>' });
    else {
      const total = (s: 1 | -1) =>
        filas
          .filter((f) => (s > 0 ? f.monto > 0n : f.monto < 0n))
          .reduce((a, f) => a + f.monto, 0n);
      t.push({ x: 154, y: y + 14, t: `${filas.filter((f) => f.monto < 0n).length} DEBITOS` });
      t.push({ x: 411, y: y + 14, t: m(-total(-1)), derecha: true });
      t.push({ x: 154, y: y + 28, t: `${filas.filter((f) => f.monto > 0n).length} CREDITOS` });
      t.push({ x: 477, y: y + 28, t: m(total(1)), derecha: true });
    }
    return t;
  });
  // El mismo mes repetido dos veces daría fechas que vuelven atrás: como en la vida real con
  // cargos asentados tarde, el lector respeta el orden del banco.
  return {
    archivo: 'bhd-cuenta.pdf',
    banco: 'do-bhd',
    forma: 'conocida',
    bytes: pdfDePrueba(paginas),
    espera: [
      {
        producto: 'cuenta',
        moneda: 'DOP',
        lineas: 24,
        suma: '38235.18',
        inicial: '12400.10',
        final: '50635.28',
        cuadra: true,
        hasta: '2026-11-30',
        ultimos4: '0021',
        algunas: [
          [1, '2026-11-02', '-1500.00', 'Debito por Transferencia'],
          [7, '2026-11-15', '28350.50', 'PAGO NOMINA'],
        ],
      },
    ],
  };
}

function bhdTarjeta(): Muestra {
  const t: Texto[] = [
    { x: 160, y: 60, t: 'ESTADO DE CUENTA DE: TARJETA DE CRÉDITO', tam: 11 },
    { x: 60, y: 80, t: 'Banco Múltiple BHD, S.A. www.bhd.com.do' },
    { x: 60, y: 110, t: 'Número de tarjeta' },
    { x: 200, y: 110, t: '4000-XXXX-XXXX-5678' },
    { x: 60, y: 124, t: 'Fecha de corte' },
    { x: 200, y: 124, t: '20/11/2026' },
    { x: 60, y: 138, t: 'Fecha límite de pago' },
    { x: 200, y: 138, t: '15/12/2026' },
    { x: 330, y: 160, t: 'PESOS' },
    { x: 450, y: 160, t: 'DÓLARES' },
    { x: 60, y: 176, t: 'Límite de crédito' },
    { x: 360, y: 176, t: '50,000.00', derecha: true },
    { x: 490, y: 176, t: '1,000.00', derecha: true },
    { x: 60, y: 190, t: 'Balance anterior' },
    { x: 360, y: 190, t: '8,200.00', derecha: true },
    { x: 490, y: 190, t: '45.00', derecha: true },
    { x: 60, y: 204, t: 'Balance al corte' },
    { x: 360, y: 204, t: '6,475.50', derecha: true },
    { x: 490, y: 204, t: '27.98', derecha: true },
    { x: 60, y: 218, t: 'Pago mínimo total' },
    { x: 360, y: 218, t: '650.00', derecha: true },
    { x: 490, y: 218, t: '5.00', derecha: true },
    { x: 60, y: 250, t: 'Fecha' },
    { x: 130, y: 250, t: 'Descripción' },
    { x: 335, y: 250, t: 'RD$' },
    { x: 465, y: 250, t: 'US$' },
  ];
  const filas: [string, string, string | null, string | null][] = [
    ['25/10/2026', 'JUMBO LUPERON', '2,350.50', null],
    ['28/10/2026', 'NETFLIX.COM', null, '12.99'],
    ['02/11/2026', 'PAGO RECIBIDO GRACIAS', '-8,200.00', null],
    ['03/11/2026', 'PAGO RECIBIDO GRACIAS', null, '-45.00'],
    ['09/11/2026', 'TEXACO LINCOLN', '1,900.00', null],
    ['12/11/2026', 'SPOTIFY', null, '14.99'],
    ['18/11/2026', 'PLAZA LAMA', '2,225.00', null],
  ];
  filas.forEach(([f, d, rd, us], i) => {
    const y = 266 + i * 13;
    t.push({ x: 60, y, t: f }, { x: 130, y, t: d });
    if (rd) t.push({ x: 360, y, t: rd, derecha: true });
    if (us) t.push({ x: 490, y, t: us, derecha: true });
  });
  return {
    archivo: 'bhd-tarjeta.pdf',
    banco: 'do-bhd',
    forma: 'supuesta',
    bytes: pdfDePrueba([t]),
    espera: [
      {
        producto: 'tarjeta',
        moneda: 'DOP',
        lineas: 4,
        suma: '1724.50',
        inicial: '-8200.00',
        final: '-6475.50',
        cuadra: true,
        ultimos4: '5678',
        algunas: [[2, '2026-11-02', '8200.00', 'PAGO RECIBIDO']],
      },
      {
        producto: 'tarjeta',
        moneda: 'USD',
        lineas: 3,
        suma: '17.02',
        inicial: '-45.00',
        final: '-27.98',
        cuadra: true,
      },
    ],
  };
}

/** La tarjeta como la explica el BHD en "Cómo leer el estado de cuenta" (static.bhd.com.do). */
function bhdTarjetaConCuotas(): Muestra {
  const t: Texto[] = [
    { x: 160, y: 60, t: 'ESTADO DE CUENTA DE: TARJETA DE CRÉDITO', tam: 11 },
    { x: 60, y: 76, t: 'Banco Múltiple BHD, S.A. www.bhd.com.do' },
    { x: 60, y: 100, t: 'Fecha de corte' },
    { x: 60, y: 112, t: '20/11/2026' },
    { x: 180, y: 100, t: 'Fecha límite de pago' },
    { x: 180, y: 112, t: '15/12/2026' },
    { x: 300, y: 100, t: 'Tarjeta' },
    { x: 300, y: 112, t: '4000-XXXX-XXXX-5678' },
    { x: 60, y: 130, t: 'Límite de crédito' },
    { x: 180, y: 130, t: 'RD$ 50,000.00' },
    { x: 300, y: 130, t: 'US$ 1,000.00' },
    // La línea de cuotas va primero y usa las mismas palabras que la tarjeta.
    { x: 60, y: 156, t: 'RESUMEN DE TU LÍNEA DE CRÉDITO CUOTAS BHD' },
    { x: 330, y: 170, t: 'PESOS' },
  ];
  const resumen = (y0: number, filas: [string, string, string | null][]) =>
    filas.forEach(([e, rd, us], i) => {
      const y = y0 + i * 13;
      t.push({ x: 60, y, t: e }, { x: 360, y, t: rd, derecha: true });
      if (us) t.push({ x: 490, y, t: us, derecha: true });
    });
  resumen(184, [
    ['Línea de crédito', '100,000.00', null],
    ['Crédito disponible', '76,000.00', null],
    ['Balance anterior', '26,000.00', null],
    ['Cuota', '2,000.00', null],
    ['Compras o avances del mes', '0.00', null],
    ['Pagos', '2,000.00', null],
    ['Balance al corte', '24,000.00', null],
  ]);
  t.push(
    { x: 60, y: 290, t: 'RESUMEN DEL CORTE' },
    { x: 330, y: 290, t: 'PESOS' },
    { x: 450, y: 290, t: 'DÓLARES' },
  );
  resumen(304, [
    ['Compras y débitos', '6,475.50', '27.98'],
    ['Pagos y créditos', '8,200.00', '45.00'],
    ['Balance anterior', '8,200.00', '45.00'],
    ['Balance al corte', '6,475.50', '27.98'],
  ]);
  t.push(
    { x: 60, y: 372, t: 'PAGO MÍNIMO DEL CORTE' },
    { x: 330, y: 372, t: 'PESOS' },
    { x: 450, y: 372, t: 'DÓLARES' },
  );
  resumen(386, [
    ['Cuotas BHD', '2,000.00', null],
    ['Tarjeta de crédito', '650.00', '5.00'],
    ['Pago mínimo total', '2,650.00', '5.00'],
  ]);
  const tabla = (
    y0: number,
    titulo: string,
    filas: [string, string, string | null, string | null][],
  ) => {
    t.push(
      { x: 60, y: y0, t: titulo },
      { x: 60, y: y0 + 18, t: 'Fecha' },
      { x: 130, y: y0 + 18, t: 'Descripción' },
      { x: 335, y: y0 + 18, t: 'RD$' },
      { x: 465, y: y0 + 18, t: 'US$' },
    );
    filas.forEach(([f, d, rd, us], i) => {
      const y = y0 + 34 + i * 13;
      t.push({ x: 60, y, t: f }, { x: 130, y, t: d });
      if (rd) t.push({ x: 360, y, t: rd, derecha: true });
      if (us) t.push({ x: 490, y, t: us, derecha: true });
    });
  };
  tabla(440, 'DETALLE DE TRANSACCIONES', [
    ['25/10/2026', 'JUMBO LUPERON', '2,350.50', null],
    ['28/10/2026', 'NETFLIX.COM', null, '12.99'],
    ['02/11/2026', 'PAGO RECIBIDO GRACIAS', '-8,200.00', null],
    ['03/11/2026', 'PAGO RECIBIDO GRACIAS', null, '-45.00'],
    ['09/11/2026', 'TEXACO LINCOLN', '1,900.00', null],
    ['12/11/2026', 'SPOTIFY', null, '14.99'],
    ['18/11/2026', 'PLAZA LAMA', '2,225.00', null],
  ]);
  tabla(580, 'DETALLE DE CUOTAS BHD', [['20/11/2026', 'NEVERA CUOTA 3 DE 12', '2,000.00', null]]);
  return {
    archivo: 'bhd-tarjeta-cuotas.pdf',
    banco: 'do-bhd',
    forma: 'conocida',
    bytes: pdfDePrueba([t]),
    espera: [
      {
        producto: 'tarjeta',
        moneda: 'DOP',
        lineas: 4,
        suma: '1724.50',
        inicial: '-8200.00',
        final: '-6475.50',
        cuadra: true,
        hasta: '2026-11-20',
        ultimos4: '5678',
      },
      {
        producto: 'tarjeta',
        moneda: 'USD',
        lineas: 3,
        suma: '17.02',
        inicial: '-45.00',
        final: '-27.98',
        cuadra: true,
      },
    ],
  };
}

function bhdCsv(): Muestra {
  const filas = conBalance(MOVS, '5,000.00');
  const texto = [
    '"30/11/2026","0","","RESUMEN","","","","","",""',
    ...filas.map((f, i) => {
      const monto = m(f.monto < 0n ? -f.monto : f.monto).replace(/,/g, '');
      return `"${f.dia}/11/2026","${300 + i}"," ","${monto} ","${f.texto}","${f.monto < 0n ? monto : '0.00'}","${f.monto > 0n ? monto : '0.00'}","EF","${m(f.balance).replace(/,/g, '')}","10:3${i % 10}"`;
    }),
  ].join('\r\n');
  return {
    archivo: 'bhd-movimientos.csv',
    banco: null,
    forma: 'conocida',
    bytes: strToU8(texto),
    espera: [
      {
        producto: 'cuenta',
        moneda: null,
        lineas: 12,
        suma: SUMA,
        inicial: '5000.00',
        cuadra: true,
      },
    ],
  };
}

// ------------------------------------------------------------------ Popular

function popularCuenta(): Muestra {
  const filas = conBalance(MOVS, '9,015.20');
  const t: Texto[] = [
    { x: 60, y: 50, t: 'BANCO POPULAR DOMINICANO', tam: 11 },
    { x: 60, y: 66, t: 'INFORMACIÓN SOBRE SU ESTADO DE CUENTA' },
    { x: 400, y: 66, t: '9 de diciembre de 2026' },
    { x: 60, y: 84, t: 'Cuenta de Ahorro' },
    { x: 60, y: 98, t: 'Número de cuenta' },
    { x: 200, y: 98, t: 'XXXXX4321' },
    { x: 60, y: 112, t: 'Moneda' },
    { x: 200, y: 112, t: 'RD$' },
    { x: 60, y: 130, t: 'BALANCE ANTERIOR' },
    { x: 330, y: 130, t: '9,015.20', derecha: true },
    { x: 60, y: 144, t: '+ DEPÓSITOS Y CRÉDITOS' },
    { x: 330, y: 144, t: '32,350.50', derecha: true },
    { x: 60, y: 158, t: '- CHEQUES Y DÉBITOS' },
    { x: 330, y: 158, t: '13,232.91', derecha: true },
    { x: 60, y: 172, t: 'BALANCE AL CORTE' },
    { x: 330, y: 172, t: '28,132.79', derecha: true },
    { x: 50, y: 204, t: 'FECHAS DE' },
    { x: 145, y: 204, t: 'No. DE' },
    { x: 260, y: 208, t: 'DETALLE' },
    { x: 372, y: 204, t: 'DÉBITO' },
    { x: 440, y: 204, t: 'CRÉDITO' },
    { x: 510, y: 204, t: 'BALANCE' },
    { x: 48, y: 214, t: 'ENTRADA TRANSAC.' },
    { x: 143, y: 214, t: 'CHEQUE' },
    { x: 380, y: 214, t: 'RD$' },
    { x: 448, y: 214, t: 'RD$' },
    { x: 518, y: 214, t: 'RD$' },
  ];
  filas.forEach((f, i) => {
    const y = 232 + i * 12;
    t.push({ x: 50, y, t: `${f.dia}NOV` }, { x: 92, y, t: `${f.dia}NOV` });
    if (i === 0) t.push({ x: 150, y, t: '000123' });
    t.push({ x: 190, y, t: f.texto });
    t.push(
      f.monto < 0n
        ? { x: 405, y, t: m(f.monto), derecha: true }
        : { x: 475, y, t: m(f.monto), derecha: true },
    );
    t.push({ x: 548, y, t: m(f.balance), derecha: true });
  });
  t.push({ x: 60, y: 420, t: 'Consultas: TELEBANCO POPULAR 809-000-0000. www.popularenlinea.com' });
  return {
    archivo: 'popular-cuenta.pdf',
    banco: 'do-popular',
    forma: 'conocida',
    clave: 'clave-de-prueba',
    bytes: pdfDePrueba([t], 'clave-de-prueba'),
    espera: [
      {
        producto: 'cuenta',
        moneda: 'DOP',
        lineas: 12,
        suma: SUMA,
        inicial: '9015.20',
        final: '28132.79',
        cuadra: true,
        ultimos4: '4321',
        algunas: [
          [1, '2026-11-02', '-1500.00', 'Debito por Transferencia'],
          [12, '2026-11-28', '-125.00', 'Cargo Mensual'],
        ],
      },
    ],
  };
}

function popularCsv(): Muestra {
  const texto = [
    'PERSONA DE PRUEBA',
    'Consulta de Transacciones',
    '"Del 01/11/2026 al 30/11/2026"',
    'Generado el 01/12/2026',
    'Banco Popular Dominicano',
    'Cuenta: *****4321',
    '',
    'Fecha Posteo,Descripción Corta,Monto Transacción,Balance,No. Referencia,No. Serial,Descripción,',
    ...conBalance(MOVS, '9,015.20').map(
      (f, i) =>
        `${f.dia}/11/2026,${f.monto < 0n ? 'Débito' : 'Crédito'},${m(f.monto).replace(/,/g, '')},${m(f.balance).replace(/,/g, '')},${7000 + i},0,${f.texto},`,
    ),
  ].join('\r\n');
  return {
    archivo: 'popular-transacciones.csv',
    banco: 'do-popular',
    forma: 'conocida',
    bytes: Uint8Array.from(Buffer.from(texto, 'latin1')),
    espera: [
      {
        producto: 'cuenta',
        moneda: null,
        lineas: 12,
        suma: SUMA,
        cuadra: true,
        ultimos4: '4321',
        algunas: [[3, '2026-11-03', '-3245.75', 'SUPERMERCADO NACIONAL']],
      },
    ],
  };
}

// ------------------------------------------------------------------ Banreservas y Santa Cruz

function banreservasCsv(): Muestra {
  const filas = conBalance(MOVS, '1,200.00').reverse();
  const texto = [
    'Producto,Fecha,Concepto,Id de transacción,Débito,Crédito,Balance,Descripción,Referencia',
    ...filas.map((f, i) => {
      const x = m(f.monto < 0n ? -f.monto : f.monto);
      return `9600000000,${f.dia}/11/2026,${f.monto < 0n ? 'DB' : 'CR'} ${f.texto},${880000 + i},"${f.monto < 0n ? x : '0.00'}","${f.monto > 0n ? x : '0.00'}","${m(f.balance)}",${f.texto},${5550000 + i}`;
    }),
  ].join('\r\n\r\n');
  return {
    archivo: 'banreservas-movimientos.csv',
    banco: null,
    forma: 'conocida',
    bytes: utf16(texto, false),
    espera: [
      {
        producto: 'cuenta',
        moneda: null,
        lineas: 12,
        suma: SUMA,
        inicial: '1200.00',
        cuadra: true,
        algunas: [[1, '2026-11-02', '-1500.00', 'Debito por Transferencia']],
      },
    ],
  };
}

function santaCruzCsv(): Muestra {
  const filas = conBalance(MOVS, '7,700.00');
  const texto = [
    'Banco Múltiple Santa Cruz,,,,',
    'Cuenta:,******9988,,,',
    'Moneda:,DOP,,,',
    'Período, Desde:,01/11/2026, Hasta:,30/11/2026',
    '',
    'Fecha,Descripción,Débito,Crédito,Balance,',
    'BALANCE AL INICIO DEL:,01/11/2026,,,"7,700.00",',
    ...filas.map(
      (f) =>
        `${f.dia}/11/2026,${f.texto},${f.monto < 0n ? `"${m(-f.monto)}"` : ''},${f.monto > 0n ? `"${m(f.monto)}"` : ''},"${m(f.balance)}",`,
    ),
    'Cantidad débitos: 10,,Cantidad créditos: 2,,',
  ].join('\r\n');
  return {
    archivo: 'santacruz-movimientos.csv',
    banco: 'do-santacruz',
    forma: 'conocida',
    bytes: utf16(texto, true),
    espera: [
      {
        producto: 'cuenta',
        moneda: 'DOP',
        lineas: 12,
        suma: SUMA,
        inicial: '7700.00',
        final: '26817.59',
        cuadra: true,
        desde: '2026-11-01',
        hasta: '2026-11-30',
        ultimos4: '9988',
      },
    ],
  };
}

// ------------------------------------------------------------------ Scotiabank

function scotiaCuenta(): Muestra {
  const movs: Mov[] = [
    ['28DIC', 'DEPOSITO EN CAJA', '3,000.00'],
    ['30DIC', 'CARGO SOBREGIRO', '-250.00'],
    ['02ENE', 'TRANSFERENCIA ENVIADA', '-3,000.00'],
    ['09ENE', 'PAGO TARJETA SCOTIA', '-1,250.40'],
    ['15ENE', 'CREDITO NOMINA', '18,000.00'],
  ];
  const filas = conBalance(movs, '-120.50');
  const conCola = (n: bigint) => `RD$ ${m(n < 0n ? -n : n)} ${n < 0n ? '-' : '+'}`;
  const t: Texto[] = [
    { x: 60, y: 60, t: 'Scotiabank', tam: 14 },
    { x: 330, y: 60, t: 'Periodo de Estado: 27DIC26 a 26ENE27' },
    { x: 330, y: 74, t: 'Número de cuenta: 000001357' },
    { x: 60, y: 96, t: '000001357 - CUENTA CORRIENTE - DOP' },
    { x: 60, y: 130, t: 'Fecha de la' },
    { x: 160, y: 130, t: 'Descripción' },
    { x: 380, y: 130, t: 'Cantidad' },
    { x: 490, y: 130, t: 'Balance' },
    { x: 60, y: 140, t: 'transacción' },
    { x: 368, y: 140, t: '(CRÉDITO / DÉBITO)' },
    { x: 160, y: 158, t: 'Balance Inicial' },
    { x: 545, y: 158, t: conCola(-12050n), derecha: true },
    { x: 24, y: 500, t: 'The Bank of Nova Scotia, entidad de prueba', vertical: true, tam: 6 },
  ];
  filas.forEach((f, i) => {
    const y = 172 + i * 24;
    t.push({ x: 60, y, t: f.dia }, { x: 160, y, t: f.texto });
    t.push({ x: 160, y: y + 10, t: `REF INVENTADA ${i + 1}` });
    t.push({ x: 440, y, t: conCola(f.monto), derecha: true });
    t.push({ x: 545, y, t: conCola(f.balance), derecha: true });
  });
  t.push({ x: 160, y: 172 + 5 * 24, t: 'Balance Final' });
  t.push({ x: 545, y: 172 + 5 * 24, t: conCola(filas.at(-1)!.balance), derecha: true });
  return {
    archivo: 'scotiabank-cuenta.pdf',
    banco: 'do-scotiabank',
    forma: 'conocida',
    bytes: pdfDePrueba([t]),
    espera: [
      {
        producto: 'cuenta',
        moneda: 'DOP',
        lineas: 5,
        suma: '16499.60',
        inicial: '-120.50',
        final: '16379.10',
        cuadra: true,
        desde: '2026-12-27',
        hasta: '2027-01-26',
        ultimos4: '1357',
        algunas: [
          [1, '2026-12-28', '3000.00', 'DEPOSITO EN CAJA REF INVENTADA 1'],
          [3, '2027-01-02', '-3000.00', 'TRANSFERENCIA'],
        ],
      },
    ],
  };
}

// ------------------------------------------------------------------ APAP

/** La tarjeta como la publica Scotiabank RD en su guía (do.scotiabank.com, 12061.pdf). */
function scotiaTarjeta(): Muestra {
  const t: Texto[] = [
    { x: 60, y: 50, t: 'Scotiabank', tam: 14 },
    { x: 60, y: 66, t: 'Estado de Cuenta Tarjeta de Crédito  www.scotiabank.com.do' },
    { x: 60, y: 90, t: 'Número de cuenta' },
    { x: 200, y: 90, t: 'Fecha de corte' },
    { x: 310, y: 90, t: 'Última fecha de pago' },
    { x: 440, y: 90, t: 'Total pago mínimo' },
    { x: 60, y: 104, t: '4000-xxxx-xxxx-2468' },
    { x: 200, y: 104, t: '15/11/2026' },
    { x: 310, y: 104, t: '08/12/2026' },
    { x: 440, y: 104, t: '980.00' },
    { x: 60, y: 130, t: 'Fecha de' },
    { x: 60, y: 142, t: 'transacción' },
    { x: 125, y: 130, t: 'Fecha de' },
    { x: 125, y: 142, t: 'proceso' },
    { x: 185, y: 142, t: 'Referencia' },
    { x: 290, y: 142, t: 'Detalle de transacciones' },
    { x: 510, y: 142, t: 'Monto' },
  ];
  const filas: [string, string, string, string, string][] = [
    ['', '', '', 'SALDO ANTERIOR', '16,904.00'],
    ['18/10/26', '19/10/26', '5554159AAAAAAAA01', 'SUPERMERCADO BRAVO', '4,310.75'],
    ['25/10/26', '26/10/26', '5554159AAAAAAAA02', 'FARMACIA CAROL', '912.40'],
    ['04/11/26', '04/11/26', '5554159AAAAAAAA03', 'PAGO RECIBIDO GRACIAS', '-16,904.00'],
    ['09/11/26', '10/11/26', '5554159AAAAAAAA04', 'CINE CARIBBEAN', '1,150.00'],
    ['15/11/26', '15/11/26', '', 'INTERES POR FINANCIAMIENTO', '.85'],
  ];
  filas.forEach(([a, b, r, d, x], i) => {
    const y = 160 + i * 13;
    if (a) t.push({ x: 60, y, t: a }, { x: 125, y, t: b });
    if (r) t.push({ x: 185, y, t: r });
    t.push({ x: 290, y, t: d }, { x: 540, y, t: x, derecha: true });
  });
  t.push(
    { x: 290, y: 260, t: 'Saldo actual' },
    { x: 540, y: 260, t: '6,374.00', derecha: true },
    { x: 290, y: 274, t: 'Pago total' },
    { x: 540, y: 274, t: '6,374.00', derecha: true },
    { x: 60, y: 300, t: 'Crédito disponible al corte' },
    { x: 250, y: 300, t: '43,626.00', derecha: true },
    { x: 60, y: 314, t: 'Tasa de interés anual' },
    { x: 250, y: 314, t: '60%', derecha: true },
  );
  return {
    archivo: 'scotiabank-tarjeta.pdf',
    banco: 'do-scotiabank',
    forma: 'conocida',
    bytes: pdfDePrueba([t]),
    espera: [
      {
        producto: 'tarjeta',
        moneda: null,
        lineas: 5,
        suma: '10530.00',
        inicial: '-16904.00',
        final: '-6374.00',
        cuadra: true,
        ultimos4: '2468',
        hasta: '2026-11-15',
        algunas: [
          [1, '2026-10-18', '-4310.75', 'SUPERMERCADO BRAVO'],
          [3, '2026-11-04', '16904.00', 'PAGO RECIBIDO'],
        ],
      },
    ],
  };
}

/** El histórico que APAP exporta a Excel, con las columnas de su guía de En Línea Empresas. */
function apapHistorico(): Muestra {
  const texto = [
    'Asociación Popular de Ahorros y Préstamos',
    'Fecha,Tipo,Descripción,Monto,Moneda,Registros,Ingresado por,Estatus,Acciones',
    '03/11/2026,Transferencia a terceros,Pago suplidor inventado,"4,500.00",DOP,1,USUARIO,Aplicado,',
    '05/11/2026,Pago de nómina,Nómina primera quincena,"60,000.00",DOP,8,USUARIO,Aplicado,',
    '06/11/2026,Transferencia a terceros,Pago con la cuenta mal escrita,900.00,DOP,1,USUARIO,Fallido,',
    '09/11/2026,Pago de servicio,Internet de la oficina,"3,200.00",DOP,1,USUARIO,En proceso,',
  ].join('\r\n');
  return {
    archivo: 'apap-historico.csv',
    banco: 'do-apap',
    forma: 'conocida',
    bytes: strToU8(texto),
    espera: [
      {
        producto: null,
        moneda: 'DOP',
        lineas: 2,
        suma: '-64500.00',
        cuadra: null,
        algunas: [[1, '2026-11-03', '-4500.00', 'Pago suplidor']],
      },
    ],
  };
}

function apapAhorro(): Muestra {
  const t: Texto[] = [
    { x: 60, y: 50, t: 'Asociación Popular de Ahorros y Préstamos', tam: 11 },
    { x: 60, y: 80, t: 'Número de Cuenta' },
    { x: 170, y: 80, t: 'Moneda' },
    { x: 230, y: 80, t: 'TAE' },
    { x: 300, y: 80, t: 'Balance Disponible' },
    { x: 420, y: 80, t: 'Fecha de Corte' },
    { x: 60, y: 93, t: '******9876' },
    { x: 170, y: 93, t: 'DOP' },
    { x: 230, y: 93, t: '1.00%' },
    { x: 300, y: 93, t: '19,117.59' },
    { x: 420, y: 93, t: '30/11/2026' },
    { x: 60, y: 130, t: 'Fecha de' },
    { x: 125, y: 130, t: 'Fecha de' },
    { x: 190, y: 130, t: 'Número de' },
    { x: 330, y: 135, t: 'Concepto' },
    { x: 445, y: 135, t: 'Débito' },
    { x: 515, y: 135, t: 'Crédito' },
    { x: 60, y: 140, t: 'transacción' },
    { x: 125, y: 140, t: 'entrada' },
    { x: 190, y: 140, t: 'referencia' },
  ];
  MOVS.forEach(([dia, texto, monto], i) => {
    const y = 160 + i * 13;
    t.push({ x: 60, y, t: `${dia}/11/2026` }, { x: 125, y, t: `${dia}/11/2026` });
    t.push({ x: 190, y, t: String(4400100 + i) }, { x: 255, y, t: texto });
    const x = c(monto);
    t.push(x < 0n ? { x: 475, y, t: m(-x), derecha: true } : { x: 548, y, t: m(x), derecha: true });
  });
  return {
    archivo: 'apap-ahorro.pdf',
    banco: 'do-apap',
    forma: 'conocida',
    clave: '00000000000',
    bytes: pdfDePrueba([t], '00000000000'),
    espera: [
      {
        producto: null,
        moneda: 'DOP',
        lineas: 12,
        suma: SUMA,
        inicial: null,
        cuadra: null,
        hasta: '2026-11-30',
        ultimos4: '9876',
        algunas: [[7, '2026-11-15', '28350.50', 'NOMINA']],
      },
    ],
  };
}

// ------------------------------------------------------------------ Qik

function qikTarjeta(): Muestra {
  const t: Texto[] = [
    { x: 60, y: 50, t: 'Qik Banco Digital Dominicano', tam: 11 },
    { x: 60, y: 70, t: 'Tarjeta de crédito **** 2468' },
    { x: 60, y: 90, t: 'Período: 16 oct - 15 nov 2026' },
    { x: 60, y: 110, t: 'Fecha de corte' },
    { x: 180, y: 110, t: 'Límite Aprobado' },
    { x: 300, y: 110, t: 'Balance al corte' },
    { x: 430, y: 110, t: 'Monto mínimo' },
    { x: 60, y: 123, t: '15 nov 2026' },
    { x: 180, y: 123, t: 'RD$ 30,000.00' },
    { x: 300, y: 123, t: 'RD$ 4,415.25' },
    { x: 430, y: 123, t: 'RD$ 500.00' },
    { x: 60, y: 143, t: 'Balance al corte anterior' },
    { x: 300, y: 143, t: 'Fecha Límite de Pago' },
    { x: 60, y: 156, t: 'RD$ 1,000.00' },
    { x: 300, y: 156, t: '10 dic 2026' },
    { x: 60, y: 190, t: 'Fecha' },
    { x: 130, y: 190, t: 'Entrada' },
    { x: 200, y: 190, t: 'Descripción' },
    { x: 480, y: 190, t: 'Monto' },
  ];
  const filas: [string, string, string[], string][] = [
    ['18 oct', '19 oct', ['PEDIDOSYA RESTAURANTES'], 'RD$ 845.25'],
    ['25 oct', '25 oct', ['Pago recibido desde cuenta Qik'], '- RD$ 1,000.00'],
    ['01 nov', '03 nov', ['SUPERMERCADOS BRAVO AVENIDA', 'NUÑEZ DE CACERES'], 'RD$ 2,570.00'],
    ['12 nov', '13 nov', ['CINE CARIBBEAN'], 'RD$ 1,000.00'],
  ];
  let y = 206;
  for (const [f, e, d, monto] of filas) {
    t.push({ x: 60, y, t: f }, { x: 130, y, t: e });
    d.forEach((x, i) => t.push({ x: 200, y: y + i * 10, t: x }));
    t.push({ x: 515, y, t: monto, derecha: true });
    y += 10 * d.length + 8;
  }
  return {
    archivo: 'qik-tarjeta.pdf',
    banco: 'do-qik',
    forma: 'conocida',
    bytes: pdfDePrueba([t]),
    espera: [
      {
        producto: 'tarjeta',
        moneda: 'DOP',
        lineas: 4,
        suma: '-3415.25',
        inicial: '-1000.00',
        final: '-4415.25',
        cuadra: true,
        desde: '2026-10-16',
        hasta: '2026-11-15',
        ultimos4: '2468',
        algunas: [
          [2, '2026-10-25', '1000.00', 'Pago recibido'],
          [3, '2026-11-01', '-2570.00', 'SUPERMERCADOS BRAVO AVENIDA NUÑEZ DE CACERES'],
        ],
      },
    ],
  };
}

function qikAhorro(): Muestra {
  const filas = conBalance(MOVS, '600.00').reverse();
  const t: Texto[] = [
    { x: 60, y: 50, t: 'Qik Banco Digital Dominicano', tam: 11 },
    { x: 60, y: 70, t: 'Cuenta de ahorro' },
    { x: 60, y: 84, t: 'Período: 1 nov - 30 nov 2026' },
    { x: 60, y: 98, t: 'Balance disponible' },
    { x: 200, y: 98, t: 'RD$ 77.00' },
    { x: 60, y: 130, t: 'Fecha' },
    { x: 130, y: 130, t: 'Descripción' },
    { x: 345, y: 130, t: 'Débitos / Créditos' },
    { x: 505, y: 130, t: 'Balance' },
  ];
  filas.forEach((f, i) => {
    const y = 146 + i * 13;
    t.push({ x: 60, y, t: `${f.dia} nov 2026` }, { x: 130, y, t: f.texto });
    t.push({ x: 420, y, t: `RD$ ${m(f.monto)}`, derecha: true });
    t.push({ x: 545, y, t: `RD$ ${m(f.balance)}`, derecha: true });
  });
  return {
    archivo: 'qik-ahorro.pdf',
    banco: 'do-qik',
    forma: 'conocida',
    bytes: pdfDePrueba([t]),
    espera: [
      {
        producto: 'cuenta',
        moneda: 'DOP',
        lineas: 12,
        suma: SUMA,
        inicial: '600.00',
        final: '19717.59',
        cuadra: true,
        algunas: [[1, '2026-11-02', '-1500.00', 'Debito por Transferencia']],
      },
    ],
  };
}

// ------------------------------------------------------------------ Lafise

function lafiseTarjeta(): Muestra {
  const t: Texto[] = [
    { x: 60, y: 50, t: 'Banco Múltiple Lafise, S.A.', tam: 11 },
    { x: 60, y: 66, t: 'Estado de cuenta de tarjeta de crédito 5100-****-****-1122' },
    { x: 60, y: 80, t: 'Fecha de corte: 17/11/26' },
    { x: 60, y: 104, t: 'Moneda' },
    { x: 115, y: 104, t: 'Crédito disponible' },
    { x: 215, y: 104, t: 'Balance anterior' },
    { x: 310, y: 104, t: 'Pagos/créditos' },
    { x: 400, y: 104, t: 'Compras/Débito' },
    { x: 490, y: 104, t: 'Balance al corte' },
    { x: 60, y: 117, t: 'RD$' },
    { x: 180, y: 117, t: '40,000.00', derecha: true },
    { x: 270, y: 117, t: '5,000.00', derecha: true },
    { x: 360, y: 117, t: '5,000.00', derecha: true },
    { x: 455, y: 117, t: '3,150.00', derecha: true },
    { x: 545, y: 117, t: '3,150.00', derecha: true },
    { x: 60, y: 130, t: 'US$' },
    { x: 180, y: 130, t: '900.00', derecha: true },
    { x: 270, y: 130, t: '0.00', derecha: true },
    { x: 360, y: 130, t: '0.00', derecha: true },
    { x: 455, y: 130, t: '30.50', derecha: true },
    { x: 545, y: 130, t: '30.50', derecha: true },
    { x: 60, y: 150, t: 'Pague antes del' },
    { x: 160, y: 150, t: '7/12/26' },
  ];
  const tabla = (y0: number, titulo: string, filas: [string, string, string, string, string][]) => {
    t.push({ x: 60, y: y0, t: titulo });
    t.push({ x: 60, y: y0 + 16, t: 'Fecha Trans.' }, { x: 125, y: y0 + 16, t: 'Fecha Posteo' });
    t.push({ x: 195, y: y0 + 16, t: 'Concepto' }, { x: 430, y: y0 + 16, t: 'Débito' });
    t.push({ x: 515, y: y0 + 16, t: 'Crédito' });
    filas.forEach(([a, b, d, deb, cre], i) => {
      const y = y0 + 30 + i * 12;
      t.push({ x: 60, y, t: a }, { x: 125, y, t: b }, { x: 195, y, t: d });
      t.push({ x: 455, y, t: deb, derecha: true }, { x: 545, y, t: cre, derecha: true });
    });
    const y = y0 + 32 + filas.length * 12;
    const total = (k: 3 | 4) => m(filas.reduce((s, f) => s + c(f[k]), 0n));
    t.push({ x: 195, y, t: '** Total de transacciones' });
    t.push({ x: 455, y, t: total(3), derecha: true }, { x: 545, y, t: total(4), derecha: true });
  };
  tabla(185, 'Transacciones de Dólares US$', [
    ['20/10/26', '21/10/26', 'AMAZON PRIME', '14.99', '0.00'],
    ['01/11/26', '02/11/26', 'APPLE.COM/BILL', '15.51', '0.00'],
  ]);
  tabla(260, 'Transacciones en Pesos RD$', [
    ['22/10/26', '23/10/26', 'LA SIRENA', '1,900.00', '0.00'],
    ['05/11/26', '05/11/26', 'SU PAGO GRACIAS', '0.00', '5,000.00'],
    ['11/11/26', '12/11/26', 'FARMACIA LOS HIDALGOS', '1,250.00', '0.00'],
  ]);
  return {
    archivo: 'lafise-tarjeta.pdf',
    banco: 'do-lafise',
    forma: 'conocida',
    bytes: pdfDePrueba([t]),
    espera: [
      {
        producto: 'tarjeta',
        moneda: 'USD',
        lineas: 2,
        suma: '-30.50',
        inicial: '0.00',
        final: '-30.50',
        cuadra: true,
        ultimos4: '1122',
      },
      {
        producto: 'tarjeta',
        moneda: 'DOP',
        lineas: 3,
        suma: '1850.00',
        inicial: '-5000.00',
        final: '-3150.00',
        cuadra: true,
        algunas: [[2, '2026-11-05', '5000.00', 'SU PAGO']],
      },
    ],
  };
}

// ------------------------------------------------------------------ disposiciones comunes

type Disposicion = 'separadas' | 'una' | 'nueva-arriba' | 'mes-en-letras';

/** Cuatro maneras comunes de imprimir una cuenta, para los bancos sin un ejemplo conocido. */
export function cuentaComun(nombre: string, d: Disposicion): Uint8Array {
  const base = conBalance(MOVS, '3,333.33');
  const filas = d === 'nueva-arriba' ? [...base].reverse() : base;
  const t: Texto[] = [
    { x: 60, y: 50, t: nombre, tam: 12 },
    { x: 60, y: 70, t: 'Estado de cuenta de ahorros' },
    { x: 60, y: 84, t: 'Cuenta No. XXXXXX7744' },
    { x: 60, y: 98, t: 'Del 01/11/2026 al 30/11/2026' },
    { x: 330, y: 84, t: 'Balance anterior:' },
    { x: 520, y: 84, t: 'RD$3,333.33', derecha: true },
    { x: 330, y: 98, t: 'Balance final:' },
    { x: 520, y: 98, t: 'RD$22,450.92', derecha: true },
  ];
  const y0 = 130;
  const una = d === 'una' || d === 'mes-en-letras';
  t.push({ x: 60, y: y0, t: 'FECHA' });
  if (d === 'separadas') t.push({ x: 115, y: y0, t: 'DOCUMENTO' });
  t.push({ x: 190, y: y0, t: 'DESCRIPCION' });
  if (una) t.push({ x: 430, y: y0, t: 'MONTO' });
  else t.push({ x: 385, y: y0, t: 'RETIROS' }, { x: 440, y: y0, t: 'DEPOSITOS' });
  t.push({ x: 510, y: y0, t: d === 'mes-en-letras' ? 'SALDO' : 'BALANCE' });
  filas.forEach((f, i) => {
    const y = y0 + 16 + i * 13;
    t.push({ x: 60, y, t: d === 'mes-en-letras' ? `NOV ${f.dia}` : `${f.dia}/11/2026` });
    if (d === 'separadas') t.push({ x: 115, y, t: `A${9000 + i}` });
    t.push({ x: 190, y, t: f.texto });
    const x = m(f.monto < 0n ? -f.monto : f.monto);
    if (una) {
      // "mes-en-letras" imprime el monto sin signo: solo el balance dice si entró o salió.
      t.push({ x: 465, y, t: d === 'una' ? m(f.monto) : x, derecha: true });
    } else t.push({ x: f.monto < 0n ? 420 : 485, y, t: x, derecha: true });
    t.push({ x: 550, y, t: m(f.balance), derecha: true });
  });
  return pdfDePrueba([t]);
}

const SUPUESTOS: [IdBanco, string, Disposicion][] = [
  ['do-banreservas', 'Banco de Reservas de la República Dominicana', 'separadas'],
  ['do-santacruz', 'Banco Múltiple Santa Cruz, S.A.', 'separadas'],
  ['do-promerica', 'Banco Múltiple Promerica de la República Dominicana', 'una'],
  ['do-caribe', 'Banco Múltiple Caribe Internacional', 'mes-en-letras'],
  ['do-banesco', 'Banesco Banco Múltiple', 'nueva-arriba'],
  ['do-bdi', 'Banco Múltiple BDI', 'separadas'],
  ['do-lopezdeharo', 'Banco Múltiple López de Haro', 'una'],
  ['do-vimenca', 'Banco Múltiple Vimenca', 'mes-en-letras'],
  ['do-ademi', 'Banco Múltiple Ademi', 'nueva-arriba'],
  ['do-cibao', 'Asociación Cibao de Ahorros y Préstamos', 'separadas'],
  ['do-lanacional', 'Asociación La Nacional de Ahorros y Préstamos', 'una'],
  ['do-alaver', 'Asociación La Vega Real de Ahorros y Préstamos', 'mes-en-letras'],
  ['do-adopem', 'Banco de Ahorro y Crédito Adopem', 'nueva-arriba'],
];

const ESPERA_COMUN: Esperado = {
  producto: 'cuenta',
  moneda: 'DOP',
  lineas: 12,
  suma: SUMA,
  inicial: '3333.33',
  final: '22450.92',
  cuadra: true,
  desde: '2026-11-01',
  hasta: '2026-11-30',
  ultimos4: '7744',
  algunas: [
    [1, '2026-11-02', '-1500.00', 'Debito por Transferencia'],
    [7, '2026-11-15', '28350.50', 'PAGO NOMINA'],
  ],
};

// ------------------------------------------------------------------ otros formatos

export function excelDePrueba(): Uint8Array {
  const base = 46327; // 1 de noviembre de 2026
  const filas = conBalance(MOVS, '100.00');
  const textos = ['Fecha', 'Descripción', 'Débito', 'Crédito', 'Balance', ...MOVS.map((x) => x[1])];
  const numero = (n: bigint) => m(n).replace(/,/g, '');
  const celda = (ref: string, v: string, extra = '') => `<c r="${ref}"${extra}><v>${v}</v></c>`;
  const hoja = `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="3">${['A', 'B', 'C', 'D', 'E'].map((l, i) => celda(`${l}3`, String(i), ' t="s"')).join('')}</row>${filas
    .map((f, i) => {
      const r = i + 4;
      const monto =
        f.monto < 0n
          ? celda(`C${r}`, `${numero(-f.monto)}000000001`)
          : celda(`D${r}`, numero(f.monto));
      return `<row r="${r}">${celda(`A${r}`, String(base + Number(f.dia) - 1), ' s="1"')}${celda(`B${r}`, String(5 + i), ' t="s"')}${monto}${celda(`E${r}`, numero(f.balance))}</row>`;
    })
    .join('')}</sheetData></worksheet>`;
  return zipSync({
    'xl/workbook.xml': strToU8('<workbook><sheets><sheet name="Movimientos"/></sheets></workbook>'),
    'xl/styles.xml': strToU8(
      '<styleSheet><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="164"/></cellXfs></styleSheet>',
    ),
    'xl/sharedStrings.xml': strToU8(
      `<sst>${textos.map((t) => `<si><t>${t}</t></si>`).join('')}</sst>`,
    ),
    'xl/worksheets/sheet1.xml': strToU8(hoja),
  });
}

/** Los mismos movimientos en un .xls de 97 hecho por una hoja de cálculo de verdad (comprimido). */
export function excelViejoDePrueba(): Uint8Array {
  const datos = [
    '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',
    'Bu/P4m7/7P9fKn8CiL+89gAcAAA=',
  ].join('');
  return gunzipSync(Uint8Array.from(atob(datos), (x) => x.charCodeAt(0)));
}

export function htmlDePrueba(): Uint8Array {
  const filas = conBalance(MOVS, '100.00');
  return strToU8(
    `<html><head><meta charset="utf-8"><style>td{color:red}</style></head><body><table><tr><td colspan="5">Banco de Reservas de la Rep&uacute;blica Dominicana</td></tr><tr><th>Fecha</th><th>Descripci&oacute;n</th><th>D&eacute;bito</th><th>Cr&eacute;dito</th><th>Balance</th></tr>${filas
      .map(
        (f) =>
          `<tr><td>${f.dia}/11/2026</td><td>${f.texto}</td><td>${f.monto < 0n ? m(-f.monto) : '&nbsp;'}</td><td>${f.monto > 0n ? m(f.monto) : '&nbsp;'}</td><td>${m(f.balance)}</td></tr>`,
      )
      .join('')}</table></body></html>`,
  );
}

export function ofxDePrueba(): Uint8Array {
  return strToU8(
    `OFXHEADER:100\r\nDATA:OFXSGML\r\n\r\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>DOP<BANKACCTFROM><BANKID>1<ACCTID>000004455<ACCTTYPE>SAVINGS</BANKACCTFROM><BANKTRANLIST><DTSTART>20261101<DTEND>20261130${MOVS.map(
      ([dia, t, x], i) =>
        `<STMTTRN><TRNTYPE>${x.startsWith('-') ? 'DEBIT' : 'CREDIT'}<DTPOSTED>202611${dia}120000<TRNAMT>${x.replace(/,/g, '')}<FITID>F${i}<NAME>${t}</STMTTRN>`,
    ).join(
      '',
    )}</BANKTRANLIST><LEDGERBAL><BALAMT>19217.59<DTASOF>20261130</LEDGERBAL></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`,
  );
}

export function textoAlineadoDePrueba(): Uint8Array {
  const filas = conBalance(MOVS, '100.00');
  const linea = (a: string, b: string, d: string, e: string, f: string) =>
    `${a.padEnd(12)}${b.padEnd(40)}${d.padStart(14)}${e.padStart(14)}${f.padStart(14)}`;
  return strToU8(
    [
      'ESTADO DE CUENTA DE AHORROS     MONEDA: RD$',
      '',
      linea('FECHA', 'DESCRIPCION', 'DEBITO', 'CREDITO', 'BALANCE'),
      ...filas.map((f) =>
        linea(
          `${f.dia}/11/2026`,
          f.texto,
          f.monto < 0n ? m(-f.monto) : '',
          f.monto > 0n ? m(f.monto) : '',
          m(f.balance),
        ),
      ),
      '',
      'TOTAL                      13,232.91   32,350.50',
    ].join('\r\n'),
  );
}

const comun = (archivo: string, bytes: Uint8Array, extra: Partial<Esperado>): Muestra => ({
  archivo,
  banco: archivo.startsWith('banreservas') ? 'do-banreservas' : null,
  forma: 'supuesta',
  bytes,
  espera: [{ producto: 'cuenta', moneda: null, lineas: 12, suma: SUMA, cuadra: true, ...extra }],
});

export function muestras(): Muestra[] {
  return [
    bhdCuenta(),
    bhdTarjeta(),
    bhdTarjetaConCuotas(),
    bhdCsv(),
    popularCuenta(),
    popularCsv(),
    banreservasCsv(),
    santaCruzCsv(),
    scotiaCuenta(),
    scotiaTarjeta(),
    apapAhorro(),
    apapHistorico(),
    qikTarjeta(),
    qikAhorro(),
    lafiseTarjeta(),
    ...SUPUESTOS.map(([banco, nombre, d]): Muestra => ({
      archivo: `${banco.slice(3)}-supuesto.pdf`,
      banco,
      forma: 'supuesta',
      bytes: cuentaComun(nombre, d),
      espera: [ESPERA_COMUN],
    })),
    comun('cualquiera.xlsx', excelDePrueba(), { inicial: '100.00' }),
    comun('cualquiera.xls', excelViejoDePrueba(), { inicial: '100.00' }),
    comun('banreservas-pagina.xls', htmlDePrueba(), { inicial: '100.00' }),
    comun('cualquiera.ofx', ofxDePrueba(), { moneda: 'DOP', cuadra: null, ultimos4: '4455' }),
    comun('cualquiera.txt', textoAlineadoDePrueba(), { moneda: 'DOP', inicial: '100.00' }),
  ];
}
