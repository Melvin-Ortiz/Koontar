// Lecturas y escrituras del servidor, como hooks. Toda cifra sale de las funciones de la
// base (supabase/migrations/…_lecturas.sql); aquí no se suma dinero.
import { parametrosDelAnio } from '@koontar/core';
import { useMutation } from '@tanstack/react-query';

import { useEspacio } from './espacio';
import { claves, clienteConsultas, invalidarDinero } from './consultas';
import { rpc, supabase } from './supabase';
import type {
  Aviso,
  Categoria,
  Cuenta,
  CuentaConSaldo,
  Etiqueta,
  Evento,
  EstadoTarjeta,
  Favorito,
  Inicio,
  Meta,
  PaginaMovimientos,
  PresupuestoMes,
  Recurrente,
  Resumen,
  Saldo,
  San,
  Viaje,
} from './tipos';
import { useInfiniteQuery, useQuery } from './lectura';

async function tabla<T>(q: PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const { data, error } = await q;
  if (error) throw error;
  return data ?? [];
}

export function useInicio() {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: claves.inicio(espacio.id),
    queryFn: () => rpc<Inicio>('inicio', { p_espacio: espacio.id }),
  });
}

/** Cuentas con su saldo (en su moneda) y su valor en moneda base. */
export function useCuentas(incluirArchivadas = false) {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: [...claves.cuentas(espacio.id), incluirArchivadas],
    queryFn: async (): Promise<CuentaConSaldo[]> => {
      const [cuentas, saldos] = await Promise.all([
        tabla<Cuenta>(
          supabase
            .from('cuentas')
            .select('*')
            .eq('espacio_id', espacio.id)
            .order('orden')
            .order('creado_en'),
        ),
        rpc<Saldo[]>('saldos', { p_espacio: espacio.id }),
      ]);
      const por = new Map(saldos.map((s) => [s.cuenta_id, s]));
      return cuentas
        .filter((c) => incluirArchivadas || !c.archivada_en)
        .map((c) => {
          const s = por.get(c.id);
          return {
            ...c,
            saldo: s?.saldo ?? '0',
            valor: s?.valor ?? '0',
            valor_base: s?.valor_base ?? null,
            programado: s?.programado ?? '0',
          };
        });
    },
  });
}

export function useCategorias() {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: claves.categorias(espacio.id),
    queryFn: () =>
      tabla<Categoria>(
        supabase
          .from('categorias')
          .select('*')
          .eq('espacio_id', espacio.id)
          .order('orden')
          .order('nombre'),
      ),
    staleTime: 5 * 60_000,
  });
}

export function useEtiquetas() {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: claves.etiquetas(espacio.id),
    queryFn: () =>
      tabla<Etiqueta>(
        supabase
          .from('etiquetas')
          .select('id, nombre')
          .eq('espacio_id', espacio.id)
          .order('nombre'),
      ),
    staleTime: 5 * 60_000,
  });
}

export function useFavoritos() {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: claves.favoritos(espacio.id),
    queryFn: () =>
      tabla<Favorito>(
        supabase.from('favoritos').select('*').eq('espacio_id', espacio.id).order('orden'),
      ),
    staleTime: 5 * 60_000,
  });
}

export type FiltrosMovimientos = {
  texto?: string;
  tipos?: string[];
  cuenta_id?: string;
  categoria_id?: string;
  etiqueta_id?: string;
  viaje_id?: string;
  desde?: string;
  hasta?: string;
  por_confirmar?: boolean;
  papelera?: boolean;
};

export function useMovimientos(filtros: FiltrosMovimientos, limite = 50) {
  const { espacio } = useEspacio();
  return useInfiniteQuery({
    queryKey: claves.movimientos(espacio.id, filtros),
    initialPageParam: null as null | { fecha: string; creado_en: string; id: string },
    queryFn: ({ pageParam }) =>
      rpc<PaginaMovimientos>('buscar_movimientos', {
        p_espacio: espacio.id,
        p: { ...filtros, limite, cursor: pageParam ?? undefined },
      }),
    getNextPageParam: (ultima) => {
      if (!ultima.hay_mas) return undefined;
      const f = ultima.filas[ultima.filas.length - 1];
      return f ? { fecha: f.fecha, creado_en: f.creado_en, id: f.id } : undefined;
    },
  });
}

export function useMovimiento(id: string) {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: claves.movimiento(id),
    queryFn: async () => {
      const r = await rpc<PaginaMovimientos>('buscar_movimientos', {
        p_espacio: espacio.id,
        p: { id, limite: 1 },
      });
      return r.filas[0] ?? null;
    },
    enabled: id !== '',
  });
}

