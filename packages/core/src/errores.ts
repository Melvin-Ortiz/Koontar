/**
 * Errores del servidor → frases cortas en español. Nunca se muestra un error crudo.
 * Los códigos salen de las funciones de supabase/migrations (raise exception '<codigo>').
 */
const FRASES: Record<string, string> = {
  sin_filas: 'No hay movimientos para guardar.',
  demasiadas_filas: 'Son demasiados movimientos de una vez. Importa un periodo más corto.',
  importacion_no_encontrada: 'Esa importación ya no existe.',
  no_se_puede_unir: 'El movimiento de la otra cuenta cambió. Revísalo y vuelve a intentarlo.',
  comparte_pases: 'Comparte pases con otra importación más nueva. Deshaz primero esa y luego esta.',
  no_se_pudo: 'No se pudo guardar.',
  sesion_requerida: 'Tu sesión terminó. Vuelve a entrar.',
  sin_acceso: 'No tienes acceso a esto.',
  monto_requerido: 'Escribe un monto.',
  monto_invalido: 'Ese monto no es válido.',
  tasa_requerida: 'Falta la tasa de esa moneda. Agrégala en Ajustes › Monedas.',
  tasa_invalida: 'La tasa no es válida.',
  cuenta_invalida: 'Elige una cuenta.',
  cuenta_destino_invalida: 'Elige a qué cuenta va.',
  cuenta_archivada: 'Esa cuenta está archivada.',
  misma_cuenta: 'El origen y el destino no pueden ser la misma cuenta.',
  destino_no_es_deuda: 'Elige una tarjeta o un préstamo para pagar.',
  interes_invalido: 'El interés debe ser menor que el pago.',
  interes_entre_monedas: 'Para pagar en otra moneda, registra el interés aparte.',
  categoria_invalida: 'Esa categoría no sirve para este tipo de movimiento.',
  division_no_cuadra: 'Las partes deben sumar el total.',
  tipo_invalido: 'Ese tipo de movimiento no es válido.',
  fecha_requerida: 'Elige una fecha.',
  fecha_fuera_de_rango: 'Esa fecha está demasiado lejos.',
  periodo_cerrado: 'Ese mes está cerrado. Reábrelo para cambiarlo.',
  movimiento_no_encontrado: 'Ese movimiento ya no existe.',
  movimiento_borrado: 'Ese movimiento está en la papelera.',
  apertura_no_se_borra: 'El saldo inicial no se borra; puedes editarlo.',
  cuenta_con_saldo: 'Esta cuenta tiene saldo. Elige a dónde pasa antes de archivarla.',
  mes_no_terminado: 'Solo se cierran meses que ya terminaron.',
  meta_invalida: 'Esa meta ya no existe.',
  retiro_mayor_que_apartado: 'No puedes retirar más de lo que apartaste.',
  apartado_mayor_que_disponible:
    'No tienes tanto disponible para apartar. Revisa cuánto te queda para gastar en Inicio.',
  apartado_mayor_que_saldo: 'Esa cuenta no tiene tanto dinero para apartar.',
  san_invalido: 'Ese SAN ya no existe.',
  san_sin_turno: 'Indica cuál es tu turno en este SAN.',
  ronda_invalida: 'Esa ronda no existe.',
  cuota_ya_pagada: 'Esa cuota ya está pagada.',
  cuota_no_pagada: 'Esa cuota no está pagada.',
  cuota_de_antes:
    'Esa cuota la pagaste antes de usar Koontar. Si no fue así, borra el SAN y anótalo de nuevo.',
  san_ya_recibido: 'Ya recibiste este SAN.',
  usa_pagar_cuota: 'Tu cuota se paga desde "Pagar cuota".',
  pais_invalido: 'Elige tu país.',
  moneda_invalida: 'Elige una moneda.',
  categoria_sistema: 'Esta categoría es del sistema y no se cambia.',
  viaje_invalido: 'Ese viaje ya no existe.',
  dispositivo_invalido: 'Este navegador no puede recibir notificaciones.',
  nombre_requerido: 'Ponle un nombre.',
  fechas_viaje: 'Revisa las fechas: el regreso va después de la salida.',
  tarjetas_no_se_unen: 'Solo se juntan dos tarjetas de monedas distintas.',
  tarjeta_ya_unida: 'Una de esas tarjetas ya está junta con otra.',
  persona_requerida: 'Escribe quién te debe.',
  frecuencia_invalida: 'Elige cada cuánto se repite.',
};

