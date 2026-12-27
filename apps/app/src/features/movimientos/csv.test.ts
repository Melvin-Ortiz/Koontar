import { describe, expect, it } from 'vitest';

import {
  columnasPorNombre,
  detectarFormatoFecha,
  detectarSeparador,
  leerCsv,
  leerFecha,
  leerMonto,
  marcarDuplicados,
  partirCsv,
} from './csv';

describe('fechas del banco', () => {
  it('lee dd/mm/aaaa y aaaa-mm-dd', () => {
    expect(leerFecha('05/01/2027')).toBe('2027-01-05');
    expect(leerFecha('5/1/2027')).toBe('2027-01-05');
    expect(leerFecha('31-12-2026')).toBe('2026-12-31');
    expect(leerFecha('2027-01-15')).toBe('2027-01-15');
    expect(leerFecha('2027/01/15')).toBe('2027-01-15');
    expect(leerFecha('15/01/27')).toBe('2027-01-15');
  });
  it('ignora la hora y rechaza fechas imposibles', () => {
    expect(leerFecha('05/01/2027 10:32')).toBe('2027-01-05');
    expect(leerFecha('2027-01-05T10:32:00')).toBe('2027-01-05');
    expect(leerFecha('31/02/2027')).toBeNull();
    expect(leerFecha('13/13/2027')).toBeNull();
    expect(leerFecha('ayer')).toBeNull();
  });
  it('detecta mes/día solo cuando las fechas lo prueban', () => {
    expect(detectarFormatoFecha(['01/02/2027', '25/02/2027'])).toBe('dma');
    expect(detectarFormatoFecha(['01/02/2027', '02/25/2027'])).toBe('mda');
    expect(detectarFormatoFecha(['01/02/2027', '03/04/2027'])).toBe('dma');
    expect(detectarFormatoFecha(['2027-01-02'])).toBe('amd');
    expect(leerFecha('02/25/2027', 'mda')).toBe('2027-02-25');
  });
});

describe('montos del banco', () => {
  it('lee coma de miles y punto decimal', () => {
    expect(leerMonto('1,250.50')).toBe('1250.50');
    expect(leerMonto('1,234,567.89')).toBe('1234567.89');
    expect(leerMonto('-1,250.50')).toBe('-1250.50');
    expect(leerMonto('RD$ 300')).toBe('300.00');
    expect(leerMonto('1,250')).toBe('1250.00');
  });
  it('entiende paréntesis y menos al final como negativo', () => {
    expect(leerMonto('(1,250.50)')).toBe('-1250.50');
    expect(leerMonto('1,250.50-')).toBe('-1250.50');
  });
  it('devuelve null en celdas vacías o sin número', () => {
    expect(leerMonto('')).toBeNull();
    expect(leerMonto('-')).toBeNull();
    expect(leerMonto('N/A')).toBeNull();
  });
});

describe('separar el CSV', () => {
  it('detecta coma, punto y coma y tabulador', () => {
    expect(detectarSeparador('a,b,c\n1,2,3')).toBe(',');
    expect(detectarSeparador('a;b;c\n1;"2,5";3')).toBe(';');
    expect(detectarSeparador('a\tb\tc\n1\t2\t3')).toBe('\t');
  });
  it('respeta comillas, comillas escapadas y saltos de línea Windows', () => {
    expect(
      partirCsv(
        'fecha,desc,monto\r\n01/01/2027,"Colmado ""El Primo"", Santo Domingo","1,250.50"\r\n',
        ',',
      ),
    ).toEqual([
      ['fecha', 'desc', 'monto'],
      ['01/01/2027', 'Colmado "El Primo", Santo Domingo', '1,250.50'],
    ]);
  });
});

describe('columnas', () => {
  it('encuentra fecha, descripción y monto por nombre', () => {
    expect(columnasPorNombre(['Fecha', 'Descripción', 'Monto'])).toEqual({
      fecha: 0,
      descripcion: 1,
      monto: 2,
      debito: null,
      credito: null,
      naturaleza: null,
    });
    expect(
      columnasPorNombre([
        'Fecha Transacción',
        'Referencia',
        'Concepto',
        'Débito',
        'Crédito',
        'Balance',
      ]),
    ).toMatchObject({ fecha: 0, debito: 3, credito: 4, monto: null });
    expect(columnasPorNombre(['Nombre', 'Correo'])).toBeNull();
  });
});

