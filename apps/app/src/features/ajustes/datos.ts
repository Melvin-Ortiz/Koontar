// Lecturas y escrituras propias de Avisos y Ajustes. Lo que no es dinero se escribe directo
// en las tablas que lo permiten (ver los grants en supabase/migrations).
import { useMutation } from '@tanstack/react-query';

import { claves, clienteConsultas, invalidarDinero } from '@/lib/consultas';
import { useEspacio } from '@/lib/espacio';
import { useUsuario } from '@/lib/sesion';
import { supabase } from '@/lib/supabase';
import type { Aviso, Espacio } from '@/lib/tipos';
import { useQuery } from '@/lib/lectura';

// ------------------------------------------------------------------ avisos

/** Marca avisos como leídos (o no leídos con `leido: false`), al instante en pantalla. */
export function useMarcarAvisos() {
  const { espacio } = useEspacio();
  const clave = claves.avisos(espacio.id);
  return useMutation({
    mutationFn: async ({ ids, leido }: { ids: string[]; leido: boolean }) => {
      if (ids.length === 0) return;
      const { error } = await supabase
        .from('avisos')
        .update({ leido_en: leido ? new Date().toISOString() : null })
        .in('id', ids);
      if (error) throw error;
    },
    onMutate: async ({ ids, leido }) => {
      await clienteConsultas.cancelQueries({ queryKey: clave });
      const antes = clienteConsultas.getQueryData<Aviso[]>(clave);
      const ahora = new Date().toISOString();
      clienteConsultas.setQueryData<Aviso[]>(clave, (prev) =>
        prev?.map((a) =>
          ids.includes(a.id) ? { ...a, leido_en: leido ? (a.leido_en ?? ahora) : null } : a,
        ),
      );
      return { antes };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.antes) clienteConsultas.setQueryData(clave, ctx.antes);
    },
    onSettled: () => void clienteConsultas.invalidateQueries({ queryKey: clave }),
  });
}

export type PreferenciaAviso = { tipo: string; activo: boolean; push: boolean };

const clavePreferencias = (u: string) => ['preferencias_avisos', u] as const;

export function usePreferenciasAvisos() {
  const usuario = useUsuario();
  return useQuery({
    queryKey: clavePreferencias(usuario),
    queryFn: async (): Promise<PreferenciaAviso[]> => {
      const { data, error } = await supabase
        .from('preferencias_avisos')
        .select('tipo, activo, push')
        .eq('usuario_id', usuario);
      if (error) throw error;
      return (data ?? []) as PreferenciaAviso[];
    },
  });
}

/** Activa o pausa un tipo de aviso, o su notificación al teléfono. */
export function useCambiarPreferenciaAviso() {
  const usuario = useUsuario();
  const clave = clavePreferencias(usuario);
  return useMutation({
    mutationFn: async (p: PreferenciaAviso) => {
      const { error } = await supabase
        .from('preferencias_avisos')
        .upsert(
          { usuario_id: usuario, tipo: p.tipo, activo: p.activo, push: p.push },
          { onConflict: 'usuario_id,tipo' },
        );
      if (error) throw error;
    },
    onMutate: async (p) => {
      await clienteConsultas.cancelQueries({ queryKey: clave });
      const antes = clienteConsultas.getQueryData<PreferenciaAviso[]>(clave);
      clienteConsultas.setQueryData<PreferenciaAviso[]>(clave, (prev = []) => [
        ...prev.filter((x) => x.tipo !== p.tipo),
        p,
      ]);
      return { antes };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.antes) clienteConsultas.setQueryData(clave, ctx.antes);
    },
    onSettled: () => void clienteConsultas.invalidateQueries({ queryKey: clave }),
  });
}

// ------------------------------------------------------------------ espacio

/** Columnas del espacio que la app puede cambiar (grant update en espacios). */
export type CambioEspacio = Partial<
  Pick<
    Espacio,
    | 'nombre'
    | 'frecuencia_cobro'
    | 'dias_cobro'
    | 'proximo_cobro'
    | 'metodo_presupuesto'
    | 'zona_horaria'
    | 'salario_mensual'
  >
>;

export function useActualizarEspacio() {
  const usuario = useUsuario();
  const { espacio } = useEspacio();
  return useMutation({
    mutationFn: async (cambio: CambioEspacio) => {
      const { error } = await supabase.from('espacios').update(cambio).eq('id', espacio.id);
      if (error) throw error;
    },
    onSuccess: () => {
      void clienteConsultas.invalidateQueries({ queryKey: claves.perfil(usuario) });
      invalidarDinero(espacio.id);
    },
  });
}

/** Vuelve a leer el perfil (tras pedir o cancelar el borrado, o cambiar el correo). */
export function useRefrescarPerfil() {
  const usuario = useUsuario();
  return () => clienteConsultas.invalidateQueries({ queryKey: claves.perfil(usuario) });
}
