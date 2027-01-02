// Pregunta a la DGII por la factura de un código QR, a través de la función `dgii`: el navegador
// no puede leer su página directamente. Es una ayuda: sin internet, o si la DGII no responde, la
// factura se llena con lo que trae el código y lo que se leyó en la foto.
import { supabase } from '@/lib/supabase';

import type { Timbre } from './factura';

const ESPERA = 14_000;

export async function preguntarDgii(qr: string): Promise<Timbre | null> {
  try {
    const { data, error } = await supabase.functions.invoke<{ timbre: Timbre | null }>('dgii', {
      body: { qr },
      timeout: ESPERA,
    });
    return error ? null : (data?.timbre ?? null);
  } catch {
    return null;
  }
}
