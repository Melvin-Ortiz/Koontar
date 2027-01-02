// Documentos legales versionados. Al cambiar el contenido de uno obligatorio, sube
// VERSION_LEGAL: la app pide aceptarlo de nuevo y guarda la aceptación.
// Borrador para revisión de un abogado dominicano antes del lanzamiento (capa 6).

export const VERSION_LEGAL = '2027-01-02';
export const RESPONSABLE = 'Quisoft One';
export const CORREO_CONTACTO = 'soporte@koontar.com';

export type Documento = {
  clave: string;
  titulo: string;
  actualizado: string;
  secciones: { titulo: string; texto: string }[];
};

export const DOCUMENTOS: Record<string, Documento> = {
  terminos: {
    clave: 'terminos',
    titulo: 'Términos de uso',
    actualizado: '28 de diciembre de 2026',
    secciones: [
      {
        titulo: 'Qué es Koontar',
        texto: `Koontar es una herramienta para anotar y organizar tus finanzas personales, ofrecida por ${RESPONSABLE}. Koontar no guarda, mueve ni presta dinero, no es un banco y no recomienda productos financieros concretos.`,
      },
      {
        titulo: 'Tu cuenta',
        texto:
          'Eres responsable de lo que registras y de mantener segura tu forma de entrar. Puedes exportar tus datos y borrar tu cuenta cuando quieras desde Ajustes.',
      },
      {
        titulo: 'Lo que muestran los cálculos',
        texto:
          'Los saldos, proyecciones, cálculos de impuestos, regalía y costos de deuda se basan en lo que tú registras y en parámetros públicos. Son orientativos: confírmalos con tu banco, tu empleador o la DGII antes de tomar una decisión importante.',
      },
      {
        titulo: 'Uso aceptable',
        texto:
          'No uses Koontar para actividades ilegales ni intentes acceder a datos de otras personas.',
      },
      {
        titulo: 'Cambios',
        texto:
          'Si estos términos cambian, te lo diremos en la app y te pediremos aceptarlos de nuevo antes de seguir.',
      },
      { titulo: 'Contacto', texto: `Escríbenos a ${CORREO_CONTACTO}.` },
    ],
  },
  privacidad: {
    clave: 'privacidad',
    titulo: 'Política de privacidad',
    actualizado: '2 de enero de 2027',
    secciones: [
      {
        titulo: 'Quién es responsable',
        texto: `${RESPONSABLE} es responsable del tratamiento de tus datos personales en Koontar, conforme a la Ley 172-13 de la República Dominicana. Contacto: ${CORREO_CONTACTO}.`,
      },
      {
        titulo: 'Qué datos guardamos',
        texto:
          'Tu correo, tu nombre si lo das, y lo que registras: cuentas, movimientos, presupuestos, metas, deudas y preferencias. No pedimos acceso a tus cuentas bancarias. Si la app falla, guardamos qué se rompió (la pantalla, la versión y el mensaje técnico), sin tu nombre ni tus cifras.',
      },
      {
        titulo: 'Para qué',
        texto:
          'Solo para darte el servicio: mostrar tus saldos y cálculos, enviarte los avisos que elijas y mantener la app segura. No vendemos tus datos ni los usamos para publicidad.',
      },
      {
        titulo: 'Dónde se guardan',
        texto:
          'En servidores protegidos en Estados Unidos. Al crear tu cuenta autorizas esta transferencia internacional. Tus datos viajan y se guardan cifrados. En tu equipo queda una copia de lo último que viste, para abrir sin internet; se borra al cerrar sesión.',
      },
      {
        titulo: 'Quién más los ve',
        texto:
          'Nadie más, salvo los proveedores que hacen funcionar el servicio (alojamiento, correo y notificaciones), bajo contrato, o si una autoridad competente lo exige por ley. Si lees una factura con código QR de la DGII, consultamos ese código en la página pública de la DGII, sin decirle quién eres.',
      },
      {
        titulo: 'Tus derechos',
        texto:
          'Puedes acceder, corregir, exportar y borrar tus datos desde la app. Al pedir el borrado tienes 7 días para arrepentirte; después se borra todo de forma definitiva.',
      },
      {
        titulo: 'Cuánto tiempo',
        texto:
          'Mientras tengas cuenta. Lo que mandas a la papelera se borra a los 30 días y el registro de cambios a los 400 días.',
      },
    ],
  }, // Google Play y Apple piden una página pública que diga cómo borrar la cuenta.
  'borrar-cuenta': {
    clave: 'borrar-cuenta',
    titulo: 'Borrar tu cuenta',
    actualizado: '29 de diciembre de 2026',
    secciones: [
      {
        titulo: 'Desde la app',
        texto:
          'Entra a Koontar, abre Ajustes, luego Tus datos, y toca «Borrar mi cuenta». Antes puedes descargar todo lo tuyo en un archivo.',
      },
      {
        titulo: 'Si no puedes entrar',
        texto: `Escríbenos a ${CORREO_CONTACTO} desde el correo de tu cuenta.`,
      },
      {
        titulo: 'Qué se borra',
        texto:
          'Todo: tu correo, tu nombre, tus cuentas, movimientos, metas y preferencias. Tienes 7 días para arrepentirte; después no se puede recuperar. Los espacios que compartes siguen para las otras personas.',
      },
    ],
  },
};
