/**
 * Score de salud financiera (0-100), explicado. Entradas: public.indicadores().
 *
 * Cinco dimensiones, cada una con su peso y una frase que dice qué hacer:
 *   ahorro 30 (meta: ahorrar el 20 % del ingreso), deuda 25 (cuotas ≤ 35 % del ingreso),
 *   emergencia 25 (meta: 3 meses de gasto), crédito 10 (uso de tarjetas ≤ 30 %),
 *   constancia 10 (meses con datos).
 * El score no se infla con poco historial: se acompaña de un nivel de confianza aparte.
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
  const colchon = n(i.fondo_emergencia) + n(i.liquido);
  const usado = n(i.credito_usado);
  const limite = n(i.credito_limite);

  const tasaAhorro = ingreso > 0 ? (ingreso - gasto) / ingreso : 0;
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
        : tasaAhorro >= 0.2
          ? `Ahorras el ${Math.round(tasaAhorro * 100)} % de lo que entra. Muy bien.`
          : tasaAhorro > 0
            ? `Ahorras el ${Math.round(tasaAhorro * 100)} %. La meta es el 20 %.`
            : 'Estás gastando más de lo que entra.',
  };

  const cargaDeuda = ingreso > 0 ? cuotas / ingreso : cuotas > 0 ? 1 : 0;
  const deuda: Dimension = {
    clave: 'deuda',
    nombre: 'Deudas',
    maximo: 25,
    puntos: Math.round(lim(1 - (cargaDeuda - 0.15) / 0.35, 0, 1) * 25),
    frase:
      n(i.deuda_total) <= 0
        ? 'No tienes deudas registradas.'
        : cargaDeuda <= 0.35
          ? `Tus cuotas son el ${Math.round(cargaDeuda * 100)} % de tu ingreso.`
          : `Tus cuotas se llevan el ${Math.round(cargaDeuda * 100)} % de tu ingreso. Conviene bajarlas.`,
  };

  const mesesColchon = gasto > 0 ? colchon / gasto : colchon > 0 ? 3 : 0;
  const emergencia: Dimension = {
    clave: 'emergencia',
    nombre: 'Fondo de emergencia',
    maximo: 25,
    puntos: Math.round(lim(mesesColchon / 3, 0, 1) * 25),
    frase:
      mesesColchon >= 3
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
    confianza: i.meses_con_datos >= 3 ? 'alta' : i.meses_con_datos >= 1 ? 'media' : 'baja',
    dimensiones,
    siguientePaso:
      siguientePaso && siguientePaso.puntos < siguientePaso.maximo ? siguientePaso : null,
  };
}
