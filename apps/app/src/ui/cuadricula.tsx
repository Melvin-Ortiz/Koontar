// La cuadrícula de iconos para una categoría o una meta. Reparte las columnas según el ancho que
// hay: siempre llega de borde a borde, sin dejar un hueco al final de cada fila.
import { useState } from 'react';
import { View } from 'react-native';

import { primerasCon } from '@/lib/listas';

import { Enlace } from './componentes';
import { hapticos } from './hapticos';
import { Icono, ICONOS_CATEGORIA, tinteDe, type NombreIcono } from './iconos';
import { Tocable } from './movimiento';
import { usePlegable } from './plegable';
import { useTema } from './tema';

const AIRE = 8;
const MINIMO = 48;

export function CuadriculaIconos({
  valor,
  alCambiar,
  etiqueta,
  primero = [],
}: {
  valor: string;
  alCambiar: (v: NombreIcono) => void;
  etiqueta: string;
  /** Los que más pegan aquí: salen de primeros. */
  primero?: readonly NombreIcono[];
}) {
  const t = useTema();
  const [ancho, setAncho] = useState(0);
  const { caja, abierta: todos, cerrar, alternar } = usePlegable();
  const iconos = [...primero, ...ICONOS_CATEGORIA.filter((n) => !primero.includes(n))];
  const columnas = Math.max(5, Math.floor((ancho + AIRE) / (MINIMO + AIRE)));
  const lado =
    ancho > 0 ? Math.floor(((ancho - AIRE * (columnas - 1)) / columnas) * 100) / 100 : MINIMO;
  // Una sola fila, con el elegido dentro. Los demás salen con un toque.
  const visibles = todos
    ? iconos
    : primerasCon(
        iconos.map((id) => ({ id })),
        columnas,
        valor,
      ).map((x) => x.id);
  return (
    <View ref={caja} style={{ gap: AIRE }}>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={etiqueta}
        onLayout={(e) => setAncho(e.nativeEvent.layout.width)}
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: AIRE }}
      >
        {visibles.map((n) => {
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
                cerrar();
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
        })}
      </View>
      <Enlace
        etiqueta={todos ? 'Ver menos' : `Ver los ${iconos.length} íconos`}
        icono={todos ? 'caret-up' : 'caret-down'}
        alPresionar={alternar}
      />
    </View>
  );
}
