// Apariencia: tema, letra de lectura fácil, tamaño de letra, montos ocultos, vibración y
// vista sencilla o completa. Cada cambio se ve al instante y se copia a tu perfil para que
// te siga en todos tus dispositivos.
import { Platform, View } from 'react-native';

import { useEspacio } from '@/lib/espacio';
import { Aviso, FilaInterruptor, Seccion, Segmentado, Tarjeta, Texto } from '@/ui/componentes';
import { Monto } from '@/ui/dinero';
import { Cabecera, Pantalla, useEmergente } from '@/ui/estructura';
import {
  cambiarPreferencias,
  usePreferencias,
  type PreferenciaTema,
  type TamanoLetra,
} from '@/ui/preferencias';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';
import { aMensaje } from '@koontar/core';

const TEMAS: readonly {
  valor: PreferenciaTema;
  etiqueta: string;
  icono: 'monitor' | 'sun' | 'moon';
}[] = [
  { valor: 'sistema', etiqueta: 'Sistema', icono: 'monitor' },
  { valor: 'claro', etiqueta: 'Claro', icono: 'sun' },
  { valor: 'oscuro', etiqueta: 'Oscuro', icono: 'moon' },
];

const TAMANOS: readonly { valor: TamanoLetra; etiqueta: string }[] = [
  { valor: 'normal', etiqueta: 'Normal' },
  { valor: 'grande', etiqueta: 'Grande' },
  { valor: 'muy_grande', etiqueta: 'Muy grande' },
];

export default function Apariencia() {
  const t = useTema();
  const v = useVentana();
  const emergente = useEmergente();
  const prefs = usePreferencias();
  const { vista, cambiarVista, actualizarPerfil, moneda } = useEspacio();

  // Al instante en este dispositivo; después, en el perfil.
  const sincronizar = (cambio: Parameters<typeof actualizarPerfil>[0]) =>
    actualizarPerfil(cambio).catch((e: unknown) => emergente(aMensaje(e), { error: true }));

  const tema = (
    <Seccion titulo="Tema" sinCaja>
      <Segmentado
        etiqueta="Tema de la app"
        ancho
        opciones={TEMAS}
        valor={prefs.tema}
        alCambiar={(x) => {
          cambiarPreferencias({ tema: x });
          void sincronizar({ tema: x });
        }}
      />
      <Texto rol="nota" tono="tenue">
        {prefs.tema === 'sistema'
          ? 'Sigue el modo claro u oscuro de tu teléfono o computadora.'
          : prefs.tema === 'oscuro'
            ? 'Fondo oscuro, cómodo de noche.'
            : 'Fondo claro todo el tiempo.'}
      </Texto>
    </Seccion>
  );

  const lectura = (
    <Seccion
      titulo="Lectura"
      pie="Se suma al tamaño de letra de tu teléfono o navegador. Se guarda solo en este dispositivo."
    >
      <View style={{ gap: 8, paddingHorizontal: t.esp.lg, paddingVertical: t.esp.md }}>
        <Texto rol="etiqueta" tono="suave">
          Tamaño de letra
        </Texto>
        <Segmentado
          etiqueta="Tamaño de letra"
          ancho
          opciones={TAMANOS}
          valor={prefs.tamanoLetra}
          alCambiar={(x) => cambiarPreferencias({ tamanoLetra: x })}
        />
      </View>
      <FilaInterruptor
        icono="text-aa"
        titulo="Letra de lectura fácil"
        subtitulo="Una letra pensada para distinguir mejor cada carácter."
        valor={prefs.letraFacil}
        alCambiar={(x) => {
          cambiarPreferencias({ letraFacil: x });
          void sincronizar({ letra_facil: x });
        }}
      />
    </Seccion>
  );

  const privacidad = (
    <Seccion titulo="Privacidad y tacto">
      <FilaInterruptor
        icono={prefs.ocultarMontos ? 'eye-slash' : 'eye'}
        titulo="Ocultar montos"
        subtitulo="Muestra puntos en vez de cifras, por si alguien mira tu pantalla."
        valor={prefs.ocultarMontos}
        alCambiar={(x) => {
          cambiarPreferencias({ ocultarMontos: x });
          void sincronizar({ ocultar_montos: x });
        }}
      />
      {Platform.OS !== 'web' ? (
        <FilaInterruptor
          icono="device-mobile"
          titulo="Vibración al tocar"
          subtitulo="Una vibración suave al presionar botones. Solo en este dispositivo."
          valor={prefs.hapticos}
          alCambiar={(x) => cambiarPreferencias({ hapticos: x })}
        />
      ) : null}
    </Seccion>
  );

  const vistaSeccion = (
    <Seccion titulo="Cuánto detalle ver" sinCaja>
      <Segmentado
        etiqueta="Vista"
        ancho
        valor={vista}
        alCambiar={cambiarVista}
        opciones={[
          { valor: 'sencilla', etiqueta: 'Sencilla', icono: 'squares' },
          { valor: 'completa', etiqueta: 'Completa', icono: 'sliders' },
        ]}
      />
      <Texto rol="nota" tono="tenue">
        {vista === 'sencilla'
          ? 'Ves lo esencial: cuánto tienes, lo que viene y en qué gastas. Ideal para empezar.'
          : 'Ves todo el detalle: tendencias, gráficos, comparaciones y opciones avanzadas.'}
      </Texto>
    </Seccion>
  );

  const muestra = (
    <Seccion titulo="Así se ve" sinCaja>
      <Tarjeta estilo={{ gap: t.esp.sm }}>
        <Texto rol="etiqueta" tono="suave">
          Disponible para gastar
        </Texto>
        <Monto valor="12450.75" moneda={moneda} rol="cifraGrande" />
        <View style={{ flexDirection: 'row', gap: t.esp.xl, flexWrap: 'wrap' }}>
          <View style={{ gap: 2 }}>
            <Texto rol="nota" tono="tenue">
              Entró
            </Texto>
            <Monto valor="35000" moneda={moneda} tipo="entrada" />
          </View>
          <View style={{ gap: 2 }}>
            <Texto rol="nota" tono="tenue">
              Colmado
            </Texto>
            <Monto valor="850" moneda={moneda} tipo="salida" />
          </View>
        </View>
        <Texto tono="suave">Así se leen los textos de la app con lo que elegiste.</Texto>
      </Tarjeta>
    </Seccion>
  );

  return (
    <Pantalla ancho={v.grande ? 'completo' : 'formulario'}>
      <Cabecera titulo="Apariencia" volver />
      {v.grande ? (
        <View style={{ flexDirection: 'row', gap: t.esp.xxl, alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: t.esp.xl, minWidth: 0 }}>
            {tema}
            {vistaSeccion}
            {lectura}
            {privacidad}
          </View>
          <View style={{ flex: 1, gap: t.esp.xl, minWidth: 0 }}>{muestra}</View>
        </View>
      ) : (
        <>
          {tema}
          {vistaSeccion}
          {lectura}
          {privacidad}
          {muestra}
        </>
      )}
      <Aviso tono="info">
        Tus preferencias se guardan en tu perfil y te siguen en tus otros dispositivos.
      </Aviso>
    </Pantalla>
  );
}
