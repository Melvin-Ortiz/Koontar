// Dictar en la web con el reconocimiento de voz del navegador. Solo se ofrece donde funciona:
// ver dictado.ts.
import { useEffect, useRef, useState } from 'react';

import { almacen } from '@/lib/almacen';
import { equipo, estaInstalada } from '@/lib/equipo';

import {
  comoOir,
  falloDeVoz,
  modoDictado,
  sumarDicho,
  type FalloVoz,
  type ModoDictado,
} from './dictado';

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

/** Ya anotó algo diciéndolo o escribiéndolo: no hace falta contarle que se puede. */
const USADO = 'koontar.anotalo.v1';
export const yaLoUso = () => {
  try {
    return almacen.getItem(USADO) !== null;
  } catch {
    return true;
  }
};
export const recordarUso = () => {
  try {
    almacen.setItem(USADO, '1');
  } catch {
    // Sin almacenamiento solo se le vuelve a contar.
  }
};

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
/** Con el micrófono abierto y sin una palabra: o nadie habla, o el teléfono no la está pasando. */
const ESPERA_PALABRA = 9_000;
/** Terminó de contar: se deja de oír sin que toque nada. */
const ESPERA_PAUSA = 5_000;

/** `alOir` recibe lo que ya estaba escrito más lo que se va diciendo. */
export function useVoz(texto: string, alOir: (texto: string) => void, alEntrar: boolean) {
  const [modo, setModo] = useState<ModoDictado>(comoDictar);
  /** `pidiendo`: el navegador puede estar preguntando por el micrófono; todavía no oye. */
  const [estado, setEstado] = useState<'quieta' | 'pidiendo' | 'oyendo'>('quieta');
  const [fallo, setFallo] = useState<FalloVoz | null>(null);
  const actual = useRef<{ parar: () => void; soltar: () => void } | null>(null);
  const fallosDeRed = useRef(0);
  const mudas = useRef(0);
  const oir = useRef(alOir);
  const escrito = useRef(texto);
  useEffect(() => {
    oir.current = alOir;
    escrito.current = texto;
  });
  useEffect(() => () => actual.current?.soltar(), []);

  const empezar = () => {
    if (actual.current) return;
    if (modo !== 'navegador') {
      setFallo(modo);
      return;
    }
    const C = clase()!;
    const manera = comoOir(equipo()?.sistema);
    const base = escrito.current;
    /** Lo que quedó de las tandas anteriores de esta misma nota. */
    let previo = '';
    let r: Reconocedor;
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
      if (error === 'mudo') mudas.current++;
      const que = falloDeVoz(error, {
        sistema: equipo()?.sistema ?? 'otro',
        conRed: navigator.onLine,
        permiso,
        seguidos: error === 'mudo' ? mudas.current : fallosDeRed.current,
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
    const parar = () => {
      pedidoParar = true;
      try {
        r.stop();
      } catch {
        // Todavía no había empezado.
      }
      clearTimeout(reloj);
      reloj = setTimeout(soltar, ESPERA_FIN);
    };

    /** Una tanda: de empezar a oír hasta que el navegador corta. */
    const oirTanda = (): boolean => {
      let enEsta = '';
      r = new C();
      r.lang = 'es-DO';
      r.continuous = manera === 'corrido';
      r.interimResults = true;
      r.onstart = () => {
        if (!vivo || pedidoParar) return;
        clearTimeout(reloj);
        setEstado('oyendo');
        reloj = setTimeout(
          () => {
            if (oyo) return parar();
            dicho = true;
            soltar();
            void fallar('mudo');
          },
          oyo ? ESPERA_PAUSA : ESPERA_PALABRA,
        );
      };
      r.onresult = (e) => {
        if (!vivo) return;
        oyo = true;
        fallosDeRed.current = 0;
        mudas.current = 0;
        enEsta = Array.from(e.results)
          .map((x) => x[0]?.transcript ?? '')
          .join(' ')
          .trim();
        oir.current(sumarDicho(base, `${previo} ${enEsta}`));
        if (pedidoParar) return;
        clearTimeout(reloj);
        if (manera === 'corrido') reloj = setTimeout(parar, ESPERA_PAUSA);
      };
      r.onerror = (e) => {
        // Ya se oyó la nota: que después haya silencio es que terminó.
        if (!vivo || dicho || (oyo && e.error === 'no-speech')) return;
        if (e.error === 'aborted' && pedidoParar) return;
        dicho = true;
        void fallar(e.error);
      };
      r.onend = () => {
        if (!vivo) return;
        previo = `${previo} ${enEsta}`.trim();
        // En Android cada pausa corta: se sigue oyendo hasta que una tanda pase en silencio.
        if (manera === 'tandas' && enEsta && !pedidoParar && !dicho && oirTanda()) return;
        // Safari a veces termina sin haber oído nada y sin decir por qué.
        if (!oyo && !dicho && !pedidoParar) void fallar('no-speech');
        terminar();
      };
      try {
        r.start();
        return true;
      } catch {
        return false;
      }
    };
    actual.current = { soltar, parar };
    setFallo(null);
    setEstado('pidiendo');
    if (!oirTanda()) {
      dicho = true;
      terminar();
      void fallar('service-not-allowed');
      return;
    }
    void permisoDelMicrofono().then((p) => {
      // Mientras el navegador pregunta no hay apuro; ya con el permiso, no empezar es que no puede.
      if (p !== 'granted' || !vivo || reloj) return;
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
