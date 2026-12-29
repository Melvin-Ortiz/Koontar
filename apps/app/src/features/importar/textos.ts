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
    'Revisa que no sea un resumen, o prueba con el Excel de tu banco.',
  ],
  excel_viejo: ['Es un Excel de formato antiguo', 'Guárdalo como .xlsx o CSV y elígelo de nuevo.'],
  formato_desconocido: [
    'No reconocemos este tipo de archivo',
    'Sirven PDF, Excel (.xlsx), CSV, OFX, texto y fotos.',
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
    ? { etiqueta: 'Comprobado. Tarjetas en pruebas.', comprobado: true }
    : {
        etiqueta: b.nivel === 'conocido' ? 'En pruebas' : 'En pruebas, por columnas',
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
