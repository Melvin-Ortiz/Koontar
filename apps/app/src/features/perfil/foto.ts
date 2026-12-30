// La foto del perfil en la web: se elige, se recorta y se achica en el equipo. Al dibujarla de
// nuevo se van los datos que trae la cámara, como el lugar donde se tomó.
import { elegirArchivos } from '@/features/importar/archivos';

import { LADO, TOPE, trozoVisible, type Encuadre } from './recorte';

export const PUEDE_SUBIR = true;

export type FotoElegida = { uri: string; ancho: number; alto: number; soltar: () => void };

/** null si cerró el selector. Lanza una frase para la persona si el archivo no se puede abrir. */
export async function elegirFoto(): Promise<FotoElegida | null> {
  const [archivo] = await elegirArchivos('image/*', false);
  if (!archivo) return null;
  const uri = URL.createObjectURL(new Blob([archivo.bytes.slice()]));
  try {
    const img = await abrir(uri);
    if (!img.naturalWidth || !img.naturalHeight) throw new Error('vacía');
    return {
      uri,
      ancho: img.naturalWidth,
      alto: img.naturalHeight,
      soltar: () => URL.revokeObjectURL(uri),
    };
  } catch {
    URL.revokeObjectURL(uri);
    throw new Error('No pudimos abrir esa imagen. Prueba con una en JPG o PNG.');
  }
}

/** Lo que se ve dentro del círculo, como una imagen pequeña lista para guardar. */
export async function recortar(foto: FotoElegida, encuadre: Encuadre, marco: number) {
  const img = await abrir(foto.uri);
  const { x, y, lado } = trozoVisible(foto, encuadre, marco);
  const lienzo = document.createElement('canvas');
  lienzo.width = LADO;
  lienzo.height = LADO;
  const c = lienzo.getContext('2d')!;
  // Una imagen con transparencia no debe quedar sobre negro.
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, LADO, LADO);
  c.imageSmoothingQuality = 'high';
  c.drawImage(img, x, y, lado, lado, 0, 0, LADO, LADO);
  for (const calidad of [0.86, 0.75, 0.6, 0.45]) {
    // Safari no escribe WebP: devuelve PNG, que pesa mucho. Ahí va en JPG.
    let r = lienzo.toDataURL('image/webp', calidad);
    if (!r.startsWith('data:image/webp')) r = lienzo.toDataURL('image/jpeg', calidad);
    if (r.length <= TOPE) return r;
  }
  throw new Error('Esa foto pesa demasiado. Prueba con otra.');
}

async function abrir(uri: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = uri;
  await img.decode();
  return img;
}
