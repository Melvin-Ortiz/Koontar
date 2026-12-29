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
    texto: 'El banco donde está. Sirve para reconocer sola la cuenta al importar un estado.',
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
    texto: 'Lo que ya tienes juntado para esto. Tu dinero no se mueve, solo se reserva.',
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
  turno: { texto: 'En qué ronda te toca recibir. Los demás turnos solo pagas.' },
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
    texto:
      'Fijo: casi igual cada mes, como el alquiler. Del día a día: cambia, como la comida. Ahorro: lo que guardas.',
  },
  extraDeuda: {
    texto:
      'Lo que puedes poner cada mes además de tus cuotas. Todo va a una sola deuda, la primera.',
    ejemplo: '1,000',
  },
  estrategia: {
    texto:
      'Avalancha: primero la que cobra más interés, y pagas menos. Bola de nieve: primero la más pequeña, y ves avances antes.',
  },
  clavePdf: {
    texto: 'Muchos bancos protegen el estado con una clave. Se usa aquí mismo y no se guarda.',
    ejemplo: 'Casi siempre es tu cédula sin guiones',
  },
} satisfies Record<string, Guia>;
