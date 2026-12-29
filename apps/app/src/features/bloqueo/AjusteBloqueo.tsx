import { useEffect, useState } from 'react';
import { View } from 'react-native';

import {
  Boton,
  Enlace,
  Fila,
  FilaInterruptor,
  MensajeError,
  Seccion,
  Segmentado,
  Texto,
} from '@/ui/componentes';
import { Hoja, useEmergente } from '@/ui/estructura';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

import {
  cambiarHuella,
  cambiarMinutos,
  ponerPin,
  probarPin,
  quitarBloqueo,
  useBloqueo,
} from './bloqueo';
import { EntradaPin } from './EntradaPin';
import { hayHuella, NOMBRE_HUELLA } from './huella';
import { falloDePin, LARGO_MAXIMO, LARGO_MINIMO, TIEMPOS } from './logica';

type Paso = null | { que: 'actual'; para: 'cambiar' | 'quitar' } | { que: 'nuevo' | 'repetir' };

/** Ajustes › Seguridad: poner, cambiar o quitar el PIN, la huella y cada cuánto se bloquea. */
export function AjusteBloqueo() {
  const t = useTema();
  const v = useVentana();
  const emergente = useEmergente();
  const b = useBloqueo();
  const [conHuella, setConHuella] = useState(false);
  const [paso, setPaso] = useState<Paso>(null);
  const [pin, setPin] = useState('');
  const [nuevo, setNuevo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [mal, setMal] = useState(0);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => void hayHuella().then(setConHuella), []);

  const ir = (p: Paso) => {
    setPin('');
    setError(null);
    setPaso(p);
  };
  const fallar = (texto: string) => {
    setPin('');
    setError(texto);
    setMal((x) => x + 1);
  };

  const conActual = async (p: string, para: 'cambiar' | 'quitar') => {
    setOcupado(true);
    const r = await probarPin(p);
    setOcupado(false);
    if (r === 'espera') return fallar('Demasiados intentos. Espera un poco.');
    if (r !== 'bien') return fallar('Ese no es tu PIN.');
    if (para === 'cambiar') return ir({ que: 'nuevo' });
    quitarBloqueo();
    ir(null);
    emergente('Koontar ya no pide PIN');
  };
  const seguir = () => {
    const f = falloDePin(pin);
    if (f) return fallar(f);
    setNuevo(pin);
    ir({ que: 'repetir' });
  };
  const terminar = async (p: string) => {
    if (p !== nuevo) {
      fallar('No coinciden. Elige tu PIN otra vez.');
      return setPaso({ que: 'nuevo' });
    }
    setOcupado(true);
    try {
      await ponerPin(p);
      setNuevo('');
      ir(null);
      emergente(b.puesto ? 'PIN cambiado' : 'Koontar queda protegida con tu PIN');
    } catch {
      fallar('Este equipo no deja guardar el PIN. ¿Estás en una ventana privada?');
      setPaso({ que: 'nuevo' });
    } finally {
      setOcupado(false);
    }
  };

  const titulo =
    paso?.que === 'actual'
      ? 'Tu PIN actual'
      : paso?.que === 'repetir'
        ? 'Repítelo'
        : 'Elige tu PIN';

  return (
    <Seccion titulo="Bloqueo de la app">
      <FilaInterruptor
        icono="lock"
        titulo="Pedir PIN al abrir"
        subtitulo={b.puesto ? undefined : 'Para que nadie más vea tu dinero en este equipo.'}
        valor={b.puesto}
        alCambiar={(si) => ir(si ? { que: 'nuevo' } : { que: 'actual', para: 'quitar' })}
      />
      {b.puesto ? (
        <>
          {conHuella ? (
            <FilaInterruptor
              icono="fingerprint"
              titulo={NOMBRE_HUELLA}
              valor={b.huella}
              alCambiar={(si) =>
                void cambiarHuella(si).then((ok) => {
                  if (!ok)
                    emergente('No se pudo activar. Tu PIN sigue funcionando.', { error: true });
                })
              }
            />
          ) : null}
          <Fila
            icono="key"
            titulo="Cambiar PIN"
            alPresionar={() => ir({ que: 'actual', para: 'cambiar' })}
          />
          <View style={{ padding: t.esp.lg, gap: t.esp.sm }}>
            <Texto rol="etiqueta" tono="suave">
              Se bloquea
            </Texto>
            <Segmentado
              ancho={!v.amplia}
              etiqueta="Cuándo se bloquea"
              opciones={[...TIEMPOS]}
              valor={String(b.minutos) as (typeof TIEMPOS)[number]['valor']}
              alCambiar={(x) => cambiarMinutos(Number(x))}
            />
          </View>
        </>
      ) : null}

      <Hoja corta visible={paso !== null} alCerrar={() => ir(null)} titulo={titulo}>
        {paso?.que === 'nuevo' ? (
          <Texto tono="suave">{`De ${LARGO_MINIMO} a ${LARGO_MAXIMO} números. Si lo olvidas, entras otra vez con tu cuenta.`}</Texto>
        ) : null}
        <MensajeError>{error}</MensajeError>
        {paso?.que === 'actual' ? (
          <EntradaPin
            key="actual"
            largo={b.largo}
            valor={pin}
            alCambiar={setPin}
            alCompletar={(p) => void conActual(p, paso.para)}
            mal={mal}
            apagado={ocupado}
          />
        ) : paso?.que === 'repetir' ? (
          <>
            <EntradaPin
              key="repetir"
              largo={nuevo.length}
              valor={pin}
              alCambiar={setPin}
              alCompletar={(p) => void terminar(p)}
              mal={mal}
              apagado={ocupado}
            />
            <Enlace etiqueta="Elegir otro" alPresionar={() => ir({ que: 'nuevo' })} />
          </>
        ) : (
          <>
            <EntradaPin key="nuevo" largo={LARGO_MAXIMO} valor={pin} alCambiar={setPin} mal={mal} />
            <Boton
              etiqueta="Seguir"
              ancho
              deshabilitado={pin.length < LARGO_MINIMO}
              alPresionar={seguir}
            />
          </>
        )}
      </Hoja>
    </Seccion>
  );
}
