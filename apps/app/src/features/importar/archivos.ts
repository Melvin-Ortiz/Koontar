// Elegir archivos en la web: el selector del navegador y soltar encima de la pantalla.
import { useEffect, useState } from 'react';

export type ArchivoElegido = { nombre: string; bytes: Uint8Array };

const ACEPTA =
  '.pdf,.csv,.txt,.xlsx,.xls,.ofx,.qfx,.html,.htm,application/pdf,text/csv,text/plain,image/png,image/jpeg,image/webp,image/heic';

export async function leerElegidos(lista: Iterable<File>): Promise<ArchivoElegido[]> {
  return Promise.all(
    [...lista].map(async (f) => ({ nombre: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })),
  );
}

export function elegirArchivos(acepta = ACEPTA, varios = true): Promise<ArchivoElegido[]> {
  return new Promise((ok) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = varios;
    input.accept = acepta;
    input.onchange = () => void leerElegidos(input.files ?? []).then(ok);
    input.oncancel = () => ok([]);
    input.click();
  });
}

/** true mientras se arrastra un archivo sobre la ventana. */
export function useSoltar(alSoltar: (a: ArchivoElegido[]) => void): boolean {
  const [encima, setEncima] = useState(false);
  useEffect(() => {
    let dentro = 0;
    const esArchivo = (e: DragEvent) => e.dataTransfer?.types.includes('Files') ?? false;
    const entra = (e: DragEvent) => {
      if (!esArchivo(e)) return;
      dentro++;
      setEncima(true);
    };
    const sale = (e: DragEvent) => {
      if (!esArchivo(e)) return;
      dentro = Math.max(0, dentro - 1);
      if (dentro === 0) setEncima(false);
    };
    const sobre = (e: DragEvent) => {
      if (esArchivo(e)) e.preventDefault();
    };
    const suelta = (e: DragEvent) => {
      if (!esArchivo(e)) return;
      e.preventDefault();
      dentro = 0;
      setEncima(false);
      void leerElegidos(e.dataTransfer?.files ?? []).then((a) => a.length > 0 && alSoltar(a));
    };
    window.addEventListener('dragenter', entra);
    window.addEventListener('dragleave', sale);
    window.addEventListener('dragover', sobre);
    window.addEventListener('drop', suelta);
    return () => {
      window.removeEventListener('dragenter', entra);
      window.removeEventListener('dragleave', sale);
      window.removeEventListener('dragover', sobre);
      window.removeEventListener('drop', suelta);
    };
  }, [alSoltar]);
  return encima;
}
