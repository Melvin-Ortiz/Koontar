// Entidades dominicanas que Koontar reconoce en un estado de cuenta, y qué tan comprobada
// está la lectura de cada una. La lista de entidades sale del registro de la
// Superintendencia de Bancos (sb.gob.do, dic 2026); el `id` es el de la tabla instituciones.
//
// Niveles, sin adornos:
// - comprobado: se leyó un estado real de ese banco y cuadró con sus saldos.
// - oficial: la forma sale de la guía que publica el propio banco; aquí se prueba con copias
//   inventadas de esa forma. Falta un estado real para llamarlo comprobado.
// - conocido: se conoce la forma del archivo y se prueba con copias inventadas de esa forma,
//   pero nadie ha comprobado aquí un estado real.
// - general: se lee por las columnas (fecha, descripción, débito, crédito, balance), sin
//   conocer el archivo de ese banco.
// Al comprobar un banco con un estado real, se sube el nivel aquí y en docs/importar-estados.md.

export type NivelLectura = 'comprobado' | 'oficial' | 'conocido' | 'general';

export type Banco = {
  id: string;
  nombre: string;
  nivel: NivelLectura;
  /** Señales de que el documento es de este banco: dominio, razón social, código de cuenta. */
  fuerte: RegExp;
  /** El nombre suelto. Solo cuenta fuera de los movimientos (una transferencia nombra a otros). */
  debil?: RegExp;
};

const b = (
  id: string,
  nombre: string,
  nivel: NivelLectura,
  fuerte: RegExp,
  debil?: RegExp,
): Banco => ({ id, nombre, nivel, fuerte, debil });

