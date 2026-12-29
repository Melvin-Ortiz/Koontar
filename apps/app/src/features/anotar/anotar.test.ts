// Todos los datos son inventados; solo la forma de los avisos es la de los bancos.
import { describe, expect, it } from 'vitest';

import type { Categoria, CuentaConSaldo } from '@/lib/tipos';

import type { Hecho } from '../historia/datos';
import { hacerHistorial } from '../importar/preparar';
import { leerAviso, type AvisoBanco } from './aviso';
import { aEnvio, deAviso, deFactura, deFrase, falta, type ContextoAnotar } from './borrador';
import { entender } from './entender';
import { juntarFactura, leerQrFactura, leerTextoFactura, pareceFactura } from './factura';
import { leerFrase } from './frase';

const HOY = '2026-12-28'; // lunes
const cuenta = (id: string, tipo: CuentaConSaldo['tipo'], x: Partial<CuentaConSaldo> = {}) =>
  ({
    id,
    nombre: id,
    tipo,
    moneda: 'DOP',
    institucion_id: null,
    principal: false,
    archivada_en: null,
    ...x,
  }) as CuentaConSaldo;
const CUENTAS = [
  cuenta('efectivo', 'efectivo', { nombre: 'Efectivo' }),
  cuenta('nomina', 'banco', { nombre: 'Nómina BHD', institucion_id: 'do-bhd', principal: true }),
  cuenta('ahorro', 'ahorro', { nombre: 'Ahorro Popular', institucion_id: 'do-popular' }),
  cuenta('visa', 'tarjeta', { nombre: 'Visa Popular', institucion_id: 'do-popular' }),
  cuenta('dolares', 'banco', {
    nombre: 'Cuenta en dólares',
    moneda: 'USD',
    institucion_id: 'do-bhd',
  }),
];
const cat = (
  nombre: string,
  tipo: 'gasto' | 'ingreso' = 'gasto',
  sistema: Categoria['sistema'] = null,
) => ({ id: nombre, nombre, tipo, sistema, archivada_en: null }) as Categoria;
const CATEGORIAS = [
  ...[
    'Colmado y comida',
    'Supermercado',
    'Transporte',
    'Combustible',
    'Salidas',
    'Luz',
    'Salud y farmacia',
    'Regalos',
  ].map((n) => cat(n)),
  cat('Intereses y cargos', 'gasto', 'intereses'),
  cat('Sueldo', 'ingreso'),
];
const ctx = (x: Partial<ContextoAnotar> = {}): ContextoAnotar => ({
  cuentas: CUENTAS,
  categorias: CATEGORIAS,
  historial: hacerHistorial([], null),
  historia: [],
  conocidas: [{ cuenta_id: 'nomina', institucion_id: 'do-bhd', ultimos4: '0011' }],
  moneda: 'DOP',
  hoy: HOY,
  ...x,
});
let n = 0;
const id = () => `s${++n}`;
const frase = (t: string) => leerFrase(t, CUENTAS, HOY);

