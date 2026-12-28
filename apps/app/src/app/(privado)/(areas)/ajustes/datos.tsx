// Tus datos: exportar todo en un archivo JSON (se descarga en la web; en el teléfono se
// comparte) y borrar la cuenta, con confirmación fuerte y 7 días para arrepentirse.
import { aMensaje } from '@koontar/core';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { useRefrescarPerfil } from '@/features/ajustes/datos';
import { confirmaBorrado, FRASE_BORRADO, nombreExportacion } from '@/features/ajustes/logica';
import { useEspacio } from '@/lib/espacio';
import { rpc } from '@/lib/supabase';
import { Aviso, Boton, Campo, Fila, MensajeError, Seccion, Tarjeta, Texto } from '@/ui/componentes';
import { Cabecera, Hoja, Pantalla, useEmergente } from '@/ui/estructura';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

/** "lunes 12 de enero, 3:40 p. m." en la zona del espacio. */
function fechaHora(iso: string, zona: string): string {
  try {
    return new Intl.DateTimeFormat('es-DO', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: zona,
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

async function guardarArchivo(nombre: string, contenido: string) {
  if (Platform.OS === 'web') {
    const blob = new Blob([contenido], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  const archivo = new File(Paths.cache, nombre);
  archivo.create({ overwrite: true });
  await archivo.write(contenido);
  if (!(await Sharing.isAvailableAsync()))
    throw new Error('No se puede compartir en este dispositivo.');
  await Sharing.shareAsync(archivo.uri, {
    mimeType: 'application/json',
    dialogTitle: 'Guardar mis datos de Koontar',
    UTI: 'public.json',
  });
}

export default function TusDatos() {
  const t = useTema();
  const v = useVentana();
  const emergente = useEmergente();
  const { perfil, espacio, hoy } = useEspacio();
  const refrescar = useRefrescarPerfil();
  const [exportando, setExportando] = useState(false);
  const [errorExportar, setErrorExportar] = useState<string | null>(null);
  const [borrando, setBorrando] = useState(false);
  const [frase, setFrase] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  const exportar = async () => {
    setExportando(true);
    setErrorExportar(null);
    try {
      const datos = await rpc<unknown>('exportar_datos');
      await guardarArchivo(nombreExportacion(hoy), JSON.stringify(datos, null, 2));
      emergente(
        Platform.OS === 'web' ? 'Descargamos tus datos' : 'Tus datos están listos para guardar',
      );
    } catch (e) {
      setErrorExportar(
        e instanceof Error && e.message.startsWith('No se puede') ? e.message : aMensaje(e),
      );
    } finally {
      setExportando(false);
    }
  };

  const pedirBorrado = async () => {
    if (!confirmaBorrado(frase)) {
      setError(`Escribe "${FRASE_BORRADO}" para confirmar.`);
      return;
    }
    setCargando(true);
    setError(null);
    try {
      await rpc<string>('pedir_borrado');
      await refrescar();
      setBorrando(false);
      setFrase('');
      emergente('Pediste borrar tu cuenta. Tienes 7 días para cancelarlo.');
    } catch (e) {
      setError(aMensaje(e));
    } finally {
      setCargando(false);
    }
  };

  const cancelarBorrado = async () => {
    setCargando(true);
    setError(null);
    try {
      await rpc<void>('cancelar_borrado');
      await refrescar();
      emergente('Cancelaste el borrado. Tu cuenta sigue como siempre.');
    } catch (e) {
      setError(aMensaje(e));
    } finally {
      setCargando(false);
    }
  };

  const exportarSeccion = (
    <Seccion titulo="Exportar mis datos" sinCaja>
      <Tarjeta estilo={{ gap: t.esp.md }}>
        <Texto tono="suave">
          Un archivo con todo lo que guardas en Koontar: perfil, cuentas, categorías, movimientos,
          metas, presupuestos, SAN y tasas. Sirve como copia o para llevarlo a otra app.
        </Texto>
        <Boton
          variante="secundario"
          icono={Platform.OS === 'web' ? 'download' : 'export'}
          etiqueta={Platform.OS === 'web' ? 'Descargar mis datos' : 'Exportar y compartir'}
          cargando={exportando}
          alPresionar={() => void exportar()}
        />
        <MensajeError>{errorExportar}</MensajeError>
        <Texto rol="nota" tono="tenue">
          El archivo tiene información privada. Guárdalo en un lugar seguro y no lo compartas.
        </Texto>
      </Tarjeta>
    </Seccion>
  );

  const borrarSeccion = perfil.borrar_desde ? (
    <Seccion titulo="Borrar mi cuenta" sinCaja>
      <Aviso tono="peligro" titulo="Tu cuenta se va a borrar">
        {`Se borrará para siempre a partir del ${fechaHora(perfil.borrar_desde, espacio.zona_horaria)}. Hasta entonces puedes seguir usándola y cancelar el borrado.`}
      </Aviso>
      <Boton
        icono="undo"
        etiqueta="Cancelar el borrado"
        cargando={cargando}
        alPresionar={() => void cancelarBorrado()}
      />
      <MensajeError>{error}</MensajeError>
    </Seccion>
  ) : (
    <Seccion titulo="Borrar mi cuenta">
      <Fila
        icono="trash"
        destructiva
        titulo="Borrar mi cuenta y mis datos"
        subtitulo="Tienes 7 días para arrepentirte. Después se borra todo y no se puede recuperar."
        alPresionar={() => {
          setError(null);
          setFrase('');
          setBorrando(true);
        }}
      />
    </Seccion>
  );

  return (
    <Pantalla ancho={v.grande ? 'completo' : 'formulario'}>
      <Cabecera titulo="Tus datos" subtitulo="Tus datos son tuyos" volver />
      {v.grande ? (
        <View style={{ flexDirection: 'row', gap: t.esp.xxl, alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: t.esp.xl, minWidth: 0 }}>{exportarSeccion}</View>
          <View style={{ flex: 1, gap: t.esp.xl, minWidth: 0 }}>{borrarSeccion}</View>
        </View>
      ) : (
        <>
          {exportarSeccion}
          {borrarSeccion}
        </>
      )}

      <Hoja
        visible={borrando}
        alCerrar={() => setBorrando(false)}
        titulo="Borrar mi cuenta"
        pie={
          <View style={{ gap: t.esp.sm }}>
            <Boton
              variante="peligro"
              icono="trash"
              etiqueta="Pedir el borrado"
              ancho
              cargando={cargando}
              deshabilitado={!confirmaBorrado(frase)}
              alPresionar={() => void pedirBorrado()}
            />
            <Boton
              variante="fantasma"
              etiqueta="Mejor no"
              ancho
              alPresionar={() => setBorrando(false)}
            />
          </View>
        }
      >
        <Aviso tono="peligro" titulo="Esto borra todo">
          Tus cuentas, movimientos, metas, presupuestos y SAN se borrarán para siempre. Los espacios
          que compartes con otras personas seguirán para ellas.
        </Aviso>
        <Texto tono="suave">
          Tendrás 7 días para arrepentirte: durante ese tiempo puedes seguir entrando y cancelar el
          borrado desde aquí. Antes de seguir, te recomendamos exportar tus datos.
        </Texto>
        <Boton
          variante="secundario"
          tamano="sm"
          icono="download"
          etiqueta="Exportar mis datos primero"
          cargando={exportando}
          alPresionar={() => void exportar()}
        />
        <Campo
          etiqueta={`Para confirmar, escribe: ${FRASE_BORRADO}`}
          value={frase}
          onChangeText={setFrase}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder={FRASE_BORRADO}
        />
        <MensajeError>{error}</MensajeError>
      </Hoja>
    </Pantalla>
  );
}
