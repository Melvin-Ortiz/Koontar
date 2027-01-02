// Ayuda: cómo se hace cada cosa, con un buscador y un botón que lleva al sitio.
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ComoFunciona } from '@/features/ayuda/ComoFunciona';
import { cambiarGuia, useGuia } from '@/features/ayuda/estado';
import { buscarTemas, GLOSARIO, TEMAS, type Tema } from '@/features/ayuda/temas';
import { CORREO_CONTACTO } from '@/features/legal/documentos';
import { escribirA } from '@/lib/enlaces';
import { useEspacio } from '@/lib/espacio';
import { Boton, Campo, Divisor, FichaIcono, Fila, Seccion, Tarjeta, Texto } from '@/ui/componentes';
import { Cabecera, EstadoVacio, Pantalla, useEmergente } from '@/ui/estructura';
import { hapticos } from '@/ui/hapticos';
import { Parejas } from '@/ui/Parejas';
import { Icono } from '@/ui/iconos';
import { Aparece } from '@/ui/movimiento';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

export default function Ayuda() {
  const t = useTema();
  const v = useVentana();
  const { espacio } = useEspacio();
  const guia = useGuia(espacio.id);
  const emergente = useEmergente();
  const [texto, setTexto] = useState('');
  const [viendo, setViendo] = useState(false);
  const buscando = texto.trim() !== '';
  const hallados = buscarTemas(texto);

  const mitad = Math.ceil(GLOSARIO.length / 2);

  const grupos = TEMAS.map((g) => (
    <Seccion key={g.titulo} titulo={g.titulo}>
      {g.temas.map((x, k) => (
        <View key={x.id}>
          {k > 0 ? <Divisor sangria={70} /> : null}
          <Pregunta x={x} />
        </View>
      ))}
    </Seccion>
  ));
  const glosario = (
    <Seccion titulo="Palabras que usamos">
      <View style={{ flexDirection: v.grande ? 'row' : 'column' }}>
        {(v.grande ? [GLOSARIO.slice(0, mitad), GLOSARIO.slice(mitad)] : [GLOSARIO]).map(
          (palabras, c) => (
            <View key={c} style={{ flex: v.grande ? 1 : undefined, minWidth: 0 }}>
              {palabras.map((x, k) => (
                <View key={x.palabra}>
                  {k > 0 ? <Divisor /> : null}
                  <View style={{ paddingHorizontal: t.esp.lg, paddingVertical: 12, gap: 2 }}>
                    <Texto rol="cuerpoFuerte">{x.palabra}</Texto>
                    <Texto rol="apoyo" tono="suave" equilibrado>
                      {x.dice}
                    </Texto>
                  </View>
                </View>
              ))}
            </View>
          ),
        )}
      </View>
    </Seccion>
  );
  const mas = (
    <Seccion titulo="¿Algo más?">
      <Fila
        icono="lightbulb"
        titulo="Volver a ver los consejos"
        subtitulo="Los de cada pantalla y los primeros pasos"
        alPresionar={() => {
          cambiarGuia(espacio.id, { consejos: [], sinPasos: false, saltados: [] });
          emergente('Los verás al entrar a cada pantalla');
        }}
      />
      <Fila
        icono="envelope"
        titulo="Escríbenos"
        subtitulo={CORREO_CONTACTO}
        alPresionar={() => escribirA(`mailto:${CORREO_CONTACTO}?subject=Koontar`)}
      />
    </Seccion>
  );

  return (
    <Pantalla ancho={v.grande ? 'completo' : 'lectura'}>
      <Cabecera titulo="Ayuda" volver />
      <Campo
        etiqueta="Buscar en Ayuda"
        sinEtiqueta
        icono="search"
        placeholder="¿Qué quieres hacer?"
        value={texto}
        onChangeText={setTexto}
        returnKeyType="search"
      />
      {buscando ? (
        hallados.length > 0 ? (
          <Seccion>
            {hallados.map((x, k) => (
              <View key={x.id}>
                {k > 0 ? <Divisor sangria={70} /> : null}
                <Pregunta x={x} abiertaAlInicio={hallados.length === 1} />
              </View>
            ))}
          </Seccion>
        ) : (
          <EstadoVacio
            compacto
            icono="lifebuoy"
            titulo="No encontramos eso"
            texto="Prueba con otra palabra o escríbenos."
            accion={{
              etiqueta: 'Escribirnos',
              icono: 'envelope',
              alPresionar: () => escribirA(`mailto:${CORREO_CONTACTO}?subject=Koontar`),
            }}
          />
        )
      ) : (
        <>
          <Tarjeta tono="tinta" estilo={{ gap: t.esp.md, padding: t.esp.xl }}>
            <View style={{ gap: 4 }}>
              <Texto rol="subtitulo" tono="sobreTinta">
                Koontar en cuatro láminas
              </Texto>
              <Texto rol="apoyo" tono="sobreTintaSuave">
                Lo esencial, en menos de un minuto.
              </Texto>
            </View>
            <Boton
              etiqueta="Ver cómo funciona"
              icono="play-circle"
              variante="secundario"
              alPresionar={() => setViendo(true)}
            />
          </Tarjeta>
          {v.grande ? (
            <>
              <Parejas
                partes={[1, 1]}
                quieta
                izquierda={[grupos[0], grupos[2]]}
                derecha={[grupos[1], mas, grupos[3]]}
              />
              {glosario}
            </>
          ) : (
            <>
              {grupos}
              {glosario}
              {mas}
            </>
          )}
        </>
      )}
      {viendo ? (
        <ComoFunciona
          alCerrar={() => {
            setViendo(false);
            if (!guia.bienvenida) cambiarGuia(espacio.id, { bienvenida: true });
          }}
        />
      ) : null}
    </Pantalla>
  );
}