describe('lo que la persona escribe o dicta', () => {
  it.each([
    ['500 de comida', '500.00', 'Comida'],
    ['gasté 350 en motoconcho', '350.00', 'Motoconcho'],
    ['Almuerzo 425.50', '425.50', 'Almuerzo'],
    ['RD$1,250 de gasolina', '1250.00', 'Gasolina'],
    ['mil quinientos de la luz', '1500.00', 'Luz'],
    ['dos mil trescientos cincuenta en el súper', '2350.00', 'Súper'],
    ['compré 2 cafés por 300 pesos', '300.00', '2 cafés'],
    ['3 mil 500 del colegio', '3500.00', 'Colegio'],
    ['1.5k de ropa', '1500.00', 'Ropa'],
    ['quinientos pesos de recarga', '500.00', 'Recarga'],
  ])('%s', (t, monto, descripcion) => {
    const r = frase(t);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ tipo: 'gasto', monto, descripcion, fecha: HOY });
  });

  it('varios en una sola frase', () => {
    const r = frase('500 de comida, 200 de motoconcho y 1,300 de gasolina con la Visa');
    expect(r.map((x) => [x.monto, x.descripcion, x.cuentaId])).toEqual([
      ['500.00', 'Comida', null],
      ['200.00', 'Motoconcho', null],
      ['1300.00', 'Gasolina', 'visa'],
    ]);
  });

  it.each([
    ['ayer 500 de comida', '2026-12-27'],
    ['500 de comida anteayer', '2026-12-26'],
    ['el viernes pagué 900 de la luz', '2026-12-25'],
    ['900 de la luz el 15', '2026-12-15'],
    ['900 de la luz el 30', '2026-11-30'],
    ['900 de la luz el 3/11', '2026-11-03'],
  ])('fecha: %s', (t, f) => {
    const r = frase(t);
    expect(r).toHaveLength(1);
    expect(r[0]!.fecha).toBe(f);
    expect(r[0]!.descripcion).toMatch(/^(Comida|Luz)$/);
  });

  it('una fecha al principio vale para todos', () => {
    expect(frase('ayer 500 de comida y 200 de pasaje').map((x) => x.fecha)).toEqual([
      '2026-12-27',
      '2026-12-27',
    ]);
  });

  it('ingresos, pases, pagos y retiros', () => {
    expect(frase('devolvieron 500 de la tienda')[0]).toMatchObject({
      tipo: 'ingreso',
      monto: '500.00',
      descripcion: 'Devolución de la tienda',
    });
    expect(frase('me pagaron 25,000 de la quincena')[0]).toMatchObject({
      tipo: 'ingreso',
      monto: '25000.00',
    });
    expect(frase('pasé 5000 de la nómina al ahorro')[0]).toMatchObject({
      tipo: 'transferencia',
      cuentaId: 'nomina',
      otraCuentaId: 'ahorro',
    });
    expect(frase('pagué 8,000 de la tarjeta Popular')[0]).toMatchObject({
      tipo: 'pago_deuda',
      otraCuentaId: 'visa',
    });
    expect(frase('saqué 2000 del BHD')[0]).toMatchObject({
      tipo: 'transferencia',
      cuentaId: 'nomina',
      otraCuentaId: 'efectivo',
    });
    expect(frase('le mandé 1500 a María')[0]).toMatchObject({ tipo: 'gasto', otraCuentaId: null });
  });

  it('dólares y cuentas', () => {
    expect(frase('20 dólares de Spotify')[0]).toMatchObject({
      monto: '20.00',
      moneda: 'USD',
      descripcion: 'Spotify',
    });
    expect(frase('US$15.99 Netflix')[0]).toMatchObject({
      monto: '15.99',
      moneda: 'USD',
      descripcion: 'Netflix',
    });
    expect(frase('300 de pan en efectivo')[0]).toMatchObject({
      cuentaId: 'efectivo',
      descripcion: 'Pan',
    });
  });

  it('sin monto no inventa nada', () => {
    expect(frase('hola, qué tal')).toHaveLength(0);
    expect(frase('compré un café')).toHaveLength(0);
    expect(frase('nos vemos el 15 a las 3')).toHaveLength(0);
  });

  it('pone la cuenta de siempre y la categoría', () => {
    const [b] = deFrase(frase('500 de comida'), ctx(), id);
    expect(b).toMatchObject({
      cuentaId: 'nomina',
      categoriaId: 'Colmado y comida',
      incluido: true,
    });
    const [d] = deFrase(frase('US$15.99 Netflix'), ctx(), id);
    expect(d).toMatchObject({ cuentaId: 'dolares', moneda: 'USD' });
  });

  it('la categoría que la persona usa manda sobre la de Koontar', () => {
    const historial = hacerHistorial([{ descripcion: 'Comida', categoriaId: 'Salidas' }], null);
    expect(deFrase(frase('500 de comida'), ctx({ historial }), id)[0]!.categoriaId).toBe('Salidas');
  });
});

