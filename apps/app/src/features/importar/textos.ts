// Lo que se le dice a la persona: por qué no se pudo leer un archivo y qué hacer, y qué tan
// comprobada está la lectura de su banco.
import type { Banco } from './lectura/bancos';
import type { MonedaEstado, MotivoFallo } from './lectura/tipos';
import type { Trato } from './preparar';

export const FALLOS: Record<
  Exclude<MotivoFallo, 'pide_clave' | 'clave_incorrecta'>,
  [string, string]
> = {
  vacio: ['El archivo está vacío', 'Descárgalo otra vez desde tu banco.'],
  sin_movimientos: [
    'No encontramos movimientos',
    'Revisa que sea el estado de cuenta y no un resumen. Si trae movimientos y no los vemos, prueba con el Excel o CSV de tu banco.',
  ],
  excel_viejo: [
    'Es un Excel de formato antiguo',
    'Ábrelo en Excel o Google Sheets, guárdalo como .xlsx o CSV y elígelo de nuevo.',
  ],
  formato_desconocido: [
    'No reconocemos este tipo de archivo',
    'Sirven PDF, Excel (.xlsx), CSV, OFX, texto y fotos.',
  ],
  danado: ['El archivo está dañado', 'No se puede abrir. Descárgalo otra vez desde tu banco.'],
  pagina_web: [
    'Esto no es el estado de cuenta',
    'Tu banco guardó una página de error en vez del estado. Vuelve a entrar a su página y descárgalo otra vez.',
  ],
  muy_grande: ['El archivo es demasiado grande', 'Descarga un periodo más corto, de un mes o dos.'],
  imagen_ilegible: [
    'No pudimos leer la imagen',
    'Prueba con una foto más cerca, derecha y con buena luz, o con el PDF original.',
  ],
  foto_heic: [
    'Tu navegador no abre fotos HEIC',
    'Guárdala como JPG o toma una captura de pantalla y elígela.',
  ],
  solo_en_la_web: [
    'Los PDF y las fotos se leen en la web',
    'Entra a Koontar desde tu navegador para importarlos. Aquí sirven Excel, CSV, OFX y texto.',
  ],
  lector_no_cargo: [
    'No se pudo cargar el lector',
    'Revisa tu conexión e inténtalo otra vez. El archivo no salió de tu equipo.',
  ],
};

export const NOMBRE_TRATO: Record<Trato, string> = {
  gasto: 'Gasto',
  ingreso: 'Ingreso',
  transferencia: 'Entre mis cuentas',
  pago_deuda: 'Pago de tarjeta o deuda',
  ajuste: 'Solo cambia el saldo',
};

export const NOMBRE_MONEDA: Record<MonedaEstado, string> = {
  DOP: 'pesos',
  USD: 'dólares',
  EUR: 'euros',
};

/** Qué se le dice sobre la lectura de su banco. Sin adornar lo que no se ha comprobado. */
export function estadoDeLectura(b: Banco): { etiqueta: string; comprobado: boolean } {
  return b.nivel === 'comprobado'
    ? { etiqueta: 'Cuentas comprobadas con estados reales. Tarjetas en pruebas.', comprobado: true }
    : {
        etiqueta:
          b.nivel === 'conocido'
            ? 'En pruebas. Conocemos su formato; falta comprobarlo con un estado real.'
            : 'En pruebas. Se lee por sus columnas; falta comprobarlo con un estado real.',
        comprobado: false,
      };
}

/** Dónde se descarga, solo de los bancos donde lo confirmamos en una guía. */
export const COMO_BAJAR: Partial<Record<string, string>> = {
  'do-banreservas':
    'En su página: Consulta, Cuentas, elige la cuenta, toca Consultar y luego exporta en CSV.',
  'do-popular':
    'En su página, en los movimientos de la cuenta, el ícono con la letra T descarga el archivo de texto.',
};