/** Una pregunta que se abre en su sitio, con sus pasos numerados. */
function Pregunta({ x, abiertaAlInicio }: { x: Tema; abiertaAlInicio?: boolean }) {
  const t = useTema();
  const [abierta, setAbierta] = useState(!!abiertaAlInicio);
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        aria-expanded={abierta}
        accessibilityLabel={x.pregunta}
        onPress={() => {
          hapticos.toque();
          setAbierta(!abierta);
        }}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: t.esp.md,
          minHeight: 64,
          paddingHorizontal: t.esp.lg,
          paddingVertical: 10,
          backgroundColor: pressed || hovered ? t.c.superficieAlt : 'transparent',
        })}
      >
        <FichaIcono nombre={x.icono} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Texto rol={abierta ? 'cuerpoFuerte' : 'cuerpo'}>{x.pregunta}</Texto>
        </View>
        <View style={{ transform: [{ rotate: abierta ? '180deg' : '0deg' }] }}>
          <Icono nombre="caret-down" tamano={16} color={t.c.textoTenue} />
        </View>
      </Pressable>
      {abierta ? (
        <Aparece
          sube={4}
          estilo={{ paddingLeft: 70, paddingRight: t.esp.lg, paddingBottom: t.esp.lg, gap: 12 }}
        >
          {x.pasos.map((p, k) => (
            <View key={p} style={{ flexDirection: 'row', gap: 10 }}>
              <Texto
                rol="etiqueta"
                tono="primario"
                estilo={{ fontFamily: t.fuente('seminegrita') }}
              >
                {String(k + 1)}
              </Texto>
              <View style={{ flex: 1 }}>
                <Texto rol="apoyo" tono="suave">
                  {p}
                </Texto>
              </View>
            </View>
          ))}
          {x.ir ? (
            <View style={{ alignItems: 'flex-start' }}>
              <Boton
                etiqueta={x.ir.etiqueta}
                tamano="sm"
                variante="secundario"
                alPresionar={() => router.push(x.ir!.ruta as never)}
              />
            </View>
          ) : null}
        </Aparece>
      ) : null}
    </View>
  );
}