export const BANCOS = [
  b(
    'do-bhd',
    'Banco BHD',
    'comprobado',
    /bhd\.com\.do|banco multiple bhd|bhd leon|\bdo[\do]{2}bcbh/,
    /\bbhd\b/,
  ),
  b(
    'do-popular',
    'Banco Popular',
    'conocido',
    /popularenlinea|banco popular dominicano|telebanco popular|\bdo[\do]{2}bpdo|\bbpd\.com\.do/,
    /\bbanco popular\b/,
  ),
  b(
    'do-banreservas',
    'Banreservas',
    'conocido',
    /banreservas\.com|banco de reservas de la republica/,
    /\bbanreservas\b|banco de reservas/,
  ),
  b(
    'do-scotiabank',
    'Scotiabank',
    'oficial',
    /scotiabank\.com|bank of nova scotia|telescotia/,
    /\bscotiabank\b/,
  ),
  b(
    'do-santacruz',
    'Banco Santa Cruz',
    'conocido',
    /bsc\.com\.do|santacruz\.com\.do|banco multiple santa cruz/,
    /\bbanco santa cruz\b/,
  ),
  b('do-qik', 'Qik', 'conocido', /qik\.com\.do|qik banco digital/, /\bqik\b/),
  b(
    'do-apap',
    'Asociación Popular (APAP)',
    'oficial',
    /apap\.com\.do|asociacion popular de ahorros/,
    /\bapap\b/,
  ),
  b('do-lafise', 'Banco Lafise', 'conocido', /lafise\.com|banco multiple lafise/, /\blafise\b/),
  b(
    'do-promerica',
    'Banco Promerica',
    'general',
    /promerica\.com\.do|banco multiple promerica/,
    /\bpromerica\b/,
  ),
  b(
    'do-caribe',
    'Banco Caribe',
    'general',
    /bancocaribe\.com\.do|banco multiple caribe/,
    /\bbanco caribe\b/,
  ),
  b('do-bdi', 'Banco BDI', 'general', /bdi\.com\.do|banco multiple bdi/, /\bbanco bdi\b/),
  b(
    'do-lopezdeharo',
    'Banco López de Haro',
    'general',
    /blh\.com\.do|banco multiple lopez de haro/,
    /\blopez de haro\b/,
  ),
  b(
    'do-vimenca',
    'Banco Vimenca',
    'general',
    /bancovimenca\.com|banco multiple vimenca/,
    /\bbanco vimenca\b/,
  ),
  b(
    'do-ademi',
    'Banco Ademi',
    'general',
    /bancoademi\.com\.do|banco multiple ademi/,
    /\bbanco ademi\b/,
  ),
  b('do-banesco', 'Banesco', 'general', /banesco\.com\.do|banesco banco multiple/, /\bbanesco\b/),
  b('do-citi', 'Citi', 'general', /citibank,? ?n\.? ?a|citi\.com/, /\bcitibank\b/),
  b(
    'do-cibao',
    'Asociación Cibao',
    'general',
    /acap\.com\.do|asociacion cibao de ahorros/,
    /\basociacion cibao\b/,
  ),
  b(
    'do-lanacional',
    'Asociación La Nacional',
    'general',
    /asociacionlanacional|alnap\.com\.do|asociacion la nacional de ahorros/,
    /\basociacion la nacional\b/,
  ),
  b('do-alaver', 'Alaver', 'general', /alaver\.com\.do|asociacion la vega real/, /\balaver\b/),
  b('do-duarte', 'Asociación Duarte', 'general', /asociacion duarte de ahorros/),
  b('do-mocana', 'Asociación Mocana', 'general', /asociacion mocana de ahorros/),
  b('do-bonao', 'Asociación Bonao', 'general', /asociacion bonao de ahorros/),
  b('do-romana', 'Asociación Romana', 'general', /asociacion romana de ahorros/),
  b('do-peravia', 'Asociación Peravia', 'general', /asociacion peravia de ahorros/),
  b('do-maguana', 'Asociación Maguana', 'general', /asociacion maguana de ahorros/),
  b(
    'do-motorcredito',
    'Motor Crédito',
    'general',
    /motorcredito\.com|motor credito,? banco de ahorro/,
  ),
  b('do-adopem', 'Banco Adopem', 'general', /bancoadopem|banco de ahorro y credito adopem/),
  b('do-banfondesa', 'Banfondesa', 'general', /banfondesa\.com|banfondesa/),
  b('do-jmmb', 'JMMB Bank', 'general', /jmmb\.com|jmmb bank/),
  b('do-union', 'Banco Unión', 'general', /banco de ahorro y credito union|bancounion\.com\.do/),
  b('do-confisa', 'Banco Confisa', 'general', /confisa/),
  b('do-fihogar', 'Banco Fihogar', 'general', /fihogar/),
  b('do-coopnama', 'Coopnama', 'general', /coopnama/),
] as const satisfies readonly Banco[];

export type IdBanco = (typeof BANCOS)[number]['id'];

export function bancoPorId(id: string | null | undefined): Banco | null {
  return (BANCOS as readonly Banco[]).find((x) => x.id === id) ?? null;
}

/**
 * El banco de un documento. Primero las señales fuertes en todo el texto (gana la que más se
 * repite); si no hay, el nombre suelto fuera de los movimientos. `texto` va normalizado
 * (minúsculas, sin acentos).
 */
export function reconocerBanco(encabezado: string, movimientos = ''): IdBanco | null {
  const cuenta = (t: string, re: RegExp) => (t.match(new RegExp(re.source, 'g')) ?? []).length;
  const mejor = (peso: (x: Banco) => number): IdBanco | null => {
    let id: IdBanco | null = null;
    let puntos = 0;
    for (const x of BANCOS) {
      const p = peso(x);
      if (p > puntos) {
        puntos = p;
        id = x.id;
      }
    }
    return id;
  };
  return (
    mejor((x) => cuenta(encabezado, x.fuerte)) ??
    mejor((x) => (x.debil ? cuenta(encabezado, x.debil) : 0)) ??
    mejor((x) => cuenta(movimientos, x.fuerte))
  );
}
