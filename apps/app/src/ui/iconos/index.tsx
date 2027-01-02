// Los iconos de Koontar, dibujados para Koontar. Dos familias (docs/sistema-de-diseno.md):
//   - principal, "Doblez": dos capas como la cinta del logo. Categorías, cuentas y secciones;
//   - secundaria, "Trazo": línea con un corte. Lo que se hace: buscar, borrar, volver.
// El nombre se guarda en la base (categorías) y se resuelve aquí. Regla: un icono no se repite en
// la misma pantalla para cosas distintas.
import type { Tinte } from '@koontar/tokens';
import { memo, useId } from 'react';
import Svg, { Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';

import { CENTRO, PRINCIPAL, type Doblez } from './principal';
import { SECUNDARIA, type Trazo } from './secundaria';

export type NombreIcono = keyof typeof PRINCIPAL | keyof typeof SECUNDARIA;
export const NOMBRES_ICONO = [
  ...Object.keys(PRINCIPAL),
  ...Object.keys(SECUNDARIA),
] as NombreIcono[];

export function esIcono(n: string): n is NombreIcono {
  return n in PRINCIPAL || n in SECUNDARIA;
}

/** `bold` engrosa el trazo de la familia secundaria. En la principal no cambia nada. */
export type PesoIcono = 'regular' | 'bold';

/** Aclara un color hacia el blanco: la luz que cae sobre la capa de delante. */
function luz(hex: string, cuanto: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const c = [1, 3, 5].map((k) => {
    const v = parseInt(hex.slice(k, k + 2), 16);
    return Math.round(v + (255 - v) * cuanto)
      .toString(16)
      .padStart(2, '0');
  });
  return `#${c.join('')}`;
}

function IconoBase({
  nombre,
  tamano = 22,
  color,
  peso = 'regular',
}: {
  nombre: NombreIcono | string;
  tamano?: number;
  color: string;
  peso?: PesoIcono;
}) {
  const id = `i${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  if (nombre in SECUNDARIA) {
    const s: Trazo = SECUNDARIA[nombre as keyof typeof SECUNDARIA];
    return (
      <Svg width={tamano} height={tamano} viewBox="0 0 24 24">
        {s.linea ? (
          <Path
            d={s.linea}
            fill="none"
            stroke={color}
            strokeWidth={peso === 'bold' ? 2.6 : 1.9}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}
        {s.punto ? <Path d={s.punto} fill={color} /> : null}
      </Svg>
    );
  }
  const cual = (nombre in PRINCIPAL ? nombre : 'tag') as keyof typeof PRINCIPAL;
  const i: Doblez = PRINCIPAL[cual];
  const [dx, dy] = CENTRO[cual] ?? [0, 0];
  const frente = typeof i.frente === 'string' ? [i.frente] : i.frente;
  // La luz se nota desde 20 px; más chico, un color plano se lee mejor.
  const conLuz = tamano >= 20;
  const relleno = conLuz ? `url(#${id})` : color;
  return (
    <Svg width={tamano} height={tamano} viewBox="0 0 24 24">
      {conLuz ? (
        <Defs>
          <LinearGradient id={id} x1="4" y1="1" x2="18" y2="23" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={luz(color, 0.26)} />
            <Stop offset="0.65" stopColor={color} />
          </LinearGradient>
        </Defs>
      ) : null}
      <G
        transform={
          i.gira || i.escala || dx || dy
            ? `translate(${12 + dx} ${12 + dy}) rotate(${i.gira ?? 0}) scale(${i.escala ?? 1}) translate(-12 -12)`
            : undefined
        }
      >
        <Path d={i.atras} fill={color} fillOpacity={0.42} fillRule="evenodd" />
        {frente.map((d, k) => (
          <Path key={k} d={d} fill={relleno} fillRule="evenodd" />
        ))}
      </G>
    </Svg>
  );
}

/** Un dibujo no cambia mientras no cambien su nombre, su tamaño o su color. */
export const Icono = memo(IconoBase);

const FAMILIAS: Record<Tinte, readonly NombreIcono[]> = {
  verde: [
    'basket',
    'shopping-cart',
    'plant',
    'leaf',
    'briefcase',
    'storefront',
    'chart-line-up',
    'piggy-bank',
    'coins',
    'hand-coins',
    'arrow-down',
    'trend-up',
    'seal-check',
    'check-circle',
  ],
  naranja: [
    'fork-knife',
    'coffee',
    'paw-print',
    'barbell',
    'users-three',
    'handshake',
    'hourglass',
    'arrow-up',
  ],
  azul: [
    'bus',
    'baby-bottle',
    'car',
    'gas-pump',
    'airplane',
    'shield-check',
    'target',
    'bank',
    'wallet',
    'transfer',
    'calendar',
    'list',
    'lock',
    'key',
    'fingerprint',
    'file-text',
    'info',
    'flag',
    'user-circle',
  ],
  violeta: [
    'house',
    'couch',
    'hammer',
    't-shirt',
    'church',
    'rocket',
    'graduation-cap',
    'book-open',
    'credit-card',
    'vault',
    'buildings',
    'repeat',
    'chart-pie',
    'chart-donut',
    'moon',
    'text-aa',
    'scales',
    'gear',
  ],
  ambar: [
    'lightning',
    'confetti',
    'trophy',
    'receipt',
    'bell',
    'star',
    'sun',
    'lightbulb',
    'note',
    'percent',
    'currency-dollar',
    'warning',
    'warning-circle',
  ],
  cian: [
    'drop',
    'wifi-high',
    'device-mobile',
    'laptop',
    'globe-hemisphere-west',
    'calculator',
    'gauge',
    'chart-bar',
    'money',
    'monitor',
    'envelope',
    'lifebuoy',
    'clipboard',
    'camera',
    'note-pencil',
    'question',
  ],
  rosa: [
    'first-aid',
    'pill',
    'scissors',
    'ticket',
    'hand-heart',
    'gift',
    'play-circle',
    'tag',
    'microphone',
    'trend-down',
  ],
};
const TINTES = new Map<string, Tinte>(
  Object.entries(FAMILIAS).flatMap(([tinte, iconos]) => iconos.map((i) => [i, tinte as Tinte])),
);

/** El color de la familia de una categoría, por su icono. Sin familia, va en gris. */
export function tinteDe(nombre: string): Tinte | undefined {
  return TINTES.get(nombre);
}

/** Iconos que se pueden elegir para una categoría o una meta. */
export const ICONOS_CATEGORIA: NombreIcono[] = [
  'basket',
  'shopping-cart',
  'bus',
  'gas-pump',
  'car',
  'house',
  'lightning',
  'drop',
  'wifi-high',
  'device-mobile',
  'graduation-cap',
  'book-open',
  'first-aid',
  'pill',
  'shield-check',
  'play-circle',
  'fork-knife',
  'coffee',
  'ticket',
  't-shirt',
  'scissors',
  'couch',
  'hammer',
  'plant',
  'hand-heart',
  'gift',
  'receipt',
  'paw-print',
  'baby-bottle',
  'barbell',
  'church',
  'airplane',
  'laptop',
  'briefcase',
  'storefront',
  'globe-hemisphere-west',
  'confetti',
  'chart-line-up',
  'piggy-bank',
  'target',
  'trophy',
  'rocket',
  'leaf',
  'handshake',
  'percent',
  'tag',
  'dots-three-circle',
];
