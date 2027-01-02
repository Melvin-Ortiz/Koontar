// "¿Y si dejas alguno?": marcar cobros y ver cuánto quedaría libre, y cuánto adelanta una meta.
// No cancela nada: eso se hace con quien cobra.
import { deCentavos, aCentavos, comparar, esCero, fechas, sumar } from '@koontar/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useFormato } from '@/features/analisis/formato';
import { mesesQueFaltan } from '@/features/plan/camino';
import { aporteMensual } from '@/features/plan/logica';
import { useMetas } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { corto } from '@/lib/nombres';
import { Chips, Kpi, Reparto, Seccion, Tarjeta, Texto, Enlace } from '@/ui/componentes';
import { useTema } from '@/ui/tema';

import type { CobroFijo } from './logica';

/** Con más, elegir se vuelve una tarea: los que más pesan. */
const CUANTOS = 8;

export function SiLosDejas({ cobros }: { cobros: readonly CobroFijo[] }) {
  const t = useTema();
  const { hoy, moneda } = useEspacio();
  const { formato } = useFormato(moneda);
  const metas = useMetas();
  const [fuera, setFuera] = useState<string[]>([]);
  // Primero las suscripciones: la luz o el alquiler no se dejan así como así.
  const lista = [
    ...cobros.filter((c) => c.esSuscripcion),
    ...cobros.filter((c) => !c.esSuscripcion),
  ].slice(0, CUANTOS);
  const vivos = fuera.filter((k) => lista.some((c) => c.clave === k));
  const alMes = sumar(lista.filter((c) => vivos.includes(c.clave)).map((c) => c.alMes));
  const nada = esCero(alMes);
  const meta = (metas.data ?? []).find((m) => comparar(m.objetivo, m.apartado) > 0);
  const aporte = meta
    ? aporteMensual(
        meta.objetivo,
        meta.apartado,
        meta.fecha_objetivo,
        meta.creado_en.slice(0, 10),
        hoy,
      )
    : null;
  const antes = meta && aporte ? mesesQueFaltan(meta.objetivo, meta.apartado, aporte) : null;
  const ahora =
    meta && aporte && !nada
      ? mesesQueFaltan(
          meta.objetivo,
          meta.apartado,
          deCentavos(aCentavos(aporte) + aCentavos(alMes)),
        )
      : null;
  const gana = antes !== null && ahora !== null ? antes - ahora : 0;
  if (lista.length === 0) return null;
  return (
    <Seccion titulo="¿Y si dejas alguno?" sinCaja>
      <Tarjeta estilo={{ gap: t.esp.lg, justifyContent: 'space-between' }}>
        <View style={{ gap: t.esp.sm }}>
          <Texto rol="apoyo" tono="suave">
            Marca los que podrías dejar. Aquí no se cancela nada.
          </Texto>
          <Chips
            etiqueta="Cobros que podrías dejar"
            opciones={lista.map((c) => ({ valor: c.clave, etiqueta: corto(c.nombre) }))}
            activos={vivos}
            varias
            alCambiar={(k) =>
              setFuera((x) => (x.includes(k) ? x.filter((y) => y !== k) : [...x, k]))
            }
          />
        </View>
        <View accessibilityLiveRegion="polite" style={{ gap: t.esp.sm }}>
          <Reparto>
            <Kpi etiqueta="Libre cada mes" valor={formato(alMes)} />
            <Kpi etiqueta="En un año" valor={formato(deCentavos(aCentavos(alMes) * 12n))} />
          </Reparto>
          {meta && gana > 0 && ahora !== null ? (
            <View style={{ gap: 2 }}>
              <Texto tono="exito">
                {`${corto(meta.nombre)} llegaría en ${fechas.nombreMes(fechas.sumarMeses(hoy, ahora))}, ${gana} ${gana === 1 ? 'mes' : 'meses'} antes.`}
              </Texto>
              <Enlace etiqueta="Ver la meta" alPresionar={() => router.push(`/meta/${meta.id}`)} />
            </View>
          ) : null}
        </View>
      </Tarjeta>
    </Seccion>
  );
}
