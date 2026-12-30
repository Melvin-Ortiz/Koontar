// Los avatares propios de Koontar: personas de traje y emblemas, dibujados con código para que
// pesen nada y se vean nítidos a cualquier tamaño. Sin rasgos en la cara: son un símbolo, no
// alguien. En el perfil se guarda solo la clave ("persona-3").

type Persona = {
  nombre: string;
  fondo: [string, string];
  piel: [string, string];
  pelo: string;
  /** Lo que va detrás de la cabeza y lo que va encima. */
  atras?: string;
  delante: string;
  ropa: 'corbata' | 'blusa' | 'abierta' | 'cuello';
  saco: [string, string];
  detalle: string;
  extra?: 'lentes' | 'barba' | 'aretes';
};

const PIEL = {
  clara: ['#F6D3BB', '#E9B797'],
  media: ['#E3AE87', '#CB8D63'],
  morena: ['#BF8259', '#A0653F'],
  oscura: ['#8A5638', '#6B3F27'],
} as const satisfies Record<string, [string, string]>;

const AZUL: [string, string] = ['#DCE8FF', '#9DBCF7'];
const CIELO: [string, string] = ['#D5F3FA', '#86CFE3'];
const VERDE: [string, string] = ['#D9F2E8', '#8CCDB4'];
const ARENA: [string, string] = ['#F5EBDC', '#DCC39B'];
const LILA: [string, string] = ['#E8E3FB', '#B7A9EC'];
const GRIS: [string, string] = ['#E9EDF4', '#B3BFD1'];

const MARINO: [string, string] = ['#24407F', '#12234F'];
const TINTA: [string, string] = ['#343D52', '#171C29'];
const PIZARRA: [string, string] = ['#5C6B86', '#3A465C'];
const PINO: [string, string] = ['#1F6B57', '#0F4437'];

