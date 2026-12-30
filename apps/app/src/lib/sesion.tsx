import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { almacen } from './almacen';
import { clienteConsultas } from './consultas';
import { prepararPendientes } from './cola';
import { borrarLecturas } from './guardado';
import { segundoPlano } from './segundoPlano';
import { supabase } from './supabase';
import { ponerUsuario } from './usuario';

type EstadoSesion = { sesion: Session | null; cargando: boolean };
const Contexto = createContext<EstadoSesion>({ sesion: null, cargando: true });

/**
 * La sesión que quedó guardada en este equipo, aunque su permiso de una hora haya vencido.
 *
 * Al abrir sin internet ese permiso no se puede renovar y Supabase responde "no hay sesión":
 * la app mandaba a la persona a entrar otra vez, sin poder. La sesión sigue siendo suya; cuando
 * vuelve la red se renueva sola y, si el servidor la canceló, llega SIGNED_OUT y se cierra.
 */
function sesionGuardada(): Session | null {
  try {
    const clave = (supabase.auth as unknown as { storageKey: string }).storageKey;
    const s = JSON.parse(almacen.getItem(clave) ?? 'null') as Session | null;
    return s?.refresh_token && s.user?.id ? s : null;
  } catch {
    return null;
  }
}

/**
 * Cierra la sesión en este equipo aunque no haya red: lo guardado se borra igual. Sin red, el
 * servidor no se entera hasta que el permiso venza solo.
 */
export async function cerrarAqui(): Promise<void> {
  const { error } = await supabase.auth
    .signOut({ scope: 'local' })
    .catch((error: unknown) => ({ error }));
  if (!error) return;
  const { storageKey } = supabase.auth as unknown as { storageKey: string };
  almacen.removeItem(storageKey);
  alCerrar?.();
}
let alCerrar: (() => void) | null = null;

/**
 * Con qué se abre la app: la sesión guardada, sin esperar a que el servidor la renueve. Sin red
 * o con una lenta esa espera dejaba la pantalla en blanco varios segundos. Los datos nuevos sí
 * esperan el permiso renovado: eso lo hace el cliente de Supabase antes de cada llamada.
 */
function alAbrir(): EstadoSesion {
  // Al volver de Google o de un correo, la sesión buena es la que viene en la dirección.
  const vuelve = Platform.OS === 'web' && /[?&#](code|error|token_hash)=/.test(location.href);
  const sesion = vuelve ? null : sesionGuardada();
  if (sesion) ponerUsuario(sesion.user.id);
  return { sesion, cargando: !sesion };
}

export function ProveedorSesion({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<EstadoSesion>(alAbrir);
  useEffect(() => {
    let vivo = true;
    const poner = (sesion: Session | null) => {
      if (!vivo) return;
      ponerUsuario(sesion?.user.id ?? null);
      setEstado({ sesion, cargando: false });
    };
    const salir = () => {
      clienteConsultas.clear();
      void borrarLecturas();
      void segundoPlano.olvidar();
      poner(null);
    };
    alCerrar = salir;
    void supabase.auth
      .getSession()
      .then(({ data }) => poner(data.session ?? sesionGuardada()))
      .catch(() => poner(sesionGuardada()));
    const { data } = supabase.auth.onAuthStateChange((evento, sesion) => {
      if (evento === 'SIGNED_OUT') return salir();
      poner(sesion ?? sesionGuardada());
      if (evento === 'TOKEN_REFRESHED') prepararPendientes();
    });
    return () => {
      vivo = false;
      data.subscription.unsubscribe();
    };
  }, []);
  return <Contexto.Provider value={estado}>{children}</Contexto.Provider>;
}

export function useSesion() {
  return useContext(Contexto);
}

export function useUsuario(): string {
  const { sesion } = useSesion();
  if (!sesion) throw new Error('Sin sesión');
  return sesion.user.id;
}
