// La cuadrícula de iconos para una categoría o una meta. Reparte las columnas según el ancho que
// hay: siempre llega de borde a borde, sin dejar un hueco al final de cada fila.
import { Etiqueta } from './componentes';
import { hapticos } from './hapticos';
import { Icono, ICONOS_CATEGORIA, tinteDe, type NombreIcono } from './iconos';
import { Tocable } from './movimiento';
import { RejillaPaginas } from './paginas';
import { useTema } from './tema';
import { useVentana } from './ventana';

const AIRE = 8;
const MINIMO = 48;

export function CuadriculaIconos({
  valor,
  alCambiar,
  etiqueta,
  primero = [],
  titulo,
}: {
  valor: string;
  alCambiar: (v: NombreIcono) => void;
  etiqueta: string;
  /** Los que más pegan aquí: salen de primeros. */
  primero?: readonly NombreIcono[];
  titulo: string;
}) {
  const t = useTema();
  const v = useVentana();
  const iconos = [...primero, ...ICONOS_CATEGORIA.filter((n) => !primero.includes(n))];
  return (
    <RejillaPaginas
      que="íconos"
      etiqueta={etiqueta}
      titulo={<Etiqueta>{titulo}</Etiqueta>}
      items={iconos}
      columnas={(ancho) => Math.max(5, Math.floor((ancho + AIRE) / (MINIMO + AIRE)))}
      filas={v.amplia ? 2 : 3}
      elegido={iconos.indexOf(valor as NombreIcono)}
      pintar={(n, lado) => {
        const activo = n === valor;
        const tinte = tinteDe(n);
        const [fondo, color] = tinte ? t.c.tintes[tinte] : [t.c.superficieAlt, t.c.textoSuave];
        return (
          <Tocable
            key={n}
            accessibilityRole="radio"
            accessibilityLabel={n.replace(/-/g, ' ')}
            aria-checked={activo}
            hundir={0.9}
            onPress={() => {
              hapticos.toque();
              alCambiar(n);
            }}
            estilo={{
              width: lado,
              height: Math.min(lado, 58),
              borderRadius: t.radio.md,
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 2,
              borderColor: activo ? color : 'transparent',
              boxShadow: activo ? undefined : t.sombra.control,
              backgroundColor: activo ? fondo : t.c.superficie,
            }}
          >
            <Icono nombre={n} tamano={26} color={color} />
          </Tocable>
        );
      }}
    />
  );
}
