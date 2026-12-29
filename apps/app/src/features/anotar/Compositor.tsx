// Donde se escribe, se dicta, se pega o se elige la foto. Lo que se va entendiendo aparece
// debajo mientras la persona escribe, sin botón de procesar.
import { Platform, TextInput, View } from 'react-native';

import { Aviso, Boton, BotonIcono, Enlace, Texto } from '@/ui/componentes';
import { hapticos } from '@/ui/hapticos';
import { useTema } from '@/ui/tema';

import { LEE_PDF } from '../importar/entorno';

import { useVoz, type FalloVoz } from './voz';

const FALLO_VOZ: Record<FalloVoz, [string, string]> = {
  permiso: [
    'Tu navegador no deja usar el micrófono',
    'Dale permiso en el candado que sale junto a la dirección, o escríbelo.',
  ],
  silencio: ['No te escuchamos', 'Toca el micrófono y habla cerca del teléfono.'],
  red: ['No se pudo escuchar', 'Dictar necesita conexión. Escríbelo mientras tanto.'],
};

export function Compositor({
  texto,
  alCambiar,
  alFoto,
  alPegar,
  grande,
  dictar,
}: {
  texto: string;
  alCambiar: (t: string) => void;
  alFoto: () => void;
  alPegar: () => void;
  grande: boolean;
  /** Se llegó tocando el micrófono de Inicio: empieza a escuchar. */
  dictar: boolean;
}) {
  const t = useTema();
  const voz = useVoz(alCambiar, dictar);
  return (
    <View style={{ gap: t.esp.md }}>
      <View
        style={{
          borderWidth: 1.5,
          borderColor: voz.oyendo ? t.c.primario : t.c.bordeFuerte,
          borderRadius: t.radio.xl,
          backgroundColor: t.c.superficie,
          padding: t.esp.lg,
          gap: t.esp.md,
        }}
      >
        <View style={{ flexDirection: 'row', gap: t.esp.sm }}>
          <TextInput
            value={texto}
            onChangeText={alCambiar}
            multiline
            autoFocus={grande}
            maxLength={20000}
            placeholder={voz.oyendo ? 'Te escucho' : '500 de comida y 200 de pasaje'}
            placeholderTextColor={t.c.textoTenue}
            accessibilityLabel="Escribe lo que gastaste o recibiste"
            style={[
              t.texto('subtitulo'),
              {
                flex: 1,
                minWidth: 0,
                color: t.c.texto,
                minHeight: grande ? 140 : 88,
                maxHeight: 280,
                textAlignVertical: 'top',
                ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as object) : null),
              },
            ]}
          />
          {texto ? (
            <View style={{ marginTop: -t.esp.sm, marginRight: -t.esp.sm }}>
              <BotonIcono
                icono="x"
                etiqueta="Borrar lo escrito"
                tono="suave"
                alPresionar={() => alCambiar('')}
              />
            </View>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.sm }}>
          {voz.disponible ? (
            <Boton
              tamano="sm"
              variante={voz.oyendo ? 'primario' : 'secundario'}
              icono={voz.oyendo ? 'stop' : 'microphone'}
              etiqueta={voz.oyendo ? 'Terminar' : 'Dictar'}
              alPresionar={() => {
                hapticos.toque();
                if (voz.oyendo) voz.parar();
                else voz.empezar();
              }}
            />
          ) : null}
          {LEE_PDF ? (
            <Boton
              tamano="sm"
              variante="secundario"
              icono="camera"
              etiqueta="Factura"
              etiquetaAccesible="Foto o PDF de una factura"
              alPresionar={alFoto}
            />
          ) : null}
          {Platform.OS === 'web' ? (
            <Boton
              tamano="sm"
              variante="secundario"
              icono="clipboard"
              etiqueta="Pegar"
              etiquetaAccesible="Pegar un aviso del banco"
              alPresionar={alPegar}
            />
          ) : null}
        </View>
      </View>
      {voz.fallo ? (
        <Aviso tono="aviso" titulo={FALLO_VOZ[voz.fallo][0]}>
          {FALLO_VOZ[voz.fallo][1]}
        </Aviso>
      ) : null}
    </View>
  );
}

const EJEMPLOS: { que: string; ejemplo: string }[] = [
  { que: 'Varios a la vez', ejemplo: 'ayer 500 de comida, 200 de pasaje y 1,300 de gasolina' },
  { que: 'Lo que recibes', ejemplo: 'me pagaron 25,000 de la quincena' },
  { que: 'Entre tus cuentas', ejemplo: 'pasé 5,000 de la nómina al ahorro' },
  { que: 'Un aviso del banco', ejemplo: 'Copia el correo o el SMS y pégalo aquí.' },
];

export function Ejemplos({ alUsar }: { alUsar: (t: string) => void }) {
  const t = useTema();
  return (
    <View style={{ gap: t.esp.md }}>
      <Texto rol="etiqueta" tono="suave">
        Así de fácil
      </Texto>
      <View style={{ gap: t.esp.lg }}>
        {EJEMPLOS.map((e, i) => (
          <View key={e.que} style={{ gap: 2 }}>
            <Texto rol="nota" tono="tenue">
              {e.que}
            </Texto>
            <Texto>{i < 3 ? `“${e.ejemplo}”` : e.ejemplo}</Texto>
          </View>
        ))}
      </View>
      <View style={{ alignItems: 'flex-start' }}>
        <Enlace etiqueta="Probar con un ejemplo" alPresionar={() => alUsar(EJEMPLOS[0]!.ejemplo)} />
      </View>
      {Platform.OS === 'web' ? (
        <Texto rol="nota" tono="tenue">
          Las fotos se leen en tu equipo y no se guardan. Al dictar, tu navegador convierte la voz
          en texto con su propio servicio.
        </Texto>
      ) : null}
    </View>
  );
}
