/**
 * ¿Alcanza? Un plan con fecha (salir de deudas, una meta) pide un monto cada mes. Aquí se compara
 * con lo que de verdad queda libre y, si no alcanza, se dice de dónde puede salir.
 *
 * Lo que queda libre sale de los meses ya cerrados: lo que entra, menos lo que se gasta, menos lo
 * comprometido (pagos de deudas, otras metas con fecha y cuotas de SAN).
 */
import { aCentavos, deCentavos, type TextoMonto } from './monto';
import { sumarMeses, type Fecha } from './fechas';

const c = (t: TextoMonto) => Number(aCentavos(t));
const t = (n: number) => deCentavos(BigInt(Math.round(n)));

export type MesTipico = {
  /** Promedio de los meses cerrados. */
  ingreso: TextoMonto;
  gasto: TextoMonto;
  /** La parte de ese gasto que son intereses de deudas: ya va dentro de `deudas`. */
  intereses: TextoMonto;
  /** Pagos mensuales de las deudas, con el extra del plan que se sigue. */
  deudas: TextoMonto;
  /** Lo que piden al mes las metas con fecha. */
  metas: TextoMonto;
  sanes: TextoMonto;
};

/** Lo que queda libre en un mes normal. Negativo si ya no alcanza para lo comprometido. */
export function libreAlMes(m: MesTipico): TextoMonto {
  const vida = Math.max(c(m.gasto) - c(m.intereses), 0);
  return t(c(m.ingreso) - vida - c(m.deudas) - c(m.metas) - c(m.sanes));
}

/** Lo gastado en una categoría en cada mes cerrado, incluidos los meses en cero. */
export type GastoDeCategoria = { id: string; meses: readonly TextoMonto[] };

export type Recorte = {
  id: string;
  /** Lo que se gasta en un mes normal. */
  normal: TextoMonto;
  limite: TextoMonto;
  libera: TextoMonto;
};

/** Nunca se propone bajar una categoría más de esto: un recorte que no se cumple no sirve. */
const TOPE = 0.3;
/** Con un solo mes no se sabe cuál fue el más bajo. */
const TOPE_SIN_HISTORIA = 0.15;
/** Lo que libera menos de esta parte de lo que se gasta no mueve ningún plan. */
const MINIMO = 0.005;
/** Si ni con todo alcanza, tampoco se pide lo que no tapa ni esta parte de lo que falta. */
const MINIMO_DE_LA_FALTA = 0.02;
/** Un límite se escribe redondo: de 50 en 50, o más fino si la cifra es pequeña. */
const paso = (centavos: number) => (centavos >= 100000 ? 5000 : centavos >= 10000 ? 500 : 100);

/**
 * De dónde puede salir lo que falta. El límite de cada categoría es el de su mes más bajo (ya se
 * logró una vez), sin bajar más de un 30 %. Se empieza por donde más se puede soltar y se para en
 * cuanto alcanza. `maximo` es lo que se libera con todas.
 */
export function proponerRecortes(
  gastos: readonly GastoDeCategoria[],
  falta: TextoMonto,
): { recortes: Recorte[]; libera: TextoMonto; maximo: TextoMonto } {
  const total = gastos.reduce(
    (a, g) => a + g.meses.reduce((b, m) => b + c(m), 0) / Math.max(g.meses.length, 1),
    0,
  );
  const posibles = gastos
    .map((g) => {
      const meses = g.meses.map(c);
      const conGasto = meses.filter((x) => x > 0).length;
      if (meses.length === 0 || conGasto < Math.min(meses.length, 2)) return null;
      const normal = meses.reduce((a, x) => a + x, 0) / meses.length;
      const piso =
        meses.length === 1
          ? normal * (1 - TOPE_SIN_HISTORIA)
          : Math.max(Math.min(...meses), normal * (1 - TOPE));
      const limite = Math.ceil(piso / paso(normal)) * paso(normal);
      return { id: g.id, normal, limite, libera: normal - limite };
    })
    .filter(
      (x): x is NonNullable<typeof x> => x !== null && x.libera > 0 && x.libera >= total * MINIMO,
    )
    .sort((a, b) => b.libera - a.libera);
  const maximo = posibles.reduce((a, x) => a + x.libera, 0);
  let resta = c(falta);
  const minimo = maximo < resta ? resta * MINIMO_DE_LA_FALTA : 0;
  const recortes: Recorte[] = [];
  for (const x of posibles) {
    if (resta <= 0 || x.libera < minimo) break;
    // La última solo baja lo que haga falta.
    const limite =
      x.libera > resta
        ? Math.max(Math.floor((x.normal - resta) / paso(x.normal)) * paso(x.normal), x.limite)
        : x.limite;
    recortes.push({
      id: x.id,
      normal: t(x.normal),
      limite: t(limite),
      libera: t(x.normal - limite),
    });
    resta -= x.normal - limite;
  }
  return {
    recortes,
    libera: t(recortes.reduce((a, x) => a + c(x.libera), 0)),
    maximo: t(maximo),
  };
}

export type Pausa = { id: string; libera: TextoMonto };

export type Alcance = {
  /** `sobra`: alcanza. `ajustando`: alcanza con los recortes. `no`: ni así. */
  estado: 'sobra' | 'ajustando' | 'no';
  libre: TextoMonto;
  pide: TextoMonto;
  /** Lo que queda después del plan, si alcanza sin tocar nada. */
  queda: TextoMonto;
  falta: TextoMonto;
  /** Metas que pueden esperar mientras tanto, y lo que cada una deja libre al mes. */
  pausas: Pausa[];
  recortes: Recorte[];
  libera: TextoMonto;
  /** Lo más que se puede poner al mes con todos los recortes. */
  maximo: TextoMonto;
};

/**
 * Compara lo que pide un plan cada mes con lo que queda libre. `pausables` son las metas que pueden
 * esperar, en orden: mientras una deuda cobra intereses, ahorrar para otra cosa cuesta dinero, así
 * que van antes que bajar los gastos. Lo apartado no se toca.
 */
export function alcance(
  libre: TextoMonto,
  pide: TextoMonto,
  gastos: readonly GastoDeCategoria[],
  pausables: readonly Pausa[] = [],
): Alcance {
  const falta = Math.max(c(pide) - c(libre), 0);
  const pausas: Pausa[] = [];
  let resta = falta;
  for (const p of pausables) {
    if (resta <= 0) break;
    pausas.push(p);
    resta -= c(p.libera);
  }
  const enMetas = pausables.reduce((a, p) => a + c(p.libera), 0);
  const r = proponerRecortes(gastos, t(Math.max(resta, 0)));
  const maximo = t(Math.max(c(libre) + enMetas + c(r.maximo), 0));
  return {
    estado: falta === 0 ? 'sobra' : c(r.libera) >= resta ? 'ajustando' : 'no',
    libre,
    pide,
    queda: t(Math.max(c(libre) - c(pide), 0)),
    falta: t(falta),
    pausas,
    recortes: r.recortes,
    libera: r.libera,
    maximo,
  };
}

/** Cuándo se junta lo que falta poniendo `alMes`. Null si no se puede poner nada. */
export function fechaConAporte(falta: TextoMonto, alMes: TextoMonto, hoy: Fecha): Fecha | null {
  if (c(alMes) <= 0) return null;
  const meses = Math.ceil(c(falta) / c(alMes));
  return meses > 600 ? null : sumarMeses(hoy, Math.max(meses, 1));
}
