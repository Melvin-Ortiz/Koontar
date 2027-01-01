// Fichas grandes para empezar algo: cada una dice qué es y lleva a su formulario. Y la lista
// corta que explica para qué sirve lo que se está creando.
import { Platform, Pressable, View } from 'react-native';

import { Texto } from './componentes';
import { hapticos } from './hapticos';
import { Icono, type NombreIcono } from './iconos';
import { useTema } from './tema';

export type FichaIr = {
  icono: NombreIcono;
  titulo: string;
  detalle: string;
  alPresionar: () => void;
};

export function FichasIr({
  fichas,
  columnas = 2,
  alto = 128,
}: {
  fichas: readonly FichaIr[];
  columnas?: number;
  alto?: number;
}) {
  const t = useTema();
  const hueco = 10;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: hueco, flexGrow: 1 }}>
      {fichas.map((f) => (
        <Pressable
          key={f.titulo}
          accessibilityRole="button"
          accessibilityLabel={`${f.titulo}. ${f.detalle}`}
          onPress={() => {
            hapticos.toque();
            f.alPresionar();
          }}
          style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
            width:
              Platform.OS === 'web'
                ? (`calc((100% - ${hueco * (columnas - 1)}px) / ${columnas})` as `${number}%`)
                : (`${Math.floor(100 / columnas) - 2}%` as `${number}%`),
            minHeight: alto,
            justifyContent: 'space-between',
            gap: 14,
            padding: 16,
            borderRadius: t.radio.md,
            borderWidth: 1,
            borderColor: hovered || pressed ? t.c.primario : 'transparent',
            backgroundColor: pressed ? t.c.superficieAlt : t.c.fondo,
          })}
        >
          <Icono nombre={f.icono} tamano={28} color={t.c.primario} />
          <View style={{ gap: 2 }}>
            <Texto rol="subtitulo">{f.titulo}</Texto>
            <Texto rol="nota" tono="suave">
              {f.detalle}
            </Texto>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

export type Punto = { icono: NombreIcono; titulo: string; texto: string };

/** Para qué sirve, en dos o tres renglones. */
export function Puntos({
  puntos,
  enFila,
}: {
  puntos: readonly Punto[];
  /** Uno al lado del otro, a todo el ancho. */
  enFila?: boolean;
}) {
  const t = useTema();
  return (
    <View style={{ gap: enFila ? t.esp.xxl : t.esp.lg, flexDirection: enFila ? 'row' : 'column' }}>
      {puntos.map((p) => (
        <View
          key={p.titulo}
          style={{
            flex: enFila ? 1 : undefined,
            flexDirection: 'row',
            alignItems: enFila ? 'flex-start' : 'center',
            gap: 14,
          }}
        >
          <Icono nombre={p.icono} tamano={24} color={t.c.textoSuave} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Texto rol="etiqueta">{p.titulo}</Texto>
            <Texto rol="nota" tono="suave">
              {p.texto}
            </Texto>
          </View>
        </View>
      ))}
    </View>
  );
}
