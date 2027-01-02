/**
 * Score de salud financiera (0-100), explicado. Entradas: public.indicadores().
 *
 * Cinco dimensiones, cada una con su peso y una frase que dice qué hacer:
 *   ahorro 30 (meta: ahorrar el 20 % del ingreso), deuda 25 (cuotas y pagos mínimos ≤ 35 % del
 *   ingreso), emergencia 25 (meta: 3 meses de gasto), crédito 10 (uso de tarjetas ≤ 30 %),
 *   constancia 10 (meses con datos).
 * Sin un mes cerrado con ingresos y gastos no hay score: `falta` dice qué anotar. Lo que no se
 * puede medir vale cero y lo dice; nunca se da por bueno.
 */
import { aCentavos, type TextoMonto } from './monto';

export type Indicadores = {
  meses_con_datos: number;
  ingreso_promedio: TextoMonto;
  gasto_promedio: TextoMonto;
  liquido: TextoMonto;
  deuda_total: TextoMonto;
  cuotas_mensuales: TextoMonto;
  credito_usado: TextoMonto;
  credito_limite: TextoMonto;
  fondo_emergencia: TextoMonto;
  /** Meses ya terminados con movimientos (hasta tres): de ahí salen los promedios. */
  meses_cerrados?: number;
  /** Del fondo, solo lo que no está en efectivo, banco o ahorro: lo demás ya va en `liquido`. */
  emergencia_fuera?: TextoMonto;
  /** Deudas de las que no se sabe cuánto hay que pagar al mes. */
  deudas_sin_cuota?: number;
};

export type Dimension = {
  clave: 'ahorro' | 'deuda' | 'emergencia' | 'credito' | 'constancia';
  nombre: string;
  puntos: number;
  maximo: number;
  frase: string;
};

export type Salud = {
  score: number;
  nivel: 'débil' | 'en camino' | 'sana' | 'fuerte';
  confianza: 'baja' | 'media' | 'alta';
  /** Qué falta para poder dar un score: que cierre un mes, o anotar una de las dos partes. */
  falta: 'mes' | 'ingresos' | 'gastos' | null;
  dimensiones: Dimension[];
  /** La dimensión con más puntos por ganar: lo primero que conviene mejorar. */
  siguientePaso: Dimension | null;
};

const n = (t: TextoMonto) => Number(aCentavos(t)) / 100;
const lim = (x: number, a: number, b: number) => Math.min(Math.max(x, a), b);

