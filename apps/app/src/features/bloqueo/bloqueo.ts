// El bloqueo de la app: PIN, huella, intentos y cuándo se cierra sola.
import { ErrorParaPersona } from '@koontar/core';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';

import { almacen } from '@/lib/almacen';
import { cerrarAqui } from '@/lib/sesion';
import { usuarioActual } from '@/lib/usuario';

import { caja, revolver, salNueva } from './caja';
import { activarHuella, pedirHuella } from './huella';
import { esperaTras, falloDePin, INTENTOS_MAXIMOS, MINUTOS_QUIETA, tocaBloquear } from './logica';

type Guardado = {
  usuario: string;
  sal: string;
  hash: string;
  largo: number;
  minutos: number;
  /** Con qué pedir la huella, o null si no la quiere. */
  huella: string | null;
  fallos: number;
  /** Hasta cuándo no se puede volver a probar. */
  hasta: number;
};

const CLAVE = 'koontar.bloqueo.v1';
const CLAVE_VISTO = 'koontar.bloqueo.visto';

function leer(): Guardado | null {
  try {
    const g = JSON.parse(caja.leer(CLAVE) ?? 'null') as Guardado | null;
    return g && g.usuario === usuarioActual() ? g : null;
  } catch {
    return null;
  }
}

export type EstadoBloqueo = {
  puesto: boolean;
  bloqueada: boolean;
  /** En el teléfono, mientras no está al frente, tapa las cifras en la lista de apps. */
  tapada: boolean;
  minutos: number;
  huella: boolean;
  largo: number;
  fallos: number;
  hasta: number;
};
const SIN_BLOQUEO: EstadoBloqueo = {
  puesto: false,
  bloqueada: false,
  tapada: false,
  minutos: 1,
  huella: false,
  largo: 6,
  fallos: 0,
  hasta: 0,
};

let estado = SIN_BLOQUEO;
let de: string | null = null;
const oyentes = new Set<() => void>();

const visto = () => {
  const x = Number(almacen.getItem(CLAVE_VISTO));
  return Number.isFinite(x) && x > 0 ? x : null;
};
const marcarVisto = () => {
  try {
    almacen.setItem(CLAVE_VISTO, String(Date.now()));
  } catch {
    // Sin poder guardar, la próxima vez pide el PIN: es el lado seguro.
  }
};

function publicar(cambio: Partial<EstadoBloqueo>) {
  const g = leer();
  estado = {
    puesto: !!g,
    bloqueada: false,
    tapada: false,
    minutos: g?.minutos ?? 1,
    huella: !!g?.huella,
    largo: g?.largo ?? 6,
    fallos: g?.fallos ?? 0,
    hasta: g?.hasta ?? 0,
    ...cambio,
  };
  if (!estado.puesto) estado = { ...estado, bloqueada: false, tapada: false };
  oyentes.forEach((o) => o());
}

/** El estado del bloqueo de quien está dentro. La primera vez decide si abre bloqueada. */
function actual(): EstadoBloqueo {
  const usuario = usuarioActual();
  if (usuario !== de) {
    de = usuario;
    const g = leer();
    estado = g
      ? {
          puesto: true,
          bloqueada: tocaBloquear(visto(), Date.now(), g.minutos),
          tapada: false,
          minutos: g.minutos,
          huella: !!g.huella,
          largo: g.largo,
          fallos: g.fallos,
          hasta: g.hasta,
        }
      : SIN_BLOQUEO;
  }
  return estado;
}

export const estaBloqueada = () => actual().bloqueada;

export function useBloqueo(): EstadoBloqueo {
  return useSyncExternalStore(
    (o) => {
      oyentes.add(o);
      return () => oyentes.delete(o);
    },
    actual,
    actual,
  );
}

const guardar = (g: Guardado) => caja.poner(CLAVE, JSON.stringify(g));

/** Pone el PIN, o lo cambia si ya había uno (la huella y el tiempo se conservan). */
export async function ponerPin(pin: string): Promise<void> {
  const usuario = usuarioActual();
  const mal = falloDePin(pin);
  if (!usuario || mal) throw new ErrorParaPersona(mal ?? 'Entra otra vez.');
  const antes = leer();
  const sal = await salNueva();
  guardar({
    usuario,
    sal,
    hash: await revolver(pin, sal),
    largo: pin.length,
    minutos: antes?.minutos ?? 1,
    huella: antes?.huella ?? null,
    fallos: 0,
    hasta: 0,
  });
  marcarVisto();
  publicar({});
}

