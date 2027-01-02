// Todos los datos son inventados; solo la forma de los avisos es la de los bancos.
import { describe, expect, it } from 'vitest';

import type { Categoria, CuentaConSaldo } from '@/lib/tipos';

import type { Hecho } from '../historia/datos';
import { hacerHistorial } from '../importar/preparar';
import { leerAviso, type AvisoBanco } from './aviso';
import {
  aEnvio,
  aEnvioPersona,
  deAviso,
  deFactura,
  deFrase,
  deLista,
  falta,
  type ContextoAnotar,
} from './borrador';
import { entender } from './entender';
import { juntarFactura, leerQrFactura, leerTextoFactura, pareceFactura } from './factura';
import { leerFrase } from './frase';
import { leerLista, renglonesDeTexto } from './papel';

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

describe('frases que parecían entendidas y no lo estaban', () => {
  it.each([
    ['500 pa la pasola', { tipo: 'gasto', monto: '500.00', descripcion: 'Pasola' }],
    ['2 mil y pico en el súper', { monto: '2000.00', descripcion: 'Súper' }],
    ['500 menos 100 de descuento', { tipo: 'gasto', monto: '400.00', descripcion: '' }],
    ['el banco me cobró 175 de comisión', { tipo: 'gasto', descripcion: 'Comisión' }],
    ['me robaron 3,000', { tipo: 'gasto', descripcion: 'Robo' }],
    ['200 de propina que me dieron', { tipo: 'ingreso', descripcion: 'Propina' }],
    ['pagué 5,000 de la visa', { tipo: 'pago_deuda', otraCuentaId: 'visa' }],
    ['abono de 2,000 a la visa', { tipo: 'pago_deuda', otraCuentaId: 'visa' }],
    ['pagué 300 de luz con la visa', { tipo: 'gasto', cuentaId: 'visa', descripcion: 'Luz' }],
    ['pagué 300 en el popular', { tipo: 'gasto', otraCuentaId: null }],
  ])('%s', (t, x) => {
    const r = frase(t);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ ...x, pregunta: null });
  });
  it.each([
    ['deposité 10,000 en el popular', '¿A cuál cuenta?', ['Ahorro Popular', 'Visa Popular']],
    ['almuerzo 800 entre 4', '¿Cuánto salió de tu dinero?', ['Mi parte: 200', 'Todo: 800']],
    [
      '1,500 de la cena, la mitad es de Luis',
      '¿Cuánto salió de tu dinero?',
      ['Mi parte: 750', 'Todo: 1,500'],
    ],
    ['20% de 3000 de itbis', '¿Cuánto fue?', ['El 20 %: 600', 'Todo: 3,000']],
    [
      '100 euros del regalo de mi tía',
      '¿Ese dinero te entró o te salió?',
      ['Me entró', 'Me salió'],
    ],
  ])('%s', (t, texto, respuestas) => {
    const q = frase(t)[0]!.pregunta!;
    expect(q.texto).toBe(texto);
    expect(q.respuestas.map((r) => r.etiqueta)).toEqual(respuestas);
  });
});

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
      tipo: 'devolucion',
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

const CON_GENTE = [
  ...CUENTAS,
  cuenta('pedro', 'por_cobrar', { nombre: 'Pedro', saldo: '3000.00' }),
  cuenta('luisa', 'otra_deuda', { nombre: 'Luisa', saldo: '-2000.00' }),
];

