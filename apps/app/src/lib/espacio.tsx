// El espacio activo y el perfil de la persona: moneda, zona, vista y "hoy".
import { fechas, type Fecha } from '@koontar/core';
import { useMutation } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, type ReactNode } from 'react';

import { conectarCuenta, soltarCuenta } from '@/ui/preferencias';

import { claves, clienteConsultas } from './consultas';
import { useSesion } from './sesion';
import { supabase } from './supabase';
import type { Espacio, Perfil, Vista } from './tipos';
import { useQuery } from './lectura';

type Ctx = {
  perfil: Perfil;
  espacio: Espacio;
  vista: Vista;
  completa: boolean;
  hoy: Fecha;
  moneda: string;
  cambiarVista: (v: Vista) => void;
  actualizarPerfil: (cambio: Partial<Perfil>) => Promise<void>;
};

const Contexto = createContext<Ctx | null>(null);

export async function leerPerfilYEspacio(
  usuario: string,
): Promise<{ perfil: Perfil | null; espacio: Espacio | null }> {
  const { data: perfil, error } = await supabase
    .from('perfiles')
    .select('*')
    .eq('usuario_id', usuario)
    .maybeSingle();
  if (error) throw error;
  let id = (perfil as Perfil | null)?.espacio_activo ?? null;
  if (!id) {
    const { data: m, error: e2 } = await supabase
      .from('espacio_miembros')
      .select('espacio_id')
      .eq('usuario_id', usuario)
      .limit(1);
    if (e2) throw e2;
    id = m?.[0]?.espacio_id ?? null;
  }
  if (!id) return { perfil: perfil as Perfil | null, espacio: null };
  const { data: espacio, error: e3 } = await supabase
    .from('espacios')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (e3) throw e3;
  return { perfil: perfil as Perfil | null, espacio: (espacio as Espacio | null) ?? null };
}

export function usePerfilYEspacio() {
  const { sesion } = useSesion();
  const usuario = sesion?.user.id ?? '';
  return useQuery({
    queryKey: claves.perfil(usuario),
    queryFn: () => leerPerfilYEspacio(usuario),
    enabled: !!usuario,
    // Al abrir la app se confirma siempre: pudo cambiar hace un momento en otro equipo.
    refetchOnMount: 'always',
  });
}

export function ProveedorEspacio({
  perfil,
  espacio,
  children,
}: {
  perfil: Perfil;
  espacio: Espacio;
  children: ReactNode;
}) {
  const mut = useMutation({
    mutationFn: async (cambio: Partial<Perfil>) => {
      const { error } = await supabase
        .from('perfiles')
        .update(cambio)
        .eq('usuario_id', perfil.usuario_id);
      if (error) throw error;
    },
    onMutate: async (cambio) => {
      await clienteConsultas.cancelQueries({ queryKey: claves.perfil(perfil.usuario_id) });
      clienteConsultas.setQueryData(
        claves.perfil(perfil.usuario_id),
        (prev: { perfil: Perfil; espacio: Espacio } | undefined) =>
          prev ? { ...prev, perfil: { ...prev.perfil, ...cambio } } : prev,
      );
    },
    onError: () =>
      void clienteConsultas.invalidateQueries({ queryKey: claves.perfil(perfil.usuario_id) }),
  });

  const actualizarPerfil = useCallback(
    async (cambio: Partial<Perfil>) => mut.mutateAsync(cambio),
    [mut],
  );
  // Tema, letra y montos ocultos: cambiarlos en otro equipo se nota aquí al volver a la app.
  const { usuario_id, tema, letra_facil, ocultar_montos } = perfil;
  const { mutateAsync } = mut;
  useEffect(
    () => conectarCuenta(usuario_id, { tema, letra_facil, ocultar_montos }, (c) => mutateAsync(c)),
    [usuario_id, tema, letra_facil, ocultar_montos, mutateAsync],
  );
  useEffect(() => soltarCuenta, []);
  const cambiarVista = useCallback(
    (v: Vista) => void actualizarPerfil({ vista: v }),
    [actualizarPerfil],
  );
  const hoy = fechas.hoyEn(espacio.zona_horaria);

  const valor: Ctx = {
    perfil,
    espacio,
    vista: perfil.vista,
    completa: perfil.vista === 'completa',
    hoy,
    moneda: espacio.moneda_base,
    cambiarVista,
    actualizarPerfil,
  };
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useEspacio(): Ctx {
  const c = useContext(Contexto);
  if (!c) throw new Error('useEspacio fuera de ProveedorEspacio');
  return c;
}
