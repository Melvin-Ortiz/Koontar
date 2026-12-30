// En qué equipo y navegador está abierta la web. Solo sirve para dar instrucciones: lo que se
// puede hacer o no se pregunta siempre al navegador, nunca a este texto.
import { Platform } from 'react-native';

export type Equipo = {
  /** `otro`: Windows, Linux o Chromebook. */
  sistema: 'ios' | 'android' | 'mac' | 'otro';
  tableta: boolean;
  /** `dentro`: la ventana que abren Instagram, Facebook y otras apps, que no deja instalar. */
  navegador: 'safari' | 'chrome' | 'edge' | 'samsung' | 'firefox' | 'dentro' | 'otro';
  /** De iOS o de Safari: 16.4, 26. Null en los demás. */
  version: number | null;
};

const APPS =
  /FBAN|FBAV|FB_IAB|Instagram|Line\/|TikTok|musical_ly|BytedanceWebview|Snapchat|Twitter|Pinterest|LinkedInApp/i;

const numero = (r: RegExpExecArray | null) => (r ? Number(`${r[1]}.${r[2] ?? 0}`) : 0);

export function leerEquipo(ua: string, toques: number): Equipo {
  // El iPad se presenta como Mac, pero con pantalla táctil.
  const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && toques > 1);
  const ios = ipad || /iPhone|iPod/.test(ua);
  const android = !ios && /Android/.test(ua);
  const sistema = ios ? 'ios' : android ? 'android' : /Macintosh/.test(ua) ? 'mac' : 'otro';
  const navegador = ((): Equipo['navegador'] => {
    if (APPS.test(ua) || (android && /; wv\)/.test(ua))) return 'dentro';
    if (/EdgiOS|EdgA|Edg\//.test(ua)) return 'edge';
    if (/SamsungBrowser/.test(ua)) return 'samsung';
    if (/FxiOS|Firefox\//.test(ua)) return 'firefox';
    if (/OPR\/|OPiOS|OPT\//.test(ua)) return 'otro';
    if (/CriOS|Chrome\//.test(ua)) return 'chrome';
    if (/Safari\//.test(ua) && /Version\//.test(ua)) return 'safari';
    return ios ? 'dentro' : 'otro';
  })();
  // Desde iOS 26 el sistema dice siempre 18: la versión de verdad es la de Safari.
  const version = Math.max(
    numero(/Version\/(\d+)\.(\d+)/.exec(ua)),
    numero(/OS (\d+)_(\d+)/.exec(ios ? ua : '')),
  );
  return {
    sistema,
    tableta: ipad || (android && !/Mobile/.test(ua)),
    navegador,
    version: (ios || navegador === 'safari') && version ? version : null,
  };
}

/** Null en la app del teléfono. */
export const equipo = (): Equipo | null =>
  Platform.OS === 'web' && typeof navigator !== 'undefined'
    ? leerEquipo(navigator.userAgent, navigator.maxTouchPoints ?? 0)
    : null;

/** Abierta desde su icono, sin la barra del navegador. */
export const estaInstalada = (): boolean =>
  Platform.OS === 'web' &&
  typeof window !== 'undefined' &&
  ((navigator as { standalone?: boolean }).standalone === true ||
    ['standalone', 'fullscreen', 'minimal-ui', 'window-controls-overlay'].some(
      (m) => window.matchMedia(`(display-mode: ${m})`).matches,
    ));
