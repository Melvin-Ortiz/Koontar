// Dictar en la web con el reconocimiento de voz del navegador (Chrome, Edge y Safari).
import { useEffect, useRef, useState } from 'react';

import { equipo, estaInstalada } from '@/lib/equipo';

type Resultado = { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> };
type Reconocedor = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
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

/** `teclado`: el iPhone no deja oír a una app instalada desde la web; su teclado sí dicta. */
export type FalloVoz = 'permiso' | 'silencio' | 'red' | 'teclado';

const sinVoz = () => equipo()?.sistema === 'ios' && estaInstalada();

/** `alOir` recibe todo lo dicho hasta ahora en esta grabación. */
export function useVoz(alOir: (texto: string) => void, alEntrar: boolean) {
  const [oyendo, setOyendo] = useState(false);
  const [fallo, setFallo] = useState<FalloVoz | null>(null);
  const actual = useRef<Reconocedor | null>(null);
  const oir = useRef(alOir);
  useEffect(() => {
    oir.current = alOir;
  });
  useEffect(() => () => actual.current?.abort(), []);

  const empezar = () => {
    const C = clase();
    if (!C || actual.current) return;
    const r = new C();
    r.lang = 'es-DO';
    r.continuous = false;
    r.interimResults = true;
    r.onresult = (e) =>
      oir.current(
        Array.from(e.results)
          .map((x) => x[0]?.transcript ?? '')
          .join(' ')
          .trim(),
      );
    r.onerror = (e) => {
      if (e.error === 'aborted') return;
      setFallo(
        sinVoz() && e.error !== 'no-speech'
          ? 'teclado'
          : e.error === 'not-allowed' || e.error === 'service-not-allowed'
            ? 'permiso'
            : e.error === 'network'
              ? 'red'
              : 'silencio',
      );
    };
    r.onend = () => {
      actual.current = null;
      setOyendo(false);
    };
    actual.current = r;
    setFallo(null);
    try {
      r.start();
      setOyendo(true);
    } catch {
      actual.current = null;
    }
  };
  // Quien tocó el micrófono en Inicio ya pidió dictar: no tiene que tocarlo otra vez.
  const alAbrir = useRef(empezar);
  useEffect(() => {
    if (!alEntrar) return;
    const reloj = setTimeout(() => alAbrir.current(), 0);
    return () => clearTimeout(reloj);
  }, [alEntrar]);

  return {
    disponible: clase() !== null,
    oyendo,
    fallo,
    empezar,
    parar: () => actual.current?.stop(),
  };
}
