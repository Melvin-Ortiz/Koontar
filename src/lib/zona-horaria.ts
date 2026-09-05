/**
 * Los límites UTC de un día local.
 *
 * ── El fallo que esto existe para no repetir ─────────────────────────────
 *
 * `movimientos.fecha` es `timestamptz`: un instante. Un rango de reporte es un
 * par de FECHAS de calendario, que solo significan algo dentro de una zona
 * horaria. Traducir lo segundo a lo primero pidiendo `fecha <= '2026-03-31'` es
 * pedir "hasta la medianoche UTC", y en República Dominicana (UTC−4) eso son
 * las 20:00 del día 30.
 *
 * El proyecto ya se comió esta lección una vez: `fn_evaluar_alertas` comparaba
 * contra `current_date` y una cuota que vencía HOY no generaba su aviso si el
 * usuario abría la app por la noche. La migración `20260824000000` lo corrigió
 * uniendo con `espacios.timezone` y dejó escrito por qué. Este módulo es la
 * misma corrección para la capa de lectura, y vive aparte para que la próxima
 * consulta con rango de fechas la use en vez de volver a inventarla.
 *
 * ── Por qué con `Intl` y no restando cuatro horas ────────────────────────
 *
 * RD no tiene horario de verano, así que el desfase es −4 siempre y la
 * tentación es restar cuatro horas y acabar. No se hace porque el espacio
 * guarda su `timezone` desde el onboarding y puede ser cualquiera: un usuario
 * en Santiago de Chile o en Madrid tiene DST, y una constante daría una hora de
 * error medio año. `Intl` conoce la base de datos de zonas horarias del
 * sistema; nosotros no.
 */

/**
 * Cuántos minutos va la zona por delante de UTC en ese instante concreto.
 *
 * Se calcula formateando el instante EN la zona y volviendo a interpretar esas
 * cifras como si fueran UTC: la diferencia es el desfase. Es el truco estándar
 * y funciona con cualquier zona sin tabla propia.
 */
function desfaseMinutos(instante: Date, zona: string): number {
  const formato = new Intl.DateTimeFormat("en-US", {
    timeZone: zona,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  const partes = Object.fromEntries(
    formato.formatToParts(instante).map((p) => [p.type, p.value]),
  ) as Record<string, string>;

  // `hour` puede venir como "24" a medianoche con hour12:false en algunos ICU.
  const hora = Number(partes.hour) % 24;

  const comoSiFueraUtc = Date.UTC(
    Number(partes.year),
    Number(partes.month) - 1,
    Number(partes.day),
    hora,
    Number(partes.minute),
    Number(partes.second),
  );

  // Se descuentan los milisegundos del instante antes de restar: la zona
  // horaria nunca depende de ellos, pero `formatToParts` no los devuelve, así
  // que `comoSiFueraUtc` viene truncado al segundo. Sin esto, medir el desfase
  // de un instante acabado en .999 daba 999 ms de error y el límite superior de
  // un rango se solapaba con el inferior del siguiente.
  const instanteSinMs = instante.getTime() - instante.getUTCMilliseconds();
  return (comoSiFueraUtc - instanteSinMs) / 60000;
}

/**
 * El instante UTC de una hora de pared en una zona.
 *
 * Itera una vez porque el desfase depende del instante que estamos buscando:
 * se estima con el desfase de la fecha en UTC, se corrige, y se vuelve a medir.
 * En un cambio de horario de verano la primera estimación puede caer del lado
 * equivocado; la segunda pasada lo arregla.
 */
function instanteDe(fecha: string, horaDelDia: string, zona: string): Date {
  const ingenuo = Date.parse(`${fecha}T${horaDelDia}Z`);
  if (Number.isNaN(ingenuo)) {
    throw new Error(`Fecha inválida para la zona ${zona}: ${fecha}T${horaDelDia}`);
  }

  let candidato = new Date(ingenuo - desfaseMinutos(new Date(ingenuo), zona) * 60000);
  candidato = new Date(ingenuo - desfaseMinutos(candidato, zona) * 60000);
  return candidato;
}

export interface LimitesUtc {
  /** Instante ISO del comienzo del primer día, inclusive. */
  desde: string;
  /** Instante ISO del final del último día, inclusive. */
  hasta: string;
}

/**
 * Convierte un rango de fechas de calendario en los dos instantes UTC que hay
 * que pedirle a Postgres.
 *
 * `hasta` se cierra a las 23:59:59.999 locales y no al comienzo del día
 * siguiente para que la consulta pueda seguir usando `<=`, que es lo que
 * PostgREST expone. La diferencia es un milisegundo y ninguna transacción se
 * registra con esa precisión.
 */
export function limitesUtcDelRango(
  desde: string,
  hasta: string,
  zona: string,
): LimitesUtc {
  return {
    desde: instanteDe(desde, "00:00:00.000", zona).toISOString(),
    hasta: instanteDe(hasta, "23:59:59.999", zona).toISOString(),
  };
}

/**
 * La fecha de calendario que es HOY en esa zona, en formato `YYYY-MM-DD`.
 *
 * Es lo que hay que usar en vez de `new Date().getUTCFullYear()` para decidir
 * qué mes es "este mes": el día 31 a las 20:00 en RD, UTC ya cree que es el
 * día 1 del mes siguiente y el selector elegiría el rango equivocado.
 */
export function hoyEnZona(zona: string, ahora: Date = new Date()): string {
  const formato = new Intl.DateTimeFormat("en-CA", {
    timeZone: zona,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  // `en-CA` formatea como YYYY-MM-DD, que es justo lo que se necesita.
  return formato.format(ahora);
}

/** Zona por defecto cuando un espacio es anterior al campo `timezone`. */
export const ZONA_POR_DEFECTO = "America/Santo_Domingo";