export type Resultado = 'bien' | 'mal' | 'espera' | 'fuera';

/** Comprueba el PIN y cuenta los fallos, también si se cierra y se abre la app para saltárselos. */
export async function probarPin(pin: string): Promise<Resultado> {
  const g = leer();
  if (!g) return 'bien';
  if (Date.now() < g.hasta) return 'espera';
  // Se cuenta antes de comprobar: cerrar la app a mitad no regala un intento.
  const fallos = g.fallos + 1;
  const espera = esperaTras(fallos) * 1000;
  guardar({ ...g, fallos, hasta: espera ? Date.now() + espera : 0 });
  if ((await revolver(pin, g.sal)) === g.hash) {
    guardar({ ...g, fallos: 0, hasta: 0 });
    publicar({ bloqueada: estado.bloqueada });
    return 'bien';
  }
  if (fallos >= INTENTOS_MAXIMOS) {
    await olvidar();
    return 'fuera';
  }
  publicar({ bloqueada: estado.bloqueada });
  return 'mal';
}

export function abrir() {
  marcarVisto();
  publicar({ bloqueada: false });
}

export async function abrirConHuella(): Promise<boolean> {
  const g = leer();
  if (!g?.huella || !(await pedirHuella(g.huella))) return false;
  guardar({ ...g, fallos: 0, hasta: 0 });
  abrir();
  return true;
}

export async function cambiarHuella(quiere: boolean): Promise<boolean> {
  const huella = quiere ? await activarHuella() : null;
  const g = leer();
  if (!g || (quiere && !huella)) return false;
  guardar({ ...g, huella });
  publicar({});
  return true;
}

export function cambiarMinutos(minutos: number) {
  const g = leer();
  if (!g) return;
  guardar({ ...g, minutos });
  publicar({});
}

export function quitarBloqueo() {
  caja.quitar(CLAVE);
  almacen.removeItem(CLAVE_VISTO);
  de = null;
  publicar({});
}

/** Olvidó el PIN o falló demasiado: se sale de la cuenta en este equipo y se entra de nuevo. */
export async function olvidar() {
  await cerrarAqui();
  quitarBloqueo();
}

/** Vigila cuándo toca bloquear: al volver después de un rato o si la app se queda sola. */
export function useVigilarBloqueo(puesto: boolean) {
  useEffect(() => {
    if (!puesto) return;
    const bloquear = () => {
      if (!estado.bloqueada) publicar({ bloqueada: true });
    };
    if (Platform.OS !== 'web') {
      const app = AppState.addEventListener('change', (e) => {
        if (e === 'active') {
          if (!estado.bloqueada && tocaBloquear(visto(), Date.now(), estado.minutos)) bloquear();
          else publicar({ bloqueada: estado.bloqueada, tapada: false });
          return;
        }
        if (!estado.bloqueada && !estado.tapada) marcarVisto();
        publicar({ bloqueada: estado.bloqueada, tapada: true });
      });
      return () => app.remove();
    }
    let uso = Date.now();
    const usar = () => (uso = Date.now());
    const visible = () => {
      if (document.visibilityState === 'hidden') {
        if (!estado.bloqueada) marcarVisto();
      } else if (tocaBloquear(visto(), Date.now(), estado.minutos)) bloquear();
      else usar();
    };
    const reloj = setInterval(() => {
      if (document.visibilityState === 'hidden' || estado.bloqueada) return;
      if (Date.now() - uso >= Math.max(estado.minutos, MINUTOS_QUIETA) * 60_000) bloquear();
      else marcarVisto();
    }, 15_000);
    const salir = () => {
      if (!estado.bloqueada) marcarVisto();
    };
    const gestos = ['pointerdown', 'keydown', 'wheel', 'touchmove'] as const;
    for (const g of gestos) window.addEventListener(g, usar, { passive: true });
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('pagehide', salir);
    return () => {
      clearInterval(reloj);
      for (const g of gestos) window.removeEventListener(g, usar);
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('pagehide', salir);
    };
  }, [puesto]);
}
