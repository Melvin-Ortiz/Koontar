import { useCuentas, useAccion } from '@/lib/datos';
import { mandar, registrar } from '@/lib/cola';

/** Las personas que te deben: una cuenta por persona y moneda. */
export function usePersonas() {
  const q = useCuentas();
  const todas = (q.data ?? []).filter((c) => c.tipo === 'por_cobrar');
  return { ...q, personas: todas };
}

export function useAnotarMeDeben() {
  return useAccion((p: Record<string, unknown> & { solicitud_id: string; espacio_id: string }) =>
    mandar<string[]>({
      solicitud_id: p.solicitud_id,
      espacio_id: p.espacio_id,
      fn: 'anotar_me_deben',
      args: { p },
      cuerpo: {
        tipo: 'transferencia',
        descripcion: p.descripcion || 'Me deben',
        monto: p.total,
        moneda: p.moneda,
        fecha: p.fecha,
      },
    }),
  );
}

/** Lo que te pagan vuelve a una cuenta tuya: no es un ingreso. */
export function useCobrar() {
  return useAccion((p: Record<string, unknown> & { solicitud_id: string; espacio_id: string }) =>
    registrar(p),
  );
}
