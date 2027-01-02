// Notas de voz como las que se le mandan a una persona, tal como las devuelve el reconocimiento:
// con saludos, sin puntuación, con correcciones y varios movimientos seguidos. Todo es inventado.
import { describe, expect, it } from 'vitest';

import type { CuentaConSaldo } from '@/lib/tipos';

import { hacerHistorial } from '../importar/preparar';
import type { ContextoAnotar } from './borrador';
import { sinCharla } from './charla';
import { entender } from './entender';

type Esperado = [
  tipo: string,
  monto: number,
  descripcion?: RegExp,
  extra?: { fecha?: string; persona?: RegExp; cuenta?: string; pregunta?: boolean },
];

const cuenta = (id: string, tipo: CuentaConSaldo['tipo'], nombre: string, principal = false) =>
  ({
    id,
    nombre,
    tipo,
    principal,
    moneda: 'DOP',
    institucion_id: null,
    archivada_en: null,
    saldo: '100.00',
  }) as CuentaConSaldo;
const ctx: ContextoAnotar = {
  cuentas: [
    cuenta('efectivo', 'efectivo', 'Efectivo'),
    cuenta('nomina', 'banco', 'Nómina BHD', true),
    cuenta('ahorro', 'ahorro', 'Ahorro Popular'),
    cuenta('visa', 'tarjeta', 'Visa Popular'),
  ],
  categorias: [],
  historial: hacerHistorial([], null),
  historia: [],
  conocidas: [],
  moneda: 'DOP',
  hoy: '2026-12-28', // lunes
};
const leer = (t: string) => {
  const r = entender(t, ctx, (n, m) => `${n}|${m}`);
  return r.tipo === 'borradores' ? r.borradores : [];
};

