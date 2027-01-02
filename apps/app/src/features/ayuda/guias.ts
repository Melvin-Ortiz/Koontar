// Lo que explica cada campo cuando alguien toca su signo de pregunta: una frase y un ejemplo.
// Se escribe para quien nunca ha usado una app de dinero: sin siglas y sin dar nada por sabido.
import type { Guia } from '@/ui/componentes';

export const GUIAS = {
  // --- cuentas
  nombreCuenta: {
    texto: 'Como tú la llamas. Así la reconoces al anotar un gasto.',
    ejemplo: 'Nómina, La de ahorro, Mi cartera',
  },
  institucion: {
    texto:
      'El banco donde está. Sirve para reconocer sola la cuenta cuando traes un estado de cuenta.',
  },
  saldoHoy: {
    texto: 'Lo que hay ahora mismo. Míralo en la app de tu banco, o cuenta lo que tienes encima.',
    ejemplo: '12,450.75',
  },
  debesHoy: {
    texto: 'El balance que ves en la app del banco, contando lo que compraste después del corte.',
    ejemplo: '18,300',
  },
  paraGastar: {
    texto:
      'Enciéndelo si usas ese dinero en el día a día. Apágalo si es un ahorro que no quieres tocar.',
  },
  limite: {
    texto: 'Lo máximo que te deja gastar la tarjeta. Con eso te avisamos antes de pasarte.',
    ejemplo: '50,000',
  },
  corte: {
    texto: 'El día del mes en que el banco cierra tu estado y suma lo que gastaste.',
    ejemplo: 'Si dice "Fecha de corte: 20/11", escribe 20',
  },
  pago: {
    texto:
      'El último día para pagar sin intereses. Casi siempre son unos 20 días después del corte.',
    ejemplo: 'Si dice "Pagar antes del 15/12", escribe 15',
  },
  tasa: {
    texto: 'El interés que te cobran por año. Está en tu estado, cerca del final.',
    ejemplo: 'Si dice "Tasa anual 60 %", escribe 60',
  },
  tasaGana: {
    texto: 'El interés que te pagan por año. Está en el papel del certificado.',
    ejemplo: 'Si dice "8.5 % anual", escribe 8.5',
  },
  redito: {
    texto: 'Lo que te cobran cada mes por el dinero prestado, sin contar lo que abonas.',
    ejemplo: 'Por 10,000 pagas 500 al mes: escribe 5',
  },
  minimo: {
    texto: 'Qué parte de la deuda te piden como mínimo cada mes.',
    ejemplo: 'Debes 10,000 y te piden 500: escribe 5',
  },
  plazo: {
    texto: 'En cuántos meses se termina de pagar.',
    ejemplo: '5 años son 60 meses',
  },
  cuota: {
    texto: 'Lo que pagas cada mes. Si no la sabes, la calculamos con el monto, la tasa y el plazo.',
    ejemplo: '8,750',
  },
  retencion: {
    texto: 'Lo que el banco le descuenta a tus intereses para impuestos.',
    ejemplo: 'En República Dominicana suele ser 10',
  },
  principal: {
    texto: 'La cuenta que sale ya elegida cada vez que anotas algo.',
  },

  // --- anotar
  descripcion: {
    texto: 'Dónde fue o qué era. La próxima vez que lo escribas, la categoría se elige sola.',
    ejemplo: 'Colmado Don Pedro',
  },
  nota: { texto: 'Lo que quieras recordar después.', ejemplo: 'Lo pagué por mamá' },
  intereses: {
    texto: 'De lo que pagaste, la parte que no baja la deuda: intereses, mora o comisiones.',
    ejemplo: 'Pagaste 5,000 y 800 eran intereses: escribe 800',
  },
  tasaCambio: {
    texto: 'Cuánto vale una unidad de la otra moneda. Usa la de tu banco, no la de las noticias.',
    ejemplo: '60.50',
  },

  // --- plan
  objetivo: {
    texto: 'La cifra completa, no lo que apartarás cada mes: eso lo calculamos por ti.',
    ejemplo: 'Una nevera de 45,000: escribe 45,000',
  },
  paraCuando: {
    texto: 'Con una fecha te decimos cuánto apartar cada mes y si vas a tiempo.',
  },
  dondeGuardas: {
    texto:
      'Si el dinero sigue en tu cuenta de siempre, lo restamos de lo que puedes gastar. Si lo pasas a otra cuenta, elige esa.',
  },
  apartarAhora: {
    texto: 'Lo que ya juntaste para esto. No se mueve de tu cuenta, solo queda reservado.',
    ejemplo: '5,000',
  },
  presupuesto: {
    texto: 'Lo máximo que quieres gastar en el mes, con todo: casa, comida, transporte y salidas.',
    ejemplo: 'Si ganas 45,000 y quieres guardar 5,000: escribe 40,000',
  },
  ingresoMes: {
    texto: 'Todo lo que esperas recibir este mes: sueldo, ventas y remesas.',
    ejemplo: '45,000',
  },
  san: {
    texto: 'Un ahorro en grupo: todos ponen la misma cuota y en cada ronda le toca a uno.',
    ejemplo: '10 personas con 5,000: cuando te toca, recibes 50,000',
  },
  cuotaSan: {
    texto: 'Lo que pones tú en cada ronda, no el total que recibes.',
    ejemplo: '5,000',
  },
  rondaExtra: {
    texto: 'A veces quien organiza se queda una ronda por su trabajo, y todos pagan una cuota más.',
    ejemplo: '10 personas, 11 pagos: cada quien recibe 10 cuotas y una ronda es del organizador',
  },
  turno: { texto: 'En qué ronda te toca recibir. Los demás turnos solo pagas.' },
  sanEmpieza: {
    texto: 'Si ya va por la mitad, elige Ya empezó: di cuántas rondas van y sigues desde ahí.',
  },
  cuotasPagadas: {
    texto: 'Las que ya pagaste de este préstamo. Con eso la tabla empieza donde vas.',
    ejemplo: 'Vas por la 11: escribe 10',
  },
  organizo: { texto: 'Si tú recoges el dinero, puedes marcar quién pagó y quién falta.' },

  // --- pagos programados
  nombrePago: { texto: 'Lo que pagas o recibes cada vez.', ejemplo: 'Luz, alquiler, internet' },
  montoPago: {
    texto: 'Lo que pagas casi siempre. Si un mes cambia, lo corriges al confirmarlo.',
    ejemplo: '1,890',
  },
  hasta: {
    texto: 'Para lo que se acaba, como unas cuotas. Vacío, sigue hasta que lo borres.',
    ejemplo: 'La última cuota de la nevera',
  },

  // --- otras personas
  aQuien: { texto: 'A quien le prestaste. Guardamos su nombre para la próxima.', ejemplo: 'Rosa' },
  conQuien: {
    texto: 'Agrega a cada persona que comió o compró contigo. Tu parte se calcula sola.',
    ejemplo: 'Rosa, Pedro',
  },
  totalCuenta: {
    texto: 'Lo que pagaste completo, con lo tuyo y lo de los demás.',
    ejemplo: 'La cuenta fue de 3,000: escribe 3,000',
  },
  cuandoPaga: { texto: 'Si acordaron un día, te lo recordamos. No le avisamos a nadie más.' },

  // --- viajes
  presupuestoViaje: {
    texto:
      'Lo que piensas gastar allá, en la moneda del destino. Te decimos cuánto te queda por día.',
    ejemplo: '7 días con 100 al día: escribe 700',
  },

  // --- sueldo y regalía
  sueldo: {
    texto:
      'Lo que ganas en un mes completo, antes de los descuentos. Si cobras por quincena, suma las dos.',
    ejemplo: 'Dos quincenas de 17,500: escribe 35,000',
  },
  ganadoAnio: {
    texto: 'La suma de tus sueldos de enero a diciembre, sin horas extra, bonos ni propinas.',
    ejemplo: '12 meses de 35,000: escribe 420,000',
  },
  diaCobro: {
    texto: 'El día del mes en que te depositan. Si cae fin de semana, pon el de siempre.',
    ejemplo: '15 y 30',
  },
  espacio: {
    texto: 'El nombre de tu libreta en Koontar. Solo cambia cómo se llama.',
    ejemplo: 'Mis finanzas, La casa',
  },
  tipoGasto: {
    puntos: [
      ['Fijo', 'casi igual cada mes, como el alquiler.'],
      ['Del día a día', 'cambia, como la comida.'],
      ['Ahorro', 'lo que guardas.'],
    ],
  },
  extraDeuda: {
    texto:
      'Lo que pones además de tus cuotas. Va todo a la primera deuda. En un préstamo, pregunta si cobran por adelantar.',
    ejemplo: '1,000',
  },
  fechaLibre: {
    texto:
      'Elige cuándo quieres no deber nada y te decimos cuánto pagar al mes, si te alcanza y de dónde puede salir.',
  },
  gastosPrestamo: {
    texto: 'Lo que cobran por darte el préstamo: cierre, seguro o papeleo. Pregúntalo antes.',
    ejemplo: '3,500',
  },
  estrategia: {
    puntos: [
      ['La que más cobra', 'primero la de más interés. Pagas menos en total. Le dicen avalancha.'],
      ['La más pequeña', 'sales de una pronto y ves avances. Le dicen bola de nieve.'],
    ],
  },
  anioTrabajo: {
    texto: 'La regalía es lo que ganaste en el año, dividido entre 12. Elige lo que te pasó:',
    puntos: [
      ['Todo el año', 'trabajaste de enero a diciembre con el mismo sueldo.'],
      ['Una parte', 'entraste o saliste durante el año.'],
      ['Sueldo variable', 'te cambió el sueldo o cobras por comisión.'],
    ],
  },
  descuentosSueldo: {
    texto: 'Tu empresa los quita antes de pagarte, porque la ley lo manda.',
    puntos: [
      ['AFP', 'va a tu pensión, para cuando te retires.'],
      ['SFS', 'paga tu seguro médico.'],
      ['ISR', 'es el impuesto al sueldo. Solo lo paga quien pasa de cierto sueldo.'],
    ],
  },

  // --- cifras que se leen
  puedesGastar: {
    texto:
      'Lo que tienes, menos los pagos que vienen antes de que cobres y lo que apartaste para metas.',
    ejemplo: 'Tienes 20,000, viene la luz de 2,000 y apartaste 3,000: puedes gastar 15,000',
  },
  patrimonioNeto: {
    texto:
      'Lo que te quedaría si hoy pagaras todo lo que debes. Con un préstamo grande, sale negativo.',
    ejemplo: 'Tienes 100,000 y debes 30,000: tu patrimonio es 70,000',
  },
  estaTarjeta: {
    puntos: [
      ['Para no pagar intereses', 'lo que debías el día del corte. Págalo completo y a tiempo.'],
      ['Pago mínimo', 'evita la mora, pero por el resto te cobran intereses.'],
      ['Corte', 'el día en que el banco suma lo que gastaste en el mes.'],
    ],
  },
  amortizacion: {
    texto:
      'A dónde va cada cuota. Al principio casi todo es interés; al final, casi todo baja la deuda.',
    puntos: [
      ['Interés', 'lo que gana el banco por prestarte.'],
      ['Baja la deuda', 'lo que se descuenta de tu deuda. El banco le dice capital.'],
      ['Queda', 'lo que debes después de esa cuota.'],
    ],
  },
  rendimiento: {
    texto:
      'Lo que gana tu dinero en intereses. La retención es la parte que el banco quita para impuestos.',
  },
  valoraciones: {
    texto:
      'Cuánto vale hoy lo que tienes. Si cambia de precio, anota el nuevo y tu patrimonio se pone al día.',
    ejemplo: 'Tu carro valía 600,000 y hoy se vende en 540,000',
  },
  puntaje: {
    texto:
      'Una nota para ti, no para los bancos: mira tu ahorro, tu fondo, tus deudas, tus tarjetas y tu constancia.',
  },
  finDeMes: {
    texto:
      'Un estimado: lo que tienes, más lo que falta por entrar, menos tus pagos y lo que sueles gastar.',
  },
  tusDias: {
    texto: 'Cada cuadro es un día. Mientras más oscuro, más gastaste. Tócalo para ver cuánto.',
  },
  porCategoria: {
    texto: 'Le pones un límite a cada tipo de gasto, y aquí ves cuánto te queda de cada uno.',
    ejemplo: 'Comida con 10,000 y gastaste 6,000: disponible, 4,000',
  },
  arrastre: {
    texto: 'Lo que te sobre se suma al límite del mes que viene. Si te pasas, se resta.',
    ejemplo: 'Te sobraron 500 en comida: el otro mes tienes 500 más',
  },
  cierreMes: {
    texto:
      'Es decir que el mes está completo. Así nada cambia sin querer. Si faltó algo, lo reabres.',
  },

  // --- decisiones con interruptor
  transferir: {
    texto: 'Mover dinero entre tus propias cuentas. No es un gasto: sigue siendo tuyo.',
    ejemplo: 'Sacaste 2,000 del cajero: del banco a Efectivo',
  },
  pagarDeuda: {
    texto: 'Baja lo que debes y no cuenta otra vez como gasto: lo que compraste ya se contó.',
  },
  informal: {
    texto:
      'Te prestó una persona, no un banco, y cada mes le pagas un porcentaje hasta devolver lo prestado.',
    ejemplo: 'Te prestaron 10,000 y das 500 cada mes: el rédito es 5 %',
  },
  tuParte: {
    texto: 'De qué fue tu gasto. Lo de los demás no cuenta como gasto tuyo: te lo van a devolver.',
    ejemplo: 'Una cena entre cuatro: Salidas',
  },
  montoEnColumnas: {
    puntos: [
      ['Una columna con signo', 'todo va junto y lo que sale lleva un menos delante.'],
      ['Débito y crédito', 'lo que sale está en una columna y lo que entra en otra.'],
    ],
  },
  cuantoDetalle: {
    puntos: [
      ['Sencilla', 'lo que hace falta cada día.'],
      ['Completa', 'además tendencias, comparaciones y campos para afinar.'],
    ],
  },
  silencio: {
    texto: 'En esas horas no suena nada. Lo que llegue te espera en Avisos.',
    ejemplo: 'De 9 de la noche a 7 de la mañana',
  },
  clavePdf: {
    texto: 'Muchos bancos protegen el estado con una clave. Se usa aquí mismo y no se guarda.',
    ejemplo: 'Casi siempre es tu cédula sin guiones',
  },
} satisfies Record<string, Guia>;
