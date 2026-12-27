// Seguridad: cambiar el correo o la contraseña, cerrar sesión (aquí o en todos tus
// dispositivos) y, en la app instalada, el bloqueo con PIN o huella.
import { aMensaje } from '@koontar/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { usePendientes } from '@/lib/cola';
import { validarContrasena, validarCorreo } from '@/features/ajustes/logica';
import { useEspacio } from '@/lib/espacio';
import { useSesion } from '@/lib/sesion';
import { supabase } from '@/lib/supabase';
import { Aviso, Boton, Campo, Fila, MensajeError, Seccion, Texto } from '@/ui/componentes';
import { Cabecera, Hoja, Pantalla, useEmergente } from '@/ui/estructura';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

type Panel = null | 'correo' | 'contrasena' | 'salir';

export default function Seguridad() {
  const t = useTema();
  const v = useVentana();
  const emergente = useEmergente();
  const { sesion } = useSesion();
  const { completa } = useEspacio();
  const pendientes = usePendientes();
  const correo = sesion?.user.email ?? '';
  const correoPendiente = sesion?.user.new_email ?? null;
  const [panel, setPanel] = useState<Panel>(null);
  const [nuevoCorreo, setNuevoCorreo] = useState('');
  const [clave, setClave] = useState('');
  const [repetida, setRepetida] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  const abrir = (p: Panel) => {
    setError(null);
    setNuevoCorreo('');
    setClave('');
    setRepetida('');
    setPanel(p);
  };

  const cambiarCorreo = async () => {
    const e = validarCorreo(nuevoCorreo);
    if (e) return setError(e);
    if (nuevoCorreo.trim().toLowerCase() === correo.toLowerCase())
      return setError('Ese ya es tu correo.');
    setCargando(true);
    setError(null);
    try {
      const { error: x } = await supabase.auth.updateUser({ email: nuevoCorreo.trim() });
      if (x) throw x;
      setPanel(null);
      emergente('Te enviamos un enlace para confirmar el cambio. Revisa tu correo.');
    } catch (x) {
      setError(aMensaje(x));
    } finally {
      setCargando(false);
    }
  };

  const cambiarContrasena = async () => {
    const e = validarContrasena(clave, repetida);
    if (e) return setError(e);
    setCargando(true);
    setError(null);
    try {
      const { error: x } = await supabase.auth.updateUser({ password: clave });
      if (x) throw x;
      setPanel(null);
      emergente('Contraseña cambiada');
    } catch (x) {
      setError(aMensaje(x));
    } finally {
      setCargando(false);
    }
  };

  const salir = async (todos: boolean) => {
    setCargando(true);
    setError(null);
    try {
      const { error: x } = await supabase.auth.signOut({ scope: todos ? 'global' : 'local' });
      if (x) throw x;
      setPanel(null);
      router.replace('/entrar');
    } catch (x) {
      setError(aMensaje(x));
    } finally {
      setCargando(false);
    }
  };

  const acceso = (
    <Seccion titulo="Cómo entras">
      <Fila
        icono="envelope"
        titulo="Correo"
        subtitulo={
          correoPendiente
            ? `${correo} · Cambio pendiente a ${correoPendiente}`
            : correo || 'Sin correo'
        }
        alPresionar={() => abrir('correo')}
        etiquetaAccesible="Cambiar correo"
      />
      <Fila
        icono="key"
        titulo="Contraseña"
        subtitulo="Cámbiala si crees que alguien más la conoce."
        alPresionar={() => abrir('contrasena')}
        etiquetaAccesible="Cambiar contraseña"
      />
    </Seccion>
  );

  const bloqueo = (
    <Seccion titulo="Bloqueo de la app">
      <Fila
        icono="fingerprint"
        titulo="PIN o huella"
        subtitulo="Llega en la app instalada en tu teléfono: podrás pedir tu huella, tu cara o un PIN al abrir Koontar."
      />
    </Seccion>
  );

  const sesionSeccion = (
    <Seccion titulo="Sesión">
      <Fila
        icono="sign-out"
        titulo="Cerrar sesión"
        subtitulo="Tus datos quedan guardados; vuelves a entrar con tu correo."
        alPresionar={() => abrir('salir')}
        destructiva
      />
    </Seccion>
  );

  return (
    <Pantalla ancho={v.grande ? 'completo' : 'formulario'}>
      <Cabecera titulo="Seguridad" volver />
      {v.grande ? (
        <View style={{ flexDirection: 'row', gap: t.esp.xxl, alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: t.esp.xl, minWidth: 0 }}>
            {acceso}
            {sesionSeccion}
          </View>
          <View style={{ flex: 1, gap: t.esp.xl, minWidth: 0 }}>{bloqueo}</View>
        </View>
      ) : (
        <>
          {acceso}
          {bloqueo}
          {sesionSeccion}
        </>
      )}
      <Texto rol="nota" tono="tenue">
        Koontar nunca te pedirá tu contraseña por correo, mensaje o llamada.
      </Texto>

      <Hoja
        visible={panel === 'correo'}
        alCerrar={() => setPanel(null)}
        titulo="Cambiar correo"
        pie={
          <Boton
            etiqueta="Enviar enlace de confirmación"
            icono="envelope"
            ancho
            cargando={cargando}
            alPresionar={() => void cambiarCorreo()}
          />
        }
      >
        <Texto tono="suave">{`Tu correo actual es ${correo}. Te enviaremos un enlace al correo nuevo para confirmarlo; hasta entonces sigues entrando con el actual.`}</Texto>
        <Campo
          etiqueta="Correo nuevo"
          value={nuevoCorreo}
          onChangeText={setNuevoCorreo}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          autoCorrect={false}
        />
        <MensajeError>{error}</MensajeError>
      </Hoja>

      <Hoja
        visible={panel === 'contrasena'}
        alCerrar={() => setPanel(null)}
        titulo="Cambiar contraseña"
        pie={
          <Boton
            etiqueta="Guardar contraseña"
            icono="check"
            ancho
            cargando={cargando}
            alPresionar={() => void cambiarContrasena()}
          />
        }
      >
        <Campo
          etiqueta="Contraseña nueva"
          value={clave}
          onChangeText={setClave}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="new-password"
          ayuda="Al menos 8 caracteres, con letras y números."
        />
        <Campo
          etiqueta="Repite la contraseña"
          value={repetida}
          onChangeText={setRepetida}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="new-password"
        />
        <MensajeError>{error}</MensajeError>
      </Hoja>

      <Hoja visible={panel === 'salir'} alCerrar={() => setPanel(null)} titulo="Cerrar sesión">
        <Texto tono="suave">Tus datos quedan guardados en tu cuenta.</Texto>
        {pendientes.length > 0 ? (
          <Aviso
            tono="aviso"
            titulo={
              pendientes.length === 1
                ? 'Tienes 1 movimiento sin enviar'
                : `Tienes ${pendientes.length} movimientos sin enviar`
            }
          >
            Se guardaron sin conexión y todavía no llegan al servidor. Conéctate a internet y espera
            a que se envíen antes de cerrar sesión.
          </Aviso>
        ) : null}
        <Boton
          variante="peligro"
          icono="sign-out"
          etiqueta="Cerrar sesión aquí"
          ancho
          cargando={cargando}
          alPresionar={() => void salir(false)}
        />
        {completa ? (
          <Boton
            variante="secundario"
            etiqueta="Cerrar sesión en todos mis dispositivos"
            ancho
            alPresionar={() => void salir(true)}
          />
        ) : null}
        <MensajeError>{error}</MensajeError>
        {completa ? (
          <Aviso tono="info">
            Cerrar en todos tus dispositivos sirve si perdiste un teléfono o entraste en una
            computadora ajena.
          </Aviso>
        ) : null}
      </Hoja>
    </Pantalla>
  );
}
