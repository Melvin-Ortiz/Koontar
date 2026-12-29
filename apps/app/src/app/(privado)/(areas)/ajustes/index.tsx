// Ajustes: tu perfil y tu espacio arriba, y el menú de todo lo que se configura. En pantallas
// anchas, el menú se reparte en dos columnas.
import { router } from 'expo-router';
import { View } from 'react-native';

import { DOMINIO_BUZON } from '@/features/anotar/buzon';
import versiones from '@/lib/versiones.json';
import { useEspacio } from '@/lib/espacio';
import { useSesion } from '@/lib/sesion';
import { Aviso, Avatar, Fila, FilaInterruptor, Seccion, Tarjeta, Texto } from '@/ui/componentes';
import { simbolo } from '@/ui/dinero';
import { Cabecera, Pantalla } from '@/ui/estructura';
import { usePreferencias } from '@/ui/preferencias';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

const TEMA: Record<string, string> = {
  sistema: 'Como el sistema',
  claro: 'Claro',
  oscuro: 'Oscuro',
};

export default function Ajustes() {
  const t = useTema();
  const v = useVentana();
  const { perfil, espacio, completa, cambiarVista } = useEspacio();
  const { sesion } = useSesion();
  const prefs = usePreferencias();
  const correo = sesion?.user.email ?? '';
  const version = versiones[0]?.id ?? '';

  const tarjetaPerfil = (
    <Tarjeta alPresionar={() => router.push('/ajustes/perfil')} etiqueta="Editar perfil y espacio">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.md }}>
        <Avatar nombre={perfil.nombre ?? correo} tamano={52} />
        <View style={{ flex: 1, gap: 2 }}>
          <Texto rol="subtitulo" lineas={1}>
            {perfil.nombre ?? 'Sin nombre'}
          </Texto>
          {correo ? (
            <Texto rol="nota" tono="tenue" lineas={1}>
              {correo}
            </Texto>
          ) : null}
          <Texto rol="nota" tono="suave" lineas={2}>
            {`${espacio.nombre} · ${simbolo(espacio.moneda_base)}`}
          </Texto>
        </View>
      </View>
    </Tarjeta>
  );

  const cuenta = (
    <Seccion titulo="Tu cuenta">
      <Fila
        icono="user-circle"
        titulo="Perfil y espacio"

        alPresionar={() => router.push('/ajustes/perfil')}
      />
      <Fila
        icono="lock"
        titulo="Seguridad"

        alPresionar={() => router.push('/ajustes/seguridad')}
      />
      <Fila
        icono="export"
        titulo="Tus datos"

        alPresionar={() => router.push('/ajustes/datos')}
      />
    </Seccion>
  );

  const preferencias = (
    <Seccion titulo="Cómo se ve y te avisa">
      <FilaInterruptor
        icono="sliders"
        titulo="Vista completa"
        subtitulo={completa ? 'Ves todos los detalles y gráficos.' : undefined}
        valor={completa}
        alCambiar={(x) => cambiarVista(x ? 'completa' : 'sencilla')}
      />
      <Fila
        icono="sun"
        titulo="Apariencia"
        subtitulo={`Tema: ${TEMA[prefs.tema]}${prefs.letraFacil ? ' · Letra de lectura fácil' : ''}${prefs.ocultarMontos ? ' · Montos ocultos' : ''}`}
        alPresionar={() => router.push('/ajustes/apariencia')}
      />
      <Fila
        icono="bell"
        titulo="Avisos"

        alPresionar={() => router.push('/ajustes/avisos')}
      />
    </Seccion>
  );

  const espacioSeccion = (
    <Seccion titulo="Tu dinero">
      <Fila
        icono="tag"
        titulo="Categorías"

        alPresionar={() => router.push('/ajustes/categorias')}
      />
      <Fila
        icono="currency-dollar"
        titulo="Monedas y tasas"

        alPresionar={() => router.push('/ajustes/monedas')}
      />
      {DOMINIO_BUZON ? (
        <Fila
          icono="envelope"
          titulo="Avisos del banco"
          subtitulo="Compras que llegan solas"
          alPresionar={() => router.push('/ajustes/banco' as never)}
        />
      ) : null}
    </Seccion>
  );

  const acerca = (
    <Seccion titulo="Koontar">
      <Fila
        icono="info"
        titulo="Acerca de Koontar"
        subtitulo={version ? `Versión ${version} y novedades.` : 'Novedades.'}
        alPresionar={() => router.push('/ajustes/acerca')}
      />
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
  );

  return (
    <Pantalla>
      <Cabecera titulo="Ajustes" volver />
      {perfil.borrar_desde ? (
        <Aviso
          tono="peligro"
          titulo="Tu cuenta se va a borrar"
          accion={{ etiqueta: 'Ver o cancelar', alPresionar: () => router.push('/ajustes/datos') }}
        >
          Todavía puedes cancelarlo.
        </Aviso>
      ) : null}
      {v.amplia ? (
        <View style={{ flexDirection: 'row', gap: t.esp.xl, alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: t.esp.xl, minWidth: 0 }}>
            {tarjetaPerfil}
            {cuenta}
            {acerca}
          </View>
          <View style={{ flex: 1, gap: t.esp.xl, minWidth: 0 }}>
            {preferencias}
            {espacioSeccion}
          </View>
        </View>
      ) : (
        <>
          {tarjetaPerfil}
          {preferencias}
          {espacioSeccion}
          {cuenta}
          {acerca}
        </>
      )}
    </Pantalla>
  );
}
