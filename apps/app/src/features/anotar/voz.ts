// Dictar en la web con el reconocimiento de voz del navegador. Solo se ofrece donde funciona:
// ver dictado.ts.
import { useEffect, useRef, useState } from 'react';

import { almacen } from '@/lib/almacen';
import { equipo, estaInstalada } from '@/lib/equipo';

import { falloDeVoz, modoDictado, type FalloVoz, type ModoDictado } from './dictado';

type Resultado = { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> };
type Reconocedor = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onresult: ((e: Resultado) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};
type Clase = new () => Reconocedor;

function clase(): Clase | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: Clase; webkitSpeechRecognition?: Clase };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** El navegador donde se comprobó que dictar no sirve. Si se actualiza, se vuelve a probar. */
const GUARDADO = 'koontar.voz.v1';
const huellaDelNavegador = () => (typeof navigator === 'undefined' ? '' : navigator.userAgent);
const noPuede = () => {
  try {
    return almacen.getItem(GUARDADO) === huellaDelNavegador();
  } catch {
    return false;
  }
};

export const comoDictar = (): ModoDictado =>
  modoDictado({
    tieneReconocedor: clase() !== null,
    equipo: equipo(),
    instalada: estaInstalada(),
    noPuede: noPuede(),
  });

async function permisoDelMicrofono(): Promise<PermissionState | null> {
  try {
    return (await navigator.permissions.query({ name: 'microphone' as PermissionName })).state;
  } catch {
    // Hay navegadores que no lo dicen.
    return null;
  }
}

/** Con el permiso dado, empezar a oír es cosa de un instante. */
const ESPERA_INICIO = 5_000;
/** Después de tocar Terminar, lo último que se dijo tarda un poco en llegar. */
const ESPERA_FIN = 2_500;

/** `alOir` recibe todo lo dicho hasta ahora en esta grabación. */
export function useVoz(alOir: (texto: string) => void, alEntrar: boolean) {
  const [modo, setModo] = useState<ModoDictado>(comoDictar);
  /** `pidiendo`: el navegador puede estar preguntando por el micrófono; todavía no oye. */
  const [estado, setEstado] = useState<'quieta' | 'pidiendo' | 'oyendo'>('quieta');
  const [fallo, setFallo] = useState<FalloVoz | null>(null);
  const actual = useRef<{ parar: () => void; soltar: () => void } | null>(null);
  const fallosDeRed = useRef(0);
  const oir = useRef(alOir);
  useEffect(() => {
    oir.current = alOir;
  });
  useEffect(() => () => actual.current?.soltar(), []);

  const empezar = () => {
    if (actual.current) return;
    if (modo !== 'navegador') {
      setFallo(modo);
      return;
    }
    const C = clase()!;
    const r = new C();
    let reloj: ReturnType<typeof setTimeout> | undefined;
    let vivo = true;
    let oyo = false;
    let dicho = false;
    let pedidoParar = false;
    const terminar = () => {
      if (!vivo) return;
      vivo = false;
      clearTimeout(reloj);
      actual.current = null;
      setEstado('quieta');
    };
    const fallar = async (error: string) => {
      const permiso = await permisoDelMicrofono();
      if (error === 'network') fallosDeRed.current++;
      const que = falloDeVoz(error, {
        sistema: equipo()?.sistema ?? 'otro',
        conRed: navigator.onLine,
        permiso,
        seguidos: fallosDeRed.current,
      });
      if (que === 'teclado' || que === 'no_puede') {
        try {
          almacen.setItem(GUARDADO, huellaDelNavegador());
        } catch {
          // Sin almacenamiento se volverá a probar la próxima vez.
        }
        setModo(comoDictar());
      }
      setFallo(que);
    };
    const soltar = () => {
      try {
        r.abort();
      } catch {
        // Ya estaba detenida.
      }
      terminar();
    };

    r.lang = 'es-DO';
    r.continuous = false;
    r.interimResults = true;
    r.onstart = () => {
      if (!vivo) return;
      clearTimeout(reloj);
      setEstado('oyendo');
    };
    r.onresult = (e) => {
      if (!vivo) return;
      oyo = true;
      fallosDeRed.current = 0;
      oir.current(
        Array.from(e.results)
          .map((x) => x[0]?.transcript ?? '')
          .join(' ')
          .trim(),
      );
    };
    r.onerror = (e) => {
      if (!vivo || dicho || (e.error === 'aborted' && pedidoParar)) return;
      dicho = true;
      void fallar(e.error);
    };
    r.onend = () => {
      // Safari a veces termina sin haber oído nada y sin decir por qué.
      if (vivo && !oyo && !dicho && !pedidoParar) void fallar('no-speech');
      terminar();
    };
    actual.current = {
      soltar,
      parar: () => {
        pedidoParar = true;
        try {
          r.stop();
        } catch {
          // Todavía no había empezado.
        }
        clearTimeout(reloj);
        reloj = setTimeout(soltar, ESPERA_FIN);
      },
    };
    setFallo(null);
    setEstado('pidiendo');
    try {
      r.start();
    } catch {
      dicho = true;
      terminar();
      void fallar('service-not-allowed');
      return;
    }
    void permisoDelMicrofono().then((p) => {
      // Mientras el navegador pregunta no hay apuro; ya con el permiso, no empezar es que no puede.
      if (p !== 'granted' || !vivo) return;
      reloj = setTimeout(() => {
        dicho = true;
        soltar();
        void fallar('service-not-allowed');
      }, ESPERA_INICIO);
    });
  };
  // Quien tocó el micrófono en Inicio ya pidió dictar: no tiene que tocarlo otra vez.
  const alAbrir = useRef(empezar);
  useEffect(() => {
    if (!alEntrar) return;
    const reloj = setTimeout(() => alAbrir.current(), 0);
    return () => clearTimeout(reloj);
  }, [alEntrar]);
  // Al salir a otra app no se sigue oyendo.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const ver = () => document.hidden && actual.current?.parar();
    document.addEventListener('visibilitychange', ver);
    return () => document.removeEventListener('visibilitychange', ver);
  }, []);

  return { modo, estado, fallo, empezar, parar: () => actual.current?.parar() };
}
