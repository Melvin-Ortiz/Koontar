import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Texto } from './componentes';
import { hapticos } from './hapticos';
import { Icono } from './iconos';
import { useTema } from './tema';

/** Teclado grande de números. `esquina` es lo que va abajo a la izquierda; sin él, el punto. */
export function TecladoNumerico({
  alTeclear,
  esquina,
  alto = 52,
}: {
  alTeclear: (k: string) => void;
  esquina?: ReactNode;
  /** Alto de cada tecla: la pantalla lo ajusta para que todo quepa. */
  alto?: number;
}) {
  const t = useTema();
  const filas = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
    ['.', '0', 'borrar'],
  ];
  return (
    <View style={{ gap: 8 }} accessibilityLabel="Teclado numérico">
      {filas.map((fila) => (
        <View key={fila.join()} style={{ flexDirection: 'row', gap: 8 }}>
          {fila.map((k) =>
            k === '.' && esquina !== undefined ? (
              <View key={k} style={{ flex: 1, height: alto }}>
                {esquina}
              </View>
            ) : (
              <Pressable
                key={k}
                accessibilityRole="button"
                accessibilityLabel={k === 'borrar' ? 'Borrar' : k === '.' ? 'Punto decimal' : k}
                onPress={() => {
                  hapticos.toque();
                  alTeclear(k);
                }}
                onLongPress={k === 'borrar' ? () => alTeclear('limpiar') : undefined}
                style={({ pressed }) => ({
                  flex: 1,
                  height: alto,
                  borderRadius: t.radio.md,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: pressed ? t.c.controlPresionado : t.c.control,
                })}
              >
                {k === 'borrar' ? (
                  <Icono nombre="backspace" tamano={24} color={t.c.texto} />
                ) : (
                  <Texto rol="cifraGrande" estilo={{ fontFamily: t.fuente('media') }}>
                    {k}
                  </Texto>
                )}
              </Pressable>
            ),
          )}
        </View>
      ))}
    </View>
  );
}
