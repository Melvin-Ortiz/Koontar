// Apariencia: tema, letra de lectura fácil, tamaño de letra, montos ocultos, vibración y
// vista sencilla o completa. Cada cambio se ve al instante y, menos
// el tamaño de letra y la vibración, te sigue a tus otros equipos (ui/preferencias.ts).
import { Platform, View } from 'react-native';

import { GUIAS } from '@/features/ayuda/guias';
import { useEspacio } from '@/lib/espacio';
import { FilaInterruptor, Seccion, Segmentado, Tarjeta, Texto, Reparto } from '@/ui/componentes';
import { Monto } from '@/ui/dinero';
import { Cabecera, Pantalla } from '@/ui/estructura';
import {
  cambiarPreferencias,
  usePreferencias,
  type PreferenciaTema,
  type TamanoLetra,
} from '@/ui/preferencias';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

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
  const prefs = usePreferencias();
  const { vista, cambiarVista, moneda } = useEspacio();

  const tema = (
    <Seccion titulo="Tema" sinCaja>
      <Segmentado
        etiqueta="Tema de la app"
        ancho
        opciones={TEMAS}
        valor={prefs.tema}
        alCambiar={(x) => cambiarPreferencias({ tema: x })}
      />
      <Texto rol="nota" tono="tenue">
        {prefs.tema === 'sistema'
          ? undefined
          : prefs.tema === 'oscuro'
            ? 'Fondo oscuro, cómodo de noche.'
            : 'Fondo claro todo el tiempo.'}
      </Texto>
    </Seccion>
  );

  const lectura = (
    <Seccion titulo="Lectura">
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
        subtitulo="Letras más fáciles de distinguir."
        valor={prefs.letraFacil}
        alCambiar={(x) => cambiarPreferencias({ letraFacil: x })}
      />
    </Seccion>
  );

  const privacidad = (
    <Seccion titulo={Platform.OS === 'web' ? 'Privacidad' : 'Privacidad y tacto'}>
      <FilaInterruptor
        icono={prefs.ocultarMontos ? 'eye-slash' : 'eye'}
        titulo="Ocultar montos"
        subtitulo="Puntos en vez de cifras."
        valor={prefs.ocultarMontos}
        alCambiar={(x) => cambiarPreferencias({ ocultarMontos: x })}
      />
      {Platform.OS !== 'web' ? (
        <FilaInterruptor
          icono="device-mobile"
          titulo="Vibración al tocar"

          valor={prefs.hapticos}
          alCambiar={(x) => cambiarPreferencias({ hapticos: x })}
        />
      ) : null}
    </Seccion>
  );

  const vistaSeccion = (
    <Seccion titulo="Cuánto detalle ver" guia={GUIAS.cuantoDetalle} sinCaja>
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
        {vista === 'sencilla' ? 'Lo esencial.' : 'Tendencias, gráficos y más opciones.'}
      </Texto>
    </Seccion>
  );

  const muestra = (
    <Seccion titulo="Así se ve" sinCaja>
      <Tarjeta estilo={{ gap: t.esp.sm }}>
        <Texto rol="etiqueta" tono="suave">
          Puedes gastar
        </Texto>
        <Monto valor="12450.75" moneda={moneda} rol="cifraGrande" />
        <Reparto>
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
        </Reparto>
        <Texto tono="suave">Así se lee.</Texto>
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
    </Pantalla>
  );
}
