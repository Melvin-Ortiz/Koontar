import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { DOCUMENTOS } from '@/features/legal/documentos';
import { Texto } from '@/ui/componentes';
import { Cabecera, EstadoVacio, Pantalla } from '@/ui/estructura';

export default function DocumentoLegal() {
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const d = DOCUMENTOS[doc ?? ''];
  if (!d) {
    return (
      <Pantalla ancho="lectura">
        <Cabecera titulo="Documento" volver />
        <EstadoVacio icono="file-text" titulo="Ese documento no existe" />
      </Pantalla>
    );
  }
  return (
    <Pantalla ancho="lectura">
      <Cabecera titulo={d.titulo} subtitulo={`Actualizado el ${d.actualizado}`} volver />
      {d.secciones.map((s) => (
        <View key={s.titulo} style={{ gap: 6 }}>
          <Texto rol="subtitulo" rolAccesible="header">
            {s.titulo}
          </Texto>
          <Texto tono="suave">{s.texto}</Texto>
        </View>
      ))}
    </Pantalla>
  );
}