describe('quién le dio a quién', () => {
  it.each([
    ['Juan me pagó 500', { tipo: 'ingreso', monto: '500.00', descripcion: 'Pago de Juan' }],
    ['me pagó Juan 500', { tipo: 'ingreso', descripcion: 'Pago de Juan' }],
    ['mi mamá me regaló 2000', { tipo: 'ingreso', descripcion: 'Regalo de mi mamá' }],
    ['mi hermano me mandó 100 dólares', { tipo: 'ingreso', moneda: 'USD' }],
    ['Juan me debe 500', { tipo: 'me_deben', persona: 'Juan', sinCuenta: true }],
    ['me debe Juan 500 de la cena', { tipo: 'me_deben', persona: 'Juan', descripcion: 'Cena' }],
    ['le fié 300 a Doña Ana', { tipo: 'me_deben', persona: 'Doña Ana', sinCuenta: true }],
    [
      'le presté 2,000 a Juan',
      { tipo: 'me_deben', monto: '2000.00', persona: 'Juan', sinCuenta: false },
    ],
    [
      'le presté 500 a mi primo para la guagua desde la nómina',
      { persona: 'Mi primo', cuentaId: 'nomina' },
    ],
    ['Juan me prestó 1000', { tipo: 'le_debo', persona: 'Juan', sinCuenta: false }],
    ['ayer Juan me prestó 500', { persona: 'Juan', fecha: '2026-12-27' }],
    ['le debo 500 a Carlos', { tipo: 'le_debo', persona: 'Carlos', sinCuenta: true }],
    ['me fiaron 450 en el colmado', { tipo: 'le_debo', persona: 'Colmado', sinCuenta: true }],
    [
      '20 dólares de uber con la nómina',
      { tipo: 'gasto', moneda: 'USD', cuentaId: 'nomina', descripcion: 'Uber' },
    ],
    ['me descontaron 700 del sueldo', { tipo: 'gasto', descripcion: 'Descuento del sueldo' }],
    ['gasté 500 de la quincena', { tipo: 'gasto' }],
    ['500 de comida de la quincena', { tipo: 'gasto' }],
    ['quincena 25000', { tipo: 'ingreso' }],
    ['me cayó la quincena 20000', { tipo: 'ingreso', descripcion: 'Quincena' }],
    ['me adelantaron 5000 del sueldo', { tipo: 'ingreso' }],
    ['me cobraron 150 de comisión', { tipo: 'gasto', descripcion: 'Comisión' }],
    ['pagué 500 de luz con la tarjeta', { tipo: 'gasto', cuentaId: 'visa', descripcion: 'Luz' }],
    [
      'pagué la tarjeta con la nómina 5000',
      { tipo: 'pago_deuda', cuentaId: 'nomina', otraCuentaId: 'visa' },
    ],
    ['Pedro me pagó 1000', { tipo: 'transferencia', cuentaId: 'pedro' }],
    ['Pedro me devolvió 1000', { tipo: 'transferencia', cuentaId: 'pedro' }],
    ['le pagué 500 a Luisa', { tipo: 'pago_deuda', otraCuentaId: 'luisa' }],
    [
      'almuerzo 500 con Pedro',
      { tipo: 'gasto', cuentaId: null, descripcion: 'Almuerzo con Pedro' },
    ],
    ['devolví los zapatos y me dieron 1500', { tipo: 'devolucion' }],
    ['regalo de 500 para mi mamá', { tipo: 'gasto', descripcion: 'Regalo para mi mamá' }],
  ])('%s', (t, espera) => {
    const r = leerFrase(t, CON_GENTE, HOY);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ pregunta: null, ...espera });
  });

  it('lo que me paga quien me debe entra a mi cuenta y baja lo que debe', () => {
    const [b] = deFrase(
      leerFrase('Pedro me pagó 1000', CON_GENTE, HOY),
      ctx({ cuentas: CON_GENTE }),
      id,
    );
    expect(b).toMatchObject({
      tipo: 'transferencia',
      cuentaId: 'pedro',
      otraCuentaId: 'nomina',
      categoriaId: null,
    });
    expect(falta(b!, CON_GENTE)).toBeNull();
  });

  it('prestar y deber van a su propia lista, con o sin cuenta', () => {
    const [p] = deFrase(frase('le presté 2,000 a Juan'), ctx(), id);
    expect(p).toMatchObject({ cuentaId: 'nomina', categoriaId: null, repetido: null });
    expect(falta(p!, CUENTAS)).toBeNull();
    expect(aEnvioPersona(p!, 'e1')).toMatchObject({
      rpc: 'anotar_me_deben',
      p: { total: '2000.00', partes: [{ persona: 'Juan', monto: '2000.00' }], cuenta_id: 'nomina' },
    });
    const [d] = deFrase(frase('Juan me debe 500'), ctx(), id);
    expect(aEnvioPersona(d!, 'e1').p).toMatchObject({ cuenta_id: null, moneda: 'DOP' });
    const [y] = deFrase(frase('Juan me prestó 1000'), ctx(), id);
    expect(aEnvioPersona(y!, 'e1')).toMatchObject({
      rpc: 'anotar_le_debo',
      p: { persona: 'Juan', monto: '1000.00', cuenta_id: 'nomina' },
    });
    const [sin] = deFrase(frase('presté 500'), ctx(), id);
    expect(falta(sin!, CUENTAS)).toBe('persona');
  });
});