const PERSONAS: Record<string, Persona> = {
  'persona-1': {
    nombre: 'Pelo corto y corbata azul',
    fondo: AZUL,
    piel: [...PIEL.media],
    pelo: '#2B211D',
    delante:
      '<path d="M31.5 41C28.5 26 36 16.5 49.5 16.5C62 16.5 68.5 26 64.5 41C64.2 36 63 32.5 60.5 30C53 31.5 44 30.5 38.5 26.500C35 30 32.5 34.5 31.5 41Z"/>',
    ropa: 'corbata',
    saco: MARINO,
    detalle: '#2F6BFF',
  },
  'persona-2': {
    nombre: 'Melena y saco oscuro',
    fondo: LILA,
    piel: [...PIEL.clara],
    pelo: '#4A2C1E',
    atras:
      '<path d="M48 14C32 14 26.5 26 27 40C27.3 52 25 60 22.5 66C31 72 65 72 73.5 66C71 60 68.7 52 69 40C69.5 26 64 14 48 14Z"/>',
    delante:
      '<path d="M32 42C31 28 38 19 48 19C58 19 65 28 64 42C62.5 36 60 31.5 55.5 27.500C49 32.5 39.5 35 34 35.500C33 37.5 32.5 39.5 32 42Z"/>',
    ropa: 'blusa',
    saco: TINTA,
    detalle: '#FFFFFF',
    extra: 'aretes',
  },
  'persona-3': {
    nombre: 'Barba y lentes',
    fondo: CIELO,
    piel: [...PIEL.morena],
    pelo: '#17120F',
    delante:
      '<path d="M32 38C30 24.5 37 17 48 17C59 17 66 24.5 64 38C63 33 61.5 30 59 28C52 26.5 44 26.5 37 28C34.5 30 33 33 32 38Z"/>',
    ropa: 'abierta',
    saco: PIZARRA,
    detalle: '#FFFFFF',
    extra: 'barba',
  },
  'persona-4': {
    nombre: 'Rizos y blusa clara',
    fondo: ARENA,
    piel: [...PIEL.oscura],
    pelo: '#1C1412',
    atras:
      '<circle cx="48" cy="30" r="21"/><circle cx="30" cy="35" r="10.5"/><circle cx="66" cy="35" r="10.5"/><circle cx="29.5" cy="47" r="8.5"/><circle cx="66.5" cy="47" r="8.5"/><circle cx="36" cy="18.5" r="9"/><circle cx="60" cy="18.5" r="9"/>',
    delante:
      '<path d="M33 38C32 28 39 21 48 21C57 21 64 28 63 38C61 33 58.5 30.5 55.5 29.500C52 31 49.5 29.5 48 28.500C46.5 29.5 44 31 40.5 29.500C37.5 30.5 35 33 33 38Z"/>',
    ropa: 'blusa',
    saco: PINO,
    detalle: '#FFF6E8',
  },
  'persona-5': {
    nombre: 'Canas y corbata vino',
    fondo: GRIS,
    piel: [...PIEL.clara],
    pelo: '#A7AFBC',
    delante:
      '<path d="M31.8 42C29.5 27.5 35 17.5 47 17C60 16.5 66.5 27 64.2 42C63.8 37.5 62.8 34 61 31.500C58 27 52 25 46 25.500C41.5 26 37 28.5 35 32C33.2 35 32.2 38 31.8 42Z"/>',
    ropa: 'corbata',
    saco: TINTA,
    detalle: '#8E2A3F',
    extra: 'lentes',
  },
  'persona-6': {
    nombre: 'Moño y cuello alto',
    fondo: VERDE,
    piel: [...PIEL.media],
    pelo: '#231815',
    atras:
      '<circle cx="48" cy="13.5" r="8.5"/><path d="M31 40C29 24 37 17 48 17C59 17 67 24 65 40Z"/>',
    delante:
      '<path d="M32 39.500C30.5 26 38 18.5 48 18.500C58 18.5 65.5 26 64 39.500C62.5 32 56.5 27 48 26.500C39.5 27 33.5 32 32 39.500Z"/>',
    ropa: 'cuello',
    saco: MARINO,
    detalle: '#F1F4FA',
    extra: 'aretes',
  },
  'persona-7': {
    nombre: 'Sin pelo y con barba',
    fondo: AZUL,
    piel: [...PIEL.oscura],
    pelo: '#15100E',
    delante: '',
    ropa: 'corbata',
    saco: PIZARRA,
    detalle: '#0E9F8E',
    extra: 'barba',
  },
  'persona-8': {
    nombre: 'Pelo lacio y lentes',
    fondo: CIELO,
    piel: [...PIEL.morena],
    pelo: '#120E10',
    atras:
      '<path d="M48 15C33.5 15 28 25 28 38L27 62C33 66 63 66 69 62L68 38C68 25 62.5 15 48 15Z"/>',
    delante:
      '<path d="M32 44C30.5 28.5 37 18.5 48 18.500C59 18.5 65.5 28.5 64 44C62 35.5 57 28.5 48.5 24C40 28.5 34 35.5 32 44Z"/>',
    ropa: 'blusa',
    saco: MARINO,
    detalle: '#E8F0FF',
    extra: 'lentes',
  },
};

