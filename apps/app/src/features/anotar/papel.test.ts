import { describe, expect, it } from 'vitest';

import type { Trozo } from '../importar/lectura/tipos';
import { entenderPapel } from './entender';
import { conDgii, leerTextoFactura, type Factura, type Timbre } from './factura';
import { leerLista, leerPapel, ncfDe, renglonesDeTexto, rncValido } from './papel';

const HOY = '2027-01-01' as never;
const papel = (...t: string[]) => leerPapel(renglonesDeTexto(t), HOY);
const lista = (...t: string[]) => leerLista(renglonesDeTexto(t), HOY);

describe('qué papel es', () => {
  it('un colmado sin comprobante, con precios sin centavos', () => {
    expect(
      papel(
        'COLMADO LA ESQUINA',
        '809-555-0177',
        '30/12/2026',
        'Arroz 5 lb 200',
        'Huevos 15 120',
        'Salami 175',
        'TOTAL 495',
      ),
    ).toMatchObject({
      clase: 'factura',
      comercio: 'COLMADO LA ESQUINA',
      fecha: '2026-12-30',
      total: '495.00',
      seguro: true,
      articulos: [
        { nombre: 'Arroz 5 lb', monto: '200.00' },
        { nombre: 'Huevos 15', monto: '120.00' },
        { nombre: 'Salami', monto: '175.00' },
      ],
    });
  });
  it('dos tasas de ITBIS se suman, y la tarjeta queda con sus cuatro números', () => {
    expect(
      papel(
        'SUPERMERCADO DEMO',
        'RNC 101000001',
        'NCF: B0200000456',
        'LECHE 89.00 E',
        '2 x 145.00 VINO 290.00 T',
        'CAFE 425.00 R',
        'SUBTOTAL 804.00',
        'ITBIS 18% 52.20',
        'ITBIS 16% 68.00',
        'TOTAL A PAGAR 924.20',
        'VISA ************4421 924.20',
        'CAMBIO 0.00',
        'TOTAL ARTICULOS 4',
      ),
    ).toMatchObject({
      total: '924.20',
      itbis: '120.20',
      pago: { forma: 'tarjeta', ultimos4: '4421' },
      articulos: [{ nombre: 'LECHE' }, { nombre: 'VINO' }, { nombre: 'CAFE' }],
    });
  });
  it('un recibo: cuánto y de qué, sin tomar su número por dinero', () => {
    expect(
      papel(
        'RECIBO DE PAGO No. 0087',
        'Fecha: 2 de diciembre de 2026',
        'Recibí de: Persona Demo',
        'La suma de Dieciocho mil pesos con 00/100',
        'RD$ 18,000.00',
        'Por concepto de: Alquiler de diciembre',
      ),
    ).toMatchObject({
      clase: 'recibo',
      total: '18000.00',
      fecha: '2026-12-02',
      comercio: null,
      concepto: 'Alquiler de diciembre',
      articulos: [],
    });
  });
  it('una cotización, una luz por pagar y una nota de crédito', () => {
    expect(
      papel('ALUMINIOS DEMO', 'COTIZACIÓN #0231', 'Ventana 13,000.00', 'Total RD$ 13,000.00')
        ?.clase,
    ).toBe('cotizacion');
    expect(
      papel(
        'ENERGIA DEMO',
        'FACTURA DE ELECTRICIDAD',
        'Cargo fijo 137.25',
        'TOTAL A PAGAR RD$ 2,447.70',
        'Fecha límite de pago 17/01/2027',
      ),
    ).toMatchObject({ clase: 'por_pagar', vence: '2027-01-17', giro: 'luz', total: '2447.70' });
    expect(papel('CASA DEMO', 'NOTA DE CREDITO', 'NCF: B0400000321', 'Total 2,800.00')?.clase).toBe(
      'devolucion',
    );
  });
  it('una factura de contado no está por pagar: lo que vence es su comprobante', () => {
    expect(
      papel('GRAFICA DEMO', 'NCF: B0100004512', 'Válido hasta: 31/12/2027', 'Total 6,531.30'),
    ).toMatchObject({ clase: 'factura', vence: null });
    expect(
      papel('CARIBE DEMO', 'e-NCF: E310000000918', 'Fecha Vencimiento: 31-12-2027', 'Total 500.00')
        ?.clase,
    ).toBe('factura');
  });
  it('un volante de nómina: lo que se recibe, al final del período', () => {
    expect(
      papel(
        'EMPRESA DEMO SRL',
        'VOLANTE DE PAGO',
        'Periodo: 16/12/2026 al 31/12/2026',
        'Salario 42,500.00 AFP 1,219.75',
        'Total ingresos 45,500.00 Total deducciones 2,511.75',
        'Neto a recibir RD$ 42,988.25',
      ),
    ).toMatchObject({ clase: 'nomina', total: '42988.25', fecha: '2026-12-31', articulos: [] });
  });
  it('en dólares, con propina y descuento', () => {
    expect(
      papel(
        'Gadget Demo Inc.',
        'Subtotal $53.49',
        'Shipping $6.00',
        'Tax $3.74',
        'Order Total US$63.23',
      ),
    ).toMatchObject({ moneda: 'USD', total: '63.23' });
    expect(
      papel(
        'Patio Demo',
        'Combo RD$ 545.00',
        'Papas RD$ 290.00',
        'Subtotal RD$ 835.00',
        'Envío RD$ 75.00',
        'Propina RD$ 50.00',
        'Descuento -RD$ 100.00',
        'Total RD$ 860.00',
      ),
    ).toMatchObject({ total: '860.00', propina: '50.00', seguro: true });
  });
  it('con el total borroso, lo entregado menos lo devuelto', () => {
    expect(
      papel(
        'FARMACIA DEMO',
        'RNC 101000001',
        'Alcohol 142.00',
        'Vitamina 790.00',
        'Efectivo 1,000.00',
        'Devuelta 68.00',
      ),
    ).toMatchObject({ total: '932.00', seguro: true, pago: { forma: 'efectivo' } });
  });
  it('un cambio de aceite no es la devuelta', () => {
    expect(
      papel(
        'TALLER DEMO',
        'FACTURA No 0234',
        'Cambio de aceite 1,800',
        'Filtro 650',
        'TOTAL RD$ 2,450',
      ),
    ).toMatchObject({
      total: '2450.00',
      seguro: true,
      articulos: [{ nombre: 'Cambio de aceite' }, { nombre: 'Filtro' }],
    });
  });
  it('se compran tarjetas de presentación, no se paga con ellas', () => {
    expect(
      papel(
        'GRAFICA DEMO',
        'NCF: B0100004512',
        'Tarjetas de presentación 2,250.00',
        'Volantes 1,200.00',
        'Efectivo 4,000.00',
        'Cambio 550.00',
        'Total 3,450.00',
      )?.articulos.map((a) => a.nombre),
    ).toEqual(['Tarjetas de presentación', 'Volantes']);
  });
  it('una carta no es un papel de dinero', () => {
    expect(papel('Aviso a los residentes', 'El sábado no habrá agua de 8:00 a 5:00')).toBeNull();
  });
});