describe('leer un estado de cuenta', () => {
  it('con una columna de monto con signo', () => {
    const r = leerCsv(
      'Fecha,Descripción,Monto\n05/01/2027,Supermercado Nacional,"-2,350.75"\n15/01/2027,Quincena,"25,000.00"\n',
    );
    expect(r.columnas).toMatchObject({ fecha: 0, descripcion: 1, monto: 2 });
    expect(r.filas).toEqual([
      { linea: 2, fecha: '2027-01-05', descripcion: 'Supermercado Nacional', monto: '-2350.75' },
      { linea: 3, fecha: '2027-01-15', descripcion: 'Quincena', monto: '25000.00' },
    ]);
    expect(r.omitidas).toEqual([]);
  });

  it('con columnas separadas de débito y crédito, encabezado tras datos de la cuenta y fila de totales', () => {
    const texto = [
      'Banco Ejemplo;Estado de cuenta',
      'Cuenta;****1234',
      '',
      'Fecha;Concepto;Débito;Crédito;Balance',
      '2027-01-03;Pago Edesur;1,800.00;;10,200.00',
      '2027-01-04;Transferencia recibida;;5,000.50;15,200.50',
      'Totales;;1,800.00;5,000.50;',
    ].join('\n');
    const r = leerCsv(texto);
    expect(r.separador).toBe(';');
    expect(r.filaEncabezado).toBe(3);
    expect(r.filas.map((f) => [f.fecha, f.descripcion, f.monto])).toEqual([
      ['2027-01-03', 'Pago Edesur', '-1800.00'],
      ['2027-01-04', 'Transferencia recibida', '5000.50'],
    ]);
    expect(r.omitidas).toEqual([{ linea: 7, motivo: 'No tiene una fecha que se pueda leer.' }]);
  });

  it('con débito que ya viene negativo', () => {
    const r = leerCsv('Fecha,Detalle,Retiro,Depósito\n01/02/2027,Cajero,-500.00,\n');
    expect(r.filas[0]?.monto).toBe('-500.00');
  });

  it('con columna de tipo DB/CR y monto sin signo', () => {
    const r = leerCsv(
      'Fecha,Descripcion,Tipo,Monto\n01/02/2027,Claro,DB,1,500.00\n02/02/2027,Depósito,CR,"2,000.00"\n'.replace(
        'DB,1,500.00',
        'DB,"1,500.00"',
      ),
    );
    expect(r.filas.map((f) => f.monto)).toEqual(['-1500.00', '2000.00']);
  });

  it('sin encabezados, por el contenido', () => {
    const r = leerCsv('05/01/2027,Farmacia Carol,-450.00\n06/01/2027,Gasolina Shell,-1200.00\n');
    expect(r.filaEncabezado).toBe(-1);
    expect(r.filas).toHaveLength(2);
    expect(r.filas[1]).toMatchObject({
      fecha: '2027-01-06',
      descripcion: 'Gasolina Shell',
      monto: '-1200.00',
    });
  });

  it('respeta las columnas que la persona eligió', () => {
    const r = leerCsv('A,B,C\n05/01/2027,x,100\n', {
      columnas: {
        fecha: 0,
        descripcion: 1,
        monto: 2,
        debito: null,
        credito: null,
        naturaleza: null,
      },
    });
    expect(r.filas[0]).toMatchObject({ fecha: '2027-01-05', monto: '100.00' });
  });
});

describe('duplicados probables', () => {
  it('marca mismo monto y signo a dos días o menos, cada existente una vez', () => {
    const filas = [
      { fecha: '2027-01-05', monto: '-150.00' },
      { fecha: '2027-01-05', monto: '-150.00' },
      { fecha: '2027-01-10', monto: '-150.00' },
      { fecha: '2027-01-05', monto: '150.00' },
    ];
    const existentes = [{ fecha: '2027-01-04', monto: '-150.00', descripcion: 'Café' }];
    expect([...marcarDuplicados(filas, existentes)]).toEqual([0]);
  });
});