export function useResumen(desde: string, hasta: string) {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: claves.resumen(espacio.id, desde, hasta),
    queryFn: () =>
      rpc<Resumen>('resumen_periodo', { p_espacio: espacio.id, p_desde: desde, p_hasta: hasta }),
  });
}

export function useSerie(meses = 6) {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: claves.serie(espacio.id, meses),
    queryFn: () =>
      rpc<{ mes: string; ingresos: string; gastos: string }[]>('serie_mensual', {
        p_espacio: espacio.id,
        p_meses: meses,
      }),
  });
}

export function usePresupuesto(periodo: string) {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: claves.presupuesto(espacio.id, periodo),
    queryFn: () =>
      rpc<PresupuestoMes>('presupuesto_mes', { p_espacio: espacio.id, p_periodo: periodo }),
  });
}

export function useMetas() {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: claves.metas(espacio.id),
    queryFn: async (): Promise<Meta[]> => {
      const [metas, aportes] = await Promise.all([
        tabla<Omit<Meta, 'apartado'>>(
          supabase
            .from('metas')
            .select('*')
            .eq('espacio_id', espacio.id)
            .is('archivada_en', null)
            .order('orden')
            .order('creado_en'),
        ),
        tabla<{ meta_id: string; monto: string }>(
          supabase.from('meta_aportes').select('meta_id, monto').eq('espacio_id', espacio.id),
        ),
      ]);
      // La suma de lo apartado se hace en centavos enteros, nunca con floats.
      const suma = new Map<string, bigint>();
      for (const a of aportes) {
        const [e, f = ''] = a.monto.replace('-', '').split('.');
        const c = BigInt(e + f.padEnd(2, '0').slice(0, 2)) * (a.monto.startsWith('-') ? -1n : 1n);
        suma.set(a.meta_id, (suma.get(a.meta_id) ?? 0n) + c);
      }
      return metas.map((m) => {
        const c = suma.get(m.id) ?? 0n;
        const abs = c < 0n ? -c : c;
        const s = abs.toString().padStart(3, '0');
        return { ...m, apartado: `${c < 0n ? '-' : ''}${s.slice(0, -2)}.${s.slice(-2)}` };
      });
    },
  });
}

export function useSanes() {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: claves.sanes(espacio.id),
    queryFn: () =>
      tabla<San>(
        supabase
          .from('sanes')
          .select('*')
          .eq('espacio_id', espacio.id)
          .order('creado_en', { ascending: false }),
      ),
  });
}

export function useSan(id: string) {
  return useQuery({
    queryKey: claves.san(id),
    queryFn: async () => {
      const [{ data: san, error }, participantes, pagos] = await Promise.all([
        supabase.from('sanes').select('*').eq('id', id).maybeSingle(),
        tabla<{ turno: number; nombre: string }>(
          supabase
            .from('san_participantes')
            .select('turno, nombre')
            .eq('san_id', id)
            .order('turno'),
        ),
        tabla<{ ronda: number; turno: number; pagado_en: string }>(
          supabase.from('san_pagos').select('ronda, turno, pagado_en').eq('san_id', id),
        ),
      ]);
      if (error) throw error;
      return { san: san as San | null, participantes, pagos };
    },
  });
}

export function useTarjeta(id: string) {
  return useQuery({
    queryKey: claves.tarjeta(id),
    queryFn: () => rpc<EstadoTarjeta>('estado_tarjeta', { p_cuenta: id }),
  });
}

export function useEventos(desde: string, hasta: string) {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: claves.eventos(espacio.id, desde, hasta),
    queryFn: () =>
      rpc<Evento[]>('eventos', { p_espacio: espacio.id, p_desde: desde, p_hasta: hasta }),
  });
}

export function usePatrimonio(meses = 12) {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: claves.patrimonio(espacio.id, meses),
    queryFn: () =>
      rpc<{ mes: string; activos: string; pasivos: string; patrimonio: string }[]>(
        'patrimonio_historial',
        { p_espacio: espacio.id, p_meses: meses },
      ),
  });
}

export function useIndicadores() {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: claves.indicadores(espacio.id),
    queryFn: () =>
      rpc<import('@koontar/core').Indicadores & { activos: string; pasivos: string }>(
        'indicadores',
        { p_espacio: espacio.id },
      ),
  });
}

