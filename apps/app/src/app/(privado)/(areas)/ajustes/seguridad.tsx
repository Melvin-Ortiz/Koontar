// Seguridad: cambiar el correo o la contraseña, cerrar sesión (aquí o en todos tus
// dispositivos) y bloquear la app con PIN o huella.
import { aMensaje } from '@koontar/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { usePendientes } from '@/lib/cola';
import { validarContrasena, validarCorreo } from '@/features/ajustes/logica';
import { dejarDeRecibir } from '@/features/ajustes/notificaciones';
import { AjusteBloqueo } from '@/features/bloqueo/AjusteBloqueo';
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
  const [codigo, setCodigo] = useState('');
  const [pideCodigo, setPideCodigo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  const abrir = (p: Panel) => {
    setError(null);
    setNuevoCorreo('');
    setClave('');
    setRepetida('');
    setCodigo('');
    setPideCodigo(false);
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
      const { error: x } = await supabase.auth.updateUser({
        password: clave,
        ...(pideCodigo ? { nonce: codigo.trim() } : {}),
      });
      // Entró hace más de un día: antes de cambiarla, un código al correo confirma que es la
      // persona y no alguien que encontró la sesión abierta.
      if (x && 'code' in x && x.code === 'reauthentication_needed') {
        const { error: y } = await supabase.auth.reauthenticate();
        if (y) throw y;
        setPideCodigo(true);
        return;
      }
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
      await dejarDeRecibir(todos);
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

        alPresionar={() => abrir('contrasena')}
        etiquetaAccesible="Cambiar contraseña"
      />
    </Seccion>
  );

  const bloqueo = <AjusteBloqueo />;

  const sesionSeccion = (
    <Seccion titulo="Sesión">
      <Fila
        icono="sign-out"
        titulo="Cerrar sesión"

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
        Nunca te pediremos tu contraseña.
      </Texto>

      <Hoja
        corta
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
        <Texto tono="suave">{`Ahora es ${correo}. Confirmas con un enlace al nuevo.`}</Texto>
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
        corta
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
        {pideCodigo ? (
          <Campo
            etiqueta={`Código que enviamos a ${correo}`}
            value={codigo}
            onChangeText={setCodigo}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            autoFocus
          />
        ) : null}
        <MensajeError>{error}</MensajeError>
      </Hoja>

      <Hoja
        corta
        visible={panel === 'salir'}
        alCerrar={() => setPanel(null)}
        titulo="Cerrar sesión"
      >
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
            Conéctate a internet antes de cerrar sesión.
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
        {completa ? <Aviso tono="info">Útil si perdiste un teléfono.</Aviso> : null}
      </Hoja>
    </Pantalla>
  );
}
