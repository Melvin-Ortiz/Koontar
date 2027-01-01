/**
 * Sistema de diseño de Koontar: la única fuente de colores, tipografía, espacios,
 * radios, sombras, movimiento y tamaños de ventana. Ninguna pantalla escribe un color.
 *
 * Paleta en tres capas (docs/sistema-de-diseno.md):
 *   - base: la tinta (casi negra, para la tarjeta principal y los botones), el cobalto del
 *     logo para lo que se toca o está elegido, y la cinta: el degradado de la marca, que
 *     solo llevan el botón de registrar y la tarjeta principal;
 *   - semántica: fondo, superficie, texto, borde, primario, éxito, aviso, peligro;
 *   - dinero: entrada (verde azulado), salida (neutra, con signo), proyectado.
 * El gasto no es rojo: el rojo queda para problemas. Cada par texto/fondo está probado
 * en index.test.ts contra WCAG AA en claro y oscuro.
 */

export type Paleta = {
  fondo: string;
  superficie: string;
  superficieAlt: string;
  elevada: string;
  texto: string;
  textoSuave: string;
  textoTenue: string;
  borde: string;
  bordeFuerte: string;
  divisor: string;
  primario: string;
  primarioPresionado: string;
  primarioSuave: string;
  sobrePrimario: string;
  tinta: string;
  /** El borde de arriba de la tinta, donde le da la luz. */
  tintaAlta: string;
  sobreTinta: string;
  sobreTintaSuave: string;
  /** Líneas y pistas sobre la tinta. */
  tintaLinea: string;
  /** El botón principal: tinta en claro, casi blanco en oscuro. */
  accion: string;
  accionPresionada: string;
  sobreAccion: string;
  /** El botón secundario y las teclas. */
  control: string;
  controlPresionado: string;
  /** La opción elegida dentro de un control. */
  controlActivo: string;
  /** El degradado del logo, de oscuro a claro. Solo la marca lo usa. */
  cinta: readonly [string, string, string];
  sobreCinta: string;
  /** Una cifra negativa sobre la tinta (la tarjeta oscura de Inicio y Patrimonio). */
  peligroSobreTinta: string;
  acento: string;
  entrada: string;
  entradaSuave: string;
  salida: string;
  proyectado: string;
  exito: string;
  exitoSuave: string;
  aviso: string;
  avisoSuave: string;
  peligro: string;
  peligroSuave: string;
  sobrePeligro: string;
  velo: string;
  foco: string;
  /** Series de gráficos, en orden de uso. */
  series: readonly [string, string, string, string, string, string];
  /** El color de cada familia de categorías: [fondo del icono, icono]. Ayuda a reconocer, no a
   *  leer: el nombre siempre va al lado. */
  tintes: Readonly<Record<Tinte, readonly [string, string]>>;
  /** El fondo de las tarjetas de montos. Es la misma pieza en toda la app; Inicio y Patrimonio
   *  llevan su propio tono para saber dónde estás de un vistazo. */
  paneles: Readonly<Record<TonoPanel, Panel>>;
};

export type TonoPanel = 'inicio' | 'patrimonio' | 'viaje' | 'base';
/** [arriba, abajo, medio, luz, segunda luz]. El texto se lee sobre los tres primeros. */
export type Panel = readonly [string, string, string, string, string];

export type Tinte = 'azul' | 'cian' | 'verde' | 'ambar' | 'naranja' | 'rosa' | 'violeta';

