// Los turnos de un SAN como un calendario que se toca: cada ronda con su fecha, y la tuya marcada.
import { fechas, ORGANIZADOR, type Fecha } from '@koontar/core';
import type { ReactNode } from 'react';
import { Pressable } from 'react-native';

import { Texto } from '@/ui/componentes';
import { hapticos } from '@/ui/hapticos';
import { RejillaPaginas } from '@/ui/paginas';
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
  titulo,
}: {
  rondas: readonly Ronda[];
  mio: number | null;
  /** Cuántas rondas ya pasaron. */
  pasadas: number;
  organizo: boolean;
  hoy: Fecha;
  alElegir: (turno: number) => void;
  /** La pregunta, en el mismo renglón que las flechas. */
  titulo: ReactNode;
}) {
  const t = useTema();
  const v = useVentana();
  const columnas = v.amplia ? 5 : 4;
  return (
    <RejillaPaginas
      que="turnos"
      etiqueta="Tu turno"
      titulo={titulo}
      items={rondas}
      columnas={columnas}
      // Una fila de más no merece una página aparte.
      filas={rondas.length <= columnas * 4 ? 4 : 3}
      elegido={mio === null ? undefined : rondas.findIndex((r) => r.recibe === mio)}
      pintar={(r, lado) => {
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
              width: lado,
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
      }}
    />
  );
}
