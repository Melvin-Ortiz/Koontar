// Entrar o crear cuenta. Por defecto, con un código de 6 dígitos al correo (sin contraseña);
// también con contraseña (10 o más caracteres; Supabase rechaza las filtradas) o con Google y Apple cuando el proyecto los tiene encendidos.
import { aMensaje } from '@koontar/core';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';

import { VERSION_LEGAL } from '@/features/legal/documentos';
import { proveedoresActivos, supabase } from '@/lib/supabase';
import { Boton, Campo, Divisor, Enlace, MensajeError, Texto } from '@/ui/componentes';
import { Icono } from '@/ui/iconos';
import { Marca } from '@/ui/marca';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

WebBrowser.maybeCompleteAuthSession();

const ESCENA = require('../../assets/escenas/entrar.webp');

type Paso = 'correo' | 'codigo' | 'contrasena';

export default function Entrar() {
  const t = useTema();
  const v = useVentana();
  const [paso, setPaso] = useState<Paso>('correo');
  const { data: proveedores } = useQuery({
    queryKey: ['proveedores-acceso'],
    queryFn: proveedoresActivos,
    staleTime: Infinity,
  });
  const conGoogle = proveedores?.google === true;
  const conApple = proveedores?.apple === true && Platform.OS !== 'android';
  const [correo, setCorreo] = useState('');
  const [codigo, setCodigo] = useState('');
  const [clave, setClave] = useState('');
  const [nueva, setNueva] = useState(false);
  const [acepta, setAcepta] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const correoValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo.trim());

  async function guardarConsentimiento() {
    const { data } = await supabase.auth.getUser();
    if (!data.user) return;
    await supabase.from('aceptaciones_legales').upsert(
      [
        { usuario_id: data.user.id, documento: 'terminos', version: VERSION_LEGAL },
        { usuario_id: data.user.id, documento: 'privacidad', version: VERSION_LEGAL },
        { usuario_id: data.user.id, documento: 'transferencia_datos', version: VERSION_LEGAL },
      ],
      { onConflict: 'usuario_id,documento,version', ignoreDuplicates: true },
    );
  }

  async function ejecutar(fn: () => Promise<void>) {
    setError(null);
    setOcupado(true);
    try {
      await fn();
    } catch (e) {
      setError(aMensaje(e));
    } finally {
      setOcupado(false);
    }
  }

  const pedirCodigo = () =>
    ejecutar(async () => {
      if (!correoValido) throw new Error('Escribe un correo válido.');
      if (!acepta) throw new Error('Para seguir, acepta los términos y la política de privacidad.');
      const { error: e } = await supabase.auth.signInWithOtp({
        email: correo.trim().toLowerCase(),
        options: { shouldCreateUser: true, emailRedirectTo: Linking.createURL('/') },
      });
      if (e) throw e;
      setPaso('codigo');
    });

  const verificar = () =>
    ejecutar(async () => {
      const { error: e } = await supabase.auth.verifyOtp({
        email: correo.trim().toLowerCase(),
        token: codigo.trim(),
        type: 'email',
      });
      if (e) throw e;
      await guardarConsentimiento();
    });

  const conClave = () =>
    ejecutar(async () => {
      if (!correoValido) throw new Error('Escribe un correo válido.');
      if (nueva) {
        if (clave.length < 10) throw new Error('La contraseña debe tener al menos 10 caracteres.');
        if (!acepta)
          throw new Error('Para seguir, acepta los términos y la política de privacidad.');
        const { data, error: e } = await supabase.auth.signUp({
          email: correo.trim().toLowerCase(),
          password: clave,
        });
        if (e) throw e;
        if (!data.session) {
          setPaso('codigo');
          return;
        }
        await guardarConsentimiento();
      } else {
        const { error: e } = await supabase.auth.signInWithPassword({
          email: correo.trim().toLowerCase(),
          password: clave,
        });
        if (e) throw e;
      }
    });

  const conProveedor = (proveedor: 'google' | 'apple') =>
    ejecutar(async () => {
      if (!acepta) throw new Error('Para seguir, acepta los términos y la política de privacidad.');
      const redirectTo = Linking.createURL('/');
      if (Platform.OS === 'web') {
        const { error: e } = await supabase.auth.signInWithOAuth({
          provider: proveedor,
          options: { redirectTo },
        });
        if (e) throw e;
        return;
      }
      const { data, error: e } = await supabase.auth.signInWithOAuth({
        provider: proveedor,
        options: { redirectTo, skipBrowserRedirect: true },
      });
      if (e) throw e;
      const r = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (r.type !== 'success') return;
      const codigoUrl = new URL(r.url).searchParams.get('code');
      if (codigoUrl) {
        const { error: e2 } = await supabase.auth.exchangeCodeForSession(codigoUrl);
        if (e2) throw e2;
        await guardarConsentimiento();
      }
    });

  const formulario = (
    <View style={{ gap: t.esp.lg, width: '100%', maxWidth: 420 }}>
      {paso === 'codigo' ? (
        <>
          <View style={{ gap: 6 }}>
            <Texto rol="titulo" rolAccesible="header">
              Revisa tu correo
            </Texto>
            <Texto tono="suave">
              Te enviamos un código de 6 dígitos a {correo.trim()}. Vence en una hora.
            </Texto>
          </View>
          <Campo
            etiqueta="Código"
            value={codigo}
            onChangeText={(x) => setCodigo(x.replace(/\D/g, '').slice(0, 6))}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            autoFocus
            onSubmitEditing={verificar}
            style={{ letterSpacing: 6, fontSize: 22 }}
          />
          <MensajeError>{error}</MensajeError>
          <Boton
            etiqueta="Entrar"
            ancho
            tamano="lg"
            cargando={ocupado}
            deshabilitado={codigo.length !== 6}
            alPresionar={verificar}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Enlace etiqueta="Cambiar correo" alPresionar={() => setPaso('correo')} />
            <Enlace etiqueta="Enviar otro código" alPresionar={pedirCodigo} />
          </View>
        </>
      ) : (
        <>
          <View style={{ gap: 6 }}>
            <Texto rol="titulo" rolAccesible="header">
              Tu dinero, claro
            </Texto>
            <Texto tono="suave">Entra o crea tu cuenta. Es gratis y toma un minuto.</Texto>
          </View>
          <Campo
            etiqueta="Correo"
            value={correo}
            onChangeText={setCorreo}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            placeholder="tu@correo.com"
            onSubmitEditing={paso === 'correo' ? pedirCodigo : undefined}
          />
          {paso === 'contrasena' ? (
            <Campo
              etiqueta="Contraseña"
              value={clave}
              onChangeText={setClave}
              secureTextEntry
              autoComplete={nueva ? 'new-password' : 'current-password'}
              textContentType={nueva ? 'newPassword' : 'password'}
              ayuda={
                nueva ? 'Al menos 10 caracteres. No uses una que ya uses en otro sitio.' : undefined
              }
              onSubmitEditing={conClave}
            />
          ) : null}
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: acepta }}
            onPress={() => setAcepta(!acepta)}
            style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}
          >
            <View
              style={{
                width: 22,
                height: 22,
                borderRadius: 6,
                borderWidth: 2,
                marginTop: 1,
                borderColor: acepta ? t.c.primario : t.c.bordeFuerte,
                backgroundColor: acepta ? t.c.primario : 'transparent',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {acepta ? (
                <Icono nombre="check" tamano={14} color={t.c.sobrePrimario} peso="bold" />
              ) : null}
            </View>
            <View style={{ flex: 1 }}>
              <Texto rol="etiqueta" tono="suave">
                Acepto los términos y la política de privacidad, incluido que mis datos se guarden
                en servidores fuera de mi país.
              </Texto>
            </View>
          </Pressable>
          <View style={{ flexDirection: 'row', gap: 16 }}>
            <Enlace
              etiqueta="Leer los términos"
              alPresionar={() => router.push('/legal/terminos')}
            />
            <Enlace
              etiqueta="Leer la privacidad"
              alPresionar={() => router.push('/legal/privacidad')}
            />
          </View>
          <MensajeError>{error}</MensajeError>
          {paso === 'correo' ? (
            <Boton
              etiqueta="Recibir un código"
              ancho
              tamano="lg"
              cargando={ocupado}
              alPresionar={pedirCodigo}
            />
          ) : (
            <Boton
              etiqueta={nueva ? 'Crear cuenta' : 'Entrar'}
              ancho
              tamano="lg"
              cargando={ocupado}
              alPresionar={conClave}
            />
          )}
          {conGoogle || conApple ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Divisor />
              </View>
              <Texto rol="nota" tono="tenue">
                o
              </Texto>
              <View style={{ flex: 1 }}>
                <Divisor />
              </View>
            </View>
          ) : null}
          {conGoogle ? (
            <Boton
              etiqueta="Seguir con Google"
              variante="secundario"
              ancho
              alPresionar={() => void conProveedor('google')}
            />
          ) : null}
          {conApple ? (
            <Boton
              etiqueta="Seguir con Apple"
              variante="secundario"
              ancho
              alPresionar={() => void conProveedor('apple')}
            />
          ) : null}
          {paso === 'correo' ? (
            <Enlace etiqueta="Usar contraseña" alPresionar={() => setPaso('contrasena')} />
          ) : (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Enlace
                etiqueta={nueva ? 'Ya tengo cuenta' : 'Crear cuenta con contraseña'}
                alPresionar={() => setNueva(!nueva)}
              />
              <Enlace etiqueta="Usar un código" alPresionar={() => setPaso('correo')} />
            </View>
          )}
        </>
      )}
    </View>
  );

  // Teléfono y tableta: la escena arriba, a todo el ancho, y el formulario en una hoja que
  // sube sobre ella. Escritorio: el formulario a la izquierda y la escena a la derecha, a
  // toda la altura, con el mensaje en un bloque de color sólido (nunca texto sobre la foto).
  if (!v.grande) {
    const altoEscena = Math.round(
      Math.min(v.clase === 'tablet' ? 420 : 300, Math.max(200, v.alto * 0.34)),
    );
    return (
      <ScrollView
        style={{ flex: 1, backgroundColor: t.c.fondo }}
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
      >
        <Image
          source={ESCENA}
          style={{ width: '100%', height: altoEscena }}
          contentFit="cover"
          contentPosition={{ top: '42%', left: '54%' }}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
        <View
          style={{
            flexGrow: 1,
            marginTop: -28,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            backgroundColor: t.c.fondo,
            alignItems: 'center',
            paddingHorizontal: t.esp.xl,
            paddingTop: t.esp.xl,
            paddingBottom: t.esp.xxl,
            gap: t.esp.xl,
          }}
        >
          <View style={{ width: '100%', maxWidth: 420 }}>
            <Marca tamano={40} />
          </View>
          {formulario}
        </View>
      </ScrollView>
    );
  }

  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: t.c.fondo }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1, padding: 48 }}
        keyboardShouldPersistTaps="handled"
      >
        <Marca tamano={44} />
        <View
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 32 }}
        >
          {formulario}
        </View>
      </ScrollView>
      <View style={{ flex: v.clase === 'ancho' ? 1.15 : 1, backgroundColor: t.c.tinta }}>
        <Image
          source={ESCENA}
          style={{ flex: 1 }}
          contentFit="cover"
          contentPosition={{ top: '45%', left: '58%' }}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
        <View style={{ paddingHorizontal: 56, paddingVertical: 44, gap: 10 }}>
          <Texto rol="display" tono="sobreTinta" estilo={{ maxWidth: 520 }}>
            Cada decisión cuenta.
          </Texto>
          <Texto tono="sobreTinta" estilo={{ opacity: 0.88, maxWidth: 520 }}>
            Anota en tres toques, sabe cuánto te queda hasta el próximo cobro y lleva tus metas,
            tarjetas y SAN en un solo lugar.
          </Texto>
        </View>
      </View>
    </View>
  );
}