export const claro: Paleta = {
  fondo: '#ECF0F7',
  superficie: '#FFFFFF',
  superficieAlt: '#E3E9F3',
  elevada: '#FFFFFF',
  texto: '#0C1222',
  textoSuave: '#3F495C',
  textoTenue: '#515B6F',
  borde: '#D5DCE8',
  bordeFuerte: '#76829A',
  divisor: '#E6EBF3',
  primario: '#0A4BD4',
  primarioPresionado: '#083CAB',
  primarioSuave: '#DCE7FF',
  sobrePrimario: '#FFFFFF',
  tinta: '#0A1024',
  tintaAlta: '#1B2647',
  sobreTinta: '#FFFFFF',
  sobreTintaSuave: '#CBD4E8',
  tintaLinea: '#2C375A',
  accion: '#0C1222',
  accionPresionada: '#262F45',
  sobreAccion: '#FFFFFF',
  control: '#DFE6F2',
  controlPresionado: '#CED8E8',
  controlActivo: '#FFFFFF',
  cinta: ['#0033C4', '#0A6BF5', '#1FC8F2'],
  sobreCinta: '#FFFFFF',
  peligroSobreTinta: '#FFB4AB',
  acento: '#005B78',
  entrada: '#08674B',
  entradaSuave: '#D5F1E5',
  salida: '#0C1222',
  proyectado: '#005B78',
  exito: '#08674B',
  exitoSuave: '#D5F1E5',
  aviso: '#844200',
  avisoSuave: '#FFEBCB',
  peligro: '#B3261E',
  peligroSuave: '#FBE1DE',
  sobrePeligro: '#FFFFFF',
  velo: 'rgba(10, 16, 36, 0.46)',
  foco: '#0A4BD4',
  series: ['#0A4BD4', '#0E93C0', '#C97512', '#08674B', '#76829A', '#A33B6B'],
  tintes: {
    azul: ['#DFE9FF', '#1D4FC4'],
    cian: ['#D3F0F7', '#04617A'],
    verde: ['#D9F2E4', '#0B6847'],
    ambar: ['#FFEFC2', '#7A5200'],
    naranja: ['#FFE5D3', '#9A3E08'],
    rosa: ['#FFE1EA', '#A82355'],
    violeta: ['#ECE4FF', '#6038BE'],
  },
  paneles: {
    inicio: ['#1A3DB8', '#0A1440', '#10267A', '#35D3F5', '#5B8CFF'],
    patrimonio: ['#0B5C66', '#06203A', '#084050', '#3FE0B4', '#35B6E8'],
    viaje: ['#53308F', '#1B1140', '#341F66', '#FFB27A', '#F07FA8'],
    base: ['#26345F', '#0E1630', '#182345', '#7FA8FF', '#8C9CD8'],
  },
};

export const oscuro: Paleta = {
  fondo: '#1A2236',
  superficie: '#27324B',
  superficieAlt: '#364463',
  elevada: '#2D3955',
  texto: '#F7F9FD',
  textoSuave: '#DCE3F0',
  textoTenue: '#C6D0E2',
  borde: '#435274',
  bordeFuerte: '#A0AECB',
  divisor: '#37435F',
  primario: '#A9C8FF',
  primarioPresionado: '#87B0FC',
  primarioSuave: '#2D4684',
  sobrePrimario: '#0B1222',
  tinta: '#1D3590',
  tintaAlta: '#2C4BB8',
  sobreTinta: '#FFFFFF',
  sobreTintaSuave: '#DCE5FA',
  tintaLinea: '#4A64BE',
  accion: '#EFF3FB',
  accionPresionada: '#D3DCEC',
  sobreAccion: '#0C1222',
  control: '#3B4A6B',
  controlPresionado: '#4B5C82',
  controlActivo: '#6276A3',
  cinta: ['#0A45DC', '#1B7BFA', '#35D3F5'],
  sobreCinta: '#FFFFFF',
  peligroSobreTinta: '#FFD0CA',
  acento: '#83DBF5',
  entrada: '#72E8BC',
  entradaSuave: '#1F4C42',
  salida: '#F7F9FD',
  proyectado: '#83DBF5',
  exito: '#72E8BC',
  exitoSuave: '#1F4C42',
  aviso: '#FFD080',
  avisoSuave: '#54431F',
  peligro: '#FFB6AE',
  peligroSuave: '#5C2D34',
  sobrePeligro: '#1C0B0C',
  velo: 'rgba(6, 10, 20, 0.62)',
  foco: '#A9C8FF',
  series: ['#8FB8FF', '#4FDBF7', '#FBCB74', '#6BE3B6', '#B6C1D6', '#F5AFD0'],
  tintes: {
    azul: ['#2F488A', '#C2D7FF'],
    cian: ['#1D5269', '#9AE6F9'],
    verde: ['#235546', '#93EDC8'],
    ambar: ['#5A4A22', '#FFDE9B'],
    naranja: ['#623E27', '#FFCEAE'],
    rosa: ['#63324B', '#FFC4DA'],
    violeta: ['#483B84', '#DACDFF'],
  },
  paneles: {
    inicio: ['#2850CE', '#182C86', '#1C3BB0', '#4FDBF7', '#7FA8FF'],
    patrimonio: ['#0C626E', '#0C3A5C', '#0D5469', '#5FF0C4', '#58C8F2'],
    viaje: ['#6339A6', '#2E1D63', '#46298A', '#FFC79A', '#FF9DBE'],
    base: ['#33478F', '#202E66', '#2A3B7C', '#8FB8FF', '#A9B8F5'],
  },
};

/**
 * El panel lateral es siempre de noche, con el tema claro y con el oscuro: una paleta oscura
 * tirando al azul del logo. `superficieAlt` es por donde pasa el ratón y `primarioSuave`, la
 * sección donde estás.
 */