/** Para quien no quiere una persona: formas sobre el azul de la marca. */
const EMBLEMAS: Record<string, { nombre: string; fondo: [string, string]; dibujo: string }> = {
  'emblema-1': {
    nombre: 'Barras que suben',
    fondo: ['#2A66F6', '#0B2A86'],
    dibujo:
      '<rect x="27" y="52" width="10" height="17" rx="3" fill="#fff" opacity=".55"/><rect x="43" y="41" width="10" height="28" rx="3" fill="#fff" opacity=".8"/><rect x="59" y="28" width="10" height="41" rx="3" fill="#6FE3F5"/>',
  },
  'emblema-2': {
    nombre: 'Montaña',
    fondo: ['#16304F', '#0A1526'],
    dibujo:
      '<path d="M20 68L42 34L55 54L61 45L76 68Z" fill="#fff" opacity=".28"/><path d="M30 68L48 30L66 68Z" fill="#fff" opacity=".9"/><path d="M48 30L41.5 43.700L46 47L49.5 43L55 46.800Z" fill="#7FB4FF"/>',
  },
  'emblema-3': {
    nombre: 'Brújula',
    fondo: ['#127A6B', '#073D39'],
    dibujo:
      '<circle cx="48" cy="48" r="23" fill="none" stroke="#fff" stroke-width="3" opacity=".45"/><path d="M59 37L52 52L44 44Z" fill="#fff"/><path d="M37 59L44 44L52 52Z" fill="#8FF0D6"/><circle cx="48" cy="48" r="2.6" fill="#073D39"/>',
  },
  'emblema-4': {
    nombre: 'Aros',
    fondo: ['#55607A', '#252C3D'],
    dibujo:
      '<circle cx="40" cy="48" r="14.5" fill="none" stroke="#fff" stroke-width="5" opacity=".92"/><circle cx="56" cy="48" r="14.5" fill="none" stroke="#8DB4FF" stroke-width="5"/><path d="M40 33.500A14.5 14.5 0 0 1 54.5 48" fill="none" stroke="#fff" stroke-width="5"/>',
  },
};

const ROPA: Record<Persona['ropa'], (d: string) => string> = {
  corbata: (d) =>
    `<path d="M37 65L48 84L59 65L54 61H42Z" fill="#fff"/><path d="M45 69.500H51L49.8 74L52.5 96H43.500L46.2 74Z" fill="${d}"/><path d="M37 65L33.5 70L45 96H48L38.5 66Z" fill="#000" opacity=".2"/><path d="M59 65L62.5 70L51 96H48L57.5 66Z" fill="#000" opacity=".2"/><path d="M42 61L48 70L41 73L37 65Z" fill="#fff"/><path d="M54 61L48 70L55 73L59 65Z" fill="#EEF2F9"/>`,
  abierta: (d) =>
    `<path d="M36 65L48 90L60 65L54 61H42Z" fill="${d}"/><path d="M43 62L48 73L53 62Z" fill="url(#p)"/><path d="M42 60.500L48 73L40.5 76L36 65Z" fill="#fff"/><path d="M54 60.500L48 73L55.5 76L60 65Z" fill="#E9EEF7"/><path d="M36 65L32.5 71L45 96H48L38 67Z" fill="#000" opacity=".2"/><path d="M60 65L63.5 71L51 96H48L58 67Z" fill="#000" opacity=".2"/>`,
  blusa: (d) =>
    `<path d="M36 66L48 92L60 66L54 62H42Z" fill="${d}"/><path d="M41.5 61L48 74L54.5 61Z" fill="url(#p)"/><path d="M37 65L32 74L40 76L47 96H48.500L39 67Z" fill="#000" opacity=".22"/><path d="M59 65L64 74L56 76L49 96H47.500L57 67Z" fill="#000" opacity=".22"/>`,
  cuello: (d) =>
    `<path d="M35 67L48 96L61 67L55 61H41Z" fill="${d}"/><path d="M40.5 57.500C45 60.5 51 60.5 55.5 57.500L56.5 66C51 69.5 45 69.5 39.5 66Z" fill="${d}"/><path d="M39.7 65C45 68.5 51 68.5 56.3 65L56.5 66.500C51 70 45 70 39.5 66.500Z" fill="#000" opacity=".1"/><path d="M36 66L31 75L39 77L46.5 96H48L38 68Z" fill="#000" opacity=".22"/><path d="M60 66L65 75L57 77L49.5 96H48L58 68Z" fill="#000" opacity=".22"/>`,
};

