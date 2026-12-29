// "Para ti": lo que vale la pena ver hoy, sacado de lo que ya está en la app. Cada ficha dice
// una cosa y lleva a donde se resuelve. Pocas y en orden de urgencia. Lógica pura.
import {
  aCentavos,
  comparar,
  deCentavos,
  fechas,
  type Fecha,
  type TextoMonto,
} from '@koontar/core';

import type { Categoria, EstadoTarjeta } from '@/lib/tipos';

import type { CobroFijo } from '../cobros/logica';
import { totalAlMes } from '../cobros/logica';
import type { Costo } from '../costos/logica';
import type { Hecho } from '../historia/datos';

export type Ficha = {
  /** Cambia con el mes o la semana: al ocultarla no vuelve la misma, sí la siguiente. */
  id: string;
  icono: 'envelope' | 'credit-card' | 'trend-up' | 'repeat' | 'bank' | 'chart-bar' | 'calendar';
  tono: 'normal' | 'aviso';
  titulo: string;
  texto: string;
  accion: { etiqueta: string; ruta: string };
};

export type DatosParaTi = {
  hoy: Fecha;
  historia: readonly Hecho[];
  cobros: readonly CobroFijo[];
  costos: readonly Costo[];
  categorias: readonly Pick<Categoria, 'id' | 'nombre' | 'sistema'>[];
  tarjetas: readonly { id: string; nombre: string; moneda: string; estado: EstadoTarjeta }[];
  correos: number;
  monedaDe: (cuentaId: string) => string;
  /** Escribe un monto como lo ve la persona (oculta si lo pidió). */
  dinero: (m: TextoMonto, moneda?: string) => string;
};

const positivo = (n: bigint) => (n < 0n ? -n : n);

const cuando = (f: Fecha, hoy: Fecha) => {
  const d = fechas.diasEntre(hoy, f);
  return d === 0 ? 'hoy' : d === 1 ? 'mañana' : `en ${d} días`;
};

/** Lo gastado de verdad entre dos fechas: sin pases, sin pagos de deuda. */
export function gastadoEntre(historia: readonly Hecho[], desde: Fecha, hasta: Fecha): bigint {
  let s = 0n;
  for (const h of historia) {
    if (h.tipo === 'gasto' && h.fecha >= desde && h.fecha <= hasta)
      s += positivo(aCentavos(h.base));
  }
  return s;
}

/** La categoría donde este mes va muy por encima de lo que suele a esta altura. */
export function fueraDeLoNormal(
  historia: readonly Hecho[],
  hoy: Fecha,
): { categoriaId: string; ahora: TextoMonto; normal: TextoMonto } | null {
  const mes = fechas.inicioDeMes(hoy);
  const dia = Number(hoy.slice(8));
  // Los primeros días no dicen nada todavía.
  if (dia < 7) return null;
  const inicios = [1, 2, 3].map((n) => fechas.sumarMeses(mes, -n));
  if (!historia.some((h) => h.fecha < fechas.sumarMeses(mes, -1))) return null;
  const ahora = new Map<string, bigint>();
  const antes = new Map<string, bigint[]>();
  for (const h of historia) {
    if (h.tipo !== 'gasto') continue;
    const m = fechas.inicioDeMes(h.fecha);
    const i = inicios.indexOf(m);
    if (m !== mes && i < 0) continue;
    // Se compara hasta el mismo día del mes: no es justo medir 10 días contra un mes entero.
    if (i >= 0 && Number(h.fecha.slice(8)) > dia) continue;
    for (const c of h.categorias) {
      const v = positivo(aCentavos(c.base));
      if (m === mes) ahora.set(c.id, (ahora.get(c.id) ?? 0n) + v);
      else {
        const x = antes.get(c.id) ?? [0n, 0n, 0n];
        x[i] = x[i]! + v;
        antes.set(c.id, x);
      }
    }
  }
  const total = gastadoEntre(historia, inicios[2]!, fechas.sumarDias(mes, -1)) / 3n;
  let mejor: { categoriaId: string; ahora: bigint; normal: bigint } | null = null;
  for (const [id, v] of ahora) {
    const x = antes.get(id);
    // Con menos de dos meses de uso no hay "normal".
    if (!x || x.filter((n) => n > 0n).length < 2) continue;
    const media = (x[0]! + x[1]! + x[2]!) / 3n;
    if (v * 10n < media * 14n || (v - media) * 100n < total * 5n) continue;
    if (!mejor || v - media > mejor.ahora - mejor.normal)
      mejor = { categoriaId: id, ahora: v, normal: media };
  }
  return mejor
    ? {
        categoriaId: mejor.categoriaId,
        ahora: deCentavos(mejor.ahora),
        normal: deCentavos(mejor.normal),
      }
    : null;
}

