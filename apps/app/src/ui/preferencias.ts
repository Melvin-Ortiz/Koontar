// Preferencias del dispositivo: tema, letra de lectura fácil, montos ocultos y hápticos.
// Este es el único sitio donde se cambian: quien las muestre o las cambie, en cualquier pantalla,
// lee y escribe aquí. Las que son de la persona (DE_LA_CUENTA) van también a su perfil.
import { useSyncExternalStore } from 'react';

import { almacen } from '@/lib/almacen';

export type PreferenciaTema = 'sistema' | 'claro' | 'oscuro';
export type TamanoLetra = 'normal' | 'grande' | 'muy_grande';

/** Cuánto se agranda toda la escala de texto con cada tamaño. */
export const ESCALA_LETRA: Record<TamanoLetra, number> = {
  normal: 1,
  grande: 1.15,
  muy_grande: 1.3,
};
export type Preferencias = {
  tema: PreferenciaTema;
  letraFacil: boolean;
  tamanoLetra: TamanoLetra;
  ocultarMontos: boolean;
  hapticos: boolean;
};

const CLAVE = 'koontar.preferencias.v1';
const INICIAL: Preferencias = {
  tema: 'sistema',
  letraFacil: false,
  tamanoLetra: 'normal',
  ocultarMontos: false,
  hapticos: true,
};

function leer(): Preferencias {
  try {
    const raw = almacen.getItem(CLAVE);
    return raw ? { ...INICIAL, ...(JSON.parse(raw) as Partial<Preferencias>) } : INICIAL;
  } catch {
    return INICIAL;
  }
}

let actual = leer();
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((o) => o());

// Otra pestaña cambió algo: esta lo sabe al momento.
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function')
  window.addEventListener('storage', (e) => {
    if (e.key !== CLAVE && e.key !== null) return;
    actual = leer();
    avisar();
  });

/** Las que siguen a la persona a sus otros equipos, y su columna en `perfiles`. */
const DE_LA_CUENTA = {
  tema: 'tema',
  letraFacil: 'letra_facil',
  ocultarMontos: 'ocultar_montos',
} as const satisfies Partial<Record<keyof Preferencias, string>>;
type DeLaCuenta = keyof typeof DE_LA_CUENTA;
const NOMBRES = Object.keys(DE_LA_CUENTA) as DeLaCuenta[];
export type EnPerfil = { tema: PreferenciaTema; letra_facil: boolean; ocultar_montos: boolean };

/** Lo que cambió aquí y todavía no llegó a la cuenta: sin internet, espera. */
const POR_GUARDAR = 'koontar.preferencias.por-guardar.v1';
type Pendiente = { usuario: string; cambio: Partial<EnPerfil> };
let cuenta: { usuario: string; guardar: (c: Partial<EnPerfil>) => Promise<void> } | null = null;
let guardando = false;

function pendiente(): Partial<EnPerfil> {
  try {
    const p = JSON.parse(almacen.getItem(POR_GUARDAR) ?? 'null') as Pendiente | null;
    return p && p.usuario === cuenta?.usuario ? p.cambio : {};
  } catch {
    return {};
  }
}
function anotarPendiente(cambio: Partial<EnPerfil>) {
  if (!cuenta) return;
  try {
    if (Object.keys(cambio).length === 0) almacen.removeItem(POR_GUARDAR);
    else almacen.setItem(POR_GUARDAR, JSON.stringify({ usuario: cuenta.usuario, cambio }));
  } catch {
    // Sin almacenamiento solo se intenta ahora.
  }
}

/** Manda lo pendiente, de una en una: dos toques seguidos no llegan al revés. */
async function llevarALaCuenta() {
  if (guardando) return;
  guardando = true;
  try {
    for (let c = pendiente(); cuenta && Object.keys(c).length > 0; c = pendiente()) {
      await cuenta.guardar(c);
      const queda = Object.entries(pendiente()).filter(([k, v]) => c[k as keyof EnPerfil] !== v);
      anotarPendiente(Object.fromEntries(queda) as Partial<EnPerfil>);
    }
  } catch {
    // Sin internet: se vuelve a intentar al leer el perfil.
  } finally {
    guardando = false;
  }
}

/** Con el perfil recién leído: manda lo de la cuenta, salvo lo que aquí cambió después. */
export function conectarCuenta(
  usuario: string,
  perfil: EnPerfil,
  guardar: (c: Partial<EnPerfil>) => Promise<void>,
) {
  cuenta = { usuario, guardar };
  const espera = pendiente();
  const cambio: Partial<Preferencias> = {};
  for (const n of NOMBRES) {
    const columna = DE_LA_CUENTA[n];
    if (!(columna in espera) && actual[n] !== perfil[columna])
      Object.assign(cambio, { [n]: perfil[columna] });
  }
  if (Object.keys(cambio).length > 0) poner(cambio);
  if (Object.keys(espera).length > 0) void llevarALaCuenta();
}
export function soltarCuenta() {
  cuenta = null;
}

export function preferencias(): Preferencias {
  return actual;
}

function poner(cambio: Partial<Preferencias>) {
  actual = { ...actual, ...cambio };
  try {
    almacen.setItem(CLAVE, JSON.stringify(actual));
  } catch {
    // Sin almacenamiento (modo privado): la preferencia dura la sesión.
  }
  avisar();
}

export function cambiarPreferencias(cambio: Partial<Preferencias>) {
  poner(cambio);
  const suyo = Object.fromEntries(
    NOMBRES.filter((n) => n in cambio).map((n) => [DE_LA_CUENTA[n], cambio[n]]),
  ) as Partial<EnPerfil>;
  if (!cuenta || Object.keys(suyo).length === 0) return;
  anotarPendiente({ ...pendiente(), ...suyo });
  void llevarALaCuenta();
}

export function usePreferencias(): Preferencias {
  return useSyncExternalStore(
    (o) => {
      oyentes.add(o);
      return () => oyentes.delete(o);
    },
    () => actual,
    () => actual,
  );
}

export function resolverEsquema(
  p: PreferenciaTema,
  sistema: string | null | undefined,
): 'claro' | 'oscuro' {
  if (p === 'claro' || p === 'oscuro') return p;
  return sistema === 'dark' ? 'oscuro' : 'claro';
}
