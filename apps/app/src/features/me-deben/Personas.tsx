// Las personas de una cuenta o un préstamo: en lo ancho, fichas con lo que ya te deben; en el
// teléfono, una tira de caras que se marca con el pulgar.
import { Pressable, ScrollView, View } from 'react-native';

import { nombresCortos } from '@/lib/nombres';
import { Avatar, Texto } from '@/ui/componentes';
import { FichasElegir } from '@/ui/formulario';
import { hapticos } from '@/ui/hapticos';
import { Icono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';

type Gente = readonly { nombre: string; detalle: string }[];
type Datos = {
  etiqueta: string;
  gente: Gente;
  marcadas: readonly string[];
  alMarcar: (nombre: string) => void;
  varias: boolean;
};

export function Personas({ etiqueta, gente, marcadas, alMarcar, varias }: Datos) {
  return (
    <FichasElegir
      etiqueta={etiqueta}
      varias={varias}
      opciones={gente.map((g) => ({
        valor: g.nombre,
        titulo: g.nombre,
        detalle: g.detalle,
        persona: true,
      }))}
      elegidas={marcadas}
      alElegir={alMarcar}
    />
  );
}

export function TiraPersonas({ etiqueta, gente, marcadas, alMarcar, varias }: Datos) {
  const t = useTema();
  const cortos = nombresCortos(gente.map((g) => g.nombre));
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={etiqueta}
      style={{ marginHorizontal: -t.esp.lg }}
      contentContainerStyle={{ paddingHorizontal: t.esp.lg - 4, paddingVertical: 4, gap: 4 }}
    >
      {gente.map((g, i) => {
        const activa = marcadas.includes(g.nombre);
        return (
          <Pressable
            key={g.nombre}
            accessibilityRole={varias ? 'checkbox' : 'radio'}
            aria-checked={activa}
            accessibilityLabel={`${g.nombre}, ${g.detalle}`}
            onPress={() => {
              hapticos.toque();
              alMarcar(g.nombre);
            }}
            style={{ width: 80, alignItems: 'center', gap: 6, paddingVertical: 4 }}
          >
            <View
              style={{
                padding: 3,
                borderRadius: 999,
                borderWidth: 2,
                borderColor: activa ? t.c.primario : 'transparent',
              }}
            >
              <Avatar nombre={g.nombre} tamano={52} />
              {activa ? (
                <View
                  style={{
                    position: 'absolute',
                    right: -2,
                    bottom: -2,
                    width: 24,
                    height: 24,
                    borderRadius: 12,
                    borderWidth: 2,
                    borderColor: t.c.superficie,
                    backgroundColor: t.c.primario,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icono nombre="check" tamano={14} color={t.c.sobrePrimario} peso="bold" />
                </View>
              ) : null}
            </View>
            <Texto rol="nota" alinear="center" lineas={1} tono={activa ? 'primario' : 'normal'}>
              {cortos[i]}
            </Texto>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