export function hacerFichas(d: DatosParaTi): Ficha[] {
  const { hoy } = d;
  const mes = hoy.slice(0, 7);
  const salida: Ficha[] = [];

  if (d.correos > 0) {
    salida.push({
      id: `correos-${hoy}-${d.correos}`,
      icono: 'envelope',
      tono: 'normal',
      titulo:
        d.correos === 1 ? 'Llegó un aviso de tu banco' : `Llegaron ${d.correos} avisos de tu banco`,
      texto: 'Ya están convertidos en movimientos. Dales una mirada y guárdalos.',
      accion: { etiqueta: 'Revisar', ruta: '/anotar?de=correo' },
    });
  }

  for (const { id, nombre, moneda, estado: e } of d.tarjetas) {
    if (!e.fecha_limite || e.fecha_limite < hoy) continue;
    const dias = fechas.diasEntre(hoy, e.fecha_limite);
    const pagar = e.pago_sin_intereses ?? '0';
    if (dias > 3 || aCentavos(pagar) <= 0n) continue;
    salida.push({
      id: `tarjeta-${id}-${e.fecha_limite}`,
      icono: 'credit-card',
      tono: 'aviso',
      titulo: `Tu ${nombre} vence ${cuando(e.fecha_limite, hoy)}`,
      texto: `Paga ${d.dinero(pagar, moneda)} para no pagar intereses.`,
      accion: {
        etiqueta: 'Registrar el pago',
        ruta: `/registrar?tipo=pago_deuda&destino=${id}&monto=${pagar}`,
      },
    });
  }

  for (const c of d.cobros) {
    if (!c.cambio || c.parado || fechas.diasEntre(c.cambio.fecha, hoy) > 35) continue;
    if (comparar(c.cambio.ahora, c.cambio.antes) <= 0) continue;
    const m = d.monedaDe(c.cuentaId);
    salida.push({
      id: `subio-${c.clave}-${c.cambio.fecha}`,
      icono: 'trend-up',
      tono: 'aviso',
      titulo: `${c.nombre} te cobró más`,
      texto: `Pasó de ${d.dinero(c.cambio.antes, m)} a ${d.dinero(c.cambio.ahora, m)}.`,
      accion: { etiqueta: 'Ver tus cobros fijos', ruta: '/cobros' },
    });
  }

  const raro = fueraDeLoNormal(d.historia, hoy);
  const cat = raro && d.categorias.find((c) => c.id === raro.categoriaId && c.sistema === null);
  if (raro && cat) {
    salida.push({
      id: `raro-${cat.id}-${mes}`,
      icono: 'chart-bar',
      tono: 'normal',
      titulo: `Este mes vas más alto en ${cat.nombre}`,
      texto: `Llevas ${d.dinero(raro.ahora)}. A esta fecha sueles ir por ${d.dinero(raro.normal)}.`,
      accion: { etiqueta: 'Ver los gastos', ruta: `/movimientos?categoria=${cat.id}` },
    });
  }

  const activos = d.cobros.filter((c) => !c.parado);
  const sinProgramar = activos.filter((c) => !c.programado);
  if (sinProgramar.length > 0) {
    salida.push({
      id: 'cobros-encontrados',
      icono: 'repeat',
      tono: 'normal',
      titulo:
        activos.length === 1
          ? 'Encontramos un cobro que se repite'
          : `Encontramos ${activos.length} cobros que se repiten`,
      texto: `Suman ${d.dinero(totalAlMes(activos))} al mes.`,
      accion: { etiqueta: 'Verlos', ruta: '/cobros' },
    });
  }

  const delMes = d.costos.filter((c) => c.fecha.startsWith(mes));
  const banco = delMes.reduce((s, c) => s + aCentavos(c.base), 0n);
  if (banco > 0n) {
    salida.push({
      id: `banco-${mes}`,
      icono: 'bank',
      tono: 'normal',
      titulo: `El banco te ha cobrado ${d.dinero(deCentavos(banco))} este mes`,
      texto:
        delMes.length === 1
          ? 'Es un solo cargo. Mira cuál es.'
          : `Son ${delMes.length} cargos entre comisiones, intereses e impuestos.`,
      accion: { etiqueta: 'Ver en qué', ruta: '/costos' },
    });
  }

  // El repaso de la semana que terminó, de lunes a miércoles.
  const { anio, mes: m, dia } = fechas.partes(hoy);
  const semana = (new Date(Date.UTC(anio, m - 1, dia)).getUTCDay() + 6) % 7;
  if (semana <= 2) {
    const fin = fechas.sumarDias(hoy, -semana - 1);
    const ini = fechas.sumarDias(fin, -6);
    const una = gastadoEntre(d.historia, ini, fin);
    const otra = gastadoEntre(d.historia, fechas.sumarDias(ini, -7), fechas.sumarDias(ini, -1));
    if (una > 0n && otra > 0n) {
      const dif = una - otra;
      const casi = positivo(dif) * 100n <= otra * 3n;
      salida.push({
        id: `semana-${ini}`,
        icono: 'calendar',
        tono: 'normal',
        titulo: `La semana pasada gastaste ${d.dinero(deCentavos(una))}`,
        texto: casi
          ? 'Casi lo mismo que la semana anterior.'
          : `Son ${d.dinero(deCentavos(positivo(dif)))} ${dif > 0n ? 'más' : 'menos'} que la semana anterior.`,
        accion: { etiqueta: 'Ver el detalle', ruta: `/movimientos?desde=${ini}&hasta=${fin}` },
      });
    }
  }
  return salida;
}