function texto(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String((error as { message: unknown }).message);
  }
  return String(error ?? '');
}

/** Lo que lanza la app cuando responde la puerta del servidor y no el servidor (502, 503, 504). */
export const SERVIDOR_CAIDO = 'servidor_no_responde';

/** Cada navegador lo dice a su manera; si falta uno, lo que se anota sin red no se guarda. */
const FALLOS_DE_RED = [
  'failed to fetch', // Chrome y Edge
  'load failed', // Safari
  'networkerror when attempting to fetch', // Firefox
  'network request failed', // React Native
  'the network connection was lost', // iOS, a mitad de camino
  'internet connection appears to be offline', // iOS, en modo avión
  'a server with the specified hostname could not be found', // iOS, sin DNS
  'unable to resolve host', // Android
  'fetch failed',
];

function esFalloDeRed(mensaje: string): boolean {
  return FALLOS_DE_RED.some((x) => mensaje.includes(x));
}

/** Lo que se dice cuando no se sabe qué pasó. */
export const ERROR_SIN_FRASE = 'Algo salió mal. Vuelve a intentarlo.';

/** Un error nuestro cuyo mensaje ya está escrito para la persona: se enseña tal cual. */
export class ErrorParaPersona extends Error {}

export function aMensaje(error: unknown): string {
  if (error instanceof ErrorParaPersona) return error.message;
  const raw = texto(error);
  const codigo = raw.split(':')[0]?.trim() ?? '';
  const frase = FRASES[codigo];
  if (frase) return frase;
  const m = raw.toLowerCase();
  if (m.includes('duplicate key') && m.includes('nombre')) return 'Ya existe uno con ese nombre.';
  if (m.includes('invalid input syntax for type uuid'))
    return 'Ese enlace no es válido o lo que buscas ya no existe.';
  if (m.includes('violates check constraint')) {
    if (m.includes('_nombre_check')) return 'El nombre es demasiado largo. Usa uno más corto.';
    if (m.includes('_descripcion_check') || m.includes('_comercio_check'))
      return 'La descripción es demasiado larga. Acórtala un poco.';
    if (m.includes('_nota_check')) return 'La nota es demasiado larga. Acórtala un poco.';
  }
  if (m.includes('row-level security') || m.includes('permission denied'))
    return 'No tienes permiso para hacer esto.';
  if (m.includes('jwt expired') || m.includes('invalid jwt'))
    return 'Tu sesión terminó. Vuelve a entrar.';
  if (m.includes('invalid login credentials')) return 'Correo o contraseña incorrectos.';
  if (m.includes('email not confirmed')) return 'Confirma tu correo para entrar.';
  if (m.includes('user already registered') || m.includes('already been registered'))
    return 'Ya existe una cuenta con ese correo.';
  if (m.includes('pwned') || m.includes('leaked'))
    return 'Esa contraseña apareció en una filtración. Elige otra.';
  if (m.includes('password should be') || m.includes('weak password'))
    return 'La contraseña es demasiado débil.';
  if (m.includes('token has expired') || m.includes('otp') || m.includes('nonce'))
    return 'El código no es válido o venció. Pide otro.';
  if (m.includes('rate limit') || m.includes('too many requests'))
    return 'Demasiados intentos. Espera un momento.';
  if (m.includes('timeout') || m.includes('timed out'))
    return 'La conexión tardó demasiado. Vuelve a intentarlo.';
  if (esFalloDeRed(m)) return 'Sin conexión. Revisa tu internet.';
  if (m.includes(SERVIDOR_CAIDO)) return 'El servicio no responde. Vuelve a intentarlo en un rato.';
  return ERROR_SIN_FRASE;
}

export type TipoError = 'sin_conexion' | 'sesion' | 'permiso' | 'servidor' | 'otro';

export function tipoError(error: unknown): TipoError {
  if (typeof error !== 'object' || error === null) return 'otro';
  const e = error as { message?: unknown; status?: unknown; code?: unknown };
  const m = String(e.message ?? '').toLowerCase();
  const status = Number(e.status);
  if (m.includes('timeout') || esFalloDeRed(m)) return 'sin_conexion';
  if (m.includes(SERVIDOR_CAIDO)) return 'servidor';
  if (m.includes('jwt') || m.startsWith('sesion_requerida') || status === 401) return 'sesion';
  if (m.startsWith('sin_acceso') || m.includes('permission denied') || status === 403)
    return 'permiso';
  if (status >= 500 || status === 429) return 'servidor';
  return 'otro';
}
