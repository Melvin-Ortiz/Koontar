// El consejo de cada pantalla: sale la primera vez que se entra, dice en una frase para qué sirve y
// se va al tocarlo. No vuelve, salvo desde Ayuda.
import { View } from 'react-native';

import { useEspacio } from '@/lib/espacio';
import { BotonIcono, FichaIcono, Texto } from '@/ui/componentes';
import type { NombreIcono } from '@/ui/iconos';
import { Aparece } from '@/ui/movimiento';
import { useTema } from '@/ui/tema';

import { cambiarGuia, useGuia } from './estado';

const CONSEJOS = {
  movimientos: {
    icono: 'list',
    titulo: 'Todo lo que entra y sale',
    texto: 'Desliza uno: a la izquierda se borra, a la derecha se repite.',
  },
  movimientosPc: {
    icono: 'list',
    titulo: 'Todo lo que entra y sale',
    texto: 'Elige uno para verlo al lado. La tecla N anota y la barra / busca.',
  },
  plan: {
    icono: 'target',
    titulo: 'Aquí decides antes de gastar',
    texto: 'Pon un límite al mes y metas para lo que quieres. Te avisamos al 80 %.',
  },
  patrimonio: {
    icono: 'scales',
    titulo: 'Tu dinero menos tus deudas',
    texto: 'Toca una cuenta para ver sus movimientos o corregir su saldo.',
  },
  analisis: {
    icono: 'chart-bar',
    titulo: 'Los gráficos se tocan',
    texto: 'Pasa el dedo por una barra, un trozo o un día y arriba lees su cifra.',
  },
  analisisPc: {
    icono: 'chart-bar',
    titulo: 'Los gráficos responden',
    texto: 'Pasa el ratón por una barra, un trozo o un día y arriba lees su cifra.',
  },
} satisfies Record<string, { icono: NombreIcono; titulo: string; texto: string }>;

export function Consejo({ de }: { de: keyof typeof CONSEJOS }) {
  const t = useTema();
  const { espacio } = useEspacio();
  const guia = useGuia(espacio.id);
  const clave = de.replace('Pc', '');
  if (guia.consejos?.includes(clave)) return null;
  const c = CONSEJOS[de];
  return (
    <Aparece>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: t.esp.md,
          paddingVertical: 12,
          paddingLeft: 14,
          paddingRight: 4,
          borderRadius: t.radio.lg,
          backgroundColor: t.c.primarioSuave,
        }}
      >
        <FichaIcono nombre={c.icono} tono="primario" />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Texto rol="cuerpoFuerte">{c.titulo}</Texto>
          <Texto rol="nota" tono="suave">
            {c.texto}
          </Texto>
        </View>
        <BotonIcono
          icono="x"
          etiqueta="Entendido, quitar el consejo"
          tono="suave"
          alPresionar={() =>
            cambiarGuia(espacio.id, { consejos: [...(guia.consejos ?? []), clave] })
          }
        />
      </View>
    </Aparece>
  );
}
