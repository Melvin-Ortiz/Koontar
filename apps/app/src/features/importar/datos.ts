// Lecturas y escrituras de la importación.
import { useQuery } from '@tanstack/react-query';

import { aCentavos, deCentavos, fechas, type Fecha, type TextoMonto } from '@koontar/core';

import { registrar } from '@/lib/cola';
import { clienteConsultas } from '@/lib/consultas';
import { useAccion } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { rpc, supabase } from '@/lib/supabase';
import type { MovimientoFila, PaginaMovimientos } from '@/lib/tipos';

import type { Estado } from './lectura/tipos';
import { enTandas } from './tandas';
import { hacerHistorial, type Historial } from './preparar';

export type Importacion = {
  id: string;
  cuenta_id: string;
  institucion_id: string | null;
  ultimos4: string | null;
  desde: Fecha | null;
  hasta: Fecha | null;
  creados: number;
  creado_en: string;
};

const CLAVE = 'importaciones';

/** ¿Falta la función o la tabla en el servidor? (la app se publicó antes que la base). */
export function faltaEnServidor(e: unknown): boolean {
  const codigo = (e as { code?: string } | null)?.code ?? '';
  return ['PGRST202', 'PGRST205', '42P01', '42883'].includes(codigo);
}

/** Las últimas importaciones, para deshacerlas y reconocer la cuenta. null: el servidor todavía no las guarda. */
export function useImportaciones() {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: [CLAVE, espacio.id],
    queryFn: async (): Promise<Importacion[] | null> => {
      const { data, error } = await supabase
        .from('importaciones')
        .select('id, cuenta_id, institucion_id, ultimos4, desde, hasta, creados, creado_en')
        .eq('espacio_id', espacio.id)
        .is('deshecha_en', null)
        .order('creado_en', { ascending: false })
        .limit(60);
      if (error) {
        if (faltaEnServidor(error)) return null;
        throw error;
      }
      return data as Importacion[];
    },
  });
}

export function useDeshacer() {
  return useAccion((id: string) => rpc<number>('deshacer_importacion', { p_id: id }), {
    soloConfig: [CLAVE],
  });
}

/** Cómo ha categorizado la persona hasta ahora, para sugerir lo mismo. */
export function useHistorial(sinCategoria: string | null): Historial {
  const { espacio, hoy } = useEspacio();
  const q = useQuery({
    queryKey: ['movimientos', espacio.id, 'historial-categorias'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const usados: { descripcion: string | null; categoriaId: string }[] = [];
      let cursor: { fecha: string; creado_en: string; id: string } | undefined;
      for (let i = 0; i < 3; i++) {
        const r = await rpc<PaginaMovimientos>('buscar_movimientos', {
          p_espacio: espacio.id,
          p: { desde: fechas.sumarDias(hoy, -400), hasta: hoy, limite: 200, cursor },
        });
        for (const m of r.filas) {
          if (m.categorias.length === 1) {
            usados.push({
              descripcion: m.descripcion ?? m.comercio,
              categoriaId: m.categorias[0]!.categoria_id,
            });
          }
        }
        const ultima = r.filas.at(-1);
        if (!r.hay_mas || !ultima) break;
        cursor = { fecha: ultima.fecha, creado_en: ultima.creado_en, id: ultima.id };
      }
      return usados;
    },
  });
  return hacerHistorial(q.data ?? [], sinCategoria);
}

/** Todos los movimientos de esos días, para marcar repetidos y encontrar pases entre cuentas. */
export function useMovimientosDe(desde: Fecha | null, hasta: Fecha | null) {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: ['movimientos', espacio.id, 'importar', desde, hasta],
    enabled: !!desde && !!hasta,
    queryFn: async (): Promise<MovimientoFila[]> => {
      const salida: MovimientoFila[] = [];
      let cursor: { fecha: string; creado_en: string; id: string } | undefined;
      for (let i = 0; i < 25; i++) {
        const r = await rpc<PaginaMovimientos>('buscar_movimientos', {
          p_espacio: espacio.id,
          p: { desde, hasta, limite: 200, cursor },
        });
        salida.push(...r.filas);
        const ultima = r.filas.at(-1);
        if (!r.hay_mas || !ultima) break;
        cursor = { fecha: ultima.fecha, creado_en: ultima.creado_en, id: ultima.id };
      }
      return salida;
    },
  });
}