const BHD_TABLA = `BHD Notificación de Transacciones
Estimado(a) CLIENTE DEMO:
Visa Débito Intl # 9012
Fecha | Moneda | Monto | Comercio | Estado | Tipo
27/12/2026 03:15 pm | RD | $1,480.00 | SUPERMERCADO DEMO | Aprobada | Compra
Si no reconoce esta transacción llame al banco.`;
const BHD_TABLA_HTML = `<html><head><style>td{color:red}</style></head><body><p>BHD Notificaci&oacute;n de Transacciones</p>
<table><tr><td>Visa D&eacute;bito Intl # 9012</td></tr><tr><td>Fecha</td><td>Moneda</td><td>Monto</td><td>Comercio</td><td>Estado</td><td>Tipo</td></tr>
<tr><td>27/12/2026 03:15 pm</td><td>RD</td><td>$1,000.00</td><td>ATM DEMO</td><td>Aprobada</td><td>Retiro de Efectivo</td></tr>
<tr><td>27/12/2026 03:16 pm</td><td>RD</td><td>$9,000.00</td><td>ATM DEMO</td><td>Declinada</td><td>Retiro de Efectivo</td></tr></table></body></html>`;
const BHD_ETIQUETAS = `Banco BHD
Tu transacción fue completada
Producto origen: XXXXXXX0011 / DO00BCBH00000000000000000011
Producto destino: XXXXXXX0044 / DO00BPDO00000000000000000044
Estado: Completada
Descripción: Almuerzo del equipo
Monto: RD$ 1,250.00
Impuestos: RD$ 1.88
Beneficiario: PERSONA DE PRUEBA
Número de confirmación: M01-000000-DEMO
Fecha y hora de la transacción: 28/12/2026 - 8:18 AM
Tipo de transacción: Transacciones entre productos BHD y a otros Bancos`;
const BANRESERVAS = `Banreservas
Comprobante de Pago
Monto:
DOP 3,950.00
Mercancía
Transacción:
Transferencia a terceros
Origen:
PERSONA DE PRUEBA, CuentaCorriente DOP ** - 7788
Destino:
OTRA PERSONA, CuentaAhorro DOP ** - 0011
Fecha de transacción:
10 de Diciembre de 2026 - 5:25 PM
Impuestos:
7.9
Número de transacción:
000000000`;

const uno = (t: string, asunto = ''): AvisoBanco => {
  const r = leerAviso(t, HOY, asunto);
  if (!r || !('avisos' in r)) throw new Error(`no se leyó: ${JSON.stringify(r)}`);
  expect(r.avisos).toHaveLength(1);
  return r.avisos[0]!;
};

