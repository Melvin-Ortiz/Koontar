// Acerca de Koontar: la versión instalada, las notas de cada versión, los documentos legales
// y cómo escribirnos.
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Linking, View } from 'react-native';

import { CORREO_CONTACTO, RESPONSABLE } from '@/features/legal/documentos';
import versiones from '@/lib/versiones.json';
import { Fila, Insignia, Seccion, Tarjeta, Texto } from '@/ui/componentes';
import { Cabecera, Pantalla } from '@/ui/estructura';
import { Icono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

type Version = { id: string; titulo: string; fecha: string; cambios: string[] };

const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];
function fechaLarga(f: string): string {
  const [a, m, d] = f.split('-').map((x) => parseInt(x, 10));
  return a && m && d ? `${d} de ${MESES[m - 1]} de ${a}` : f;
}

export default function Acerca() {
  const t = useTema();
  const v = useVentana();
  const lista = versiones as Version[];
  const instalada = Constants.expoConfig?.version ?? lista[0]?.id ?? '';

  const notas = (
    <View style={{ gap: t.esp.lg }}>
      <Texto rol="subtitulo" rolAccesible="header">
        Novedades
      </Texto>
      {lista.map((x) => (
        <Tarjeta key={x.id} estilo={{ gap: t.esp.sm }}>
          <View
            style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.sm, flexWrap: 'wrap' }}
          >
            <Texto rol="cuerpoFuerte">{x.titulo}</Texto>
            {x.id === instalada ? <Insignia etiqueta="Tu versión" tono="primario" /> : null}
          </View>
          <Texto rol="nota" tono="tenue">
            {`Versión ${x.id} · ${fechaLarga(x.fecha)}`}
          </Texto>
          <View style={{ gap: t.esp.xs, marginTop: t.esp.xs }}>
            {x.cambios.map((c) => (
              <View
                key={c}
                style={{ flexDirection: 'row', gap: t.esp.sm, alignItems: 'flex-start' }}
              >
                <View style={{ paddingTop: 3 }}>
                  <Icono nombre="check" tamano={16} color={t.c.entrada} />
                </View>
                <View style={{ flex: 1 }}>
                  <Texto tono="suave">{c}</Texto>
                </View>
              </View>
            ))}
          </View>
        </Tarjeta>
      ))}
    </View>
  );

  const info = (
    <View style={{ gap: t.esp.xl }}>
      <Tarjeta tono="tinta" estilo={{ gap: t.esp.xs, padding: t.esp.xl }}>
        <Texto rol="titulo" tono="sobreTinta">
          Koontar
        </Texto>
        <Texto tono="sobreTinta" estilo={{ opacity: 0.9 }}>
          {`Versión ${instalada}`}
        </Texto>
        <Texto rol="nota" tono="sobreTinta" estilo={{ opacity: 0.75 }}>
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
      <Seccion
        titulo="Ayuda"
        pie="Koontar no es un banco: no guarda ni mueve tu dinero. Nunca te pediremos tu contraseña."
      >
        <Fila
          icono="envelope"
          titulo="Escríbenos"
          subtitulo={CORREO_CONTACTO}
          alPresionar={() =>
            void Linking.openURL(
              `mailto:${CORREO_CONTACTO}?subject=${encodeURIComponent(`Koontar ${instalada}`)}`,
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
          <View style={{ flex: 5, minWidth: 0 }}>{info}</View>
          <View style={{ flex: 7, minWidth: 0 }}>{notas}</View>
        </View>
      ) : (
        <>
          {info}
          {notas}
        </>
      )}
    </Pantalla>
  );
}