describe('montos difíciles', () => {
  it.each([
    ['300 pesos mexicanos de tacos', '300.00', 'MXN'],
    ['40 dólares canadienses de cena', '40.00', 'CAD'],
    ['50 libras esterlinas de comida', '50.00', 'GBP'],
    ['un millón de pesos', '1000000.00', 'DOP'],
    ['medio millón de la venta del solar', '500000.00', null],
    ['millón y medio', '1500000.00', null],
    ['un millón doscientos mil del carro', '1200000.00', null],
    ['2.5 millones de la casa', '2500000.00', null],
    ['RD$1.500,50', '1500.50', 'DOP'],
    ['1.500 de comida', '1500.00', null],
    ['1,500.50 de comida', '1500.50', null],
    ['veinte y cinco pesos de agua', '25.00', 'DOP'],
    ['500 pesos con 50 centavos de pan', '500.50', 'DOP'],
    ['3 camisas a 800 cada una', '2400.00', null],
    ['30 camisas a 800 cada una', '24000.00', null],
    ['compré 3 libras de pollo a 95 la libra', '285.00', null],
    ['10 galones de gasolina a 290 el galón', '2900.00', null],
    ['25 galones por 7000', '7000.00', null],
    ['compré 2 cafés por 300 pesos', '300.00', 'DOP'],
    ['cuota 24 de 36 5000', '5000.00', null],
    ['500 de la matrícula 2027', '500.00', null],
    ['809-555-1234 500 de comida', '500.00', null],
  ])('%s', (t, monto, moneda) => {
    const r = frase(t);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ monto, moneda, pregunta: null });
  });

  it('una moneda que no se conoce no pasa por pesos', () => {
    const [b] = deFrase(frase('100 pesos cubanos'), ctx(), id);
    expect(b!.moneda).toBe('CUP');
    expect(falta(b!, CUENTAS)).toBe('tasa');
  });
});

describe('lo que no ha pasado', () => {
  it.each([
    ['Mañana pago 500 de luz', '2026-12-29'],
    ['pasado mañana 500 de comida', '2026-12-30'],
    ['el viernes voy a pagar 900 de la luz', '2027-01-01'],
    ['el próximo lunes pago 1200 de agua', '2027-01-04'],
    ['el 3 de enero voy a pagar 500', '2027-01-03'],
    ['hace 3 días 500 de comida', '2026-12-25'],
    ['anoche 1500 de cena', '2026-12-27'],
    ['a las 8 de la mañana 150 de desayuno', HOY],
    ['15 de diciembre 500 de comida', '2026-12-15'],
  ])('%s', (t, fecha) => expect(frase(t)[0]).toMatchObject({ fecha, pregunta: null }));

  it('lo que se niega no se anota', () => {
    for (const t of [
      'No gasté 500',
      'no me pagaron 500',
      'nunca cobré 500',
      'no pagué la luz, 500',
    ])
      expect(frase(t)).toHaveLength(0);
    expect(frase('no pagué 500 de luz, pagué 300 de agua').map((x) => x.monto)).toEqual(['300.00']);
    expect(frase('gasté 500 porque no saqué comida')).toHaveLength(1);
    expect(entender('No gasté 500', ctx(), () => 'x')).toEqual({
      tipo: 'ignorado',
      motivo: 'no_paso',
    });
  });
});