describe('avisos del banco', () => {
  it('tabla del BHD, en texto y en HTML', () => {
    expect(uno(BHD_TABLA)).toMatchObject({
      banco: 'do-bhd',
      clase: 'compra',
      monto: '1480.00',
      moneda: 'DOP',
      fecha: '2026-12-27',
      quien: 'SUPERMERCADO DEMO',
      origen4: '9012',
    });
    expect(uno(BHD_TABLA_HTML)).toMatchObject({
      clase: 'retiro',
      monto: '1000.00',
      origen4: '9012',
    });
  });

  it('BHD con etiquetas', () => {
    expect(uno(BHD_ETIQUETAS)).toMatchObject({
      banco: 'do-bhd',
      clase: 'transferencia',
      monto: '1250.00',
      fecha: '2026-12-28',
      origen4: '0011',
      destino4: '0044',
      quien: 'PERSONA DE PRUEBA',
      concepto: 'Almuerzo del equipo',
      cargo: '1.88',
    });
  });

  it('BHD pago de servicio', () => {
    expect(
      uno(
        `Banco BHD\nProducto origen: XXXXXXX0011\nEstado: Completada\nMonto: RD$ 830.00\nProveedor del servicio: Claro\nFecha y hora de la transacción: 28/12/2026 - 8:18 AM\nTipo de transacción: Pago de Servicio e Impuestos`,
      ),
    ).toMatchObject({ clase: 'servicio', monto: '830.00', quien: 'Claro', origen4: '0011' });
  });

  it('Banreservas, con el valor debajo de la etiqueta', () => {
    expect(uno(BANRESERVAS)).toMatchObject({
      banco: 'do-banreservas',
      clase: 'transferencia',
      monto: '3950.00',
      fecha: '2026-12-10',
      origen4: '7788',
      destino4: '0011',
      concepto: 'Mercancía',
      cargo: '7.90',
    });
  });

  it.each([
    [
      'Banco Popular: Consumo de RD$450.00 en FARMACIA DEMO con tu tarjeta terminada en 1234 el 27/12/2026.',
      {
        clase: 'compra',
        monto: '450.00',
        quien: 'FARMACIA DEMO',
        origen4: '1234',
        fecha: '2026-12-27',
      },
    ],
    [
      'Se realizó una compra por US$ 15.99 en TIENDA DEMO con su tarjeta Visa ****4321. Aprobación 123456',
      { clase: 'compra', monto: '15.99', moneda: 'USD', quien: 'TIENDA DEMO', origen4: '4321' },
    ],
    [
      'Has recibido una transferencia de RD$2,000.00 de PERSONA DEMO en tu cuenta 0011',
      { clase: 'deposito', monto: '2000.00', quien: 'PERSONA DEMO', destino4: '0011' },
    ],
    [
      'Pago de RD$450.00 con tu tarjeta 1234 en CAFETERIA DEMO',
      { clase: 'compra', monto: '450.00', quien: 'CAFETERIA DEMO', origen4: '1234' },
    ],
    [
      'Pagaste RD$5,000 a tu tarjeta de crédito terminada en 1234 desde tu cuenta 0011',
      { clase: 'pago_tarjeta', monto: '5000.00' },
    ],
  ])('en una frase: %s', (t, espera) => expect(uno(t)).toMatchObject(espera));

  it('ignora códigos, lo que está en proceso y lo rechazado', () => {
    expect(
      leerAviso('Tu código de validación de compra es 482913. Monto RD$500.00 en TIENDA DEMO', HOY),
    ).toEqual({ ignorar: 'codigo' });
    expect(leerAviso('Usa el código 123456', HOY, 'Código de validación de compra')).toEqual({
      ignorar: 'codigo',
    });
    expect(
      leerAviso(
        BHD_ETIQUETAS.replace('Completada', 'En proceso').replace(
          'fue completada',
          'está en proceso',
        ),
        HOY,
      ),
    ).toEqual({ ignorar: 'en_proceso' });
    expect(leerAviso(BHD_TABLA.replace('Aprobada', 'Declinada'), HOY)).toEqual({
      ignorar: 'rechazada',
    });
  });

  it('una promoción o un texto cualquiera no es un aviso', () => {
    expect(
      leerAviso('Este fin de semana gana RD$500.00 usando la app. Aplican condiciones.', HOY),
    ).toBeNull();
    expect(leerAviso('Hola, ¿nos vemos mañana?', HOY)).toBeNull();
  });

  it('dos cuentas mías: es un pase y el impuesto va aparte', () => {
    const [b, cargo] = deAviso(
      uno(BHD_ETIQUETAS),
      ctx({
        conocidas: [
          ...ctx().conocidas,
          { cuenta_id: 'ahorro', institucion_id: 'do-popular', ultimos4: '0044' },
        ],
      }),
    );
    expect(b).toMatchObject({
      tipo: 'transferencia',
      cuentaId: 'nomina',
      otraCuentaId: 'ahorro',
      categoriaId: null,
    });
    expect(cargo).toMatchObject({
      tipo: 'gasto',
      monto: '1.88',
      cuentaId: 'nomina',
      categoriaId: 'Intereses y cargos',
    });
    expect(cargo!.solicitud).not.toBe(b!.solicitud);
  });

  it('a otra persona: gasto. Desde otra persona a mí: ingreso', () => {
    expect(deAviso(uno(BHD_ETIQUETAS), ctx())[0]).toMatchObject({
      tipo: 'gasto',
      cuentaId: 'nomina',
      descripcion: 'Persona de Prueba, Almuerzo del equipo',
    });
    const recibida = deAviso(uno(BANRESERVAS), ctx());
    expect(recibida).toHaveLength(1);
    expect(recibida[0]).toMatchObject({ tipo: 'ingreso', cuentaId: 'nomina' });
  });

  it('un retiro pasa al efectivo', () => {
    expect(deAviso(uno(BHD_TABLA_HTML), ctx())[0]).toMatchObject({
      tipo: 'transferencia',
      otraCuentaId: 'efectivo',
      cuentaId: 'nomina',
    });
  });

  it('el mismo aviso dos veces lleva el mismo identificador', () => {
    expect(deAviso(uno(BHD_ETIQUETAS), ctx())[0]!.solicitud).toBe(
      deAviso(uno(BHD_ETIQUETAS), ctx())[0]!.solicitud,
    );
  });

  it('si ya estaba registrado, lo dice y no lo marca', () => {
    const historia: Hecho[] = [
      {
        id: 'm1',
        tipo: 'gasto',
        fecha: '2026-12-28',
        nombre: 'Supermercado Demo',
        importe: '-1480.00',
        base: '-1480.00',
        cuentaId: 'nomina',
        otraCuentaId: null,
        categorias: [],
        recurrenteId: null,
      },
    ];
    expect(deAviso(uno(BHD_TABLA), ctx({ historia }))[0]).toMatchObject({
      incluido: false,
      repetido: { id: 'm1' },
    });
  });
});

