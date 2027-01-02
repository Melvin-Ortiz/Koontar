// Las preguntas de Ayuda: cómo se hace cada cosa, en dos o tres pasos, y un botón que lleva al
// sitio. Las palabras son otras formas de preguntar lo mismo, para que el buscador las encuentre.
import type { NombreIcono } from '@/ui/iconos';

export type Tema = {
  id: string;
  icono: NombreIcono;
  pregunta: string;
  pasos: string[];
  ir?: { etiqueta: string; ruta: string };
  palabras?: string;
};

export const TEMAS: { titulo: string; temas: Tema[] }[] = [
  {
    titulo: 'Anotar',
    temas: [
      {
        id: 'traer',
        icono: 'download',
        pregunta: 'Ya llevo mis cuentas en otro lado',
        pasos: [
          'Anota solo cómo está todo hoy: lo que tienes, lo que debes y lo que llevas juntado.',
          'Un préstamo, una meta o un SAN empezados siguen desde donde van.',
          'El pasado es opcional: puedes traerlo de tu banco.',
        ],
        ir: { etiqueta: 'Traer lo mío', ruta: '/traer' },
        palabras: 'empezar excel otra app cuaderno migrar pasar deuda empezada meta empezada mitad',
      },
      {
        id: 'gasto',
        icono: 'note-pencil',
        pregunta: '¿Cómo anoto un gasto?',
        pasos: [
          'Toca el botón azul con el signo de más.',
          'Escribe el monto y elige la categoría.',
          'Toca Guardar gasto.',
        ],
        ir: { etiqueta: 'Anotar uno', ruta: '/registrar' },
        palabras: 'registrar compra pagar agregar movimiento',
      },
      {
        id: 'dictar',
        icono: 'microphone',
        pregunta: '¿Cómo anoto hablando?',
        pasos: [
          'Toca el micrófono y cuéntalo como en una nota de voz: “gasté 500 en el colmado y 200 de pasaje”.',
          'Di cuánto fue y en qué. Si te equivocas, sigue: “no, perdón, 600”.',
          'Revisa lo que entendimos y guarda. Nada se guarda solo.',
        ],
        ir: { etiqueta: 'Probarlo', ruta: '/anotar?con=voz' },
        palabras: 'voz dictar microfono audio nota hablar rapido siri whatsapp',
      },
      {
        id: 'pegar',
        icono: 'clipboard',
        pregunta: '¿Qué puedo copiar y pegar?',
        pasos: [
          'El mensaje, la notificación o el correo de tu banco. También varios juntos.',
          'Una lista tuya, una cosa por línea: “pan 100”, “leche 90”.',
          'En Anótalo, toca Pegar. Los códigos de seguridad no se guardan.',
        ],
        ir: { etiqueta: 'Pegar algo', ruta: '/anotar' },
        palabras: 'copiar sms mensaje notificacion correo banco lista notas whatsapp',
      },
      {
        id: 'factura',
        icono: 'camera',
        pregunta: '¿A qué le puedo tomar foto?',
        pasos: [
          'A facturas, recibos, cotizaciones, la luz o el teléfono, y a una lista de gastos escrita a mano.',
          'De cerca y con luz, que se vea completa. Torcida o con sombra la arreglamos; borrosa, no.',
          'Si trae código QR, buscamos sus datos exactos en la DGII. La foto no se envía ni se guarda.',
        ],
        ir: { etiqueta: 'Tomar la foto', ruta: '/anotar?con=foto' },
        palabras:
          'foto factura recibo cotizacion lista escanear ocr qr camara itbis ncf pdf dgii luz telefono nomina',
      },
      {
        id: 'corregir',
        icono: 'pencil',
        pregunta: '¿Cómo corrijo o borro algo?',
        pasos: [
          'Entra a Movimientos y toca el que quieres cambiar.',
          'Usa el lápiz para corregirlo o el zafacón para borrarlo.',
          'Lo borrado espera 30 días en la papelera.',
        ],
        ir: { etiqueta: 'Ver movimientos', ruta: '/movimientos' },
        palabras: 'editar eliminar equivocacion papelera recuperar',
      },
      {
        id: 'transferir',
        icono: 'transfer',
        pregunta: 'Pasé dinero entre cuentas',
        pasos: [
          'En Registrar, elige Transferir.',
          'Di de dónde sale y a dónde va.',
          'No cuenta como gasto: sigue siendo tuyo.',
        ],
        ir: { etiqueta: 'Anotar la transferencia', ruta: '/registrar?tipo=transferencia' },
        palabras: 'mover cajero retiro deposito',
      },
      {
        id: 'banco',
        icono: 'bank',
        pregunta: '¿Cómo traigo lo de mi banco?',
        pasos: [
          'Descarga tu estado de cuenta desde la página del banco.',
          'En Movimientos, toca la flecha o «Traer del banco», y súbelo. Se lee en tu equipo, no se envía.',
          'Marca lo que quieres guardar.',
        ],
        ir: { etiqueta: 'Traer un estado de cuenta', ruta: '/importar' },
        palabras: 'importar pdf excel csv estado de cuenta importar bhd popular banreservas',
      },
    ],
  },
  {
    titulo: 'Tus cuentas',
    temas: [
      {
        id: 'cuadrar',
        icono: 'scales',
        pregunta: 'Mi saldo no coincide',
        pasos: [
          'Abre la cuenta en Cuentas y toca Corregir saldo.',
          'Escribe lo que hay de verdad.',
          'Koontar anota la diferencia como un ajuste, no como un gasto.',
        ],
        ir: { etiqueta: 'Ver mis cuentas', ruta: '/patrimonio' },
        palabras: 'cuadrar saldo mal ajuste diferencia no cuadra',
      },
      {
        id: 'tarjeta',
        icono: 'credit-card',
        pregunta: '¿Cómo llevo mi tarjeta?',
        pasos: [
          'Agrégala con su día de corte y su día de pago.',
          'Lo que compras con ella se anota como gasto ese día.',
          'Cuando la pagas, usa Pagar deuda: no se cuenta dos veces.',
        ],
        ir: { etiqueta: 'Agregar una cuenta', ruta: '/cuenta/nueva' },
        palabras: 'credito corte minimo intereses visa mastercard',
      },
      {
        id: 'me-deben',
        icono: 'hand-coins',
        pregunta: 'Le presté dinero a alguien',
        pasos: [
          'En Me deben, toca Anotar y escribe el nombre y el monto.',
          'Si dividieron una cuenta, usa Pagué por varios.',
          'Cuando te pague, tócalo y elige Me pagó.',
        ],
        ir: { etiqueta: 'Ir a Me deben', ruta: '/me-deben' },
        palabras: 'prestamo amigo dividir cuenta cobrar',
      },
      {
        id: 'dolares',
        icono: 'currency-dollar',
        pregunta: 'También tengo dólares',
        pasos: [
          'Crea una cuenta y elige su moneda.',
          'La tasa del día se pone sola; puedes usar la de tu banco.',
          'El total siempre sale en tu moneda.',
        ],
        ir: { etiqueta: 'Monedas y tasas', ruta: '/ajustes/monedas' },
        palabras: 'moneda euro tasa cambio usd',
      },
    ],
  },
  {
    titulo: 'Planear',
    temas: [
      {
        id: 'puedes',
        icono: 'gauge',
        pregunta: '¿Qué es "Puedes gastar"?',
        pasos: [
          'Sumamos lo que hay en tus cuentas del día a día.',
          'Restamos los pagos que vienen antes de que cobres y lo apartado en metas.',
          'Lo que queda, dividido entre los días, es lo que puedes gastar hoy.',
        ],
        palabras: 'disponible por dia comprometido inicio',
      },
      {
        id: 'limite',
        icono: 'chart-pie',
        pregunta: '¿Cómo limito mis gastos?',
        pasos: [
          'En Plan, escribe cuánto quieres gastar en total.',
          'Si quieres más control, repártelo por categorías.',
          'Te avisamos cuando llegues al 80 %.',
        ],
        ir: { etiqueta: 'Ir a Plan', ruta: '/plan' },
        palabras: 'presupuesto tope control',
      },
      {
        id: 'san',
        icono: 'users-three',
        pregunta: '¿Cómo anoto un SAN?',
        pasos: [
          'En Plan, toca Nuevo SAN.',
          'Pon la cuota, cuántos son y en qué ronda te toca.',
          'Si ya empezó, elige Ya empezó y di cuántas rondas van.',
          'Si el organizador se queda una ronda, dilo: todos pagan una cuota más.',
        ],
        ir: { etiqueta: 'Crear un SAN', ruta: '/san/nuevo' },
        palabras: 'ahorro grupo tanda sociedad cuota turno',
      },
      {
        id: 'fijos',
        icono: 'repeat',
        pregunta: '¿Cómo anoto un pago fijo?',
        pasos: [
          'Agrega cada uno con su monto y su fecha.',
          'El día que toca, llega para que lo confirmes.',
          'Ya se resta de lo que puedes gastar.',
        ],
        ir: { etiqueta: 'Pagos programados', ruta: '/recurrentes' },
        palabras: 'luz agua internet alquiler suscripcion netflix recurrente',
      },
    ],
  },
  {
    titulo: 'Privacidad y equipo',
    temas: [
      {
        id: 'ocultar',
        icono: 'eye-slash',
        pregunta: '¿Cómo escondo mis montos?',
        pasos: [
          'Toca el ojo al lado de la cifra grande: todo se cambia por puntos.',
          'Para que nadie abra la app, pon un PIN en Seguridad.',
        ],
        ir: { etiqueta: 'Poner un PIN', ruta: '/ajustes/seguridad' },
        palabras: 'esconder huella rostro bloqueo clave',
      },
      {
        id: 'instalar',
        icono: 'device-mobile',
        pregunta: '¿Cómo la instalo?',
        pasos: [
          'En iPhone: abre Koontar en Safari, toca Compartir y luego Agregar a Inicio.',
          'En Android o en tu computadora: ábrela en Chrome y toca Instalar.',
        ],
        ir: { etiqueta: 'Instalarla aquí', ruta: '/instalar' },
        palabras: 'instalar pantalla inicio icono descargar app',
      },
      {
        id: 'sin-internet',
        icono: 'wifi-slash',
        pregunta: '¿Funciona sin internet?',
        pasos: [
          'Sí, si ya entraste antes en ese equipo: ves lo último que cargó y puedes anotar.',
          'Lo anotado se guarda aunque cierres la app, y se envía solo al volver el internet.',
          'En iPhone se envía al abrir Koontar o al llegarte una notificación.',
        ],
        palabras: 'conexion offline datos',
      },
      {
        id: 'datos',
        icono: 'shield-check',
        pregunta: '¿Quién ve mis datos?',
        pasos: [
          'Solo tú. No los vendemos ni nos conectamos a tu banco.',
          'Puedes descargarlos o borrarlos cuando quieras.',
        ],
        ir: { etiqueta: 'Tus datos', ruta: '/ajustes/datos' },
        palabras: 'seguridad privacidad borrar cuenta exportar',
      },
    ],
  },
];

