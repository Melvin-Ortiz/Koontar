// Los pagos de un mes puestos en su día: de aquí sale el calendario de pagos programados y el de lo
// que se cobra solo. Lógica pura.
import {
  aCentavos,
  deCentavos,
  fechas,
  type Fecha,
  type Frecuencia,
  type TextoMonto,
} from '@koontar/core';

export type PagoRepetido = {
  id: string;
  nombre: string;
  /** En la moneda principal, sin signo. Null si falta la tasa. */
  monto: TextoMonto | null;
  entra: boolean;
  frecuencia: Frecuencia;
  proxima: Fecha;
  hasta?: Fecha | null;
  /** El día del mes en que de verdad toca: un 31 cae el 28 en febrero. */
  dia?: number | null;
};

export type PagoDelDia = Pick<PagoRepetido, 'id' | 'nombre' | 'monto' | 'entra'> & { fecha: Fecha };

/** Todo lo que cae en un mes, desde la próxima fecha de cada pago en adelante. */
export function pagosDelMes(pagos: readonly PagoRepetido[], mes: Fecha): PagoDelDia[] {
  const desde = fechas.inicioDeMes(mes);
  const hasta = fechas.finDeMes(mes);
  return pagos
    .flatMap((p) => {
      const salen: PagoDelDia[] = [];
      let f = p.proxima;
      for (let i = 0; i < 400 && f <= hasta && (!p.hasta || f <= p.hasta); i++) {
        if (f >= desde)
          salen.push({ id: p.id, nombre: p.nombre, monto: p.monto, entra: p.entra, fecha: f });
        f = fechas.sumarPeriodo(f, p.frecuencia);
        if (p.dia && (p.frecuencia === 'mensual' || p.frecuencia === 'anual'))
          f = fechas.diaDelMes(f, p.dia);
      }
      return salen;
    })
    .sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
}

export function sumaDe(pagos: readonly PagoDelDia[], entra: boolean): TextoMonto {
  return deCentavos(
    pagos.reduce((s, p) => (p.entra === entra && p.monto ? s + aCentavos(p.monto) : s), 0n),
  );
}
