import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';

export type ArchivoElegido = { nombre: string; bytes: Uint8Array };

export async function elegirArchivos(_acepta?: string): Promise<ArchivoElegido[]> {
  const r = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true });
  if (r.canceled) return [];
  return Promise.all(
    r.assets.map(async (a) => ({ nombre: a.name, bytes: await new File(a.uri).bytes() })),
  );
}

export function useSoltar(_alSoltar: (a: ArchivoElegido[]) => void): boolean {
  return false;
}
