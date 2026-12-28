/**
 * Sistema de diseño de Koontar: la única fuente de colores, tipografía, espacios,
 * radios, sombras, movimiento y tamaños de ventana. Ninguna pantalla escribe un color.
 *
 * Paleta en tres capas (docs/sistema-de-diseno.md):
 *   - base: la tinta de la marca (azul marino del logo) y un azul de acción;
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
  sobreTinta: string;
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
  fondo: '#F5F7FA',
  superficie: '#FFFFFF',
  superficieAlt: '#EDF1F6',
  elevada: '#FFFFFF',
  texto: '#0D1626',
  textoSuave: '#465366',
  textoTenue: '#5A6678',
  borde: '#DCE2EA',
  bordeFuerte: '#8592A5',
  divisor: '#E8ECF2',
  primario: '#1A4FD6',
  primarioPresionado: '#143FAD',
  primarioSuave: '#E7EEFC',
  sobrePrimario: '#FFFFFF',
  tinta: '#0B1B3A',
  sobreTinta: '#FFFFFF',
  peligroSobreTinta: '#FFB4AB',
  acento: '#076B8A',
  entrada: '#0B7066',
  entradaSuave: '#E2F3F0',
  salida: '#0D1626',
  proyectado: '#076B8A',
  exito: '#13704A',
  exitoSuave: '#E3F4EA',
  aviso: '#8A4A00',
  avisoSuave: '#FFF2DB',
  peligro: '#B42318',
  peligroSuave: '#FDECEA',
  sobrePeligro: '#FFFFFF',
  velo: 'rgba(13, 22, 38, 0.42)',
  foco: '#1A4FD6',
  series: ['#1A4FD6', '#0B7066', '#C77A0A', '#0B7FA3', '#6B7A90', '#9A3D6E'],
};

export const oscuro: Paleta = {
  fondo: '#09101E',
  superficie: '#101A2C',
  superficieAlt: '#18233A',
  elevada: '#15203A',
  texto: '#EDF1F7',
  textoSuave: '#A8B3C5',
  textoTenue: '#8E9AAF',
  borde: '#25314A',
  bordeFuerte: '#5B6A88',
  divisor: '#1D283F',
  primario: '#7AA2FF',
  primarioPresionado: '#5A88F7',
  primarioSuave: '#16264B',
  sobrePrimario: '#09101E',
  tinta: '#1A2C55',
  sobreTinta: '#FFFFFF',
  peligroSobreTinta: '#FFB4AB',
  acento: '#4CC3E6',
  entrada: '#3CC8B4',
  entradaSuave: '#0E2C2B',
  salida: '#EDF1F7',
  proyectado: '#4CC3E6',
  exito: '#4BD995',
  exitoSuave: '#0F2C1F',
  aviso: '#F4B54A',
  avisoSuave: '#30240C',
  peligro: '#FF7B70',
  peligroSuave: '#381619',
  sobrePeligro: '#09101E',
  velo: 'rgba(0, 0, 0, 0.6)',
  foco: '#7AA2FF',
  series: ['#7AA2FF', '#3CC8B4', '#F4B54A', '#4CC3E6', '#97A4B9', '#E58AB7'],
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

export const radio = { sm: 6, md: 10, lg: 14, xl: 20, pildora: 999 } as const;

/** Familias cargadas en la app (Plus Jakarta Sans; lectura fácil: Atkinson Hyperlegible Next). */
export const familia = {
  normal: 'PlusJakartaSans_400Regular',
  media: 'PlusJakartaSans_500Medium',
  seminegrita: 'PlusJakartaSans_600SemiBold',
  negrita: 'PlusJakartaSans_700Bold',
} as const;

export const familiaLecturaFacil = {
  normal: 'AtkinsonHyperlegibleNext_400Regular',
  media: 'AtkinsonHyperlegibleNext_500Medium',
  seminegrita: 'AtkinsonHyperlegibleNext_600SemiBold',
  negrita: 'AtkinsonHyperlegibleNext_700Bold',
} as const;

export type Peso = keyof typeof familia;

/**
 * Escala cerrada de 8 roles de texto y 3 de cifras. Mínimo 12 px; cuerpo 16; campos 16.
 * Las cifras usan dígitos tabulares para que las columnas de dinero se alineen.
 */
export const tipo = {
  display: { tamano: 34, linea: 40, peso: 'negrita', espaciado: -0.6 },
  titulo: { tamano: 26, linea: 32, peso: 'negrita', espaciado: -0.4 },
  encabezado: { tamano: 20, linea: 26, peso: 'seminegrita', espaciado: -0.2 },
  subtitulo: { tamano: 17, linea: 24, peso: 'seminegrita', espaciado: 0 },
  cuerpo: { tamano: 16, linea: 24, peso: 'normal', espaciado: 0 },
  cuerpoFuerte: { tamano: 16, linea: 24, peso: 'seminegrita', espaciado: 0 },
  etiqueta: { tamano: 14, linea: 20, peso: 'media', espaciado: 0 },
  nota: { tamano: 13, linea: 18, peso: 'normal', espaciado: 0 },
  rotulo: { tamano: 12, linea: 16, peso: 'seminegrita', espaciado: 0.2 },
  cifraHeroe: { tamano: 44, linea: 50, peso: 'negrita', espaciado: -1 },
  cifraGrande: { tamano: 28, linea: 34, peso: 'negrita', espaciado: -0.5 },
  cifra: { tamano: 16, linea: 22, peso: 'seminegrita', espaciado: 0 },
} as const satisfies Record<
  string,
  { tamano: number; linea: number; peso: Peso; espaciado: number }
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

/** Sombra del botón flotante (la única sombra de la app). */
export const sombra = {
  flotanteWeb: '0 6px 16px rgba(13,22,38,0.22)',
  flotanteNativa: {
    elevation: 6,
    shadowColor: '#000000',
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
} as const;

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
