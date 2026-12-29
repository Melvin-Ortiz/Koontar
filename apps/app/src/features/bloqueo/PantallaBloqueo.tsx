import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { usePendientes } from '@/lib/cola';
import { Boton, Enlace, Texto } from '@/ui/componentes';
import { Hoja } from '@/ui/estructura';
import { Icono } from '@/ui/iconos';
import { Marca } from '@/ui/marca';
import { useTema } from '@/ui/tema';

import { abrir, abrirConHuella, olvidar, probarPin, useBloqueo } from './bloqueo';
import { EntradaPin } from './EntradaPin';
import { NOMBRE_HUELLA } from './huella';
import { INTENTOS_MAXIMOS } from './logica';

function useSegundos(hasta: number): number {
  const [ahora, setAhora] = useState(() => Date.now());
  const falta = Math.max(0, Math.ceil((hasta - ahora) / 1000));
  useEffect(() => {
    if (hasta <= Date.now()) return;
    const mirar = () => setAhora(Date.now());
    const ya = setTimeout(mirar, 0);
    const r = setInterval(() => {
      mirar();
      if (Date.now() >= hasta) clearInterval(r);
    }, 500);
    return () => {
      clearTimeout(ya);
      clearInterval(r);
    };
  }, [hasta]);
  return falta;
}

const enTexto = (s: number) =>
  s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s} s`;

/** Koontar cerrada: el punto focal son los puntos del PIN y nada más compite con ellos. */
export function PantallaBloqueo() {
  const t = useTema();
  const m = useSafeAreaInsets();
  const { largo, huella, fallos, hasta } = useBloqueo();
  const pendientes = usePendientes().length;
  const [pin, setPin] = useState('');
  const [mal, setMal] = useState(0);
  const [probando, setProbando] = useState(false);
  const [olvido, setOlvido] = useState(false);
  const [saliendo, setSaliendo] = useState(false);
  const espera = useSegundos(hasta);

  // En el teléfono la huella se pide sola; en la web el navegador quiere un toque antes.
  useEffect(() => {
    if (huella && Platform.OS !== 'web') void abrirConHuella();
  }, [huella]);

  const probar = async (p: string) => {
    setProbando(true);
    const r = await probarPin(p);
    setProbando(false);
    if (r === 'bien') return abrir();
    setPin('');
    if (r === 'mal') setMal((x) => x + 1);
  };

  const quedan = INTENTOS_MAXIMOS - fallos;
  const nota =
    espera > 0
      ? `Demasiados intentos. Prueba en ${enTexto(espera)}.`
      : fallos >= 5
        ? `PIN incorrecto. ${quedan === 1 ? 'Queda 1 intento' : `Quedan ${quedan} intentos`} antes de cerrar tu sesión aquí.`
        : fallos > 0
          ? 'PIN incorrecto.'
          : null;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: t.c.fondo }}
      contentContainerStyle={{
        flexGrow: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingTop: m.top + t.esp.xl,
        paddingBottom: m.bottom + t.esp.xl,
        paddingHorizontal: t.esp.lg,
      }}
    >
      <View style={{ width: '100%', maxWidth: 340, gap: t.esp.xxl }}>
        <View style={{ alignItems: 'center', gap: t.esp.lg }}>
          <Marca tamano={34} />
          <Texto rol="titulo" alinear="center">
            Escribe tu PIN
          </Texto>
        </View>
        <View style={{ gap: t.esp.md }}>
          <View
            style={{ minHeight: 44, justifyContent: 'center' }}
            accessibilityLiveRegion="polite"
          >
            {nota ? (
              <Texto alinear="center" tono="peligro">
                {nota}
              </Texto>
            ) : null}
          </View>
          <EntradaPin
            largo={largo}
            valor={pin}
            alCambiar={setPin}
            alCompletar={(p) => void probar(p)}
            mal={mal}
            apagado={espera > 0 || probando}
            esquina={
              huella ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Abrir con ${NOMBRE_HUELLA.toLowerCase()}`}
                  onPress={() => void abrirConHuella()}
                  style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Icono nombre="fingerprint" tamano={30} color={t.c.primario} />
                </Pressable>
              ) : null
            }
          />
        </View>
        <View style={{ alignItems: 'center' }}>
          <Enlace etiqueta="Olvidé mi PIN" alPresionar={() => setOlvido(true)} />
        </View>
      </View>

      <Hoja corta visible={olvido} alCerrar={() => setOlvido(false)} titulo="¿Olvidaste tu PIN?">
        <Texto tono="suave">
          Cierras la sesión en este equipo y entras otra vez con tu cuenta. Tu dinero y tus
          movimientos siguen ahí.
        </Texto>
        {pendientes > 0 ? (
          <Texto tono="suave">
            {pendientes === 1
              ? 'Tienes 1 movimiento sin enviar: se envía cuando vuelvas a entrar aquí.'
              : `Tienes ${pendientes} movimientos sin enviar: se envían cuando vuelvas a entrar aquí.`}
          </Texto>
        ) : null}
        <Boton
          etiqueta="Cerrar sesión y entrar de nuevo"
          ancho
          cargando={saliendo}
          alPresionar={() => {
            setSaliendo(true);
            void olvidar();
          }}
        />
      </Hoja>
    </ScrollView>
  );
}
