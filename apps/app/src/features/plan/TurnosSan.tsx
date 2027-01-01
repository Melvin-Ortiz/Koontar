// Los turnos de un SAN como un calendario que se toca: cada ronda con su fecha, y la tuya marcada.
import { fechas, ORGANIZADOR, type Fecha } from '@koontar/core';
import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { Enlace, Texto } from '@/ui/componentes';
import { hapticos } from '@/ui/hapticos';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

type Ronda = { ronda: number; fecha: Fecha; recibe: number };

export function TurnosSan({
  rondas,
  mio,
  pasadas,
  organizo,
  hoy,
  alElegir,
}: {
  rondas: readonly Ronda[];
  mio: number | null;
  /** Cuántas rondas ya pasaron. */
  pasadas: number;
  organizo: boolean;
  hoy: Fecha;
  alElegir: (turno: number) => void;
}) {
  const t = useTema();
  const v = useVentana();
  const [todas, setTodas] = useState(false);
  const columnas = v.amplia ? 5 : 4;
  // Tres filas a la vista, y la del turno elegido siempre.
  const tope = columnas * 3;
  const corta = rondas.length > tope + columnas && !todas;
  const visibles = corta
    ? rondas.filter((r, i) => i < tope || (mio !== null && r.recibe === mio))
    : rondas;
  const hueco = 8;
  return (
    <View style={{ gap: 10 }}>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Tu turno"
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: hueco }}
      >
        {visibles.map((r) => {
          const libre = r.recibe !== ORGANIZADOR;
          const activa = libre && r.recibe === mio;
          const paso = r.ronda <= pasadas;
          return (
            <Pressable
              key={r.ronda}
              disabled={!libre}
              accessibilityRole={libre ? 'radio' : undefined}
              accessibilityState={{ checked: activa, disabled: !libre }}
              accessibilityLabel={
                libre
                  ? `Turno ${r.recibe}, ${fechas.larga(r.fecha)}${paso ? ', ya pasó' : ''}`
                  : `Ronda de quien organiza, ${fechas.larga(r.fecha)}`
              }
              onPress={() => {
                hapticos.toque();
                alElegir(r.recibe);
              }}
              style={({ hovered, pressed }: { pressed: boolean; hovered?: boolean }) => ({
                width:
                  Platform.OS === 'web'
                    ? (`calc((100% - ${hueco * (columnas - 1)}px) / ${columnas})` as `${number}%`)
                    : (`${Math.floor(100 / columnas) - 2}%` as `${number}%`),
                minHeight: 62,
                alignItems: 'center',
                justifyContent: 'center',
                gap: 2,
                paddingVertical: 8,
                paddingHorizontal: 4,
                borderRadius: t.radio.md,
                borderWidth: 1.5,
                borderStyle: libre ? 'solid' : 'dashed',
                borderColor: activa ? t.c.primario : libre ? 'transparent' : t.c.borde,
                backgroundColor: activa
                  ? t.c.primarioSuave
                  : !libre
                    ? 'transparent'
                    : hovered || pressed
                      ? t.c.superficieAlt
                      : t.c.fondo,
              })}
            >
              <Texto
                rol={libre ? 'cifra' : 'nota'}
                tono={activa ? 'primario' : paso || !libre ? 'suave' : 'normal'}
                lineas={1}
              >
                {libre ? r.recibe : organizo ? 'Tú cobras' : 'Organiza'}
              </Texto>
              <Texto rol="nota" tono={activa ? 'primario' : 'suave'} lineas={1}>
                {fechas.corta(r.fecha, rondas[0]?.fecha ?? hoy)}
              </Texto>
            </Pressable>
          );
        })}
      </View>
      {corta ? (
        <Enlace
          etiqueta={`Ver los ${rondas.length} turnos`}
          icono="caret-down"
          alPresionar={() => setTodas(true)}
        />
      ) : null}
    </View>
  );
}
