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
};

export const claro: Paleta = {
  fondo: '#EFF1F5',
  superficie: '#FFFFFF',
  superficieAlt: '#E9ECF2',
  elevada: '#FFFFFF',
  texto: '#0C1222',
  textoSuave: '#454E60',
  textoTenue: '#586174',
  borde: '#DDE1E9',
  bordeFuerte: '#7F899B',
  divisor: '#EDEFF4',
  primario: '#0A4BD4',
  primarioPresionado: '#083CAB',
  primarioSuave: '#E4ECFE',
  sobrePrimario: '#FFFFFF',
  tinta: '#0A1024',
  tintaAlta: '#1B2647',
  sobreTinta: '#FFFFFF',
  sobreTintaSuave: '#B9C3DA',
  tintaLinea: '#2C375A',
  accion: '#0C1222',
  accionPresionada: '#262F45',
  sobreAccion: '#FFFFFF',
  control: '#E6E9F0',
  controlPresionado: '#D8DDE7',
  cinta: ['#0033C4', '#0A6BF5', '#1FC8F2'],
  sobreCinta: '#FFFFFF',
  peligroSobreTinta: '#FFB4AB',
  acento: '#00617F',
  entrada: '#0A6B4F',
  entradaSuave: '#E0F3EB',
  salida: '#0C1222',
  proyectado: '#00617F',
  exito: '#0A6B4F',
  exitoSuave: '#E0F3EB',
  aviso: '#8A4600',
  avisoSuave: '#FFF0D9',
  peligro: '#B3261E',
  peligroSuave: '#FCEAE8',
  sobrePeligro: '#FFFFFF',
  velo: 'rgba(10, 16, 36, 0.46)',
  foco: '#0A4BD4',
  series: ['#0A4BD4', '#12A5D6', '#E08A1E', '#0A6B4F', '#7F899B', '#A33B6B'],
};

export const oscuro: Paleta = {
  fondo: '#070A12',
  superficie: '#121724',
  superficieAlt: '#1C2333',
  elevada: '#182030',
  texto: '#F1F4FA',
  textoSuave: '#B1BACB',
  textoTenue: '#939DB1',
  borde: '#262F42',
  bordeFuerte: '#64708A',
  divisor: '#1F2738',
  primario: '#84AEFF',
  primarioPresionado: '#6394F5',
  primarioSuave: '#16264F',
  sobrePrimario: '#070A12',
  tinta: '#14204A',
  tintaAlta: '#25377A',
  sobreTinta: '#FFFFFF',
  sobreTintaSuave: '#C3CEEA',
  tintaLinea: '#33447F',
  accion: '#F1F4FA',
  accionPresionada: '#CBD3E3',
  sobreAccion: '#0C1222',
  control: '#222A3C',
  controlPresionado: '#2E384E',
  cinta: ['#0A45DC', '#1B7BFA', '#35D3F5'],
  sobreCinta: '#FFFFFF',
  peligroSobreTinta: '#FFB4AB',
  acento: '#4CC3E6',
  entrada: '#46D3A0',
  entradaSuave: '#0D2D22',
  salida: '#F1F4FA',
  proyectado: '#4CC3E6',
  exito: '#46D3A0',
  exitoSuave: '#0D2D22',
  aviso: '#F6B653',
  avisoSuave: '#32250D',
  peligro: '#FF8478',
  peligroSuave: '#3A1719',
  sobrePeligro: '#070A12',
  velo: 'rgba(0, 0, 0, 0.64)',
  foco: '#84AEFF',
  series: ['#84AEFF', '#35D3F5', '#F6B653', '#46D3A0', '#939DB1', '#EC92BF'],
};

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
 * Escala cerrada de 9 roles de texto y 3 de cifras. Mínimo 13 px; cuerpo 17, como en el
 * teléfono. Las cifras usan dígitos tabulares para que las columnas de dinero se alineen.
 */
export const tipo = {
  display: { tamano: 36, linea: 42, peso: 'negrita', espaciado: -0.8, titular: true },
  titulo: { tamano: 29, linea: 35, peso: 'negrita', espaciado: -0.6, titular: true },
  encabezado: { tamano: 23, linea: 29, peso: 'seminegrita', espaciado: -0.3, titular: true },
  subtitulo: { tamano: 19, linea: 25, peso: 'seminegrita', espaciado: -0.2, titular: true },
  cuerpo: { tamano: 17, linea: 24, peso: 'normal', espaciado: -0.1, titular: false },
  cuerpoFuerte: { tamano: 17, linea: 24, peso: 'seminegrita', espaciado: -0.1, titular: false },
  etiqueta: { tamano: 15, linea: 21, peso: 'media', espaciado: 0, titular: false },
  nota: { tamano: 14, linea: 20, peso: 'normal', espaciado: 0, titular: false },
  rotulo: { tamano: 13, linea: 17, peso: 'seminegrita', espaciado: 0, titular: false },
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

/** Tamaños de ventana (ancho en px). */
export const ventana = { tablet: 600, escritorio: 1024, ancho: 1440 } as const;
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
  },
  oscuro: {
    tarjeta: 'inset 0px 1px 0px rgba(255, 255, 255, 0.05), 0px 12px 28px -16px rgba(0, 0, 0, 0.7)',
    tinta: 'inset 0px 1px 0px rgba(255, 255, 255, 0.12), 0px 20px 40px -20px rgba(0, 0, 0, 0.8)',
    control: 'inset 0px 1px 0px rgba(255, 255, 255, 0.07), 0px 2px 6px rgba(0, 0, 0, 0.35)',
    flotante: 'inset 0px 1px 0px rgba(255, 255, 255, 0.07), 0px 16px 40px -8px rgba(0, 0, 0, 0.8)',
    cinta: '0px 10px 22px -6px rgba(10, 69, 220, 0.6)',
    hoja: 'inset 0px 1px 0px rgba(255, 255, 255, 0.07), 0px -8px 48px rgba(0, 0, 0, 0.6)',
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
