// Avisos del banco por correo: la persona reenvía a su dirección de Koontar los correos que su
// banco ya le manda, y llegan aquí convertidos en movimientos por revisar.
import { aMensaje } from '@koontar/core';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import {
  direccionDe,
  DOMINIO_BUZON,
  useAbrirBuzon,
  useBuzon,
  useCerrarBuzon,
} from '@/features/anotar/buzon';
import { useCorreos } from '@/features/anotar/datos';
import { Aviso, Boton, Esqueleto, Fila, Seccion, Tarjeta, Texto } from '@/ui/componentes';
import { Cabecera, EstadoError, Hoja, Pantalla, useEmergente } from '@/ui/estructura';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

const PASOS: { titulo: string; texto: string }[] = [
  {
    titulo: 'Copia tu dirección',
    texto: 'Es solo tuya: no la publiques.',
  },
  {
    titulo: 'Agrégala en tu Gmail',
    texto: 'En una computadora: Configuración, Reenvío, Agregar dirección. El código sale aquí.',
  },
  {
    titulo: 'Reenvía solo los de tu banco',
    texto: 'En un aviso de tu banco: tres puntos, Filtrar mensajes como este, Reenviarlo a.',
  },
];

export default function AvisosDelBanco() {
  const t = useTema();
  const v = useVentana();
  const emergente = useEmergente();
  const q = useBuzon(true);
  const correos = useCorreos();
  const abrir = useAbrirBuzon();
  const cerrar = useCerrarBuzon();
  const [preguntando, setPreguntando] = useState<'cambiar' | 'apagar' | null>(null);

  if (!DOMINIO_BUZON) return <Redirect href="/ajustes" />;

  const falla = (e: unknown) => emergente(aMensaje(e), { error: true });
  const copiar = async (texto: string, que: string) => {
    try {
      if (Platform.OS !== 'web') throw new Error('sin_portapapeles');
      await navigator.clipboard.writeText(texto);
      emergente(`${que} copiada`);
    } catch {
      emergente('Mantén presionado el texto para copiarlo');
    }
  };
  const cabecera = (
    <Cabecera
      titulo="Avisos del banco"

      volver
    />
  );
  if (q.isPending) {
    return (
      <Pantalla ancho="lectura">
        {cabecera}
        <Esqueleto alto={200} radio={t.radio.lg} />
      </Pantalla>
    );
  }
  if (q.isError) {
    return (
      <Pantalla ancho="lectura">
        {cabecera}
        <EstadoError error={q.error} alReintentar={() => void q.refetch()} />
      </Pantalla>
    );
  }
  const b = q.data;
  const llegaron = correos.data?.length ?? 0;

  return (
    <Pantalla ancho="lectura">
      {cabecera}
      {!b ? (
        <Tarjeta estilo={{ gap: t.esp.lg }}>
          <View style={{ gap: t.esp.sm }}>
            <Texto rol="subtitulo" rolAccesible="header">
              Una dirección solo para tus avisos
            </Texto>
            <Texto tono="suave">Reenvía ahí los avisos de tu banco y te los dejamos listos.</Texto>
            <Texto tono="suave">
              No entramos a tu correo ni a tu banco. Los códigos de seguridad no se guardan.
            </Texto>
          </View>
          <Boton
            etiqueta="Crear mi dirección"
            icono="envelope"
            ancho={!v.amplia}
            cargando={abrir.isPending}
            alPresionar={() => abrir.mutate(false, { onError: falla })}
          />
        </Tarjeta>
      ) : (
        <>
          <Tarjeta estilo={{ gap: t.esp.md }}>
            <Texto rol="etiqueta" tono="suave">
              Tu dirección
            </Texto>
            <Texto rol="cuerpoFuerte" seleccionable>
              {direccionDe(b)}
            </Texto>
            <Boton
              etiqueta="Copiar"
              icono="copy"
              ancho={!v.amplia}
              alPresionar={() => void copiar(direccionDe(b), 'Dirección')}
            />
          </Tarjeta>
          {b.codigo_reenvio ? (
            <Aviso tono="exito" titulo={`Tu código de Gmail es ${b.codigo_reenvio}`}>
              Escríbelo en Gmail y toca Verificar.
            </Aviso>
          ) : null}
          {llegaron > 0 ? (
            <Aviso
              tono="info"
              titulo={llegaron === 1 ? 'Llegó 1 aviso' : `Llegaron ${llegaron} avisos`}
              accion={{
                etiqueta: 'Revisar',
                alPresionar: () =>
                  router.push({ pathname: '/anotar', params: { de: 'correo' } } as never),
              }}
            />
          ) : null}
          <Seccion titulo="Cómo se conecta" sinCaja>
            <Tarjeta estilo={{ gap: t.esp.lg }}>
              {PASOS.map((p, i) => (
                <View key={p.titulo} style={{ flexDirection: 'row', gap: t.esp.md }}>
                  <View
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 14,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: t.c.primarioSuave,
                    }}
                  >
                    <Texto rol="etiqueta" tono="primario">
                      {String(i + 1)}
                    </Texto>
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Texto rol="cuerpoFuerte">{p.titulo}</Texto>
                    <Texto tono="suave">{p.texto}</Texto>
                  </View>
                </View>
              ))}
            </Tarjeta>
          </Seccion>
          <Seccion>
            <Fila
              icono="repeat"
              titulo="Cambiar la dirección"
              subtitulo="La de ahora deja de recibir."
              alPresionar={() => setPreguntando('cambiar')}
            />
            <Fila
              icono="trash"
              titulo="Apagar los avisos por correo"

              destructiva
              alPresionar={() => setPreguntando('apagar')}
            />
          </Seccion>
        </>
      )}
      <Hoja
        visible={preguntando !== null}
        alCerrar={() => setPreguntando(null)}
        titulo={
          preguntando === 'apagar' ? '¿Apagar los avisos por correo?' : '¿Cambiar la dirección?'
        }
        pie={
          <Boton
            etiqueta={preguntando === 'apagar' ? 'Apagar' : 'Cambiar'}
            variante={preguntando === 'apagar' ? 'peligro' : 'primario'}
            ancho
            tamano="lg"
            cargando={abrir.isPending || cerrar.isPending}
            alPresionar={() =>
              (preguntando === 'apagar' ? cerrar.mutateAsync(undefined) : abrir.mutateAsync(true))
                .then(() => setPreguntando(null))
                .catch(falla)
            }
          />
        }
      >
        <Texto tono="suave">
          {preguntando === 'apagar'
            ? 'Lo guardado se queda. Quita también el reenvío en tu correo.'
            : 'Pon la nueva en tu correo.'}
        </Texto>
      </Hoja>
    </Pantalla>
  );
}