export function useAvisos() {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: claves.avisos(espacio.id),
    queryFn: () =>
      tabla<Aviso>(
        supabase
          .from('avisos')
          .select('*')
          .eq('espacio_id', espacio.id)
          .order('creado_en', { ascending: false })
          .limit(100),
      ),
  });
}

export function useRecurrentes() {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: claves.recurrentes(espacio.id),
    queryFn: () =>
      tabla<Recurrente>(
        supabase
          .from('recurrentes')
          .select('*')
          .eq('espacio_id', espacio.id)
          .order('proxima_fecha'),
      ),
  });
}

export function useTasas() {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: claves.tasas(espacio.id),
    queryFn: () =>
      tabla<{ moneda: string; fecha: string; tasa: string; origen?: string }>(
        supabase
          .from('tasas_cambio')
          .select('*')
          .eq('espacio_id', espacio.id)
          .order('fecha', { ascending: false }),
      ),
  });
}

/** Los viajes con lo gastado; con `id`, uno solo y su reparto por categoría. */
export function useViajes(id?: string) {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: claves.viajes(espacio.id, id),
    enabled: id !== '',
    queryFn: async () => {
      try {
        return await rpc<Viaje[]>('resumen_viajes', { p_espacio: espacio.id, p_id: id ?? null });
      } catch (e) {
        // Un servidor de antes de los viajes: la app sigue igual, sin viajes.
        if ((e as { code?: string }).code === 'PGRST202') return [];
        throw e;
      }
    },
  });
}

export function useFiscales(pais: string, anio: number) {
  return useQuery({
    queryKey: claves.fiscales(pais, anio),
    queryFn: async () => {
      const filas = await tabla<{
        anio: number;
        clave: string;
        valor: unknown;
        fuente: string | null;
      }>(
        supabase
          .from('parametros_fiscales')
          .select('anio, clave, valor, fuente')
          .eq('pais', pais)
          .lte('anio', anio)
          .order('anio', { ascending: false }),
      );
      return parametrosDelAnio(filas);
    },
    staleTime: 60 * 60_000,
  });
}

export function useInstituciones(pais: string) {
  return useQuery({
    queryKey: claves.instituciones(pais),
    queryFn: () =>
      tabla<{ id: string; nombre: string; tipo: string }>(
        supabase.from('instituciones').select('id, nombre, tipo').eq('pais', pais).order('orden'),
      ),
    staleTime: 60 * 60_000,
  });
}

export function useMonedas() {
  return useQuery({
    queryKey: claves.monedas,
    queryFn: () =>
      tabla<{ codigo: string; nombre: string; simbolo: string; decimales: number }>(
        supabase.from('monedas').select('*').order('codigo'),
      ),
    staleTime: 60 * 60_000,
  });
}

export function usePaises() {
  return useQuery({
    queryKey: claves.paises,
    queryFn: () =>
      tabla<{ codigo: string; nombre: string; moneda: string; zona_horaria: string }>(
        supabase.from('paises').select('*').order('nombre'),
      ),
    staleTime: 60 * 60_000,
  });
}

// ------------------------------------------------------------------ escrituras

/** Una acción que escribe y, al terminar, vuelve a leer lo que muestra dinero. */
export function useAccion<A, R>(
  fn: (a: A) => Promise<R>,
  opciones?: { soloConfig?: (string | readonly unknown[])[] },
) {
  const { espacio } = useEspacio();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      invalidarDinero(espacio.id);
      for (const k of opciones?.soloConfig ?? [])
        void clienteConsultas.invalidateQueries({ queryKey: Array.isArray(k) ? k : [k] });
      void clienteConsultas.invalidateQueries({ queryKey: claves.cuentas(espacio.id) });
      void clienteConsultas.invalidateQueries({ queryKey: claves.categorias(espacio.id) });
      void clienteConsultas.invalidateQueries({ queryKey: claves.recurrentes(espacio.id) });
      void clienteConsultas.invalidateQueries({ queryKey: claves.avisos(espacio.id) });
      void clienteConsultas.invalidateQueries({ queryKey: claves.favoritos(espacio.id) });
      void clienteConsultas.invalidateQueries({ queryKey: claves.etiquetas(espacio.id) });
      void clienteConsultas.invalidateQueries({ queryKey: claves.tasas(espacio.id) });
    },
  });
}

export async function escribir<T>(
  q: PromiseLike<{ data: T | null; error: unknown }>,
): Promise<T | null> {
  const { data, error } = await q;
  if (error) throw error;
  return data;
}
