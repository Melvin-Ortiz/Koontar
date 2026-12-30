// Entrar o crear cuenta. Por defecto, con un código de 6 dígitos al correo (sin contraseña);
// también con contraseña (8 o más caracteres, con letras y números, igual que en Supabase) o con Google y Apple cuando el proyecto los tiene encendidos.
import { aMensaje, ErrorParaPersona } from '@koontar/core';
import { Image } from 'expo-image';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { validarContrasena } from '@/features/ajustes/logica';
import { useInstalar } from '@/features/instalar/instalar';
import { guardarAceptacion, recordarAceptacion } from '@/features/legal/aceptacion';
import { almacen } from '@/lib/almacen';
import { proveedoresActivos, supabase } from '@/lib/supabase';
import { Boton, Campo, Divisor, Enlace, MensajeError, Texto } from '@/ui/componentes';
import { Icono } from '@/ui/iconos';
import { Marca } from '@/ui/marca';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';
import { useQuery } from '@/lib/lectura';

WebBrowser.maybeCompleteAuthSession();

const ESCENA = require('../../assets/escenas/entrar.webp');

type Paso = 'correo' | 'codigo' | 'contrasena';

/**
 * A quién se le mandó el código. En el iPhone, ir a leer el correo cierra la app instalada: al
 * volver tiene que seguir pidiendo el código y no el correo otra vez.
 */
const CLAVE_ESPERA = 'koontar.codigo.v1';
const VALE_CODIGO = 15 * 60_000;

function codigoPedido(): string | null {
  try {
    const p = JSON.parse(almacen.getItem(CLAVE_ESPERA) ?? 'null') as {
      correo: string;
      cuando: number;
    } | null;
    return p && Date.now() - p.cuando < VALE_CODIGO ? p.correo : null;
  } catch {
    return null;
  }
}

function anotarCodigo(correo: string | null) {
  try {
    if (correo === null) almacen.removeItem(CLAVE_ESPERA);
    else almacen.setItem(CLAVE_ESPERA, JSON.stringify({ correo, cuando: Date.now() }));
  } catch {
    // Sin almacenamiento, se pide el correo otra vez.
  }
}