describe('facturas', () => {
  const QR =
    'https://ecf.dgii.gov.do/ecf/ConsultaTimbre?RncEmisor=101000001&RncComprador=&ENCF=E320000000123&FechaEmision=27-12-2026&MontoTotal=1180.00&FechaFirma=27-12-2026%2010:00:00&CodigoSeguridad=AbC123';
  it('QR de factura electrónica', () => {
    expect(leerQrFactura(QR, HOY)).toMatchObject({
      rnc: '101000001',
      ncf: 'E320000000123',
      total: '1180.00',
      fecha: '2026-12-27',
      seguro: true,
    });
    expect(
      leerQrFactura(
        'https://fc.dgii.gov.do/eCF/ConsultaTimbreFC?RncEmisor=101000001&ENCF=E320000000124&MontoTotal=450.5&CodigoSeguridad=x',
        HOY,
      ),
    ).toMatchObject({ total: '450.50', fecha: null });
  });
  it('un QR de otro sitio no se cree', () => {
    expect(
      leerQrFactura(
        'https://dgii.gov.do.malo.com/ecf/ConsultaTimbre?ENCF=E320000000123&MontoTotal=1',
        HOY,
      ),
    ).toBeNull();
    expect(leerQrFactura('https://menu.restaurante.do', HOY)).toBeNull();
    expect(leerQrFactura('WIFI:S:demo;;', HOY)).toBeNull();
  });
  const RECIBO = [
    'SUPERMERCADO DEMO, SRL',
    'RNC: 1-01-00000-1',
    'Av. Inventada No. 10, Santo Domingo',
    'NCF: B0200000456',
    'Fecha: 26/12/2026 18:32',
    'Valido hasta 31/12/2027',
    'ARROZ 10 LB 350.00',
    'ACEITE 500.00',
    'SUB-TOTAL 850.00',
    'TOTAL ITBIS 153.00',
    'TOTAL A PAGAR RD$ 1,003.00',
    'EFECTIVO 1,100.00',
    'CAMBIO 97.00',
  ];
  it('recibo impreso', () => {
    expect(leerTextoFactura(RECIBO, HOY)).toEqual({
      comercio: 'SUPERMERCADO DEMO, SRL',
      rnc: '101000001',
      ncf: 'B0200000456',
      fecha: '2026-12-26',
      total: '1003.00',
      itbis: '153.00',
      moneda: 'DOP',
      seguro: true,
      deQr: false,
    });
  });
  it('restaurante con propina de ley, y total en el renglón de abajo', () => {
    expect(
      leerTextoFactura(
        [
          'Restaurante Demo',
          'RNC 130000002',
          'SUBTOTAL 1,000.00',
          'ITBIS 18% 180.00',
          '10% LEY 100.00',
          'TOTAL',
          '1,280.00',
        ],
        HOY,
      ),
    ).toMatchObject({ total: '1280.00', itbis: '180.00', seguro: true });
  });
  it('sin total ni datos, no es una factura', () => {
    expect(leerTextoFactura(['Feliz cumpleaños', 'Te queremos'], HOY)).toBeNull();
    expect(pareceFactura(RECIBO)).toBe(true);
    expect(pareceFactura(['ESTADO DE CUENTA', 'Balance anterior 100.00', 'Total 300.00'])).toBe(
      false,
    );
  });
  it('el QR manda en el monto y la foto pone el nombre', () => {
    const f = juntarFactura(leerQrFactura(QR, HOY), leerTextoFactura(RECIBO, HOY))!;
    expect(f).toMatchObject({
      total: '1180.00',
      comercio: 'SUPERMERCADO DEMO, SRL',
      itbis: '153.00',
    });
    const b = deFactura(f, ctx(), id);
    expect(b).toMatchObject({
      tipo: 'gasto',
      categoriaId: 'Supermercado',
      cuentaId: 'nomina',
      fecha: '2026-12-27',
    });
    expect(falta(b, CUENTAS)).toBeNull();
    expect(aEnvio(b, 'e1')).toMatchObject({
      monto: '1180.00',
      espacio_id: 'e1',
      categoria_id: 'Supermercado',
    });
  });
});