export const lateral: Paleta = {
  ...oscuro,
  fondo: '#0B1534',
  superficie: '#13204A',
  superficieAlt: '#202F63',
  elevada: '#182654',
  textoSuave: '#D3DCF2',
  textoTenue: '#B7C4E4',
  borde: '#33457A',
  divisor: '#25345F',
  primarioSuave: '#273B74',
  control: '#223162',
  controlActivo: '#3D5296',
  // El botón de registrar: el azul de la marca, sin degradado, para que mande sin deslumbrar.
  accion: '#2F5BD3',
  sobreAccion: '#FFFFFF',
};

/** El fondo del panel lateral, de arriba abajo. */
export const fondoLateral = ['#13214D', '#0D1839', '#0A122D'] as const;

export const espacio = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
  enorme: 64,
} as const;

export const radio = { sm: 8, md: 14, lg: 20, xl: 28, pildora: 999 } as const;

/**
 * Dos letras con papeles fijos: Hanken Grotesk para leer (estrecha y clara: el nombre y el monto
 * caben en la misma fila) y Funnel Display para títulos y cifras grandes.
 */
export const familia = {
  normal: 'HankenGrotesk_400Regular',
  media: 'HankenGrotesk_500Medium',
  seminegrita: 'HankenGrotesk_600SemiBold',
  negrita: 'HankenGrotesk_700Bold',
} as const;

export const familiaTitular = {
  normal: 'FunnelDisplay_600SemiBold',
  media: 'FunnelDisplay_600SemiBold',
  seminegrita: 'FunnelDisplay_600SemiBold',
  negrita: 'FunnelDisplay_700Bold',
} as const;

export const familiaLecturaFacil = {
  normal: 'AtkinsonHyperlegibleNext_400Regular',
  media: 'AtkinsonHyperlegibleNext_500Medium',
  seminegrita: 'AtkinsonHyperlegibleNext_600SemiBold',
  negrita: 'AtkinsonHyperlegibleNext_700Bold',
} as const;

export type Peso = keyof typeof familia;

/**
 * Escala cerrada de 10 roles de texto y 3 de cifras. Mínimo 13 px; cuerpo 17, como en el
 * teléfono. El peso dice el nivel: negrita, el título de la pantalla y la cifra que manda;
 * seminegrita, los títulos de sección, los montos, la acción principal y lo elegido; media,
 * los nombres de los campos y los controles; normal, todo lo que se lee o se escribe. Las cifras usan dígitos tabulares para que las columnas de dinero se alineen.
 */
export const tipo = {
  display: { tamano: 36, linea: 42, peso: 'negrita', espaciado: -0.8, titular: true },
  titulo: { tamano: 29, linea: 35, peso: 'negrita', espaciado: -0.6, titular: true },
  encabezado: { tamano: 23, linea: 29, peso: 'seminegrita', espaciado: -0.3, titular: true },
  subtitulo: { tamano: 19, linea: 25, peso: 'seminegrita', espaciado: -0.2, titular: true },
  cuerpo: { tamano: 17, linea: 24, peso: 'normal', espaciado: -0.1, titular: false },
  cuerpoFuerte: { tamano: 17, linea: 24, peso: 'seminegrita', espaciado: -0.1, titular: false },
  etiqueta: { tamano: 15, linea: 21, peso: 'media', espaciado: 0, titular: false },
  apoyo: { tamano: 15, linea: 21, peso: 'normal', espaciado: 0, titular: false },
  nota: { tamano: 14, linea: 20, peso: 'normal', espaciado: 0, titular: false },
  rotulo: { tamano: 13, linea: 17, peso: 'media', espaciado: 0, titular: false },
  cifraHeroe: { tamano: 50, linea: 56, peso: 'negrita', espaciado: -0.9, titular: true },
  cifraGrande: { tamano: 31, linea: 37, peso: 'negrita', espaciado: -0.8, titular: true },
  cifra: { tamano: 17, linea: 24, peso: 'seminegrita', espaciado: -0.1, titular: false },
} as const satisfies Record<
  string,
  { tamano: number; linea: number; peso: Peso; espaciado: number; titular: boolean }
>;

export type RolTexto = keyof typeof tipo;
export const ROLES_CIFRA: readonly RolTexto[] = ['cifraHeroe', 'cifraGrande', 'cifra'];

/** Tres duraciones y una curva. Solo para cambios de estado; se respeta "reducir movimiento". */
export const movimiento = {
  rapido: 120,
  medio: 200,
  lento: 320,
  curva: [0.2, 0, 0, 1] as const,
} as const;

/**
 * Tamaños de ventana (ancho en px). Dos columnas de lectura piden 1100: con menos, la segunda
 * cortaba los nombres.
 */
