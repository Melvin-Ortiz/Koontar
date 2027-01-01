// Tus datos: exportar todo en un archivo JSON (se descarga en la web; en el teléfono se
// comparte) y borrar la cuenta, con confirmación fuerte y 7 días para arrepentirse.
import { aMensaje, ErrorParaPersona, fechas } from '@koontar/core';
import { File, Paths } from 'expo-file-system';
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { useRefrescarPerfil } from '@/features/ajustes/datos';
import { confirmaBorrado, FRASE_BORRADO, nombreExportacion } from '@/features/ajustes/logica';
import { guardarEnWeb } from '@/lib/archivos';
import { useCuentas, useMetas } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { useHistoria } from '@/features/historia/datos';
import { rpc } from '@/lib/supabase';
import {
  Aviso,
  Boton,
  Campo,
  Fila,
  Kpi,
  MensajeError,
  Reparto,
  Seccion,
  Tarjeta,
  Texto,
} from '@/ui/componentes';
import { FichasIr } from '@/ui/fichas';
import { Cabecera, Hoja, Pantalla, useEmergente } from '@/ui/estructura';
import { Parejas } from '@/ui/Parejas';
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

/** Devuelve false si la persona cerró el menú sin guardarlo. */
async function guardarArchivo(nombre: string, contenido: string): Promise<boolean> {
  if (Platform.OS === 'web')
    return guardarEnWeb(new globalThis.File([contenido], nombre, { type: 'application/json' }));
  const archivo = new File(Paths.cache, nombre);
  archivo.create({ overwrite: true });
  await archivo.write(contenido);
  if (!(await Sharing.isAvailableAsync()))
    throw new ErrorParaPersona('No se puede compartir en este dispositivo.');
  await Sharing.shareAsync(archivo.uri, {
    mimeType: 'application/json',
    dialogTitle: 'Guardar mis datos de Koontar',
    UTI: 'public.json',
  });
  return true;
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
      if (!(await guardarArchivo(nombreExportacion(hoy), JSON.stringify(datos, null, 2)))) return;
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
        <Texto tono="suave">Todo lo tuyo en un archivo.</Texto>
        <Boton
          variante="secundario"
          icono={Platform.OS === 'web' ? 'download' : 'export'}
          etiqueta={Platform.OS === 'web' ? 'Descargar mis datos' : 'Exportar y compartir'}
          cargando={exportando}
          alPresionar={() => void exportar()}
        />
        <MensajeError>{errorExportar}</MensajeError>
        <Texto rol="nota" tono="tenue">
          Tiene información privada: no lo compartas.
        </Texto>
      </Tarjeta>
    </Seccion>
  );

  const borrarSeccion = perfil.borrar_desde ? (
    <Seccion titulo="Borrar mi cuenta" sinCaja>
      <Aviso tono="peligro" titulo="Tu cuenta se va a borrar">
        {`Se borra para siempre el ${fechaHora(perfil.borrar_desde, espacio.zona_horaria)}. Puedes cancelarlo.`}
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
        titulo="Borrar cuenta y datos"
        subtitulo="7 días para arrepentirte."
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
      <Cabecera titulo="Tus datos" volver />
      {v.grande ? (
        <>
          <LoQueLlevas />
          <Parejas partes={[1, 1]} izquierda={[exportarSeccion]} derecha={[borrarSeccion]} />
        </>
      ) : (
        <>
          {exportarSeccion}
          {borrarSeccion}
        </>
      )}

      <Hoja
        corta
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
          Se borra todo para siempre. Los espacios compartidos siguen para los demás.
        </Aviso>
        <Texto tono="suave">Tienes 7 días para cancelarlo. Antes, exporta tus datos.</Texto>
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

/** Cuánto hay guardado, y por dónde se trae lo que falta. */
function LoQueLlevas() {
  const t = useTema();
  const historia = useHistoria();
  const cuentas = useCuentas();
  const metas = useMetas();
  const n = historia.data?.length ?? 0;
  const primera = historia.data?.reduce((a, h) => (h.fecha < a ? h.fecha : a), '9999');
  const cifra = (x: number | undefined) => (x === undefined ? '…' : x.toLocaleString('es-DO'));
  return (
    <Seccion titulo="Lo que llevas en Koontar">
      <View style={{ padding: t.esp.xl, gap: t.esp.xl }}>
        <Reparto>
          <Kpi
            etiqueta="Gastos e ingresos"
            valor={<Texto rol="cifraGrande">{historia.isPending ? '…' : cifra(n)}</Texto>}
            nota={n > 0 && primera ? `Desde ${fechas.nombreMes(primera)}` : undefined}
          />
          <Kpi
            etiqueta="Cuentas y deudas"
            valor={<Texto rol="cifraGrande">{cifra(cuentas.data?.length)}</Texto>}
          />
          <Kpi
            etiqueta="Metas"
            valor={<Texto rol="cifraGrande">{cifra(metas.data?.length)}</Texto>}
          />
        </Reparto>
        <FichasIr
          alto={112}
          fichas={[
            {
              icono: 'receipt',
              titulo: 'Traer un estado de cuenta',
              detalle: 'Subes el PDF o el Excel de tu banco y se anota solo.',
              alPresionar: () => router.push('/importar'),
            },
            {
              icono: 'clipboard',
              titulo: 'Pasarte desde otra app',
              detalle: 'Qué anotar, en qué orden y qué tener a mano.',
              alPresionar: () => router.push('/traer'),
            },
          ]}
        />
      </View>
    </Seccion>
  );
}
