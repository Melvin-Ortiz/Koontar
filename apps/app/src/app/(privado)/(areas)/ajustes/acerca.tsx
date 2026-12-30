// Acerca de Koontar: la versión INSTALADA, las notas de cada versión, los documentos legales
// y cómo escribirnos.
import { router } from 'expo-router';
import { View } from 'react-native';

import { CORREO_CONTACTO, RESPONSABLE } from '@/features/legal/documentos';
import { INSTALADA, Novedades } from '@/features/ayuda/Novedades';
import { escribirA } from '@/lib/enlaces';
import { Fila, Seccion, Tarjeta, Texto } from '@/ui/componentes';
import { Cabecera, Pantalla } from '@/ui/estructura';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

export default function Acerca() {
  const t = useTema();
  const v = useVentana();

  const info = (
    <View style={{ gap: t.esp.xl }}>
      <Tarjeta tono="tinta" estilo={{ gap: t.esp.xs, padding: t.esp.xl }}>
        <Texto rol="titulo" tono="sobreTinta">
          Koontar
        </Texto>
        <Texto tono="sobreTinta" estilo={{ opacity: 0.9 }}>
          {`Versión ${INSTALADA}`}
        </Texto>
        <Texto rol="nota" tono="sobreTintaSuave">
          {`Finanzas personales hechas para República Dominicana. Un producto de ${RESPONSABLE}.`}
        </Texto>
      </Tarjeta>
      <Seccion titulo="Legal">
        <Fila
          icono="file-text"
          titulo="Términos de uso"
          alPresionar={() => router.push('/legal/terminos')}
        />
        <Fila
          icono="shield-check"
          titulo="Privacidad"
          alPresionar={() => router.push('/legal/privacidad')}
        />
      </Seccion>
      <Seccion titulo="Ayuda" pie="No es un banco: no guarda ni mueve tu dinero.">
        <Fila
          icono="lifebuoy"
          titulo="Cómo se hace cada cosa"
          alPresionar={() => router.push('/ayuda')}
        />
        <Fila
          icono="envelope"
          titulo="Escríbenos"
          subtitulo={CORREO_CONTACTO}
          alPresionar={() =>
            escribirA(
              `mailto:${CORREO_CONTACTO}?subject=${encodeURIComponent(`Koontar ${INSTALADA}`)}`,
            )
          }
          etiquetaAccesible={`Escribir un correo a ${CORREO_CONTACTO}`}
        />
      </Seccion>
    </View>
  );

  return (
    <Pantalla ancho={v.grande ? 'completo' : 'lectura'}>
      <Cabecera titulo="Acerca de Koontar" volver />
      {v.grande ? (
        <View style={{ flexDirection: 'row', gap: t.esp.xxl, alignItems: 'flex-start' }}>
          <View style={{ flex: 7, minWidth: 0 }}>
            <Novedades />
          </View>
          <View style={{ flex: 4, minWidth: 0 }}>{info}</View>
        </View>
      ) : (
        <>
          <Novedades />
          {info}
        </>
      )}
    </Pantalla>
  );
}
