import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import type { Categoria } from '@/lib/tipos';

import { categoriaPara } from './borrador';

// Las mismas con las que nace un espacio: si una cambia de nombre en la base, esto lo nota.
const sql = readFileSync(
  new URL(
    '../../../../../supabase/migrations/20270125000000_categorias_principales.sql',
    import.meta.url,
  ),
  'utf8',
);
const iniciales = [
  ...sql.matchAll(
    /^\s+\('([^']+)', '(gasto|ingreso)', (?:'\w+'|null), '([\w-]+)', \d+, (?:'(\w+)'|null)/gm,
  ),
];
const todas = iniciales.map(
  ([, nombre, tipo, icono, sistema]) =>
    ({ id: nombre, nombre, tipo, icono, sistema: sistema ?? null }) as unknown as Categoria,
);
const cual = (texto: string, tipo: 'gasto' | 'ingreso' = 'gasto', categorias = todas) =>
  categoriaPara(texto, tipo, { categorias, historial: new Map() });

const GASTOS: Record<string, string> = {
  'Ropa y zapatos':
    '3 camisas, unas camisas, pantalones para el trabajo, tenis nuevos, zapatos de la niña, un vestido, medias, camisa en La Sirena, ropa interior, una cartera, correa, poloches, jeans, chancletas',
  'Cuidado personal':
    'corte de pelo, barbería, salón, uñas acrílicas, las uñas, perfume, desodorante, champú, maquillaje, crema para la cara, recorte',
  'Comer fuera':
    'tacos, pizza, almuerzo, desayuno, cena en restaurante, hamburguesas, pica pollo, chimi, café, helados, empanadas, Uber Eats comida, KFC, papas fritas, perro caliente, sushi, propina',
  'Colmado y comida':
    'comida, pan, huevos y leche, botellón de agua, plátanos, víveres, arroz, jugo',
  Supermercado: 'compra del mes, súper, Jumbo, supermercado Nacional, papel de baño',
  Salidas: 'cerveza, cine, fiesta, romo, entradas del concierto, juego de pelota',
  Transporte: 'Uber, pasaje, guagua, concho, metro, parqueo, peaje, taxi',
  Combustible: 'gasolina, llené el tanque, gas del carro, Texaco',
  Vehículo:
    'cambio de aceite, gomas, mecánico, lavado del carro, batería del carro, el taller, carro',
  'Salud y farmacia':
    'farmacia, medicina para mamá, pastillas, dentista, consulta médica, lentes, vitaminas, limpieza dental, Carol',
  Recargas: 'recarga, paquetico',
  Luz: 'luz, Edesur',
  Agua: 'pago del agua, CAASD',
  'Internet y teléfono': 'internet, Claro, plan de datos, factura del celular',
  'Alquiler o hipoteca': 'alquiler, renta, hipoteca, mantenimiento del edificio',
  'Colegio y estudios':
    'colegio, útiles escolares, uniforme, cuadernos, universidad, inscripción, libros, curso de inglés',
  'Niños y bebé': 'pampers, pañales, leche de bebé, juguetes, guardería, niñera',
  Mascotas: 'comida del perro, veterinario, medicina del gato, arena de gato',
  Hogar: 'detergente, bombillos, gas, gas de cocina, plomero, sábanas, abanico, muebles, nevera',
  Tecnología:
    'audífonos, cargador, laptop, un celular nuevo, pantalla del celular, televisor, memoria USB',
  'Gimnasio y deporte': 'gimnasio, gym, proteína, Smart Fit, cancha',
  Viajes: 'hotel, pasaje de avión, vuelo, Airbnb, maleta, pasaporte',
  Suscripciones: 'Netflix, Spotify, suscripción',
  Seguros: 'seguro del carro, seguro médico, póliza',
  'Marbete e impuestos': 'marbete, multa, licencia, impuestos',
  'Iglesia y donaciones': 'ofrenda, diezmo, donación',
  Regalos: 'regalo para mamá, cumpleaños de Juan, flores',
  'Ayuda a la familia': 'mamá, mi hermana, ayuda a la familia',
};
const INGRESOS: Record<string, string> = {
  Sueldo: 'quincena, sueldo, nómina, me pagaron',
  'Trabajos extra': 'chiripa, trabajo extra, freelance, comisión, propinas',
  'Negocio y ventas': 'venta, vendí una ropa, el negocio',
  'Remesas recibidas': 'remesa, Western Union',
  'Alquiler que cobras': 'alquiler, el inquilino',
  'Regalos y ayuda': 'me regalaron, premio, beca',
  'Intereses ganados': 'intereses, dividendos',
  Regalía: 'regalía, doble sueldo',
};

describe('una compra de todos los días cae en su categoría', () => {
  for (const [tipo, tabla] of [
    ['gasto', GASTOS],
    ['ingreso', INGRESOS],
  ] as const)
    for (const [categoria, textos] of Object.entries(tabla))
      it(`${tipo}: ${categoria}`, () => {
        for (const x of textos.split(', '))
          expect(`${x} → ${cual(x, tipo)}`).toBe(`${x} → ${categoria}`);
      });

  it('cada categoría inicial, menos las del sistema y las de «otros», tiene sus palabras', () => {
    const sin = todas
      .filter((c) => !c.sistema && !/^Otros/.test(c.nombre))
      .filter((c) => !(c.tipo === 'gasto' ? GASTOS : INGRESOS)[c.nombre])
      .map((c) => c.nombre);
    expect(sin).toEqual([]);
  });

  it('en un espacio de antes usa la más parecida', () => {
    const antes = ['Ropa y cuidado personal', 'Salidas', 'Transporte', 'Regalos'].map(
      (nombre) => ({ id: nombre, nombre, tipo: 'gasto', sistema: null }) as unknown as Categoria,
    );
    expect(cual('3 camisas', 'gasto', antes)).toBe('Ropa y cuidado personal');
    expect(cual('barbería', 'gasto', antes)).toBe('Ropa y cuidado personal');
    expect(cual('tacos', 'gasto', antes)).toBe('Salidas');
    expect(cual('mecánico', 'gasto', antes)).toBe('Transporte');
  });

  it('lo que no dice nada se queda sin categoría', () => {
    expect(cual('Juan')).toBeNull();
    expect(cual('devolución de compra')).toBeNull();
  });
});
