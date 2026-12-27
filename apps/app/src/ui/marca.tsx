// La marca de Koontar redibujada en vectorial (docs/04-sistema-de-diseno.md, "Marca"):
// la K con su flecha que sube. Colores de la paleta, sin brillos ni degradados.
import Svg, { Path, Rect } from 'react-native-svg';
import { View } from 'react-native';

import { Texto } from './componentes';
import { useTema } from './tema';

export function Simbolo({ tamano = 32, monocromo }: { tamano?: number; monocromo?: string }) {
  const t = useTema();
  const tallo = monocromo ?? (t.esquema === 'oscuro' ? t.c.primario : t.c.tinta);
  const flecha = monocromo ?? t.c.acento;
  const pierna = monocromo ?? t.c.primario;
  return (
    <Svg width={tamano} height={tamano} viewBox="0 0 64 64" accessibilityLabel="Koontar">
      <Rect x={8} y={10} width={13} height={44} rx={4} fill={tallo} />
      <Path d="M21 41 L44 18 L39 14 L56 10 L52 27 L48 22 L25 45 Z" fill={flecha} />
      <Path d="M27 40 L33 34 L50 50 Q53 54 48 54 L41 54 Q38 54 36 52 Z" fill={pierna} />
    </Svg>
  );
}

export function Marca({ tamano = 28 }: { tamano?: number }) {
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
      accessibilityRole="header"
      accessibilityLabel="Koontar"
    >
      <Simbolo tamano={tamano} />
      <Texto rol="encabezado" estilo={{ fontSize: tamano * 0.72, lineHeight: tamano }}>
        Koontar
      </Texto>
    </View>
  );
}
