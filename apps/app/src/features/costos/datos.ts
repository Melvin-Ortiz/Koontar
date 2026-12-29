import { useMemo } from 'react';

import { useCategorias, useCuentas } from '@/lib/datos';

import { useHistoria } from '../historia/datos';

import { buscarCostos, type Costo } from './logica';

const DEL_BANCO = ['banco', 'ahorro', 'tarjeta', 'prestamo', 'certificado', 'inversion'];

/** Todo lo que cobró el banco en los últimos 13 meses, del más nuevo al más viejo. */
export function useCostos() {
  const historia = useHistoria();
  const cuentas = useCuentas(true);
  const categorias = useCategorias();
  const listo = !!historia.data && !!cuentas.data && !!categorias.data;
  const costos = useMemo((): Costo[] => {
    if (!listo) return [];
    const tipos = new Map((cuentas.data ?? []).map((c) => [c.id, c.tipo]));
    return buscarCostos(
      historia.data ?? [],
      (categorias.data ?? []).find((c) => c.sistema === 'intereses')?.id ?? null,
      (id) => DEL_BANCO.includes(tipos.get(id) ?? ''),
    );
  }, [listo, historia.data, cuentas.data, categorias.data]);
  return {
    costos,
    cargando: !listo && !historia.isError && !cuentas.isError && !categorias.isError,
    error: historia.error ?? cuentas.error ?? categorias.error,
    reintentar: () => {
      void historia.refetch();
      void cuentas.refetch();
      void categorias.refetch();
    },
  };
}