export const GLOSARIO: { palabra: string; dice: string }[] = [
  { palabra: 'Corte', dice: 'El día en que el banco cierra tu estado de la tarjeta.' },
  { palabra: 'Patrimonio', dice: 'Todo lo que tienes menos todo lo que debes.' },
  { palabra: 'Para tus pagos', dice: 'Dinero que tienes, pero ya le toca a un pago que viene.' },
  { palabra: 'Apartado', dice: 'Dinero que reservaste para una meta. Sigue en tu cuenta.' },
  { palabra: 'Ajuste', dice: 'La diferencia entre lo anotado y lo que hay de verdad.' },
  { palabra: 'Capital', dice: 'Lo que te prestaron, sin contar los intereses.' },
  { palabra: 'Amortización', dice: 'Ir bajando una deuda cuota a cuota.' },
  { palabra: 'Mora', dice: 'Lo que cobran de más por pagar tarde.' },
  { palabra: 'Regalía', dice: 'El sueldo doble: lo pagan a más tardar el 20 de diciembre.' },
  { palabra: 'SAN', dice: 'Un ahorro en grupo donde cada ronda le toca a uno.' },
  { palabra: 'Rédito', dice: 'El interés de un préstamo informal, casi siempre al mes.' },
];

const plano = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

/** Las preguntas que tienen todas las palabras buscadas, en su título, sus pasos o sus otras formas. */
export function buscarTemas(texto: string): Tema[] {
  const partes = plano(texto).split(/\s+/).filter(Boolean);
  if (partes.length === 0) return [];
  return TEMAS.flatMap((g) => g.temas).filter((x) => {
    const todo = plano([x.pregunta, ...x.pasos, x.palabras ?? ''].join(' '));
    return partes.every((p) => todo.includes(p));
  });
}
