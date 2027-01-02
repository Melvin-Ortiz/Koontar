// En Inicio, una sola cosa que Koontar puede hacer además de lo que ya hace. Se deja para después
// con un toque, y entonces descansa unos días en vez de poner otra en su lugar.
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { cambiarGuia, useGuia } from '@/features/ayuda/estado';
import { useEspacio } from '@/lib/espacio';
import { Boton, Enlace, FichaIcono, Tarjeta, Texto } from '@/ui/componentes';
import { useTema } from '@/ui/tema';

import { useMejoras } from './datos';
import { descansar, queSigue } from './logica';

export function TarjetaMedida() {
  const t = useTema();
  const { espacio } = useEspacio();
  const guia = useGuia(espacio.id);
  const lista = useMejoras();
  const [ahora] = useState(Date.now);
  const m = lista && queSigue(lista, guia.medida, ahora);
  if (!lista || !m) return null;
  const ya = lista.filter((x) => x.hecha).length;
  return (
    <Tarjeta estilo={{ gap: t.esp.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.md }}>
        <FichaIcono nombre={m.icono} tono="primario" />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Texto rol="cuerpoFuerte" rolAccesible="header">
            {m.titulo}
          </Texto>
          <Texto rol="apoyo" tono="suave">
            {m.porque}
          </Texto>
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.esp.md }}>
        <Boton etiqueta={m.accion} tamano="sm" alPresionar={() => router.push(m.ruta as never)} />
        <Enlace
          etiqueta="Ahora no"
          alPresionar={() =>
            cambiarGuia(espacio.id, { medida: descansar(guia.medida, m.id, Date.now()) })
          }
        />
        <View style={{ flexGrow: 1 }} />
        <Enlace
          etiqueta={ya > 1 ? `Ya hace ${ya} cosas por ti` : 'Ver todo lo que puede hacer'}
          alPresionar={() => router.push('/a-tu-medida' as never)}
        />
      </View>
    </Tarjeta>
  );
}
