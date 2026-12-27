import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { clienteConsultas } from './consultas';
import { supabase } from './supabase';

type EstadoSesion = { sesion: Session | null; cargando: boolean };
const Contexto = createContext<EstadoSesion>({ sesion: null, cargando: true });

export function ProveedorSesion({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<EstadoSesion>({ sesion: null, cargando: true });
  useEffect(() => {
    let vivo = true;
    void supabase.auth
      .getSession()
      .then(({ data }) => vivo && setEstado({ sesion: data.session, cargando: false }));
    const { data } = supabase.auth.onAuthStateChange((evento, sesion) => {
      if (evento === 'SIGNED_OUT') clienteConsultas.clear();
      setEstado({ sesion, cargando: false });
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
