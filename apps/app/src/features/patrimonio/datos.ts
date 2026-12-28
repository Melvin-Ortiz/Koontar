// Lecturas y escrituras propias del área Patrimonio. Toda escritura de dinero va por RPC;
// cuentas se edita por las columnas del grant y valoraciones directo (sin dinero del libro).
import { useQuery } from '@tanstack/react-query';

import { almacen } from '@/lib/almacen';
import { claves } from '@/lib/consultas';
import { escribir, useAccion, useCuentas } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { rpc, supabase } from '@/lib/supabase';
import type { Saldo } from '@/lib/tipos';

import { aTexto, monto } from './logica';

export const claveValoraciones = (cuenta: string) => ['valoraciones', cuenta] as const;

/** Tasa de cambio de cada cuenta (1 en moneda base; null si falta la tasa). */
export function useTasasCuentas() {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: [...claves.saldos(espacio.id), 'tasas'],
    queryFn: async () => {
      const filas = await rpc<Saldo[]>('saldos', { p_espacio: espacio.id });
      return new Map(filas.map((s) => [s.cuenta_id, aTexto(s.tasa)]));
    },
  });
}

/** Una cuenta (también archivada) con su saldo. */
export function useCuenta(id: string) {
  const q = useCuentas(true);
  return { ...q, data: q.data?.find((c) => c.id === id) ?? (q.data ? null : undefined) };
}

export type Valoracion = { fecha: string; valor: string };

export function useValoraciones(cuenta: string, activo = true) {
  return useQuery({
    queryKey: claveValoraciones(cuenta),
    enabled: activo,
    queryFn: async (): Promise<Valoracion[]> => {
      const { data, error } = await supabase
        .from('valoraciones')
        .select('fecha, valor')
        .eq('cuenta_id', cuenta)
        .order('fecha', { ascending: false });
      if (error) throw error;
      return (data ?? []).map((v: { fecha: string; valor: unknown }) => ({
        fecha: v.fecha,
        valor: monto(v.valor),
      }));
    },
  });
}

export function useCrearCuenta() {
  return useAccion((p: Record<string, unknown>) => rpc<string>('crear_cuenta', { p }));
}

export function useEditarCuenta(id: string) {
  return useAccion(async (cambios: Record<string, unknown>) => {
    await escribir(supabase.from('cuentas').update(cambios).eq('id', id));
  });
}

export function useElegirPrincipal() {
  return useAccion((id: string) => rpc<void>('elegir_principal', { p_cuenta: id }));
}

export function useArchivarCuenta() {
  return useAccion((a: { id: string; destino: string | null; ajustar: boolean }) =>
    rpc<void>('archivar_cuenta', { p_cuenta: a.id, p_destino: a.destino, p_ajustar: a.ajustar }),
  );
}

export function useGuardarValoracion(cuenta: string) {
  const { espacio } = useEspacio();
  return useAccion(
    async (v: Valoracion) => {
      await escribir(
        supabase
          .from('valoraciones')
          .upsert(
            { espacio_id: espacio.id, cuenta_id: cuenta, fecha: v.fecha, valor: v.valor },
            { onConflict: 'cuenta_id,fecha' },
          ),
      );
    },
    { soloConfig: [claveValoraciones(cuenta), claves.saldos(espacio.id)] },
  );
}

export function useBorrarValoracion(cuenta: string) {
  const { espacio } = useEspacio();
  return useAccion(
    async (fecha: string) => {
      await escribir(
        supabase.from('valoraciones').delete().eq('cuenta_id', cuenta).eq('fecha', fecha),
      );
    },
    { soloConfig: [claveValoraciones(cuenta), claves.saldos(espacio.id)] },
  );
}

// ------------------------------------------------------------------ plan de deudas

const CLAVE_PLAN = 'koontar.plan-deudas.v1';
export type PreferenciaPlan = { extra: string; estrategia: 'avalancha' | 'bola_de_nieve' };

/** Lo último que la persona eligió en el plan de deudas (en este dispositivo). */
export function leerPlanDeudas(espacio: string): PreferenciaPlan {
  try {
    const todo = JSON.parse(almacen.getItem(CLAVE_PLAN) ?? '{}') as Record<string, PreferenciaPlan>;
    const p = todo[espacio];
    if (
      p &&
      typeof p.extra === 'string' &&
      (p.estrategia === 'avalancha' || p.estrategia === 'bola_de_nieve')
    )
      return p;
  } catch {
    // sin almacenamiento o dato viejo: valores por defecto
  }
  return { extra: '', estrategia: 'avalancha' };
}

export function guardarPlanDeudas(espacio: string, p: PreferenciaPlan) {
  try {
    const todo = JSON.parse(almacen.getItem(CLAVE_PLAN) ?? '{}') as Record<string, PreferenciaPlan>;
    todo[espacio] = p;
    almacen.setItem(CLAVE_PLAN, JSON.stringify(todo));
  } catch {
    // sin almacenamiento: queda solo en pantalla
  }
}