const EXTRA: Record<NonNullable<Persona['extra']>, (p: Persona) => string> = {
  lentes: () =>
    '<g fill="#fff" fill-opacity=".22" stroke="#1B2233" stroke-width="1.7"><rect x="35.5" y="37" width="10.6" height="8" rx="3.4"/><rect x="49.9" y="37" width="10.6" height="8" rx="3.4"/><path d="M46.1 40C47.3 39 48.7 39 49.9 40M35.5 40L32.5 39M60.5 40L63.5 39" fill="none"/></g>',
  barba: (p) =>
    `<path d="M32.3 38C32.6 42 33 44 34.5 46C38 47.5 41 46.5 43 45.800C46 44.8 50 44.8 53 45.800C55 46.5 58 47.5 61.5 46C63 44 63.4 42 63.7 38C65 50 59.5 60 48 60C36.5 60 31 50 32.3 38Z" fill="${p.pelo}"/><path d="M43.5 50C46 51.4 50 51.4 52.5 50" stroke="#fff" stroke-opacity=".5" stroke-width="1.3" fill="none" stroke-linecap="round"/>`,
  aretes: () =>
    '<circle cx="32.3" cy="47.5" r="1.7" fill="#F4D58A"/><circle cx="63.7" cy="47.5" r="1.7" fill="#F4D58A"/>',
};

const degradado = (id: string, [a, b]: [string, string], x2 = 0, y2 = 1) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;

function dibujarPersona(p: Persona): string {
  return (
    `<defs>${degradado('f', p.fondo, 0.6)}${degradado('p', p.piel, 0.7)}${degradado('s', p.saco)}</defs>` +
    `<rect width="96" height="96" fill="url(#f)"/>` +
    (p.atras ? `<g fill="${p.pelo}">${p.atras}</g>` : '') +
    // Hombros, cuello con su sombra y cabeza.
    `<path d="M11 96C11 78 24 70.5 38 66L42 61H54L58 66C72 70.5 85 78 85 96Z" fill="url(#s)"/>` +
    `<path d="M41 50H55V61.500C55 66 51 69 48 71C45 69 41 66 41 61.500Z" fill="url(#p)"/>` +
    `<path d="M41 53C45 58.5 51 58.5 55 53V59C51 62.5 45 62.5 41 59Z" fill="#000" opacity=".14"/>` +
    ROPA[p.ropa](p.detalle) +
    `<ellipse cx="32.5" cy="42" rx="2.6" ry="4" fill="${p.piel[1]}"/><ellipse cx="63.5" cy="42" rx="2.6" ry="4" fill="${p.piel[1]}"/>` +
    `<path d="M48 20C38 20 32.3 27.5 32.3 38C32.3 49 39 58 48 58C57 58 63.7 49 63.7 38C63.7 27.5 58 20 48 20Z" fill="url(#p)"/>` +
    (p.extra === 'barba' ? EXTRA.barba(p) : '') +
    `<g fill="${p.pelo}">${p.delante}</g>` +
    (p.extra && p.extra !== 'barba' ? EXTRA[p.extra](p) : '')
  );
}

export const AVATARES = [
  ...Object.entries(PERSONAS).map(([clave, p]) => ({ clave, nombre: p.nombre })),
  ...Object.entries(EMBLEMAS).map(([clave, e]) => ({ clave, nombre: e.nombre })),
];

/** El dibujo de un avatar como dirección de imagen, o null si la clave no existe. */
export function dibujoDe(clave: string): string | null {
  const persona = PERSONAS[clave];
  const emblema = EMBLEMAS[clave];
  const dentro = persona
    ? dibujarPersona(persona)
    : emblema
      ? `<defs>${degradado('f', emblema.fondo, 0.7)}</defs><rect width="96" height="96" fill="url(#f)"/>${emblema.dibujo}`
      : null;
  if (!dentro) return null;
  return `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">${dentro}</svg>`)}`;
}

/** Lo que el perfil guarda: una foto (ya recortada y pequeña) o la clave de un avatar. */
export function imagenDe(avatar: string | null | undefined): string | null {
  if (!avatar) return null;
  return avatar.startsWith('data:image/') ? avatar : dibujoDe(avatar);
}
