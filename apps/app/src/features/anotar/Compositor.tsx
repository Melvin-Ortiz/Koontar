// Donde se escribe, se dicta, se pega o se elige la foto. Lo que se va entendiendo aparece
// debajo mientras la persona escribe, sin botón de procesar.
import { useRef, type ComponentRef, type RefObject } from 'react';
import { Platform, TextInput, View } from 'react-native';

import { equipo, estaInstalada } from '@/lib/equipo';
import { FondoMonto } from '@/ui/cinta';
import { Aviso, Boton, BotonIcono, Texto } from '@/ui/componentes';
import { hapticos } from '@/ui/hapticos';
import { Voz } from '@/ui/movimiento';
import { TemaOscuro, useTema } from '@/ui/tema';

import { LEE_PDF } from '../importar/entorno';

import { comoPermitir, FALLO_VOZ } from './dictado';
import { useVoz } from './voz';

export function Compositor({
  texto,
  alCambiar,
  alFoto,
  alPegar,
  grande,
  dictar,
  cabeza,
}: {
  texto: string;
  alCambiar: (t: string) => void;
  alFoto: () => void;
  alPegar: () => void;
  grande: boolean;
  /** Se llegó tocando el micrófono de Inicio: empieza a escuchar. */
  dictar: boolean;
  /** Va como cabeza de una tarjeta, no suelto. */
  cabeza?: boolean;
}) {
  const t = useTema();
  const voz = useVoz(texto, alCambiar, dictar);
  const activa = voz.estado !== 'quieta';
  const campo = useRef<ComponentRef<typeof TextInput>>(null);
  const abajo = cabeza ? 0 : t.radio.xl;
  return (
    <View style={{ gap: t.esp.md }}>
      <View
        style={{
          overflow: 'hidden',
          borderTopLeftRadius: cabeza ? t.radio.lg : t.radio.xl,
          borderTopRightRadius: cabeza ? t.radio.lg : t.radio.xl,
          borderBottomLeftRadius: abajo,
          borderBottomRightRadius: abajo,
          boxShadow: cabeza ? undefined : t.sombra.tinta,
        }}
      >
        <FondoMonto giro={-4} />
        <TemaOscuro>
          <Cuadro {...{ texto, alCambiar, alFoto, alPegar, grande, voz, activa, campo }} />
        </TemaOscuro>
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

type DatosCuadro = {
  texto: string;
  alCambiar: (t: string) => void;
  alFoto: () => void;
  alPegar: () => void;
  grande: boolean;
  voz: ReturnType<typeof useVoz>;
  activa: boolean;
  campo: RefObject<ComponentRef<typeof TextInput> | null>;
};

function Cuadro({ texto, alCambiar, alFoto, alPegar, grande, voz, activa, campo }: DatosCuadro) {
  const t = useTema();
  const oyendo = voz.estado === 'oyendo';
  const ancho = !grande && !!voz.modo;
  return (
    <View style={{ padding: grande ? t.esp.xl : t.esp.lg, gap: t.esp.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 24 }}>
        {oyendo ? <Voz color={t.c.exito} /> : null}
        <Texto rol="etiqueta" tono="suave">
          {oyendo
            ? 'Te escucho: di cuánto fue y en qué'
            : voz.estado === 'pidiendo'
              ? 'Permite el micrófono para escucharte'
              : 'Cuéntame qué pasó con tu dinero'}
        </Texto>
      </View>
      <View style={{ flexDirection: 'row', gap: t.esp.sm }}>
        <TextInput
          ref={campo}
          value={texto}
          onChangeText={alCambiar}
          multiline
          autoFocus={grande}
          maxLength={20000}
          placeholder={oyendo ? 'Habla como en una nota de voz' : '500 de comida y 200 de pasaje'}
          placeholderTextColor={t.c.textoTenue}
          accessibilityLabel="Escribe lo que gastaste o recibiste"
          style={[
            t.texto(grande ? 'titulo' : 'subtitulo'),
            { fontFamily: t.fuente('normal'), letterSpacing: -0.1 },
            {
              flex: 1,
              minWidth: 0,
              color: t.c.texto,
              minHeight: grande ? 96 : 76,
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
          <View style={ancho ? { width: '100%' } : null}>
            <Boton
              tamano={grande ? 'sm' : 'md'}
              ancho={ancho}
              icono={activa ? 'stop' : 'microphone'}
              etiqueta={activa ? 'Listo' : texto.trim() ? 'Seguir dictando' : 'Dictar'}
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
          </View>
        ) : null}
        {LEE_PDF ? (
          <View style={ancho ? { flex: 1 } : null}>
            <Boton
              tamano="sm"
              variante="secundario"
              ancho={ancho}
              icono="camera"
              etiqueta="Foto"
              etiquetaAccesible="Foto o PDF de una factura, un recibo o una lista"
              alPresionar={alFoto}
            />
          </View>
        ) : null}
        {Platform.OS === 'web' ? (
          <View style={ancho ? { flex: 1 } : null}>
            <Boton
              tamano="sm"
              variante="secundario"
              ancho={ancho}
              icono="clipboard"
              etiqueta="Pegar"
              etiquetaAccesible="Pegar un aviso del banco"
              alPresionar={alPegar}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}