describe('números que se comprueban', () => {
  it('RNC y cédula por su último dígito', () => {
    expect(rncValido('101555556')).toBe(true);
    expect(rncValido('101555557')).toBe(false);
    expect(rncValido('00100000009')).toBe(true);
    expect(rncValido('00100000008')).toBe(false);
  });
  it('NCF con letras confundidas, solo si lleva su nombre', () => {
    expect(ncfDe(['NCF: 8O200O98I23'])).toBe('B0200098123');
    expect(ncfDe(['e-NCF: E320000004871'])).toBe('E320000004871');
    expect(ncfDe(['REF 8020009812'])).toBeNull();
    expect(ncfDe(['B9900098123'])).toBeNull();
  });
});

describe('listas escritas', () => {
  const resumen = (l: ReturnType<typeof lista>) =>
    l?.apuntes.map((a) => `${a.tipo} ${a.texto} ${a.monto}`);
  it('gastos con su total', () => {
    const l = lista(
      'Gastos de diciembre',
      'Luz 2,450',
      'Agua ..... 600',
      '- Pan 75',
      'Total 3,125',
    );
    expect(resumen(l)).toEqual(['gasto Luz 2450.00', 'gasto Agua 600.00', 'gasto Pan 75.00']);
    expect(l?.cuadra).toBe(true);
  });
  it('ingresos y gastos, cada uno bajo su título', () => {
    expect(
      resumen(lista('Ingresos', 'Sueldo 45,000', 'Juan 6,500', 'Gastos', 'Alquiler 15,000')),
    ).toEqual(['ingreso Sueldo 45000.00', 'ingreso Juan 6500.00', 'gasto Alquiler 15000.00']);
  });
  it('un 1 leído como 7 se corrige cuando la suma dice cuál es', () => {
    const l = lista('Internet 7,850', 'Agua 600', 'Gasolina 3,000', 'Total 5,450');
    expect(l).toMatchObject({ cuadra: true, apuntes: [{ monto: '1850.00' }, {}, {}] });
  });
  it('si no cuadra, lo dice', () => {
    expect(lista('Luz 2,450', 'Agua 600', 'Total 9,999')?.cuadra).toBe(false);
  });
  it('quién debe, y lo que falta por pagar', () => {
    expect(resumen(lista('Me deben', 'Rosa 1,500', 'Pedro 800'))).toEqual([
      'me_deben Rosa 1500.00',
      'me_deben Pedro 800.00',
    ]);
    expect(lista('Deudas por pagar', 'Tarjeta 12,300', 'San 5,000')?.porPagar).toBe(true);
  });
  it('lo comprado en un negocio no es una lista', () => {
    expect(lista('COLMADO DEMO', 'Arroz 200', 'Salami 175', 'Total 375')).toBeNull();
  });
});

