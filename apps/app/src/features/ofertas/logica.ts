// Qué ofrecer al entrar, y cuándo volver a ofrecerlo. El permiso del navegador se puede pedir muy
// pocas veces (si dicen que no, la app no lo puede repetir), así que primero pregunta Koontar, y
// eso sí se repite: cada vez más espaciado, nunca dos cosas en la misma visita.

const DIA = 86_400_000;
/** Salir menos que esto y volver es la misma visita. */
const VISITA = 30 * 60_000;
/** Días entre una vez y la siguiente, según cuántas veces dijo «Ahora no». */
const ESPERAS = { avisos: [1, 3, 7, 30], instalar: [7, 30, 90] } as const;
/** Instalar se propone a quien ya volvió: a la primera nadie sabe todavía si la quiere. */
const VISITAS_PARA_INSTALAR = 3;

export type Oferta = 'avisos' | 'instalar';
type Respuesta = { veces: number; cuando: number };
export type Memoria = {
  visitas: number;
  ultima: number;
  /** En qué visita se contestó la última hoja. */
  hoja: number;
  avisos?: Respuesta;
  instalar?: Respuesta;
};

export const NUEVA: Memoria = { visitas: 0, ultima: 0, hoja: 0 };

export const entrar = (m: Memoria, ahora: number): Memoria => ({
  ...m,
  visitas: ahora - m.ultima > VISITA ? m.visitas + 1 : m.visitas,
  ultima: ahora,
});

export const ahoraNo = (m: Memoria, cual: Oferta, ahora: number): Memoria => ({
  ...m,
  hoja: m.visitas,
  [cual]: { veces: (m[cual]?.veces ?? 0) + 1, cuando: ahora },
});

export function toca(m: Memoria, cual: Oferta, ahora: number): boolean {
  const r = m[cual];
  if (!r) return true;
  const dias = ESPERAS[cual];
  return ahora - r.cuando >= dias[Math.min(r.veces, dias.length) - 1]! * DIA;
}

/** La hoja que sale al entrar, o ninguna. */
export function queOfrecer(
  m: Memoria,
  puede: { avisos: boolean; instalar: boolean },
  ahora: number,
): Oferta | null {
  if (m.hoja === m.visitas) return null;
  if (puede.avisos && toca(m, 'avisos', ahora)) return 'avisos';
  if (puede.instalar && m.visitas >= VISITAS_PARA_INSTALAR && toca(m, 'instalar', ahora))
    return 'instalar';
  return null;
}