export function calcularSalud(i: Indicadores): Salud {
  const ingreso = n(i.ingreso_promedio);
  const gasto = n(i.gasto_promedio);
  const cuotas = n(i.cuotas_mensuales);
  const colchon = Math.max(n(i.liquido) + n(i.emergencia_fuera ?? '0'), 0);
  const usado = n(i.credito_usado);
  const limite = n(i.credito_limite);

  const falta: Salud['falta'] =
    ingreso > 0 && gasto > 0
      ? null
      : ingreso <= 0 && gasto <= 0
        ? 'mes'
        : ingreso <= 0
          ? 'ingresos'
          : 'gastos';

  const tasaAhorro = ingreso > 0 && gasto > 0 ? (ingreso - gasto) / ingreso : 0;
  const ahorro: Dimension = {
    clave: 'ahorro',
    nombre: 'Ahorro',
    maximo: 30,
    puntos: Math.round(lim(tasaAhorro / 0.2, 0, 1) * 30),
    frase:
      ingreso <= 0
        ? i.meses_con_datos <= 1
          ? 'Cuando termine tu primer mes con ingresos anotados, medimos cuánto ahorras.'
          : 'Anota tus ingresos para medir cuánto ahorras.'
        : gasto <= 0
          ? 'Anota tus gastos para medir cuánto ahorras.'
          : tasaAhorro >= 0.2
            ? `Ahorras el ${Math.round(tasaAhorro * 100)} % de lo que entra. Muy bien.`
            : tasaAhorro > 0
              ? `Ahorras el ${Math.round(tasaAhorro * 100)} %. La meta es el 20 %.`
              : 'Estás gastando más de lo que entra.',
  };

  const cargaDeuda = ingreso > 0 ? cuotas / ingreso : cuotas > 0 ? 1 : 0;
  const debe = n(i.deuda_total) > 0;
  const sinCuota = debe && (cuotas <= 0 || (i.deudas_sin_cuota ?? 0) > 0);
  const deuda: Dimension = {
    clave: 'deuda',
    nombre: 'Deudas',
    maximo: 25,
    puntos:
      debe && (cuotas <= 0 || ingreso <= 0)
        ? 0
        : Math.round(lim(1 - (cargaDeuda - 0.15) / 0.35, 0, 1) * 25),
    frase: !debe
      ? 'No tienes deudas registradas.'
      : cuotas <= 0
        ? 'Pon la cuota de tus deudas para saber cuánto pesan.'
        : ingreso <= 0
          ? 'Anota tus ingresos para saber cuánto pesan tus cuotas.'
          : `Tus cuotas y pagos mínimos ${cargaDeuda <= 0.35 ? 'son' : 'se llevan'} el ${Math.round(cargaDeuda * 100)} % de tu ingreso.${
              sinCuota
                ? ' A una deuda le falta la cuota.'
                : cargaDeuda > 0.35
                  ? ' Conviene bajarlos.'
                  : ''
            }`,
  };

  const mesesColchon = gasto > 0 ? colchon / gasto : 0;
  const emergencia: Dimension = {
    clave: 'emergencia',
    nombre: 'Fondo de emergencia',
    maximo: 25,
    puntos: Math.round(lim(mesesColchon / 3, 0, 1) * 25),
    frase:
      gasto <= 0
        ? 'Anota tus gastos para saber cuántos meses cubres.'
        : mesesColchon >= 3
          ? `Tienes ${mesesColchon.toFixed(1)} meses de gastos cubiertos.`
          : `Cubres ${mesesColchon.toFixed(1)} meses de gastos. La meta son 3.`,
  };

  const uso = limite > 0 ? usado / limite : 0;
  const credito: Dimension = {
    clave: 'credito',
    nombre: 'Uso de tarjetas',
    maximo: 10,
    puntos: limite <= 0 ? 10 : Math.round(lim(1 - (uso - 0.3) / 0.5, 0, 1) * 10),
    frase:
      limite <= 0
        ? 'Sin tarjetas de crédito registradas.'
        : `Usas el ${Math.round(uso * 100)} % de tu crédito. Lo sano es no pasar del 30 %.`,
  };

  const constancia: Dimension = {
    clave: 'constancia',
    nombre: 'Constancia',
    maximo: 10,
    puntos: Math.round(lim(i.meses_con_datos / 3, 0, 1) * 10),
    frase:
      i.meses_con_datos >= 3
        ? 'Llevas tus cuentas de forma constante.'
        : 'Con tres meses de datos, este número será más preciso.',
  };

  const dimensiones = [ahorro, deuda, emergencia, credito, constancia];
  const score = dimensiones.reduce((a, d) => a + d.puntos, 0);
  const siguientePaso =
    [...dimensiones]
      .filter((d) => d.clave !== 'constancia')
      .sort((a, b) => b.maximo - b.puntos - (a.maximo - a.puntos))[0] ?? null;
  return {
    score,
    nivel: score >= 80 ? 'fuerte' : score >= 60 ? 'sana' : score >= 40 ? 'en camino' : 'débil',
    confianza: falta
      ? 'baja'
      : (i.meses_cerrados ?? i.meses_con_datos) >= 3
        ? 'alta'
        : i.meses_con_datos >= 1
          ? 'media'
          : 'baja',
    falta: falta ?? (i.meses_con_datos >= 1 ? null : 'mes'),
    dimensiones,
    siguientePaso:
      siguientePaso && siguientePaso.puntos < siguientePaso.maximo ? siguientePaso : null,
  };
}
