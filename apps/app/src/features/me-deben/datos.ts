import { useCuentas, useAccion } from '@/lib/datos';
import { rpc } from '@/lib/supabase';

/** Las personas que te deben: una cuenta por persona y moneda. */
export function usePersonas() {
  const q = useCuentas();
  const todas = (q.data ?? []).filter((c) => c.tipo === 'por_cobrar');
  return { ...q, personas: todas };
}

export function useAnotarMeDeben() {
  return useAccion((p: Record<string, unknown>) => rpc<string[]>('anotar_me_deben', { p }));
}

/** Lo que te pagan vuelve a una cuenta tuya: no es un ingreso. */
export function useCobrar() {
  return useAccion((p: Record<string, unknown>) => rpc<string>('registrar_movimiento', { p }));
}
