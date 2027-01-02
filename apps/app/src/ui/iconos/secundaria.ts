// La familia secundaria, "Trazo": una línea de puntas redondas con un corte a propósito y, donde
// cabe, un punto que la termina. Es la de lo que se hace: buscar, borrar, volver, copiar.
import { disco } from './formas';

export type Trazo = {
  /** Se dibuja con línea. */
  linea: string;
  /** Va lleno: el punto que cierra el trazo. */
  punto?: string;
};

export const SECUNDARIA = {
  /** El signo de pregunta de los campos: sin disco de fondo, para no competir con lo que se escribe. */
  ayuda: {
    linea: 'M20.6 15.4a9.2 9.2 0 1 1 .5-1.6M9.4 9.7a2.65 2.65 0 1 1 3.9 2.3c-.8.45-1.3 1-1.3 1.9',
    punto: disco(12, 16.7, 1.2),
  },
  search: {
    linea: 'M17.4 7.6a7.6 7.6 0 1 0 .4 5.6M16.4 16.4 21 21',
    punto: disco(18.2, 10.3, 0.01),
  },
  funnel: {
    linea: 'M3 7.5h8.2M18.4 7.5H21M3 16.5h2.6M12.8 16.5H21',
    punto: disco(14.8, 7.5, 2.7) + disco(9.2, 16.5, 2.7),
  },
  sliders: {
    linea: 'M6 3v6.4M6 17v4M12 3v2.4M12 13v8M18 3v8.4M18 19v2',
    punto: disco(6, 13.2, 2.3) + disco(12, 9.2, 2.3) + disco(18, 15.2, 2.3),
  },
  trash: {
    linea:
      'M3.6 6.6h16.8M8.8 6.4V5a2 2 0 0 1 2-2h2.4a2 2 0 0 1 2 2v1.4M5.8 10l.7 8.8a2.4 2.4 0 0 0 2.4 2.2h6.2a2.4 2.4 0 0 0 2.4-2.2L18.2 10M10.2 11.2v5.4M13.8 11.2v5.4',
  },
  pencil: {
    linea:
      'M13.6 6.2l4.2 4.2M9.4 19.2 4 20.4 5.2 15 15.8 4.4a2.2 2.2 0 0 1 3.1 0l.7.7a2.2 2.2 0 0 1 0 3.1L12.4 15.4M14.6 20.4h6',
  },
  copy: {
    linea:
      'M8.4 11.2a2.8 2.8 0 0 1 2.8-2.8h7a2.8 2.8 0 0 1 2.8 2.8v7a2.8 2.8 0 0 1-2.8 2.8h-7a2.8 2.8 0 0 1-2.8-2.8zM5 15.4a2.4 2.4 0 0 1-2-2.4V5.8A2.8 2.8 0 0 1 5.8 3H13a2.4 2.4 0 0 1 2.4 2M14.7 12.3v4.8M12.3 14.7h4.8',
  },
  external: {
    linea:
      'M14 3.6h6.4V10M20 4 11.6 12.4M10 5H6.4A2.8 2.8 0 0 0 3.6 7.8v9.8a2.8 2.8 0 0 0 2.8 2.8h9.8a2.8 2.8 0 0 0 2.8-2.8V14',
  },
  export: {
    linea: 'M12 15V3.4M7.8 7.2 12 3l4.2 4.2M4 13.8v3.6A3 3 0 0 0 7 20.4h10a3 3 0 0 0 3-3v-3.6',
  },
  upload: {
    linea: 'M12 15V3.4M7.8 7.2 12 3l4.2 4.2M4 13.8v3.6A3 3 0 0 0 7 20.4h10a3 3 0 0 0 3-3v-3.6',
  },
  download: {
    linea: 'M12 3v11.6M7.8 10.8 12 15l4.2-4.2M4 13.8v3.6A3 3 0 0 0 7 20.4h10a3 3 0 0 0 3-3v-3.6',
  },
  undo: { linea: 'M4 4.4v5.4h5.4M4.6 9.4A8.2 8.2 0 1 1 4 14.2', punto: disco(12, 12.6, 1.5) },
  'sign-out': {
    linea: 'M10.4 3.6H7a3 3 0 0 0-3 3v10.8a3 3 0 0 0 3 3h3.4M9.8 12h10.4M16.4 7.8 20.6 12l-4.2 4.2',
  },
  archive: {
    linea:
      'M3 4.8A1.3 1.3 0 0 1 4.3 3.5h15.4A1.3 1.3 0 0 1 21 4.8v2.4a1.3 1.3 0 0 1-1.3 1.3H4.3A1.3 1.3 0 0 1 3 7.2zM4.8 11.6v6a2.9 2.9 0 0 0 2.9 2.9h8.6a2.9 2.9 0 0 0 2.9-2.9v-6M10 13h4',
  },
  backspace: {
    linea:
      'M12.4 5H18a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H9.4a3 3 0 0 1-2.3-1.1L3.3 13.3a2 2 0 0 1 0-2.6l3.8-4.6A3 3 0 0 1 8.4 5.2M11.6 9.6l4.8 4.8M16.4 9.6l-4.8 4.8',
  },
  eye: {
    linea:
      'M19.6 9.2C21 10.7 21.8 12 21.8 12S18.2 18.8 12 18.8 2.2 12 2.2 12 5.8 5.2 12 5.2c1.7 0 3.2.5 4.5 1.2',
    punto: disco(12, 12, 3.2),
  },
  'eye-slash': {
    linea:
      'M3.6 3.6l16.8 16.8M9.4 5.6A9 9 0 0 1 12 5.2c6.2 0 9.8 6.8 9.8 6.8a17 17 0 0 1-2.5 3.4M14.9 18.3a9 9 0 0 1-2.9.5C5.8 18.8 2.2 12 2.2 12a17.4 17.4 0 0 1 3.6-4.5M9.7 10.3a2.9 2.9 0 0 0 4 4',
  },
  plus: { linea: 'M12 4.2v15.6M4.2 12h15.6' },
  minus: { linea: 'M4.2 12h15.6' },
  x: { linea: 'M5.8 5.8l12.4 12.4M18.2 5.8 5.8 18.2' },
  check: { linea: 'M4.4 12.8l5 5L19.6 6.8' },
  'arrow-right': { linea: 'M3.8 12h15.8M13.6 5.8l6.2 6.2-6.2 6.2' },
  'caret-right': { linea: 'M9 4.8 16.2 12 9 19.2' },
  'caret-left': { linea: 'M15 4.8 7.8 12l7.2 7.2' },
  'caret-down': { linea: 'M4.8 9l7.2 7.2L19.2 9' },
  'caret-up': { linea: 'M4.8 15l7.2-7.2L19.2 15' },
  'dots-three': { linea: '', punto: disco(5, 12, 1.9) + disco(12, 12, 1.9) + disco(19, 12, 1.9) },
  hash: { linea: 'M9.6 3.6 7.6 20.4M16.4 3.6l-2 16.8M4.4 8.8h16M3.6 15.2h16' },
  paperclip: {
    linea:
      'M20.4 11.4l-8.2 8.2a5.2 5.2 0 0 1-7.4-7.4l8.4-8.4a3.5 3.5 0 0 1 5 5l-8.3 8.2a1.7 1.7 0 0 1-2.5-2.4l6.8-6.8',
  },
  sidebar: {
    linea:
      'M9.4 4v16M12.6 4H6.2A3.2 3.2 0 0 0 3 7.2v9.6A3.2 3.2 0 0 0 6.2 20h11.6a3.2 3.2 0 0 0 3.2-3.2V7.2A3.2 3.2 0 0 0 17.8 4h-1.6',
  },
  stop: {
    linea: '',
    punto:
      'M8 5.2h8A2.8 2.8 0 0 1 18.8 8v8a2.8 2.8 0 0 1-2.8 2.8H8A2.8 2.8 0 0 1 5.2 16V8A2.8 2.8 0 0 1 8 5.2z',
  },
} as const satisfies Record<string, Trazo>;