const NOTAS: [string, Esperado[]][] = [
  [
    'mi amor mira hoy gasté 500 pesos en el colmado y 200 en el concho',
    [
      ['gasto', 500, /^colmado$/i],
      ['gasto', 200, /^concho$/i],
    ],
  ],
  [
    'hola cómo estás te cuento que hoy fui al supermercado y gasté 3500 pesos',
    [['gasto', 3500, /^supermercado$/i]],
  ],
  ['oye anótame ahí que pagué 800 pesos de la guagua de los niños', [['gasto', 800, /guagua/i]]],
  [
    'hola Koontar hoy compré una empanada en 60 pesos y un jugo en 50',
    [
      ['gasto', 60, /^empanada$/i],
      ['gasto', 50, /^jugo$/i],
    ],
  ],
  ['mira ve se me fueron 1200 pesos en gasolina hoy', [['gasto', 1200, /^gasolina$/i]]],
  ['bueno este hoy en la mañana desayuné y me gasté como 250 pesos', [['gasto', 250, /desayun/i]]],
  [
    'tuve que pagar 4500 del mecánico porque se me dañó el carro',
    [['gasto', 4500, /^mec[aá]nico$/i]],
  ],
  [
    'fui a la farmacia y compré unas pastillas que me costaron 680 pesos',
    [['gasto', 680, /pastillas|farmacia/i]],
  ],
  ['ay manita tú no me vas a creer gasté 2000 pesos en el salón', [['gasto', 2000, /^sal[oó]n$/i]]],
  ['dile que le pagué 1000 pesos a la señora que limpia', [['gasto', 1000, /se[nñ]ora/i]]],
  ['hoy me cayó la quincena 18500 pesos', [['ingreso', 18500, /quincena/i]]],
  [
    'mira ya me depositaron en el banco fueron 32000 pesos del sueldo',
    [['ingreso', 32000, /sueldo/i]],
  ],
  ['mi hermana me mandó 100 dólares', [['ingreso', 100, /hermana/i]]],
  [
    'mi hermano me prestó 2000 pesos ayer',
    [['le_debo', 2000, undefined, { persona: /hermano/i, fecha: '2026-12-27' }]],
  ],
  [
    'Pedro me debe 1500 pesos de la cena del sábado',
    [['me_deben', 1500, /cena/i, { persona: /^Pedro$/ }]],
  ],
  [
    'le presté a Juan 500 pesos para el pasaje',
    [['me_deben', 500, undefined, { persona: /^Juan$/ }]],
  ],
  ['le debo 3000 pesos a mi cuñado', [['le_debo', 3000, undefined, { persona: /cu[nñ]ado/i }]]],
  ['hoy pagué la casa son 15000 pesos', [['gasto', 15000, /^casa$/i]]],
  ['el almuerzo me salió en 350', [['gasto', 350, /^almuerzo$/i]]],
  ['compré en la sirena 4230 pesos', [['gasto', 4230, /sirena/i]]],
  ['llené el tanque con 2500 pesos', [['gasto', 2500, /tanque/i]]],
  ['eché 1000 pesos de gasolina en la total', [['gasto', 1000, /gasolina/i]]],
  ['pedí un uber que me salió en 340 pesos', [['gasto', 340, /uber/i]]],
  [
    'una pizza de 900 pesos con los muchachos anoche',
    [['gasto', 900, /pizza/i, { fecha: '2026-12-27' }]],
  ],
  ['recargué el teléfono con 200 pesos', [['gasto', 200, /tel[eé]fono|recarga/i]]],
  ['hice una recarga de 100 pesos', [['gasto', 100, /recarga/i]]],
  ['me compré unos tenis en 3800', [['gasto', 3800, /^tenis$/i]]],
  ['le di 500 pesos a mi mamá', [['gasto', 500, /mam[aá]/i]]],
  ['le mandé 2000 a mi mamá para la compra', [['gasto', 2000, /compra|mam[aá]/i]]],
  ['cobré 5000 de un trabajito que hice', [['ingreso', 5000, /trabajito/i]]],
  ['vendí un celular en 7000 pesos', [['ingreso', 7000, /celular/i]]],
  ['gasté 500 perdón 600 en el almuerzo', [['gasto', 600, /^almuerzo$/i]]],
  ['gasté 500 de comida no perdón fueron 600', [['gasto', 600, /^comida$/i]]],
  ['pagué 1200 de luz digo 1300', [['gasto', 1300, /^luz$/i]]],
  ['fueron 800 no 850 pesos de farmacia', [['gasto', 850, /farmacia/i]]],
  ['compré pan en 100 pesos mentira 150', [['gasto', 150, /^pan$/i]]],
  [
    'hoy desayuné 150 luego almorcé 300 y en la noche cené 450',
    [
      ['gasto', 150, /desayun/i],
      ['gasto', 300, /alm[uo]/i],
      ['gasto', 450, /cen[aeé]/i],
    ],
  ],
  [
    'mira hoy gasté 300 en pasaje 250 en el almuerzo y 100 en una botella de agua',
    [
      ['gasto', 300, /^pasaje$/i],
      ['gasto', 250, /^almuerzo$/i],
      ['gasto', 100, /agua/i],
    ],
  ],
  [
    'ayer compré arroz 400 habichuela 120 y pollo 350',
    [
      ['gasto', 400, /^arroz$/i, { fecha: '2026-12-27' }],
      ['gasto', 120, /^habichuela$/i],
      ['gasto', 350, /^pollo$/i],
    ],
  ],
  [
    'pagué el internet 1800 la luz 2100 y el agua 300',
    [
      ['gasto', 1800, /^internet$/i],
      ['gasto', 2100, /^luz$/i],
      ['gasto', 300, /^agua$/i],
    ],
  ],
  [
    'me pagaron 20000 y de ahí pagué 8000 del alquiler',
    [
      ['ingreso', 20000],
      ['gasto', 8000, /^alquiler$/i],
    ],
  ],
  [
    'hoy cobré 15000 le di 2000 a mi mamá y gasté 1500 en el súper',
    [
      ['ingreso', 15000],
      ['gasto', 2000, /mam[aá]/i],
      ['gasto', 1500, /s[uú]per/i],
    ],
  ],
  [
    'gasté 1000 pesos en total 600 de comida y 400 de gasolina',
    [
      ['gasto', 600, /^comida$/i],
      ['gasto', 400, /^gasolina$/i],
    ],
  ],
  ['gasté mil doscientos cincuenta en la ferretería', [['gasto', 1250, /^ferreter[ií]a$/i]]],
  ['pagué tres mil quinientos del colegio', [['gasto', 3500, /^colegio$/i]]],
  ['dos mil y pico de medicinas', [['gasto', 2000, /medicinas/i]]],
  ['quinientos cincuenta pesos en el colmado de don Luis', [['gasto', 550, /colmado/i]]],
  [
    'el viernes pasado gasté 1700 en una cena',
    [['gasto', 1700, /^cena$/i, { fecha: '2026-12-25' }]],
  ],
  ['antes de ayer compré gas por 1100 pesos', [['gasto', 1100, /^gas$/i, { fecha: '2026-12-26' }]]],
  ['gasté 300 pesos en el salón y ya eso fue todo gracias', [['gasto', 300, /^sal[oó]n$/i]]],
  ['anota 450 de almuerzo por favor', [['gasto', 450, /^almuerzo$/i]]],
  ['ponme ahí 200 pesos de propina', [['gasto', 200, /^propina$/i]]],
  ['quiero registrar un gasto de 500 pesos en gasolina', [['gasto', 500, /^gasolina$/i]]],
  ['registra un ingreso de 3000 pesos por una venta', [['ingreso', 3000, /venta/i]]],
  ['necesito que me anotes 700 pesos que gasté en el dentista', [['gasto', 700, /^dentista$/i]]],
  [
    'hoy en el colmado compré leche pan y huevos todo me salió en 420 pesos',
    [['gasto', 420, /colmado|leche/i]],
  ],
  [
    'fuimos al cine y gastamos 1400 pesos entre las boletas y las palomitas',
    [['gasto', 1400, /cine|boletas/i]],
  ],
  ['se me fue un dineral hoy 5000 pesos en el mecánico', [['gasto', 5000, /mec[aá]nico/i]]],
  [
    'ok entonces hoy pagué la universidad que son 12000 pesos con la tarjeta visa',
    [['gasto', 12000, /^universidad$/i, { cuenta: 'visa' }]],
  ],
  ['pagué 5000 pesos a la tarjeta', [['pago_deuda', 5000]]],
  ['aboné 5000 a la visa popular', [['pago_deuda', 5000]]],
  ['retiré 2000 pesos del cajero del popular', [['transferencia', 2000]]],
  ['transferí 4000 pesos a mi cuenta de ahorro', [['transferencia', 4000]]],
  ['le transferí 1500 a Carlos por el corte de pelo', [['gasto', 1500, /corte de pelo|Carlos/i]]],
  ['me gasté un dinero hoy', []],
  ['el doctor me cobró 2500 pesos por la consulta', [['gasto', 2500, /consulta|doctor/i]]],
  ['me regalaron 1000 pesos por mi cumpleaños', [['ingreso', 1000, /cumplea/i]]],
  [
    'buenas tardes Koontar te informo que hoy gasté 750 pesos en la veterinaria',
    [['gasto', 750, /^veterinaria$/i]],
  ],
  ['mira loco hoy el carro me cogió 6000 pesos en el taller', [['gasto', 6000, /taller|carro/i]]],
  [
    'fui donde la doña y le compré tres empanadas que fueron 180 pesos',
    [['gasto', 180, /empanadas/i]],
  ],
  [
    'hoy almorcé en el comedor de la esquina y pagué 275',
    [['gasto', 275, /almor|almuerzo|comedor/i]],
  ],
  ['salí con mi novia al cine y gastamos 1800 pesos', [['gasto', 1800, /cine/i]]],
  ['compré los útiles del niño en 3400 pesos', [['gasto', 3400, /^[uú]tiles del ni[nñ]o$/i]]],
  [
    'papi te cuento que pagué la mensualidad del gimnasio 1500 pesos',
    [['gasto', 1500, /gimnasio/i]],
  ],
  ['pasé por el banco y saqué 5000 pesos del cajero', [['transferencia', 5000]]],
  ['me entraron 12000 pesos de un cliente', [['ingreso', 12000, /cliente/i]]],
  ['ya me pagaron la primera quincena 22000', [['ingreso', 22000, /quincena/i]]],
  ['mi tío me regaló 2000 pesos de navidad', [['ingreso', 2000, /navidad|t[ií]o/i]]],
  [
    'Carlos me debe 800 pesos desde la semana pasada',
    [['me_deben', 800, undefined, { persona: /^Carlos$/ }]],
  ],
  [
    'oye Miguel me debe 2500 que le presté para la gasolina',
    [['me_deben', 2500, undefined, { persona: /^Miguel$/ }]],
  ],
  ['le fié 300 pesos a la vecina', [['me_deben', 300, undefined, { persona: /vecina/i }]]],
  [
    'cogí prestado 5000 pesos de mi hermana',
    [['le_debo', 5000, undefined, { persona: /hermana/i }]],
  ],
  [
    'hoy en la mañana pagué 100 de pasaje y en la tarde otros 100',
    [
      ['gasto', 100, /pasaje/i],
      ['gasto', 100],
    ],
  ],
  [
    'gasolina 1500 lavado del carro 400 y el parqueo 100',
    [
      ['gasto', 1500, /^gasolina$/i],
      ['gasto', 400, /^lavado del carro$/i],
      ['gasto', 100, /^parqueo$/i],
    ],
  ],
  ['pagué 900 de la basura ay no perdón del agua', [['gasto', 900, /agua/i]]],
  ['gasté como 1100 no miento 1200 en el supermercado', [['gasto', 1200, /^supermercado$/i]]],
  ['compré un abanico por 2900 pesos en la plaza', [['gasto', 2900, /abanico/i]]],
  ['tuvimos que comprar un tanque de gas en 1250 pesos', [['gasto', 1250, /tanque de gas/i]]],
  ['dos cervezas a 200 pesos cada una', [['gasto', 400, /cervezas/i]]],
  [
    'hoy me gasté 350 en un plato del día y 60 en un refresco',
    [
      ['gasto', 350, /plato del d[ií]a/i],
      ['gasto', 60, /^refresco$/i],
    ],
  ],
  ['pagué Netflix 549 pesos', [['gasto', 549, /netflix/i]]],
  ['me cobraron 250 pesos de comisión en el banco', [['gasto', 250, /comisi[oó]n/i]]],
  [
    'anótame 200 del motoconcho y 500 que le di al parqueador',
    [
      ['gasto', 200, /^motoconcho$/i],
      ['gasto', 500, /parqueador/i],
    ],
  ],
  [
    'ayer en la noche pagué 2300 de la cena de aniversario',
    [['gasto', 2300, /^cena de aniversario$/i, { fecha: '2026-12-27' }]],
  ],
  [
    'el lunes pasado le compré un regalo a mi sobrina de 1500 pesos',
    [['gasto', 1500, /regalo/i, { fecha: '2026-12-21' }]],
  ],
  ['hoy deposité 10000 en mi cuenta de ahorro', [['transferencia', 10000]]],
  ['mandé 3000 pesos para mi casa', [['gasto', 3000, /casa/i]]],
  [
    'el corte de pelo me costó 400 pesos y la propina 50',
    [
      ['gasto', 400, /^corte de pelo$/i],
      ['gasto', 50, /^propina$/i],
    ],
  ],
  [
    'hola buenas mira fue que hoy gasté mucho dinero gasté 2000 en el súper 500 en la farmacia y 300 en taxi',
    [
      ['gasto', 2000, /^s[uú]per$/i],
      ['gasto', 500, /^farmacia$/i],
      ['gasto', 300, /^taxi$/i],
    ],
  ],
  ['entre la comida y el pasaje se me fueron 650 pesos', [['gasto', 650, /comida/i]]],
  ['hice el súper del mes me salió en 8500 pesos', [['gasto', 8500, /s[uú]per/i]]],
  ['tomé un taxi hasta el aeropuerto 1500 pesos', [['gasto', 1500, /taxi/i]]],
  ['cien pesos de pan', [['gasto', 100, /^pan$/i]]],
  ['cincuenta pesos de agua', [['gasto', 50, /^agua$/i]]],
  [
    'setecientos cincuenta de una pizza anoche',
    [['gasto', 750, /^pizza$/i, { fecha: '2026-12-27' }]],
  ],
  ['mañana tengo que pagar 3000 de la luz', [['gasto', 3000, /^luz$/i, { fecha: '2026-12-29' }]]],
  ['me gané 1000 pesos en la banca', [['ingreso', 1000, /banca/i]]],
  ['perdí 500 pesos en la banca', [['gasto', 500, /banca/i]]],
  ['pagué el préstamo 4500', [['gasto', 4500, /pr[eé]stamo/i]]],
  [
    'compré dos libras de pollo en 190 pesos y una funda de arroz en 350',
    [
      ['gasto', 190, /pollo/i],
      ['gasto', 350, /arroz/i],
    ],
  ],
  ['hoy no gasté nada', []],
  ['hola cómo tú estás', []],
  [
    'mi mamá me dio 1000 pesos y yo gasté 300 en el salón',
    [
      ['ingreso', 1000, /mam[aá]/i],
      ['gasto', 300, /^sal[oó]n$/i],
    ],
  ],
  ['le pagué a la muchacha 3000 pesos de la semana', [['gasto', 3000, /muchacha|semana/i]]],
  ['el seguro del carro son 2100 pesos ya lo pagué', [['gasto', 2100, /^seguro del carro$/i]]],
  [
    'puse 300 de gasolina y compré un aceite de 450',
    [
      ['gasto', 300, /^gasolina$/i],
      ['gasto', 450, /^aceite$/i],
    ],
  ],
  [
    'hoy me fui en uber que fueron 280 pesos y de vuelta en guagua 35 pesos',
    [
      ['gasto', 280, /uber/i],
      ['gasto', 35, /guagua/i],
    ],
  ],
  [
    'Hola, mi amor. Mira, hoy salí temprano y desayuné en la cafetería por 220 pesos. Después eché 1,000 pesos de gasolina y en la tarde pagué el internet que fueron 1,850. Ya, eso es todo.',
    [
      ['gasto', 220, /desayuno|cafeter/i],
      ['gasto', 1000, /^gasolina$/i],
      ['gasto', 1850, /^internet$/i],
    ],
  ],
  [
    'Oye, anota que le presté 2,000 pesos a mi primo Luis y que Ana me pagó 500.',
    [
      ['me_deben', 2000, undefined, { persona: /luis/i }],
      ['ingreso', 500, /ana/i],
    ],
  ],
  [
    'Gasté $350 en el almuerzo y $75 en un café.',
    [
      ['gasto', 350, /^almuerzo$/i],
      ['gasto', 75, /^café$/i],
    ],
  ],
  [
    'ayer fue un día caro gasté 1200 en comida 600 en uber y 2500 en una camisa',
    [
      ['gasto', 1200, /^comida$/i, { fecha: '2026-12-27' }],
      ['gasto', 600, /^uber$/i],
      ['gasto', 2500, /^camisa$/i],
    ],
  ],
  [
    'mira el sábado fui a la playa con los muchachos y gasté 2800 pesos y el domingo no gasté nada',
    [['gasto', 2800, /playa/i, { fecha: '2026-12-26' }]],
  ],
  [
    'hola soy yo de nuevo se me olvidó decirte que pagué 400 pesos del parqueo',
    [['gasto', 400, /^parqueo$/i]],
  ],
  [
    'cobré 30000 pesos hoy pagué 12000 de la casa 2500 de la luz y guardé 5000 en el ahorro',
    [
      ['ingreso', 30000],
      ['gasto', 12000, /^casa$/i],
      ['gasto', 2500, /^luz$/i],
      ['transferencia', 5000],
    ],
  ],
  [
    'pues nada que fui a la sirena e hice una compra de 3 mil 800 con la tarjeta',
    [['gasto', 3800, /sirena|compra/i, { cuenta: 'visa' }]],
  ],
  ['la factura del agua llegó en 430 y ya la pagué', [['gasto', 430, /agua/i]]],
  [
    'dame un momento a ver fueron 250 de la barbería y 50 que le dejé de propina',
    [
      ['gasto', 250, /^barber[ií]a$/i],
      ['gasto', 50, /propina/i],
    ],
  ],
  [
    'hoy compré en el colmado un pan de 50 una leche de 90 y unos huevos de 130',
    [
      ['gasto', 50, /pan/i],
      ['gasto', 90, /leche/i],
      ['gasto', 130, /huevos/i],
    ],
  ],
  [
    'me pagaron en la oficina 15500 y de una vez pagué 3000 de la tarjeta',
    [
      ['ingreso', 15500],
      ['pago_deuda', 3000],
    ],
  ],
  ['compré un celular en 18 mil pesos', [['gasto', 18000, /^celular$/i]]],
  [
    'quinientos de comida doscientos de pasaje y trescientos de recarga',
    [
      ['gasto', 500, /^comida$/i],
      ['gasto', 200, /^pasaje$/i],
      ['gasto', 300, /^recarga$/i],
    ],
  ],
  [
    'hoy pagué el colegio de la niña 6500 pesos en efectivo',
    [['gasto', 6500, /^colegio de la ni[nñ]a$/i, { cuenta: 'efectivo' }]],
  ],
  ['en el supermercado bravo gasté 2760 pesos', [['gasto', 2760, /bravo/i]]],
  ['gasté 1500 no 1500 no 1800 en el salón', [['gasto', 1800, /^sal[oó]n$/i]]],
  [
    'mi esposa gastó 900 pesos en la farmacia con mi tarjeta',
    [['gasto', 900, /farmacia/i, { pregunta: true }]],
  ],
  ['hoy vendí dos pares de tenis a 2500 pesos cada uno', [['ingreso', 5000, /tenis/i]]],
  ['le pagué a Juan los 1000 pesos que le debía', [['gasto', 1000, /juan/i]]],
  ['transferí a Carmen 2000 pesos del alquiler', [['gasto', 2000, /alquiler|carmen/i]]],
  ['me gasté en total 950 pesos hoy en la calle', [['gasto', 950, /calle/i]]],
  [
    'fueron 300 de concho 150 de agua y jugo en total 450 pesos',
    [
      ['gasto', 300, /^concho$/i],
      ['gasto', 150, /agua y jugo/i],
    ],
  ],
  [
    'tengo que pagar la tarjeta el 15 de enero son 4000 pesos',
    [['pago_deuda', 4000, undefined, { fecha: '2027-01-15' }]],
  ],
  [
    'hola cómo estás espero que bien mira te llamaba para decirte que compré el gas en 1150 pesos',
    [['gasto', 1150, /^gas$/i]],
  ],
  [
    'hola mi reina te mando esta nota para que sepas que hoy pagué la factura de la luz fueron 2780 pesos y también le puse 300 pesos de gasolina al motor',
    [
      ['gasto', 2780, /luz/i],
      ['gasto', 300, /gasolina/i],
    ],
  ],
  [
    'mira compré comida para los muchachos gasté como 1450 pesos en total',
    [['gasto', 1450, /comida/i]],
  ],
  ['hoy no fui al trabajo pero gasté 600 en medicina', [['gasto', 600, /^medicina$/i]]],
  ['el carro necesitaba gomas y pagué 9500 por las cuatro', [['gasto', 9500, /gomas|cuatro/i]]],
  ['mi jefe me adelantó 5000 pesos de la quincena', [['ingreso', 5000, /quincena|jefe/i]]],
  [
    'le di 200 al muchacho del delivery y 1100 de la comida',
    [
      ['gasto', 200, /delivery|muchacho/i],
      ['gasto', 1100, /^comida$/i],
    ],
  ],
  [
    'ok mira anoche salimos y yo pagué la cuenta 3200 pesos',
    [['gasto', 3200, /cuenta/i, { fecha: '2026-12-27' }]],
  ],
  [
    'compré un regalo de cumpleaños para mi mamá en 1800 y una tarjeta de 150',
    [
      ['gasto', 1800, /regalo/i],
      ['gasto', 150, /tarjeta/i],
    ],
  ],
  [
    'hoy fui al médico la consulta 1500 los análisis 2300 y las medicinas 980',
    [
      ['gasto', 1500, /consulta/i],
      ['gasto', 2300, /an[aá]lisis/i],
      ['gasto', 980, /medicinas/i],
    ],
  ],
  ['recibí una remesa de 200 dólares de mi hermana', [['ingreso', 200, /remesa|hermana/i]]],
  [
    'mira te digo lo que gasté hoy pasaje 70 desayuno 180 almuerzo 300 y pasaje 70',
    [
      ['gasto', 70, /^pasaje$/i],
      ['gasto', 180, /^desayuno$/i],
      ['gasto', 300, /^almuerzo$/i],
      ['gasto', 70, /^pasaje$/i],
    ],
  ],
  ['se me fue la luz y compré velas en 120 pesos', [['gasto', 120, /^velas$/i]]],
  ['ya yo pagué el cable son 1350 pesos mensuales', [['gasto', 1350, /cable/i]]],
  [
    'Yokasta me prestó 1000 pesos y yo le pago el viernes',
    [['le_debo', 1000, undefined, { persona: /yokasta/i }]],
  ],
  [
    'ayer le presté 700 pesos a mi vecino para el gas',
    [['me_deben', 700, undefined, { persona: /vecino/i, fecha: '2026-12-27' }]],
  ],
  ['pagué el alquiler de diciembre 14000', [['gasto', 14000, /alquiler/i]]],
  [
    'quería decirte que gasté mil pesos en el colmado y quinientos en la banca de lotería',
    [
      ['gasto', 1000, /^colmado$/i],
      ['gasto', 500, /banca/i],
    ],
  ],
  ['hice un pago de 2500 pesos a la tarjeta de crédito', [['pago_deuda', 2500]]],
  [
    'hoy gasté 150 pesos en café 90 en agua y 1000 en un pedido de pica pollo',
    [
      ['gasto', 150, /caf/i],
      ['gasto', 90, /agua/i],
      ['gasto', 1000, /pica pollo/i],
    ],
  ],
  ['uf que día me gasté 4000 pesos arreglando el inversor', [['gasto', 4000, /inversor/i]]],
];