describe('si se puede leer de dos formas, pregunta', () => {
  const preguntar = (t: string, cuentas = CUENTAS) =>
    deFrase(leerFrase(t, cuentas, HOY), ctx({ cuentas }), id)[0]!;
  it.each([
    'voy a pagar 500 de luz',
    'debo 5000 de la tarjeta',
    '2 cervezas a 250',
    'transferencia de Juan 500',
    'depósito 5000',
    'regalo de mi mamá 2000',
    'sueldo de la muchacha 5000',
    'Juan pagó 500 de la cena',
    'el 3 de enero 500 de comida',
  ])('%s', (t) => {
    const b = preguntar(t);
    expect(b.pregunta!.respuestas).toHaveLength(2);
    expect(falta(b, CUENTAS)).toBe('respuesta');
    // Con cualquiera de las respuestas queda listo, o fuera.
    for (const r of b.pregunta!.respuestas) {
      const c = { ...b, ...r.cambio };
      expect(c.pregunta).toBeNull();
      if (c.incluido) expect(falta(c, CUENTAS)).toBeNull();
    }
  });
  it('la respuesta cambia lo que se guarda', () => {
    // Solo un nombre: no se sabe si le pagó, cobró o prestó.
    for (const t of ['Juan 500', 'mi mamá 2000', 'María José 300']) {
      const q = frase(t)[0]!.pregunta;
      expect(q?.texto, t).toMatch(/^¿Qué pasó con /);
      expect(q!.respuestas.map((r) => r.etiqueta)).toEqual([
        'Le pagué',
        'Me pagó',
        'Le presté',
        'Me prestó',
      ]);
    }
    for (const t of ['almuerzo con Juan 500', 'Colmado Don Pedro 350', 'domingo 500', '50 de papa'])
      expect(frase(t)[0]!.pregunta, t).toBeNull();
    const c = preguntar('2 cervezas a 250').pregunta!.respuestas;
    expect(c.map((x) => x.cambio.monto)).toEqual(['500.00', '250.00']);
    const v = preguntar('voy a pagar 500 de luz').pregunta!.respuestas;
    expect(v.map((x) => x.cambio.incluido)).toEqual([true, false]);
    const p = preguntar('le mandé 500 a Pedro', CON_GENTE).pregunta!.respuestas;
    expect(p[0]!.cambio).toMatchObject({ tipo: 'me_deben', persona: 'Pedro' });
    expect(p[1]!.cambio).toMatchObject({ tipo: 'gasto' });
  });
});