export const ventana = { tablet: 600, escritorio: 1100, ancho: 1440 } as const;
export type ClaseVentana = 'telefono' | 'tablet' | 'escritorio' | 'ancho';

export function claseVentana(ancho: number): ClaseVentana {
  if (ancho >= ventana.ancho) return 'ancho';
  if (ancho >= ventana.escritorio) return 'escritorio';
  if (ancho >= ventana.tablet) return 'tablet';
  return 'telefono';
}

/** Objetivo táctil mínimo (WCAG 2.2: 24; Koontar usa 44 como Apple y Google). */
export const tactilMinimo = 44;

/**
 * Profundidad en tres alturas: la tarjeta sobre el fondo, lo que flota (la barra de abajo, el
 * botón de registrar) y lo que tapa la pantalla (hojas). En oscuro la luz viene de un filo
 * claro arriba, porque una sombra sobre negro no se ve.
 */
export const sombra = {
  claro: {
    tarjeta: '0px 1px 2px rgba(12, 18, 34, 0.05), 0px 10px 28px -14px rgba(12, 18, 34, 0.16)',
    tinta: '0px 2px 4px rgba(10, 16, 36, 0.14), 0px 22px 40px -20px rgba(10, 16, 36, 0.55)',
    control: '0px 1px 2px rgba(12, 18, 34, 0.12), 0px 2px 6px -1px rgba(12, 18, 34, 0.10)',
    flotante: '0px 2px 6px rgba(12, 18, 34, 0.06), 0px 16px 40px -10px rgba(12, 18, 34, 0.26)',
    cinta: '0px 2px 4px rgba(0, 51, 196, 0.24), 0px 10px 20px -6px rgba(0, 51, 196, 0.48)',
    hoja: '0px -8px 48px rgba(10, 16, 36, 0.18)',
    ficha: 'inset 0px 0px 0px 1px rgba(12, 18, 34, 0.045), 0px 1px 2px rgba(12, 18, 34, 0.06)',
    hundida: 'inset 0px 1px 2px rgba(12, 18, 34, 0.10)',
  },
  oscuro: {
    tarjeta:
      'inset 0px 1px 0px rgba(255, 255, 255, 0.07), 0px 12px 28px -16px rgba(6, 10, 20, 0.6)',
    tinta: 'inset 0px 1px 0px rgba(255, 255, 255, 0.12), 0px 20px 40px -20px rgba(6, 10, 20, 0.7)',
    control: 'inset 0px 1px 0px rgba(255, 255, 255, 0.07), 0px 2px 6px rgba(0, 0, 0, 0.35)',
    flotante:
      'inset 0px 1px 0px rgba(255, 255, 255, 0.07), 0px 16px 40px -8px rgba(6, 10, 20, 0.7)',
    cinta: '0px 10px 22px -6px rgba(10, 69, 220, 0.6)',
    hoja: 'inset 0px 1px 0px rgba(255, 255, 255, 0.07), 0px -8px 48px rgba(0, 0, 0, 0.6)',
    ficha: 'inset 0px 0px 0px 1px rgba(255, 255, 255, 0.07), 0px 1px 2px rgba(6, 10, 20, 0.25)',
    hundida: 'inset 0px 1px 2px rgba(6, 10, 20, 0.30)',
  },
} as const;
export type Sombras = Record<keyof (typeof sombra)['claro'], string>;

/** Ancho máximo, solo para texto largo y formularios. Las pantallas de datos van a todo el ancho. */
export const anchoLectura = 680;
export const anchoFormulario = 560;

// ------------------------------------------------------------------ contraste

function canal(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminancia(hex: string): number {
  const n = hex.replace('#', '');
  const r = parseInt(n.slice(0, 2), 16);
  const g = parseInt(n.slice(2, 4), 16);
  const b = parseInt(n.slice(4, 6), 16);
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
}

export function contraste(a: string, b: string): number {
  const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

/** Simula deuteranopía (la forma más común de daltonismo) para probar entrada vs. peligro. */
export function deuteranopia(hex: string): string {
  const n = hex.replace('#', '');
  const r = parseInt(n.slice(0, 2), 16);
  const g = parseInt(n.slice(2, 4), 16);
  const b = parseInt(n.slice(4, 6), 16);
  const R = 0.625 * r + 0.375 * g;
  const G = 0.7 * r + 0.3 * g;
  const B = 0.3 * g + 0.7 * b;
  const h = (v: number) =>
    Math.round(Math.min(255, Math.max(0, v)))
      .toString(16)
      .padStart(2, '0');
  return `#${h(R)}${h(G)}${h(B)}`;
}