describe('notas de voz', () => {
  it.each(NOTAS)('%s', (nota, esperado) => {
    const r = leer(nota);
    expect(r.map((b) => [b.tipo, Number(b.monto)])).toEqual(esperado.map(([t, m]) => [t, m]));
    esperado.forEach(([, , descripcion, x = {}], i) => {
      const b = r[i]!;
      if (descripcion) expect(b.descripcion).toMatch(descripcion);
      if (x.fecha) expect(b.fecha).toBe(x.fecha);
      if (x.persona) expect(b.persona).toMatch(x.persona);
      if (x.cuenta) expect(b.cuentaId).toBe(x.cuenta);
      expect(!!b.pregunta).toBe(!!x.pregunta);
    });
  });
});

describe('lo que se quita de una nota', () => {
  it.each([
    ['mira mi amor oye gasté 500 en pan', 'gasté 500 en pan'],
    ['500 de comida, muchas gracias', '500 de comida'],
    ['gasté 500 pesos, no, perdón, 600 pesos en pan', 'gasté 600 pesos en pan'],
    // Sin nada más que decir, no se deja en blanco.
    ['amor 500', 'amor 500'],
    ['este lunes 500 de pan', 'este lunes 500 de pan'],
    ['200 de ropa, 300 de pan, total 500', '200 de ropa, 300 de pan'],
    // No es la suma de los otros: es otro gasto.
    ['200 de ropa, 300 de pan, total 700', '200 de ropa, 300 de pan, total 700'],
  ])('%s', (t, r) => expect(sinCharla(t)).toBe(r));

  it('la corrección vale aunque llegue al seguir dictando', () => {
    expect(leer('gasté 500 de comida\nno perdón fueron 600').map((b) => b.monto)).toEqual([
      '600.00',
    ]);
  });

  it('un número de casa o de teléfono no es dinero; la casa y el teléfono que se pagan, sí', () => {
    expect(leer('pagué el teléfono 1500').map((b) => b.monto)).toEqual(['1500.00']);
    expect(leer('pagué la casa 12000').map((b) => b.monto)).toEqual(['12000.00']);
    expect(leer('500 de flores para la casa 12').map((b) => b.monto)).toEqual(['500.00']);
    expect(leer('pagué la factura no. 4521 de 800 pesos').map((b) => b.monto)).toEqual(['800.00']);
  });
});
