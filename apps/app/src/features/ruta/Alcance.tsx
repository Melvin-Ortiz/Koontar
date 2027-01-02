// "¿Te alcanza?": lo que pide un plan al mes frente a lo que de verdad queda libre. Si falta, dice
// de qué gastos puede salir y los pone de límite en el presupuesto; si ni así, da la fecha posible.
import {
  aMensaje,
  alcance,
  comparar,
  esCero,
  fechas,
  negar,
  type Alcance as ResultadoAlcance,
  type Fecha,
  type TextoMonto,
} from '@koontar/core';
import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { useAccion, useCategorias, useMetas, usePresupuesto } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { porPaginaDe } from '@/lib/paginas';
import { supabase } from '@/lib/supabase';
import {
  Aviso,
  Boton,
  Divisor,
  Enlace,
  Esqueleto,
  Fila,
  Kpi,
  Reparto,
  Seccion,
  Tarjeta,
  Texto,
  type Guia,
} from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { useEmergente } from '@/ui/estructura';
import { hapticos } from '@/ui/hapticos';
import { ListaPaginas } from '@/ui/paginas';
import { useTema } from '@/ui/tema';

import type { DatosRuta } from './datos';
import { mesParaLimites } from './logica';

const enero = (f: Fecha) => fechas.nombreMes(f).split(' ')[0]!;

/** Compara lo que pide el plan con lo que queda. Null si todavía no se puede saber. */
export function medir(ruta: DatosRuta | null, pide: TextoMonto): ResultadoAlcance | null {
  return ruta?.libre ? alcance(ruta.libre, pide, ruta.gastos, ruta.pausables) : null;
}

export function Alcance({
  ruta,
  a,
  posible,
  sobra,
  que = 'plan',
}: {
  ruta: DatosRuta | null;
  a: ResultadoAlcance | null;
  /** Si no alcanza: la fecha a la que sí se llega y qué hacer con ella. Null: a ninguna. */
  posible: { fecha: Fecha; usar: () => void } | null;
  /** Una sugerencia cuando el plan todavía no pide nada y queda dinero libre. */
  sobra?: { texto: string; etiqueta: string; usar: () => void } | null;
  que?: 'plan' | 'meta';
}) {
  const t = useTema();
  const router = useRouter();
  const { moneda } = useEspacio();
  if (!ruta)
    return (
      <Seccion titulo="¿Te alcanza?" sinCaja>
        <Esqueleto alto={130} radio={t.radio.lg} />
      </Seccion>
    );
  if (ruta.reintentar)
    return (
      <Seccion titulo="¿Te alcanza?" sinCaja>
        <Aviso
          titulo="No pudimos calcularlo"
          accion={{ etiqueta: 'Reintentar', alPresionar: ruta.reintentar }}
        >
          Revisa tu conexión. Lo demás sigue aquí.
        </Aviso>
      </Seccion>
    );
  if (!ruta.mes || !a)
    return (
      <Seccion titulo="¿Te alcanza?" sinCaja>
        <Aviso
          titulo="Todavía no podemos decírtelo"
          accion={{ etiqueta: 'Anotar algo', alPresionar: () => router.push('/registrar') }}
        >
          Hace falta un mes terminado con lo que ganas y lo que gastas.
        </Aviso>
      </Seccion>
    );
  const m = ruta.mes;
  const d = (x: TextoMonto) => textoMonto(x, moneda, { decimales: false });
  const puntos: [string, string][] = [
    ['Entra', `${d(m.ingreso)} al mes, en promedio.`],
    ['Gastas', d(m.gasto)],
  ];
  if (!esCero(m.deudas)) puntos.push(['Pagos de tus deudas', d(m.deudas)]);
  if (!esCero(m.metas)) puntos.push(['Tus metas con fecha', d(m.metas)]);
  if (!esCero(m.sanes)) puntos.push(['Tus cuotas de SAN', d(m.sanes)]);
  const guia: Guia = {
    texto: esCero(m.intereses)
      ? 'Lo que te queda libre sale de tus últimos meses terminados:'
      : 'Lo que te queda libre sale de tus últimos meses terminados. Los intereses van una sola vez, en tus pagos:',
    puntos,
  };
  const negativo = a.libre.startsWith('-');
  const pide = !esCero(a.pide);
  return (
    <Seccion titulo="¿Te alcanza?" guia={guia} sinCaja>
      <Tarjeta estilo={{ gap: t.esp.md }}>
        <Reparto>
          <Kpi
            etiqueta={negativo ? 'Te falta cada mes' : 'Te queda libre'}
            valor={
              <Monto
                valor={negativo ? negar(a.libre) : a.libre}
                moneda={moneda}
                decimales={false}
                tipo={negativo ? 'peligro' : 'neutro'}
              />
            }
            nota={negativo ? 'Para lo que ya pagas' : 'Cada mes'}
          />
          {pide ? (
            <Kpi
              etiqueta={que === 'meta' ? 'La meta pide' : 'El plan pide'}
              valor={<Monto valor={a.pide} moneda={moneda} decimales={false} />}
              nota={que === 'meta' ? 'Cada mes' : 'Cada mes, de más'}
            />
          ) : null}
        </Reparto>
        <Veredicto a={a} d={d} posible={posible} sobra={sobra ?? null} />
      </Tarjeta>
      {a.recortes.length + a.pausas.length > 0 ? <Ajustes a={a} /> : null}
    </Seccion>
  );
}

