// La cuadrícula de iconos para una categoría o una meta. Reparte las columnas según el ancho que
// hay: siempre llega de borde a borde, sin dejar un hueco al final de cada fila.
import { useState } from 'react';
import { View } from 'react-native';

import { hapticos } from './hapticos';
import { Icono, ICONOS_CATEGORIA, tinteDe, type NombreIcono } from './iconos';
import { Tocable } from './movimiento';
import { useTema } from './tema';

const AIRE = 8;
const MINIMO = 48;

export function CuadriculaIconos({
  valor,
  alCambiar,
  etiqueta,
}: {
  valor: string;
  alCambiar: (v: NombreIcono) => void;
  etiqueta: string;
}) {
  const t = useTema();
  const [ancho, setAncho] = useState(0);
  const columnas = Math.max(5, Math.floor((ancho + AIRE) / (MINIMO + AIRE)));
  const lado =
    ancho > 0 ? Math.floor(((ancho - AIRE * (columnas - 1)) / columnas) * 100) / 100 : MINIMO;
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={etiqueta}
      onLayout={(e) => setAncho(e.nativeEvent.layout.width)}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: AIRE }}
    >
      {ICONOS_CATEGORIA.map((n) => {
        const activo = n === valor;
        const tinte = tinteDe(n);
        const [fondo, color] = tinte ? t.c.tintes[tinte] : [t.c.superficieAlt, t.c.textoSuave];
        return (
          <Tocable
            key={n}
            accessibilityRole="radio"
            accessibilityLabel={n.replace(/-/g, ' ')}
            accessibilityState={{ checked: activo }}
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
      })}
    </View>
  );
}
