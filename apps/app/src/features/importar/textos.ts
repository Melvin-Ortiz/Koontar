// Lo que se le dice a la persona: por qué no se pudo leer un archivo y qué hacer, y qué tan
// comprobada está la lectura de su banco.
import type { NivelLectura } from './lectura/bancos';
import type { MonedaEstado, MotivoFallo } from './lectura/tipos';
import type { Trato } from './preparar';

export const FALLOS: Record<
  Exclude<MotivoFallo, 'pide_clave' | 'clave_incorrecta'>,
  [string, string]
> = {
  vacio: ['El archivo está vacío', 'Descárgalo otra vez desde tu banco.'],
  sin_movimientos: [
    'No encontramos movimientos',
    'Revisa que no sea un resumen, o prueba con el Excel de tu banco.',
  ],
  excel_viejo: [
    'Es un Excel muy antiguo o con clave',
    'Ábrelo, guárdalo como .xlsx y elígelo de nuevo.',
  ],
  formato_desconocido: [
    'No reconocemos este tipo de archivo',
    'Sirven PDF, Excel, CSV, OFX, texto y fotos.',
  ],
  danado: ['El archivo está dañado', 'No se puede abrir. Descárgalo otra vez desde tu banco.'],
  pagina_web: [
    'Esto no es el estado de cuenta',
    'Descárgalo otra vez desde la página de tu banco.',
  ],
  muy_grande: ['El archivo es demasiado grande', 'Descarga un periodo más corto, de un mes o dos.'],
  imagen_ilegible: ['No pudimos leer la imagen', 'Prueba más cerca y con buena luz, o con el PDF.'],
  foto_heic: ['Tu navegador no abre fotos HEIC', 'Guárdala como JPG o usa una captura.'],
  solo_en_la_web: [
    'Los PDF y las fotos se leen en la web',
    'Ábrelos en tu navegador. Aquí sirven Excel, CSV y OFX.',
  ],
  lector_no_cargo: [
    'No se pudo cargar el lector',
    'Revisa tu conexión. El archivo no salió de tu equipo.',
  ],
};

export const NOMBRE_TRATO: Record<Trato, string> = {
  gasto: 'Gasto',
  ingreso: 'Ingreso',
  devolucion: 'Devolución',
  transferencia: 'Entre mis cuentas',
  pago_deuda: 'Pago de tarjeta o deuda',
  ajuste: 'Solo cambia el saldo',
};

export const NOMBRE_MONEDA: Record<MonedaEstado, string> = {
  DOP: 'pesos',
  USD: 'dólares',
  EUR: 'euros',
};

/** Los bancos, por lo que respalda su lectura. Sin adornar lo que no se ha comprobado. */
export const GRUPOS_DE_BANCOS: { titulo: string; pie?: string; niveles: NivelLectura[] }[] = [
  {
    titulo: 'Comprobados con estados reales',
    niveles: ['comprobado'],
  },
  {
    titulo: 'Con el formato que publica el banco',
    niveles: ['oficial'],
  },
  {
    titulo: 'Por sus columnas',
    pie: 'Fecha, descripción, débito, crédito y balance: todos traen lo mismo en distinto orden.',
    niveles: ['conocido', 'general'],
  },
];

/** Qué archivo suyo se probó, si hay algo que decir. */
export const QUE_LEE: Partial<Record<string, string>> = {
  'do-bhd': 'Cuentas, comprobadas. Tarjeta y Cuotas BHD, según su guía.',
  'do-scotiabank': 'Tarjeta, según su guía. Cuentas en PDF.',
  'do-apap': 'Histórico en Excel, según su guía. Ahorros en PDF.',
  'do-popular': 'Cuentas en PDF y CSV.',
  'do-banreservas': 'Cuentas en CSV y PDF.',
  'do-santacruz': 'Cuentas en CSV y PDF.',
  'do-qik': 'Cuenta y tarjeta en PDF.',
  'do-lafise': 'Tarjeta en pesos y dólares.',
};

/** Dónde se descarga, solo de los bancos donde lo confirmamos en una guía. */
export const COMO_BAJAR: Partial<Record<string, string[]>> = {
  'do-bhd': [
    'Entra a Internet Banking o Móvil Banking BHD.',
    'Busca los estados de cuenta, elige el mes y descárgalo.',
    'Si te llegó por correo, se abre con tu cédula sin guiones.',
  ],
  'do-banreservas': [
    'En TuBanco, entra a Consulta y luego a Cuentas.',
    'Elige la cuenta y toca Consultar.',
    'Exporta en CSV.',
  ],
  'do-popular': [
    'En Internet Banking, abre los movimientos de la cuenta.',
    'El ícono con la letra T descarga el archivo de texto.',
  ],
  'do-scotiabank': [
    'Entra a Scotia en Línea y abre tu cuenta o tarjeta.',
    'Descarga el estado del mes.',
    'En Safari, permite las ventanas emergentes para que se genere.',
  ],
  'do-apap': [
    'En APAP En Línea Empresas, entra a Transacciones y luego a Histórico transaccional.',
    'Toca el ícono de exportar y elige Excel.',
    'Lo que diga Fallido o En proceso no se importa.',
  ],
  'do-promerica': [
    'En Promerica Móvil RD, abre el producto y toca Más información.',
    'Toca Estado de cuenta y elige el mes.',
  ],
  'do-bdi': ['En BDI En Línea, entra a Consultas.', 'Abre Estados de Cuentas y elige el mes.'],
  'do-banesco': ['En Banesco Móvil, entra a Tus Finanzas.', 'Descarga el estado de cuenta.'],
};