function Veredicto({
  a,
  d,
  posible,
  sobra,
}: {
  a: ResultadoAlcance;
  d: (x: TextoMonto) => string;
  posible: { fecha: Fecha; usar: () => void } | null;
  sobra: { texto: string; etiqueta: string; usar: () => void } | null;
}) {
  const t = useTema();
  const pide = !esCero(a.pide);
  if (a.estado === 'sobra')
    return pide ? (
      <Texto tono="exito">
        {esCero(a.queda) ? 'Sí, justo.' : `Sí, y te quedan ${d(a.queda)} para imprevistos.`}
      </Texto>
    ) : sobra ? (
      <View style={{ gap: t.esp.xs }}>
        <Texto tono="suave">{sobra.texto}</Texto>
        <Enlace etiqueta={sobra.etiqueta} alPresionar={sobra.usar} />
      </View>
    ) : (
      <Texto tono="exito">Lo que ya pagas cabe en tu mes.</Texto>
    );
  if (a.estado === 'ajustando')
    return (
      <Texto tono="aviso">
        {pide
          ? `Sí, si liberas ${d(a.falta)} cada mes. De aquí puede salir:`
          : `Lo que ya pagas pasa de lo que entra. De aquí pueden salir ${d(a.falta)} cada mes:`}
      </Texto>
    );
  return (
    <View style={{ gap: t.esp.xs }}>
      <Texto tono="aviso">
        {!pide
          ? 'Lo que gastas y pagas pasa de lo que entra. Habla con tu banco antes de atrasarte: puede darte más plazo.'
          : posible
            ? `A esa fecha no llegas. ${a.pausas.length > 0 ? 'Con estos cambios' : 'Ajustando tus gastos'}, lo más pronto es ${fechas.nombreMes(posible.fecha)}.`
            : `Por ahora no: aun ajustando tus gastos faltan ${d(a.falta)} cada mes. Primero hay que bajar gastos fijos o ganar más.`}
      </Texto>
      {pide && posible ? (
        <Enlace
          etiqueta={`Cambiar a ${fechas.nombreMes(posible.fecha)}`}
          alPresionar={() => {
            hapticos.toque();
            posible.usar();
          }}
        />
      ) : null}
    </View>
  );
}

/**
 * De dónde puede salir: las metas que pueden esperar y el límite de cada categoría. El botón deja
 * esas metas sin fecha (lo apartado no se toca) y pone los límites en el presupuesto.
 */