export default function Entrar() {
  const t = useTema();
  const v = useVentana();
  const ins = useSafeAreaInsets();
  const [altoHoja, setAltoHoja] = useState(0);
  const instalar = useInstalar();
  const [paso, setPaso] = useState<Paso>(() => (codigoPedido() ? 'codigo' : 'correo'));
  const { data: proveedores } = useQuery({
    queryKey: ['proveedores-acceso'],
    queryFn: proveedoresActivos,
    staleTime: Infinity,
  });
  const conGoogle = proveedores?.google === true;
  const conApple = proveedores?.apple === true && Platform.OS !== 'android';
  const [correo, setCorreo] = useState(() => codigoPedido() ?? '');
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
    // Si falla, la app la vuelve a pedir al entrar.
    await guardarAceptacion(data.user.id).catch(() => {});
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
      if (!correoValido) throw new ErrorParaPersona('Escribe un correo válido.');
      if (!acepta)
        throw new ErrorParaPersona('Para seguir, acepta los términos y la política de privacidad.');
      // El enlace del correo abre otra página: lo que aceptó aquí se guarda al llegar.
      recordarAceptacion();
      const { error: e } = await supabase.auth.signInWithOtp({
        email: correo.trim().toLowerCase(),
        options: { shouldCreateUser: true, emailRedirectTo: Linking.createURL('/') },
      });
      if (e) throw e;
      anotarCodigo(correo.trim().toLowerCase());
      setPaso('codigo');
    });

  const cambiarCorreo = () => {
    anotarCodigo(null);
    setPaso('correo');
  };

  const verificar = () =>
    ejecutar(async () => {
      const { error: e } = await supabase.auth.verifyOtp({
        email: correo.trim().toLowerCase(),
        token: codigo.trim(),
        type: 'email',
      });
      if (e) throw e;
      anotarCodigo(null);
      await guardarConsentimiento();
    });

  const conClave = () =>
    ejecutar(async () => {
      if (!correoValido) throw new ErrorParaPersona('Escribe un correo válido.');
      if (nueva) {
        const debil = validarContrasena(clave, clave);
        if (debil) throw new ErrorParaPersona(debil);
        if (!acepta)
          throw new ErrorParaPersona(
            'Para seguir, acepta los términos y la política de privacidad.',
          );
        recordarAceptacion();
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
      if (!acepta)
        throw new ErrorParaPersona('Para seguir, acepta los términos y la política de privacidad.');
      recordarAceptacion();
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
            <Texto tono="suave">Escribe el código que enviamos a {correo.trim()}.</Texto>
          </View>
          <Campo
            etiqueta="Código"
            tipo="codigo"
            value={codigo}
            onChangeText={setCodigo}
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
            <Enlace etiqueta="Cambiar correo" alPresionar={cambiarCorreo} />
            <Enlace etiqueta="Enviar otro código" alPresionar={pedirCodigo} />
          </View>
        </>
      ) : (
        <>
          <View style={{ gap: 6 }}>
            <Texto rol="titulo" rolAccesible="header">
              Tu dinero, claro
            </Texto>
            <Texto tono="suave">Gratis, en un minuto.</Texto>
          </View>
          <Campo
            etiqueta="Correo"
            tipo="correo"
            value={correo}
            onChangeText={setCorreo}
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
              ayuda={nueva ? 'Al menos 8 caracteres, con letras y números.' : undefined}
              onSubmitEditing={conClave}
            />
          ) : null}
          <Pressable
            accessibilityRole="checkbox"
            aria-checked={acepta}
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
              <Texto rol="apoyo" tono="suave">
                Acepto los términos y la política de privacidad.
              </Texto>
            </View>
          </Pressable>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 }}>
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
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                columnGap: 16,
                justifyContent: 'space-between',
              }}
            >
              <Enlace
                etiqueta={nueva ? 'Ya tengo cuenta' : 'Crear cuenta con contraseña'}
                alPresionar={() => setNueva(!nueva)}
              />
              <Enlace etiqueta="Usar un código" alPresionar={() => setPaso('correo')} />
            </View>
          )}
          {instalar?.ofrecer ? (
            <Enlace
              etiqueta="Instalar la app"
              icono="device-mobile"
              alPresionar={() => router.push('/instalar' as never)}
            />
          ) : null}
        </>
      )}
    </View>
  );

  // Teléfono y tableta: la escena arriba, a todo el ancho, y el formulario en una hoja que
  // sube sobre ella. Escritorio: el formulario a la izquierda y la escena a la derecha, a
  // toda la altura, con el mensaje en un bloque de color sólido (nunca texto sobre la foto).
  if (!v.grande) {
    // La escena cede sitio al formulario: al entrar se ve hasta el botón, en cualquier teléfono.
    const comoda = Math.min(v.clase === 'tablet' ? 420 : 300, Math.max(200, v.alto * 0.34));
    const libre = altoHoja > 0 ? v.alto - altoHoja + 28 : comoda;
    const altoEscena = Math.round(Math.max(110, Math.min(comoda, libre)));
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
            paddingBottom: t.esp.xxl + ins.bottom,
          }}
        >
          <View
            onLayout={(e) =>
              setAltoHoja(e.nativeEvent.layout.height + t.esp.xl + t.esp.xxl + ins.bottom)
            }
            style={{ width: '100%', alignItems: 'center', gap: t.esp.xl }}
          >
            <View style={{ width: '100%', maxWidth: 420 }}>
              <Marca tamano={40} />
            </View>
            {formulario}
          </View>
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
            Sabe cuánto te queda hasta cobrar.
          </Texto>
        </View>
      </View>
    </View>
  );
}