export type Envio = {
  cuentaId: string;
  institucionId: string | null;
  ultimos4: string | null;
  formato: 'pdf' | 'imagen' | 'hoja' | 'texto' | 'ofx';
  desde: Fecha | null;
  hasta: Fecha | null;
  saldoInicial: TextoMonto | null;
  saldoFinal: TextoMonto | null;
  filas: Record<string, unknown>[];
};

export type Resultado = {
  importaciones: string[];
  creados: number;
  /** Pases que ya estaban en la otra cuenta y ahora están en las dos. */
  unidos: number;
  yaEstaban: number;
  errores: { fila: number; error: string }[];
  saldoKoontar: TextoMonto | null;
  saldoBanco: TextoMonto | null;
  historia: boolean;
};

type RespuestaServidor = {
  importacion_id: string | null;
  creados: number;
  unidos: number;
  ya_estaban: number;
  errores: { fila: number; error: string }[];
  saldo_koontar: TextoMonto | null;
  saldo_banco: TextoMonto | null;
  historia: boolean;
};

/** Guarda la fecha límite, el mínimo y la deuda que imprime el estado de una tarjeta. */
export async function guardarCorte(cuentaId: string, e: Estado): Promise<void> {
  if (!e.hasta || (!e.tarjeta && e.saldoFinal === null)) return;
  const deuda = e.saldoFinal === null ? null : aCentavos(e.saldoFinal);
  try {
    await rpc('guardar_corte', {
      p: {
        cuenta_id: cuentaId,
        corte: e.hasta,
        fecha_limite: e.tarjeta?.fechaLimite ?? null,
        // En Koontar lo que se debe va en negativo.
        deuda: deuda === null ? null : deCentavos(deuda < 0n ? -deuda : 0n),
        pago_minimo: e.tarjeta?.pagoMinimo ?? null,
        limite: e.tarjeta?.limite ?? null,
      },
    });
    for (const k of ['tarjeta', 'eventos', 'inicio', 'cuentas']) {
      void clienteConsultas.invalidateQueries({ queryKey: [k] });
    }
  } catch (x) {
    if (!faltaEnServidor(x)) throw x;
  }
}

export function useImportar() {
  const { espacio } = useEspacio();
  return useAccion(
    async (e: Envio): Promise<Resultado> => {
      const total: Resultado = {
        importaciones: [],
        creados: 0,
        unidos: 0,
        yaEstaban: 0,
        errores: [],
        saldoKoontar: null,
        saldoBanco: e.saldoFinal,
        historia: false,
      };
      try {
        for (const tanda of enTandas(e.filas)) {
          const r = await rpc<RespuestaServidor>('importar_movimientos', {
            p: {
              espacio_id: espacio.id,
              cuenta_id: e.cuentaId,
              institucion_id: e.institucionId,
              ultimos4: e.ultimos4,
              formato: e.formato,
              desde: e.desde,
              hasta: e.hasta,
              saldo_inicial: e.saldoInicial,
              saldo_final: e.saldoFinal,
              filas: tanda.map((i) => e.filas[i]!),
            },
          });
          if (r.importacion_id) total.importaciones.push(r.importacion_id);
          total.creados += r.creados;
          total.unidos += r.unidos;
          total.yaEstaban += r.ya_estaban;
          total.errores.push(...r.errores.map((x) => ({ ...x, fila: tanda[x.fila]! })));
          total.saldoKoontar = r.saldo_koontar;
          total.historia ||= r.historia;
        }
        return total;
      } catch (error) {
        if (!faltaEnServidor(error)) throw error;
      }
      // El servidor todavía no tiene la importación en lote: se registra uno por uno. No se
      // puede deshacer de una vez, pero tampoco duplica.
      for (const [i, f] of e.filas.entries()) {
        try {
          await registrar({ ...f, espacio_id: espacio.id } as Parameters<typeof registrar>[0]);
          total.creados++;
        } catch (x) {
          total.errores.push({ fila: i, error: (x as Error).message ?? 'no_se_pudo' });
        }
      }
      return total;
    },
    { soloConfig: [CLAVE] },
  );
}
