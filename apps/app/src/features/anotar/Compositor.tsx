// Donde se escribe, se dicta, se pega o se elige la foto. Lo que se va entendiendo aparece
// debajo mientras la persona escribe, sin botón de procesar.
import { useRef, type ComponentRef } from 'react';
import { Platform, TextInput, View } from 'react-native';

import { equipo, estaInstalada } from '@/lib/equipo';
import { Aviso, Boton, BotonIcono, Enlace, Texto } from '@/ui/componentes';
import { hapticos } from '@/ui/hapticos';
import { useTema } from '@/ui/tema';

import { LEE_PDF } from '../importar/entorno';

import { comoPermitir, FALLO_VOZ } from './dictado';
import { comoDictar, useVoz } from './voz';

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
  const activa = voz.estado !== 'quieta';
  const campo = useRef<ComponentRef<typeof TextInput>>(null);
  return (
    <View style={{ gap: t.esp.md }}>
      <View
        style={{
          borderWidth: 1.5,
          borderColor: voz.estado === 'oyendo' ? t.c.primario : t.c.bordeFuerte,
          borderRadius: t.radio.xl,
          backgroundColor: t.c.superficie,
          padding: t.esp.lg,
          gap: t.esp.md,
        }}
      >
        <View style={{ flexDirection: 'row', gap: t.esp.sm }}>
          <TextInput
            ref={campo}
            value={texto}
            onChangeText={alCambiar}
            multiline
            autoFocus={grande}
            maxLength={20000}
            placeholder={voz.estado === 'oyendo' ? 'Te escucho' : '500 de comida y 200 de pasaje'}
            placeholderTextColor={t.c.textoTenue}
            accessibilityLabel="Escribe lo que gastaste o recibiste"
            style={[
              t.texto('subtitulo'),
              // Lo que se escribe va en letra normal: el peso queda para el botón de abajo.
              { fontFamily: t.fuente('normal'), letterSpacing: -0.1 },
              {
                flex: 1,
                minWidth: 0,
                color: t.c.texto,
                minHeight: grande ? 140 : 88,
                maxHeight: 280,
                textAlignVertical: 'top',
                ...(Platform.OS === 'web'
                  ? // Crece con lo escrito, para que no quede una línea cortada arriba.
                    ({ outlineStyle: 'none', fieldSizing: 'content' } as unknown as object)
                  : null),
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
          {voz.modo ? (
            <Boton
              tamano="sm"
              variante={activa ? 'primario' : 'secundario'}
              icono={activa ? 'stop' : 'microphone'}
              etiqueta={activa ? 'Parar' : 'Dictar'}
              alPresionar={() => {
                hapticos.toque();
                if (activa) voz.parar();
                else {
                  voz.empezar();
                  // El micrófono del teclado sale al abrir el teclado.
                  if (voz.modo === 'teclado') campo.current?.focus();
                }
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
      {voz.fallo === 'permiso' ? (
        <Aviso tono="aviso" titulo="El micrófono está bloqueado">
          {comoPermitir(equipo(), estaInstalada())}
        </Aviso>
      ) : voz.fallo ? (
        <Aviso tono={voz.fallo === 'teclado' ? 'info' : 'aviso'} titulo={FALLO_VOZ[voz.fallo][0]}>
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
  { que: 'Un aviso del banco', ejemplo: 'Copia el SMS y pégalo.' },
];

export function Ejemplos({ alUsar }: { alUsar: (t: string) => void }) {
  const t = useTema();
  return (
    <View style={{ gap: t.esp.md }}>
      <Texto rol="apoyo" tono="suave">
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
          {comoDictar() === 'navegador'
            ? 'Las fotos no se guardan. La voz la convierte tu navegador.'
            : 'Las fotos no se guardan.'}
        </Texto>
      ) : null}
    </View>
  );
}