function Ajustes({ a }: { a: ResultadoAlcance }) {
  const t = useTema();
  const emergente = useEmergente();
  const { espacio, moneda, hoy } = useEspacio();
  const mes = mesParaLimites(hoy);
  const categorias = useCategorias();
  const metas = useMetas();
  const presupuesto = usePresupuesto(mes);
  const por = new Map((categorias.data ?? []).map((c) => [c.id, c]));
  const meta = new Map((metas.data ?? []).map((m) => [m.id, m]));
  const actual = new Map(
    (presupuesto.data?.lineas ?? [])
      .filter((l) => !esCero(l.planificado))
      .map((l) => [l.categoria_id, l]),
  );
  // Un límite más bajo que ya puso la persona se respeta.
  const faltan = a.recortes.filter((r) => {
    const l = actual.get(r.id);
    return !l || comparar(l.planificado, r.limite) > 0;
  });
  const d = (x: TextoMonto) => textoMonto(x, moneda, { decimales: false });

  type Cambio = {
    poner: { id: string; monto: TextoMonto; arrastre: boolean }[];
    quitar: string[];
    fechas: { id: string; fecha: Fecha | null }[];
  };
  const cambiar = useAccion(async (x: Cambio) => {
    if (x.poner.length > 0) {
      const { error } = await supabase.from('presupuestos').upsert(
        x.poner.map((l) => ({
          espacio_id: espacio.id,
          periodo: mes,
          categoria_id: l.id,
          monto: l.monto,
          arrastre: l.arrastre,
        })),
      );
      if (error) throw error;
    }
    if (x.quitar.length > 0) {
      const { error } = await supabase
        .from('presupuestos')
        .delete()
        .eq('espacio_id', espacio.id)
        .eq('periodo', mes)
        .in('categoria_id', x.quitar);
      if (error) throw error;
    }
    for (const f of x.fechas) {
      const { error } = await supabase
        .from('metas')
        .update({ fecha_objetivo: f.fecha })
        .eq('id', f.id);
      if (error) throw error;
    }
  });

  async function usar() {
    const vuelta: Cambio = {
      poner: faltan.flatMap((r) => {
        const l = actual.get(r.id);
        return l ? [{ id: r.id, monto: l.planificado, arrastre: l.tiene_arrastre }] : [];
      }),
      quitar: faltan.filter((r) => !actual.has(r.id)).map((r) => r.id),
      fechas: a.pausas.map((p) => ({ id: p.id, fecha: meta.get(p.id)?.fecha_objetivo ?? null })),
    };
    try {
      await cambiar.mutateAsync({
        poner: faltan.map((r) => ({
          id: r.id,
          monto: r.limite,
          arrastre: actual.get(r.id)?.tiene_arrastre ?? false,
        })),
        quitar: [],
        fechas: a.pausas.map((p) => ({ id: p.id, fecha: null })),
      });
      hapticos.exito();
      emergente(
        a.pausas.length === 0
          ? `Límites puestos en tu presupuesto de ${enero(mes)}`
          : 'Listo, tu mes quedó ajustado',
        {
          deshacer: async () => {
            try {
              await cambiar.mutateAsync(vuelta);
            } catch (e) {
              emergente(aMensaje(e), { error: true });
            }
          },
        },
      );
    } catch (e) {
      emergente(aMensaje(e), { error: true });
    }
  }

  const filas = [
    ...a.pausas.map((p) => ({
      id: p.id,
      icono: meta.get(p.id)?.icono ?? 'target',
      titulo: meta.get(p.id)?.nombre ?? 'Meta',
      subtitulo: 'Meta en espera, sin fecha',
      libera: p.libera,
    })),
    ...a.recortes.map((r) => ({
      id: r.id,
      icono: por.get(r.id)?.icono ?? 'tag',
      titulo: por.get(r.id)?.nombre ?? 'Categoría',
      subtitulo: `De ${d(r.normal)} a ${d(r.limite)}`,
      libera: r.libera,
    })),
  ];
  const hecho = faltan.length === 0 && a.pausas.length === 0;
  const pie = [
    a.pausas.length > 0 ? 'Lo que ya apartaste para tus metas no se toca.' : null,
    a.recortes.length > 0
      ? 'Cada límite es el de tu mes más bajo, sin bajar más de un 30 %.'
      : null,
  ].filter(Boolean);

  return (
    <Seccion pie={pie.join(' ')}>
      <ListaPaginas
        items={filas}
        porPagina={porPaginaDe(filas.length, 6)}
        que="cambios"
        pintar={(f, primera) => (
          <View key={f.id}>
            {primera ? null : <Divisor sangria={70} />}
            <Fila
              icono={f.icono}
              titulo={f.titulo}
              subtitulo={f.subtitulo}
              valor={<Monto valor={f.libera} moneda={moneda} decimales={false} tipo="entrada" />}
              valorSub="Al mes"
            />
          </View>
        )}
      />
      <View style={{ padding: t.esp.lg, paddingTop: t.esp.sm }}>
        {presupuesto.isPending ? null : hecho ? (
          <Texto rol="apoyo" tono="exito">
            {`Ya están en tu presupuesto de ${enero(mes)}.`}
          </Texto>
        ) : (
          <Boton
            etiqueta={
              a.pausas.length === 0 ? `Usar estos límites en ${enero(mes)}` : 'Hacer estos cambios'
            }
            variante="secundario"
            icono="check-circle"
            ancho
            cargando={cambiar.isPending}
            alPresionar={() => void usar()}
          />
        )}
      </View>
    </Seccion>
  );
}
