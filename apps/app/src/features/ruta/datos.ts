// Todo lo que hace falta para saber si un plan con fecha alcanza, junto: lo que entra y se gasta,
// las deudas, las metas, los SAN y el plan de deudas que se sigue.
import {
  esCero,
  libreAlMes,
  sumar,
  type GastoDeCategoria,
  type MesTipico,
  type Pausa,
  type TextoMonto,
} from '@koontar/core';
import { useMemo } from 'react';

import {
  escribir,
  useAccion,
  useCategorias,
  useCuentas,
  useIndicadores,
  useMetas,
  useSanes,
} from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { useQuery } from '@/lib/lectura';
import { supabase } from '@/lib/supabase';

import { useHistoria } from '../historia/datos';
import { useTasasCuentas } from '../patrimonio/datos';
import { aTexto, deudasDelPlan, monto, type DeudaConPlan } from '../patrimonio/logica';
import {
  calcularPlan,
  gastosAjustables,
  interesesAlMes,
  faltaColchon,
  metasAlMes,
  metasPausables,
  sanesAlMes,
  type PlanDeudas,
} from './logica';

/** El plan de deudas que se sigue, o null si no hay. */
export function usePlanDeudas() {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: ['plan-deudas', espacio.id],
    queryFn: async (): Promise<PlanDeudas | null> => {
      const { data, error } = await supabase
        .from('planes_deudas')
        .select('estrategia, extra, fecha')
        .eq('espacio_id', espacio.id)
        .maybeSingle();
      if (error) throw error;
      const p = data as (Omit<PlanDeudas, 'extra'> & { extra: unknown }) | null;
      return p ? { ...p, extra: aTexto(p.extra) === null ? null : monto(p.extra) } : null;
    },
  });
}

/** Sigue un plan, o lo deja con null. */
export function useGuardarPlan() {
  const { espacio } = useEspacio();
  return useAccion(async (plan: PlanDeudas | null) => {
    if (plan)
      await escribir(
        supabase
          .from('planes_deudas')
          .upsert({ espacio_id: espacio.id, ...plan }, { onConflict: 'espacio_id' }),
      );
    else await escribir(supabase.from('planes_deudas').delete().eq('espacio_id', espacio.id));
  });
}

/** Las deudas listas para calcular, y las que no se pueden sumar por falta de tasa de cambio. */
export function useDeudas() {
  const cuentas = useCuentas();
  const tasas = useTasasCuentas();
  const data = useMemo(
    () =>
      cuentas.data && tasas.data
        ? deudasDelPlan(cuentas.data, (id) => tasas.data.get(id) ?? null)
        : undefined,
    [cuentas.data, tasas.data],
  );
  return {
    data,
    isPending: cuentas.isPending || tasas.isPending,
    isError: cuentas.isError || tasas.isError,
    error: cuentas.error ?? tasas.error,
    isRefetching: cuentas.isRefetching,
    refetch: () => {
      void cuentas.refetch();
      void tasas.refetch();
    },
  };
}

export type DatosRuta = {
  /** Lo que se hace si algo no cargó. Sin esto, la tarjeta se quedaría esperando. */
  reintentar?: () => void;
  /** Null mientras no haya un mes cerrado con ingresos y gastos. */
  mes: MesTipico | null;
  libre: TextoMonto | null;
  gastos: GastoDeCategoria[];
  /** Solo para el plan de deudas: las metas que pueden esperar. */
  pausables: Pausa[];
  liquido: TextoMonto;
  deudas: DeudaConPlan[];
};

/**
 * Lo que queda libre cada mes, sin contar lo que se está mirando: al ver una meta, no se resta esa
 * meta; al ver el plan de deudas, no se resta su extra (los pagos de siempre, sí).
 */
export function useRuta(mirando: { meta?: string } | 'deudas'): DatosRuta | null {
  const { hoy } = useEspacio();
  const i = useIndicadores();
  const historia = useHistoria();
  const categorias = useCategorias();
  const metas = useMetas();
  const sanes = useSanes();
  const deudas = useDeudas();
  const plan = usePlanDeudas();
  const enDeudas = mirando === 'deudas';
  const meta = enDeudas ? undefined : mirando.meta;
  const partes = [i, historia, categorias, metas, sanes, deudas];
  const fallo = partes.some((q) => q.isError && !q.data);
  const ruta = useMemo(() => {
    // Sin el plan guardado se sigue adelante: solo falta restar su extra.
    if (!i.data || !historia.data || !categorias.data || !metas.data || !sanes.data || !deudas.data)
      return null;
    const lista = deudas.data.deudas;
    const extra =
      enDeudas || !plan.data || lista.length === 0
        ? '0.00'
        : calcularPlan(lista, plan.data, hoy).extra;
    const { ingreso_promedio: ingreso, gasto_promedio: gasto } = i.data;
    const sinMes = esCero(ingreso) || esCero(gasto);
    const mes: MesTipico = {
      ingreso,
      gasto,
      intereses: interesesAlMes(historia.data, hoy),
      deudas: sumar([...lista.map((d) => d.minimo), extra]),
      metas: metasAlMes(metas.data, hoy, meta),
      sanes: sanesAlMes(sanes.data, hoy),
    };
    return {
      mes: sinMes ? null : mes,
      libre: sinMes ? null : libreAlMes(mes),
      gastos: gastosAjustables(historia.data, categorias.data, hoy),
      pausables: enDeudas
        ? metasPausables(metas.data, hoy, !faltaColchon(i.data.liquido, gasto))
        : [],
      liquido: i.data.liquido,
      deudas: lista,
    };
  }, [
    i.data,
    historia.data,
    categorias.data,
    metas.data,
    sanes.data,
    deudas.data,
    plan.data,
    hoy,
    enDeudas,
    meta,
  ]);
  if (ruta || !fallo) return ruta;
  return {
    reintentar: () => partes.filter((q) => q.isError).forEach((q) => void q.refetch()),
    mes: null,
    libre: null,
    gastos: [],
    pausables: [],
    liquido: '0.00',
    deudas: [],
  };
}

/** Cómo va el plan de deudas que se sigue; sin uno, cómo van con lo que se paga hoy. */
export function usePlanVigente() {
  const { hoy } = useEspacio();
  const deudas = useDeudas();
  const plan = usePlanDeudas();
  const data = useMemo(() => {
    const lista = deudas.data?.deudas ?? [];
    if (lista.length === 0) return null;
    const p = plan.data ?? { estrategia: 'avalancha' as const, extra: '0.00', fecha: null };
    return {
      seguido: !!plan.data,
      ...calcularPlan(lista, p, hoy).resultado,
      sinTasa: lista.filter((d) => !d.tieneTasa).length,
    };
  }, [deudas.data, plan.data, hoy]);
  return { data, isPending: deudas.isPending || plan.isPending };
}