describe('entender un texto cualquiera', () => {
  const leer = (t: string, asunto?: string) => entender(t, ctx(), (i, m) => `${i}|${m}`, asunto);

  it('uno por renglón', () => {
    const r = leer('comida 500\npasaje 200\n\nluz 1,900.50');
    expect(
      r.tipo === 'borradores' && r.borradores.map((b) => [b.descripcion, b.monto, b.solicitud]),
    ).toEqual([
      ['Comida', '500.00', '0|500.00'],
      ['Pasaje', '200.00', '1|200.00'],
      ['Luz', '1900.50', '2|1900.50'],
    ]);
  });

  it('varios SMS pegados juntos, aunque dos sean iguales', () => {
    const sms = 'Popular: Consumo de RD$450.00 en CAFE DEMO con tu tarjeta 1234 el 27/12/2026';
    const r = leer(
      `${sms}\n${sms}\nPopular: Consumo de RD$90.00 en KIOSCO con tu tarjeta 1234 el 27/12/2026`,
    );
    expect(r.tipo === 'borradores' && new Set(r.borradores.map((b) => b.solicitud)).size).toBe(3);
  });

  it('lo que escribe la persona con RD$ sigue siendo suyo', () => {
    const r = leer('Pagué RD$500.00 en el súper con la Visa');
    expect(r.tipo === 'borradores' && r.borradores[0]).toMatchObject({
      origen: 'frase',
      cuentaId: 'visa',
    });
  });

  it('un estado pegado va a importar; un código se ignora', () => {
    const estado = [
      'Fecha Descripción Débito Crédito Balance',
      '01/12/2026 COMPRA DEMO 100.00 900.00',
      '02/12/2026 COMPRA DEMO 100.00 800.00',
      '03/12/2026 COMPRA DEMO 100.00 700.00',
      '04/12/2026 COMPRA DEMO 100.00 600.00',
      '05/12/2026 COMPRA DEMO 100.00 500.00',
    ].join('\n');
    expect(leer(estado).tipo).toBe('estado');
    expect(leer('Tu código de verificación es 123456')).toEqual({
      tipo: 'ignorado',
      motivo: 'codigo',
    });
    expect(leer('hola').tipo).toBe('nada');
  });

  it('de un aviso recibido se aprende el número de donde entra, no el de quien envía', () => {
    const r = leer(BANRESERVAS);
    expect(r.tipo === 'borradores' && r.borradores[0]).toMatchObject({
      tipo: 'ingreso',
      numeros: { origen: '7788', destino: '0011' },
    });
  });
});

describe('anotar en otra moneda', () => {
  const tasaDe = (m: string) => ({ DOP: '1', USD: '61.05' })[m] ?? null;
  const soloPesos = CUENTAS.filter((c) => c.moneda === 'DOP');

  it('un gasto en dólares sale de la cuenta en pesos, con la tasa del día', () => {
    const [b] = deFrase(frase('US$20 Netflix'), ctx({ cuentas: soloPesos }), id);
    expect(b).toMatchObject({ moneda: 'USD', monto: '20.00' });
    expect(b!.cuentaId).not.toBeNull();
    expect(falta(b!, soloPesos)).toBe('moneda');
    expect(falta(b!, soloPesos, tasaDe)).toBeNull();
    expect(aEnvio(b!, 'e1', soloPesos, tasaDe)).toMatchObject({
      monto: '1221.00',
      moneda_original: 'USD',
      monto_original: '20.00',
    });
  });
});
