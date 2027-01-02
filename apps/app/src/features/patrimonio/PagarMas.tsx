// "¿Y si pagas más?": cuánto antes se termina una deuda y cuánto interés se ahorra al subir el pago
// del mes. Solo calcula: lo que se decide se anota al pagar.
import {
  comparar,
  fechas,
  planDeSalida,
  restar,
  type DeudaPlan,
  type TextoMonto,
} from '@koontar/core';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { rangoAporte } from '@/features/plan/camino';
import { useEspacio } from '@/lib/espacio';
import { Enlace, Kpi, Reparto, Seccion, Tarjeta, Texto } from '@/ui/componentes';
import { Deslizador } from '@/ui/deslizador';
import { Monto, textoMonto } from '@/ui/dinero';
import { useTema } from '@/ui/tema';

import { textoMeses } from './logica';

export function PagarMas({
  id,
  deuda,
  tasa,
  pago,
  moneda,
  que,
  supuesta,
  alPonerTasa,
}: {
  id: string;
  deuda: TextoMonto;
  tasa: number;
  /** Lo que se paga hoy cada mes: la cuota, o el mínimo de la tarjeta. */
  pago: TextoMonto;
  moneda: string;
  que: 'cuota' | 'mínimo';
  /** La tasa es la usual y no la de la persona. */
  supuesta?: boolean;
  alPonerTasa?: () => void;
}) {
  const t = useTema();
  const { hoy } = useEspacio();
  const r = rangoAporte(deuda, pago);
  const [elegido, setElegido] = useState<TextoMonto | null>(null);
  // Arranca un poco por encima: así se ve de entrada para qué sirve.
  const inicial = Math.min(r.max, Math.ceil((Number(pago) * 1.25) / r.paso) * r.paso).toFixed(2);
  const paga = elegido ?? inicial;
  const d = (x: TextoMonto) => textoMonto(x, moneda, { decimales: false });
  const { antes, ahora } = useMemo(() => {
    const una: DeudaPlan = { id, nombre: '', saldo: deuda, tasaAnual: tasa, minimo: pago };
    const extra = comparar(paga, pago) > 0 ? restar(paga, pago) : '0.00';
    return {
      antes: planDeSalida([una], 'avalancha', '0.00', hoy),
      ahora: planDeSalida([una], 'avalancha', extra, hoy),
    };
  }, [id, deuda, tasa, pago, paga, hoy]);
  // Con lo último por pagar no hay nada que probar.
  if (r.max <= Number(pago) || !ahora.libreEn) return null;
  const ahorra = antes.libreEn ? restar(antes.intereses, ahora.intereses) : null;
  const menos = antes.libreEn ? antes.meses - ahora.meses : 0;
  return (
    <Seccion titulo="¿Y si pagas más?" sinCaja>
      <Tarjeta estilo={{ gap: t.esp.md, justifyContent: 'space-between' }}>
        <View style={{ gap: t.esp.xs }}>
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'baseline',
              justifyContent: 'space-between',
              columnGap: t.esp.sm,
            }}
          >
            <Texto rol="apoyo" tono="suave">
              Pagando cada mes
            </Texto>
            <Texto rol="cifraGrande">{d(paga)}</Texto>
          </View>
          <Deslizador
            etiqueta="Cuánto pagar cada mes"
            lectura={`${d(paga)} al mes`}
            valor={Number(paga)}
            min={Number(pago)}
            max={r.max}
            paso={r.paso}
            alCambiar={(x) => setElegido(x.toFixed(2))}
          />
          <Texto rol="nota" tono="tenue">
            {que === 'cuota' ? `Tu cuota es ${d(pago)}.` : `El mínimo es ${d(pago)}.`}
          </Texto>
        </View>
        <View accessibilityLiveRegion="polite">
          <Reparto>
            <Kpi
              etiqueta="Terminas en"
              valor={fechas.nombreMes(ahora.libreEn)}
              nota={menos > 0 ? `${textoMeses(menos)} antes` : textoMeses(ahora.meses)}
              tonoNota={menos > 0 ? 'exito' : undefined}
            />
            {ahorra !== null ? (
              <Kpi
                etiqueta="Te ahorras"
                valor={<Monto valor={ahorra} moneda={moneda} decimales={false} />}
                nota="En intereses"
              />
            ) : (
              <Kpi
                etiqueta="Pagarías"
                valor={<Monto valor={ahora.intereses} moneda={moneda} decimales={false} />}
                nota="En intereses"
              />
            )}
          </Reparto>
        </View>
        {supuesta ? (
          <View>
            <Texto rol="nota" tono="tenue">
              {`Calculado con un ${tasa} % al año, lo usual.`}
            </Texto>
            {alPonerTasa ? <Enlace etiqueta="Poner mi interés" alPresionar={alPonerTasa} /> : null}
          </View>
        ) : null}
      </Tarjeta>
    </Seccion>
  );
}
