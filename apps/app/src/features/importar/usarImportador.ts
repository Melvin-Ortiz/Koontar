// El estado de la pantalla de importar: los archivos que se van leyendo, uno detrás de otro,
// y los estados de cuenta que salen de cada uno (una tarjeta con pesos y dólares da dos).
import { useCallback, useRef, useState } from 'react';

import { useEspacio } from '@/lib/espacio';

import type { ArchivoElegido } from './archivos';
import { entorno } from './entorno';
import { decodificar, pareceTexto } from './lectura/hojas';
import { leerArchivo, leerTexto, tipoDeImagen, type Avance } from './lectura/leer';
import { FalloLectura, type Estado, type MotivoFallo } from './lectura/tipos';
import type { Envio, Resultado } from './datos';
import type { Eleccion } from './preparar';

export type ArchivoEnLista = {
  id: number;
  nombre: string;
  situacion:
    | { tipo: 'espera' }
    | { tipo: 'leyendo'; avance: Avance }
    | { tipo: 'clave'; mala: boolean }
    | { tipo: 'fallo'; motivo: MotivoFallo; esTexto: boolean }
    | { tipo: 'listo'; estados: number };
};

/** Un estado leído y lo que la persona decidió sobre él. */
export type Pieza = {
  id: string;
  archivoId: number;
  archivo: string;
  formato: Envio['formato'];
  estado: Estado;
  /** null: todavía la sugerida. 'nueva': crear la cuenta con los datos del estado. */
  cuenta: string | 'nueva' | null;
  alReves: boolean | null;
  marcas: Record<number, boolean>;
  cambios: Record<number, Eleccion>;
  resultado: Resultado | null;
};

function formatoDe(bytes: Uint8Array, e: Estado): Envio['formato'] {
  if (e.deImagen || tipoDeImagen(bytes)) return 'imagen';
  if (bytes[0] === 0x25 && bytes[1] === 0x50) return 'pdf';
  return 'hoja';
}

/** El contenido, si es un CSV o un texto (no un PDF, un Excel ni una página). */
function textoPlano(bytes: Uint8Array): string | null {
  if ((bytes[0] === 0x25 && bytes[1] === 0x50) || (bytes[0] === 0x50 && bytes[1] === 0x4b)) {
    return null;
  }
  const texto = decodificar(bytes);
  return pareceTexto(texto) && !/^\s*</.test(texto) ? texto : null;
}

export function useImportador() {
  const { hoy } = useEspacio();
  const [archivos, setArchivos] = useState<ArchivoEnLista[]>([]);
  const [piezas, setPiezas] = useState<Pieza[]>([]);
  const [activaId, setActivaId] = useState<string | null>(null);
  const contenido = useRef(new Map<number, Uint8Array>());
  const siguiente = useRef(1);
  // Un archivo a la vez: reconocer una foto ocupa mucha memoria en un teléfono.
  const turno = useRef<Promise<void>>(Promise.resolve());

  const poner = useCallback((id: number, situacion: ArchivoEnLista['situacion']) => {
    setArchivos((x) => x.map((a) => (a.id === id ? { ...a, situacion } : a)));
  }, []);

  const guardarPiezas = useCallback(
    (
      archivoId: number,
      archivo: string,
      estados: Estado[],
      formato: (e: Estado) => Pieza['formato'],
    ) => {
      const nuevas = estados.map((estado, i): Pieza => ({
        id: `${archivoId}-${i}`,
        archivoId,
        archivo,
        formato: formato(estado),
        estado,
        cuenta: null,
        alReves: null,
        marcas: {},
        cambios: {},
        resultado: null,
      }));
      setPiezas((x) => [...x.filter((p) => p.archivoId !== archivoId), ...nuevas]);
      setActivaId((x) => x ?? nuevas[0]?.id ?? null);
    },
    [],
  );

  const leer = useCallback(
    (id: number, nombre: string, clave?: string) => {
      turno.current = turno.current.then(async () => {
        const bytes = contenido.current.get(id);
        if (!bytes) return;
        poner(id, { tipo: 'leyendo', avance: { paso: 'abriendo', hecho: 0, total: 1 } });
        try {
          const estados = await leerArchivo(
            { bytes, clave, hoy, avance: (avance) => poner(id, { tipo: 'leyendo', avance }) },
            entorno,
          );
          if (!contenido.current.has(id)) return;
          guardarPiezas(id, nombre, estados, (e) => formatoDe(bytes, e));
          poner(id, { tipo: 'listo', estados: estados.length });
          contenido.current.delete(id);
        } catch (e) {
          const motivo = e instanceof FalloLectura ? e.motivo : 'danado';
          if (motivo === 'pide_clave' || motivo === 'clave_incorrecta') {
            poner(id, { tipo: 'clave', mala: motivo === 'clave_incorrecta' });
          } else {
            const esTexto = motivo === 'sin_movimientos' && textoPlano(bytes) !== null;
            poner(id, { tipo: 'fallo', motivo, esTexto });
          }
        }
      });
    },
    [guardarPiezas, hoy, poner],
  );

  const agregar = useCallback(
    (elegidos: ArchivoElegido[]) => {
      const nuevos = elegidos.map((a) => {
        const id = siguiente.current++;
        contenido.current.set(id, a.bytes);
        return { id, nombre: a.nombre, situacion: { tipo: 'espera' } } as ArchivoEnLista;
      });
      setArchivos((x) => [...x, ...nuevos]);
      for (const a of nuevos) leer(a.id, a.nombre);
    },
    [leer],
  );

  const agregarEstados = useCallback(
    (nombre: string, estados: Estado[]) => {
      const id = siguiente.current++;
      setArchivos((x) => [
        ...x,
        { id, nombre, situacion: { tipo: 'listo', estados: estados.length } },
      ]);
      guardarPiezas(id, nombre, estados, () => 'texto');
    },
    [guardarPiezas],
  );

  /** Texto pegado. Devuelve el motivo si no se pudo leer. */
  const pegar = useCallback(
    (texto: string): MotivoFallo | null => {
      try {
        agregarEstados('Texto pegado', leerTexto(texto, hoy));
        return null;
      } catch (e) {
        return e instanceof FalloLectura ? e.motivo : 'sin_movimientos';
      }
    },
    [agregarEstados, hoy],
  );

  const quitar = useCallback((id: number) => {
    contenido.current.delete(id);
    setArchivos((x) => x.filter((a) => a.id !== id));
    setPiezas((x) => {
      const quedan = x.filter((p) => p.archivoId !== id);
      setActivaId((a) => (quedan.some((p) => p.id === a) ? a : (quedan[0]?.id ?? null)));
      return quedan;
    });
  }, []);

  const textoDe = useCallback((id: number): string | null => {
    const bytes = contenido.current.get(id);
    return bytes ? textoPlano(bytes) : null;
  }, []);

  const cambiar = useCallback((id: string, c: (p: Pieza) => Partial<Pieza>) => {
    setPiezas((x) => x.map((p) => (p.id === id ? { ...p, ...c(p) } : p)));
  }, []);

  const reiniciar = useCallback(() => {
    contenido.current.clear();
    setArchivos([]);
    setPiezas([]);
    setActivaId(null);
  }, []);

  return {
    archivos,
    piezas,
    activa: piezas.find((p) => p.id === activaId) ?? null,
    activar: setActivaId,
    agregar,
    pegar,
    agregarEstados,
    abrirConClave: leer,
    quitar,
    textoDe,
    cambiar,
    reiniciar,
  };
}