describe('de las palabras de una foto', () => {
  /** Cada renglón, sus pedazos en columnas. */
  const trozos = (filas: string[][], confianza = 99): Trozo[] =>
    filas.flatMap((f, i) =>
      f.map((texto, j) => ({
        pagina: 1,
        x: j * 300,
        y: i * 20,
        ancho: texto.length * 5,
        alto: 9,
        texto,
        confianza,
      })),
    );
  it('la captura de una transferencia es un aviso, del banco de donde sale', () => {
    const r = entenderPapel(
      trozos([
        ['Transferencia realizada'],
        ['Banreservas'],
        ['Monto', 'RD$ 3,500.00'],
        ['Fecha', '29/12/2026'],
        ['Cuenta origen', '**** 4455'],
        ['Beneficiario', 'Rosa Demo'],
        ['Cuenta destino', '**** 7788'],
        ['Banco destino', 'Banco Popular'],
      ]),
      HOY,
    );
    expect(r).toMatchObject({
      tipo: 'avisos',
      avisos: [{ banco: 'do-banreservas', monto: '3500.00', quien: 'Rosa Demo', origen4: '4455' }],
    });
  });
  it('un estado de cuenta se manda a importar', () => {
    expect(
      entenderPapel(
        trozos([
          ['ESTADO DE CUENTA'],
          ['Balance anterior', '100.00'],
          ['01/12/2026 Compra', '50.00'],
        ]),
        HOY,
      ).tipo,
    ).toBe('otro');
  });
  it('en una tabla cada monto es de su columna', () => {
    const r = entenderPapel(
      [
        ...trozos([['Detalle', 'Ingresos', 'Gastos']]),
        { pagina: 1, x: 0, y: 20, ancho: 30, alto: 9, texto: 'Juan', confianza: 99 },
        { pagina: 1, x: 300, y: 20, ancho: 30, alto: 9, texto: '500', confianza: 99 },
        { pagina: 1, x: 0, y: 40, ancho: 30, alto: 9, texto: 'Hielo', confianza: 99 },
        { pagina: 1, x: 600, y: 40, ancho: 30, alto: 9, texto: '90', confianza: 60 },
      ],
      HOY,
    );
    expect(r).toMatchObject({
      tipo: 'apuntes',
      lista: {
        apuntes: [
          { tipo: 'ingreso', dudoso: false },
          { tipo: 'gasto', dudoso: true },
        ],
      },
    });
  });
  it('un total borroso pide compararse, aunque cuadre', () => {
    const filas = [
      ['FARMACIA DEMO'],
      ['Subtotal', '100.00'],
      ['ITBIS', '18.00'],
      ['Total', '118.00'],
    ];
    const seguro = (c: number) => {
      const r = entenderPapel(trozos(filas, c), HOY);
      return r.tipo === 'factura' && r.factura.seguro;
    };
    expect(seguro(99)).toBe(true);
    expect(seguro(60)).toBe(false);
  });
});

describe('lo que dice la DGII', () => {
  const f: Factura = {
    ...leerTextoFactura(
      ['FARMACIA SANTAEMLIA', 'NCF: E320000004871', 'ITBIS 18.00', 'Total 118.00'],
      HOY,
    )!,
    deQr: true,
  };
  const timbre: Timbre = {
    estado: 'Aceptado',
    aceptada: true,
    comercio: 'FARMACIA SANTA EMILIA SRL',
    rnc: '101555556',
    ncf: 'E320000004871',
    fecha: '2026-12-28' as never,
    itbis: '18.05',
    total: '118.05',
  };
  it('corrige el nombre mal leído y pone todo exacto', () => {
    expect(conDgii(f, timbre)).toMatchObject({
      comercio: 'FARMACIA SANTA EMILIA SRL',
      total: '118.05',
      itbis: '18.05',
      rnc: '101555556',
      fecha: '2026-12-28',
      dgii: { aceptada: true },
    });
  });
  it('deja el letrero de la tienda si su empresa se llama distinto', () => {
    expect(conDgii(f, { ...timbre, comercio: 'GRUPO INVENTADO SA' }).comercio).toBe(
      'FARMACIA SANTAEMLIA',
    );
  });
  it('sin respuesta, o de otra factura, no cambia nada', () => {
    expect(conDgii(f, null)).toBe(f);
    expect(conDgii(f, { ...timbre, ncf: 'E320000000001' })).toBe(f);
  });
});
