// Lo que "Anótalo por mí" lee y escribe: el contexto para adivinar bien, guardar cada
// movimiento con su factura, y los avisos del banco que llegaron por correo.
import { useMemo } from 'react';

import { mandar, registrar } from '@/lib/cola';
import { releerTodo } from '@/lib/consultas';
import { useCategorias, useCuentas, useViajes } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { supabase } from '@/lib/supabase';
import type { CuentaConSaldo } from '@/lib/tipos';

import { useHistoria } from '../historia/datos';
import { faltaEnServidor, useImportaciones } from '../importar/datos';
import { hacerHistorial, type CuentaConocida } from '../importar/preparar';

import {
  aEnvio,
  aEnvioPersona,
  entrePersonas,
  type Borrador,
  type ContextoAnotar,
  type TasaDe,
} from './borrador';
import { useQuery } from '@/lib/lectura';

/** Los números de cuenta que la app ya aprendió de quién son. */
function useNumeros() {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: ['numeros', espacio.id],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<CuentaConocida[]> => {
      const { data, error } = await supabase
        .from('numeros_cuenta')
        .select('cuenta_id, institucion_id, ultimos4')
        .eq('espacio_id', espacio.id);
      if (error) {
        if (faltaEnServidor(error)) return [];
        throw error;
      }
      return (data as CuentaConocida[]).map((x) => ({
        ...x,
        institucion_id: x.institucion_id || null,
      }));
    },
  });
}

/** null mientras faltan las cuentas o las categorías; lo demás se suma cuando llega. */
export function useContextoAnotar(): ContextoAnotar | null {
  const { hoy, moneda } = useEspacio();
  const cuentas = useCuentas();
  const categorias = useCategorias();
  const historia = useHistoria();
  const importaciones = useImportaciones();
  const numeros = useNumeros();
  const viajes = useViajes();
  return useMemo(() => {
    if (!cuentas.data || !categorias.data) return null;
    const sinCategoria = categorias.data.find((c) => c.sistema === 'sin_categoria')?.id ?? null;
    return {
      cuentas: cuentas.data,
      categorias: categorias.data,
      historia: historia.data ?? [],
      historial: hacerHistorial(
        (historia.data ?? []).flatMap((h) =>
          h.categorias.length === 1
            ? [{ descripcion: h.nombre, categoriaId: h.categorias[0]!.id }]
            : [],
        ),
        sinCategoria,
      ),
      // Lo que la persona corrigió manda sobre lo que vino en un estado.
      conocidas: [...(numeros.data ?? []), ...(importaciones.data ?? [])],
      moneda,
      hoy,
      viajes: viajes.data ?? [],
    };
  }, [
    cuentas.data,
    categorias.data,
    historia.data,
    numeros.data,
    importaciones.data,
    viajes.data,
    moneda,
    hoy,
  ]);
}

export type Guardado = { id: string } | { enCola: true };

/** Guarda un borrador. Lanza si el servidor lo rechaza. */
export async function guardarBorrador(
  b: Borrador,
  espacioId: string,
  repetir: boolean,
  cuentas: readonly CuentaConSaldo[],
  tasaDe: TasaDe,
): Promise<Guardado> {
  if (entrePersonas(b.tipo)) {
    const { rpc: cual, p } = aEnvioPersona(b, espacioId);
    const x = await mandar<string | string[]>({
      solicitud_id: b.solicitud,
      espacio_id: espacioId,
      fn: cual,
      args: { p },
      cuerpo: {
        tipo: 'transferencia',
        descripcion: `${b.tipo === 'me_deben' ? 'Me debe' : 'Le debo a'} ${b.persona?.trim() ?? ''}`,
        monto: b.monto,
        moneda: b.moneda,
        fecha: b.fecha,
      },
    });
    if (x.estado === 'en_cola') return { enCola: true };
    return { id: Array.isArray(x.r) ? x.r[0]! : x.r };
  }
  const cuerpo = aEnvio(b, espacioId, cuentas, tasaDe);
  const f = b.factura;
  // De un aviso, el número es el de la cuenta de donde sale, y en un ingreso el de donde entra.
  // El banco que escribe solo se sabe que es el de la cuenta de donde sale.
  const n = b.numeros;
  const entra = b.tipo === 'ingreso' || b.tipo === 'devolucion';
  const ultimos4 = entra ? (n?.destino ?? (b.tipo === 'devolucion' ? n?.origen : null)) : n?.origen;
  const numero =
    ultimos4 && b.cuentaId
      ? {
          ultimos4,
          institucion_id: b.tipo === 'ingreso' ? '' : (n?.banco ?? ''),
          cuenta_id: b.cuentaId,
        }
      : null;
  if (f || numero) {
    try {
      const x = await mandar<string>({
        solicitud_id: b.solicitud,
        espacio_id: espacioId,
        fn: 'anotar_movimiento',
        cuerpo,
        args: {
          p: {
            ...cuerpo,
            repetir,
            factura: f
              ? {
                  comercio: f.comercio,
                  rnc: f.rnc,
                  ncf: f.ncf,
                  itbis: f.itbis,
                  total: f.total,
                  electronica: f.deQr,
                }
              : null,
            numero,
          },
        },
      });
      return x.estado === 'enviado' ? { id: x.r } : { enCola: true };
    } catch (e) {
      // Si el servidor aún no lo sabe hacer, se registra sin esos datos.
      if (!faltaEnServidor(e)) throw e;
    }
  }
  const r = await registrar(cuerpo);
  return r.estado === 'enviado' ? { id: r.id } : { enCola: true };
}

// ------------------------------------------------------------------ correos del banco

export type CorreoBanco = {
  id: string;
  de: string;
  asunto: string;
  texto: string;
  creado_en: string;
};

export function useCorreos() {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: ['correos', espacio.id],
    queryFn: async (): Promise<CorreoBanco[]> => {
      const { data, error } = await supabase
        .from('correos_banco')
        .select('id, de, asunto, texto, creado_en')
        .eq('espacio_id', espacio.id)
        .order('creado_en', { ascending: false })
        .limit(100);
      if (error) {
        if (faltaEnServidor(error)) return [];
        throw error;
      }
      return data as CorreoBanco[];
    },
  });
}

export async function descartarCorreos(ids: readonly string[], espacioId: string) {
  if (ids.length === 0) return;
  const { error } = await supabase.from('correos_banco').delete().in('id', ids);
  if (error) throw error;
  releerTodo();
}