describe('de viaje', () => {
  const viajes = [{ id: 'v1', desde: '2026-12-26', hasta: '2027-01-02' }];
  it('lo gastado esos días se suma al viaje', () => {
    const [b, c] = deFrase(frase('500 de comida y ayer 300 de taxi'), ctx({ viajes }), id);
    expect([b!.viajeId, c!.viajeId]).toEqual(['v1', 'v1']);
    expect(aEnvio(b!, 'e1')).toMatchObject({ viaje_id: 'v1' });
    expect(deFrase(frase('el 15 500 de comida'), ctx({ viajes }), id)[0]!.viajeId).toBeNull();
    expect(deFrase(frase('me pagaron 500'), ctx({ viajes }), id)[0]!.viajeId).toBeNull();
    const [a] = deAviso(uno(BHD_TABLA), ctx({ viajes }));
    expect(a!.viajeId).toBe('v1');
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

  it.each([
    'Reverso de consumo por RD$450.00 en FARMACIA DEMO con tu tarjeta terminada en 1234 el 27/12/2026.',
    'Devolución de compra por RD$450.00 en FARMACIA DEMO, tarjeta 1234',
    'Se ha anulado tu compra de RD$450.00 en FARMACIA DEMO con tu tarjeta 1234',
    BHD_TABLA.replace('Aprobada | Compra', 'Aprobada | Devolución').replace('1,480.00', '450.00'),
  ])('lo devuelto no es otro gasto: %s', (t) => {
    const a = uno(t);
    expect(a).toMatchObject({ clase: 'devolucion', monto: '450.00' });
    const [b] = deAviso(a, ctx({ cuentas: CUENTAS.filter((c) => c.id !== 'dolares') }));
    expect(b).toMatchObject({ tipo: 'devolucion' });
    expect(aEnvio(b!, 'e1')).toMatchObject({ tipo: 'ingreso', devolucion: true });
  });

  it('una compra reversada devuelve la que estaba anotada, o no hace nada', () => {
    const t = BHD_TABLA.replace('Aprobada', 'Reversada');
    expect(entender(t, ctx(), () => 'x')).toEqual({ tipo: 'ignorado', motivo: 'rechazada' });
    const compra: Hecho = {
      id: 'm1',
      tipo: 'gasto',
      fecha: '2026-12-26',
      nombre: 'Supermercado Demo',
      importe: '-1480.00',
      base: '-1480.00',
      cuentaId: 'nomina',
      otraCuentaId: null,
      categorias: [{ id: 'Salidas', base: '1480.00' }],
      recurrenteId: null,
    };
    const r = entender(t, ctx({ historia: [compra] }), () => 'x');
    expect(r.tipo === 'borradores' && r.borradores[0]).toMatchObject({
      tipo: 'devolucion',
      categoriaId: 'Salidas',
      incluido: true,
    });
  });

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
    expect(leerTextoFactura(RECIBO, HOY)).toMatchObject({
      comercio: 'SUPERMERCADO DEMO, SRL',
      rnc: '101000001',
      ncf: 'B0200000456',
      fecha: '2026-12-26',
      total: '1003.00',
      itbis: '153.00',
      moneda: 'DOP',
      clase: 'factura',
      articulos: [
        { nombre: 'ARROZ 10 LB', monto: '350.00' },
        { nombre: 'ACEITE', monto: '500.00' },
      ],
      pago: { forma: 'efectivo', ultimos4: null },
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
      // Dice EFECTIVO.
      cuentaId: 'efectivo',
      fecha: '2026-12-27',
    });
    expect(falta(b, CUENTAS)).toBeNull();
    expect(aEnvio(b, 'e1')).toMatchObject({
      monto: '1180.00',
      espacio_id: 'e1',
      categoria_id: 'Supermercado',
    });
  });

  const de = (...t: string[]) => deFactura(leerTextoFactura(t, HOY)!, ctx(), id);
  it('lo que quizás no se ha pagado, se pregunta, y si se pagó fue hoy', () => {
    const b = de('ALUMINIOS DEMO', 'COTIZACION 12', 'Fecha: 20/12/2026', 'Total 13,000.00');
    expect(b).toMatchObject({
      fecha: HOY,
      pregunta: { texto: 'Es una cotización. ¿Ya la pagaste?' },
    });
    expect(falta(b, CUENTAS)).toBe('respuesta');
    expect(b.pregunta!.respuestas[1]!.cambio).toMatchObject({ incluido: false, pregunta: null });
    expect(
      de(
        'LUZ DEMO',
        'FACTURA DE ELECTRICIDAD',
        'TOTAL A PAGAR 900.00',
        'Fecha limite de pago 17/01/2027',
      ).pregunta!.texto,
    ).toMatch(/^Vence el 17 ene.* ¿Ya la pagaste\?$/);
  });
  it('un recibo puede ser de los dos lados', () => {
    const b = de(
      'RECIBO No. 5',
      'Recibi de Persona Demo',
      'La suma de RD$ 9,000.00',
      'Por concepto de: alquiler',
    );
    expect(b).toMatchObject({ tipo: 'gasto', monto: '9000.00', descripcion: 'alquiler' });
    expect(b.pregunta!.respuestas[1]!.cambio).toMatchObject({
      tipo: 'ingreso',
      cuentaId: 'nomina',
    });
  });
  it('la tarjeta de la factura dice la cuenta, y una nota de crédito devuelve', () => {
    const conocidas = [{ cuenta_id: 'visa', institucion_id: null, ultimos4: '4421' }];
    const f = leerTextoFactura(
      ['TIENDA DEMO', 'RNC 101000001', 'Total 500.00', 'VISA ****4421 500.00'],
      HOY,
    )!;
    expect(deFactura(f, ctx({ conocidas }), id)).toMatchObject({
      cuentaId: 'visa',
      numeros: { origen: '4421' },
    });
    expect(de('TIENDA DEMO', 'NOTA DE CREDITO', 'NCF B0400000321', 'Total 500.00')).toMatchObject({
      tipo: 'devolucion',
      descripcion: 'Devolución de Tienda Demo',
    });
  });
  it('una lista: cada renglón con su categoría, y quien debe como deuda', () => {
    const de = (...t: string[]) =>
      deLista(leerLista(renglonesDeTexto(t), HOY)!, ctx(), (n, m) => `${n}|${m}`);
    expect(de('Gastos', 'almuerzo 350', 'sueldo 9,000', 'total 9,999')).toMatchObject([
      { descripcion: 'Almuerzo', monto: '350.00', tipo: 'gasto', dudoso: true, pregunta: null },
      { descripcion: 'Sueldo', dudoso: true },
    ]);
    expect(de('Me deben', 'Rosa 1,500', 'Pedro 800')[0]).toMatchObject({
      tipo: 'me_deben',
      persona: 'Rosa',
      cuentaId: null,
    });
    expect(de('Por pagar', 'Luz 1,500', 'Agua 800')[0]!.pregunta!.texto).toBe('¿Ya lo pagaste?');
  });
});
