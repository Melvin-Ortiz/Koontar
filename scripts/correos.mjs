// Genera los correos de Koontar (supabase/templates/*.html) desde una sola plantilla.
//
//   node scripts/correos.mjs             escribe los archivos
//   node scripts/correos.mjs --comprobar falla si los archivos no están al día (CI)
//
// Todo lo que se repite vive aquí una sola vez: el logo, los colores, la firma, el pie y los
// enlaces. Un correo nuevo es una entrada más en CORREOS. Para cambiar el logo, reemplaza los
// archivos de apps/app/public/correo/ (mismo nombre) o cambia MARCA.logo.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const destino = join(raiz, 'supabase', 'templates');

/** Lo único que cambia si cambia la marca o el dominio. */
const MARCA = {
  nombre: 'Koontar',
  sitio: 'https://koontar.com',
  logo: {
    claro: 'https://koontar.com/correo/logo-claro.png',
    oscuro: 'https://koontar.com/correo/logo-oscuro.png',
    ancho: 168,
    alto: 43,
  },
  soporte: 'soporte@koontar.com',
  empresa: 'Quisoft One',
  anio: 2026,
};

/** Colores de packages/tokens (claro y oscuro). */
const C = {
  fondo: '#F5F7FA',
  superficie: '#FFFFFF',
  texto: '#0D1626',
  suave: '#465366',
  tenue: '#5A6678',
  borde: '#DCE2EA',
  primario: '#1A4FD6',
  primarioSuave: '#E7EEFC',
  tinta: '#0B1B3A',
  aviso: '#8A4A00',
  avisoSuave: '#FFF4E5',
  o: {
    fondo: '#09101E',
    superficie: '#101A2C',
    texto: '#EDF1F7',
    suave: '#A8B3C5',
    borde: '#25314A',
    primario: '#7AA2FF',
    primarioSuave: '#16264B',
    avisoSuave: '#2A1F0B',
    aviso: '#F4B54A',
  },
};

// La letra de la app. Apple Mail y iOS la cargan; Gmail y Outlook usan la del sistema.
const FUENTE =
  "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
const MONO = "'SF Mono', SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace";

// ------------------------------------------------------------------ piezas

const parrafo = (html, extra = '') =>
  `<p class="kt-suave" style="margin:0 0 16px;font-size:16px;line-height:24px;color:${C.suave};${extra}">${html}</p>`;

const codigo = () => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 8px;">
  <tr>
    <td align="center" class="kt-codigo" style="background:${C.primarioSuave};border-radius:12px;padding:20px 12px;">
      <span style="font-family:${MONO};font-size:34px;line-height:40px;font-weight:700;letter-spacing:10px;color:${C.tinta};" class="kt-texto">{{ .Token }}</span>
    </td>
  </tr>
</table>`;

const boton = (etiqueta, url) => `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 20px;">
  <tr>
    <td align="center" class="kt-boton" style="border-radius:12px;background:${C.primario};">
      <a href="${url}" target="_blank" class="kt-boton-a" style="display:inline-block;padding:14px 28px;font-family:${FUENTE};font-size:16px;line-height:20px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:12px;">${etiqueta}</a>
    </td>
  </tr>
</table>`;

const enlaceDeRespaldo = (url) =>
  parrafo(
    `Si el botón no funciona, copia este enlace en tu navegador:<br><a href="${url}" style="color:${C.primario};word-break:break-all;" class="kt-enlace">${url}</a>`,
    'font-size:13px;line-height:20px;',
  );

const aviso = (titulo, texto) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 0;">
  <tr>
    <td class="kt-aviso" style="background:${C.avisoSuave};border-radius:12px;padding:16px 18px;">
      <p style="margin:0 0 4px;font-size:14px;line-height:20px;font-weight:700;color:${C.aviso};" class="kt-aviso-t">${titulo}</p>
      <p style="margin:0;font-size:14px;line-height:20px;color:${C.suave};" class="kt-suave">${texto}</p>
    </td>
  </tr>
</table>`;

const datos = (filas) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 16px;border-top:1px solid ${C.borde};" class="kt-borde">
  ${filas
    .map(
      ([k, v]) => `<tr>
    <td style="padding:12px 0;border-bottom:1px solid ${C.borde};font-size:14px;line-height:20px;color:${C.tenue};width:38%;" class="kt-borde kt-suave">${k}</td>
    <td style="padding:12px 0;border-bottom:1px solid ${C.borde};font-size:14px;line-height:20px;color:${C.texto};font-weight:600;word-break:break-all;" class="kt-borde kt-texto">${v}</td>
  </tr>`,
    )
    .join('\n  ')}
</table>`;

const LEGAL = `${MARCA.sitio}/legal`;

function pagina({ asunto, preencabezado, titulo, cuerpo, porQue }) {
  return `<!doctype html>
<html lang="es" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
<title>${asunto}</title>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700&display=swap" rel="stylesheet">
<style>
  body { margin:0; padding:0; width:100% !important; -webkit-text-size-adjust:100%; }
  img { border:0; outline:none; text-decoration:none; }
  a { text-decoration:none; }
  .kt-logo-oscuro { display:none; }
  @media (max-width:520px) {
    .kt-tarjeta { padding:28px 20px !important; }
    .kt-titulo { font-size:22px !important; line-height:30px !important; }
  }
  @media (prefers-color-scheme: dark) {
    .kt-fondo { background:${C.o.fondo} !important; }
    .kt-tarjeta { background:${C.o.superficie} !important; border-color:${C.o.borde} !important; }
    .kt-texto, .kt-titulo { color:${C.o.texto} !important; }
    .kt-suave { color:${C.o.suave} !important; }
    .kt-borde { border-color:${C.o.borde} !important; }
    .kt-codigo { background:${C.o.primarioSuave} !important; }
    .kt-aviso { background:${C.o.avisoSuave} !important; }
    .kt-aviso-t { color:${C.o.aviso} !important; }
    .kt-enlace { color:${C.o.primario} !important; }
    .kt-logo-claro { display:none !important; }
    .kt-logo-oscuro { display:block !important; }
  }
  [data-ogsc] .kt-fondo { background:${C.o.fondo} !important; }
  [data-ogsc] .kt-tarjeta { background:${C.o.superficie} !important; }
  [data-ogsc] .kt-texto, [data-ogsc] .kt-titulo { color:${C.o.texto} !important; }
  [data-ogsc] .kt-suave { color:${C.o.suave} !important; }
</style>
</head>
<body class="kt-fondo" style="margin:0;padding:0;background:${C.fondo};font-family:${FUENTE};color:${C.texto};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${preencabezado}&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="kt-fondo" style="background:${C.fondo};">
  <tr>
    <td align="center" style="padding:32px 12px 40px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
        <tr>
          <td style="padding:0 8px 24px;">
            <a href="${MARCA.sitio}" target="_blank" style="display:inline-block;">
              <img src="${MARCA.logo.claro}" width="${MARCA.logo.ancho}" height="${MARCA.logo.alto}" alt="${MARCA.nombre}" class="kt-logo-claro" style="display:block;width:${MARCA.logo.ancho}px;height:auto;font-family:${FUENTE};font-size:22px;font-weight:700;color:${C.primario};">
              <img src="${MARCA.logo.oscuro}" width="${MARCA.logo.ancho}" height="${MARCA.logo.alto}" alt="${MARCA.nombre}" class="kt-logo-oscuro" style="width:${MARCA.logo.ancho}px;height:auto;font-family:${FUENTE};font-size:22px;font-weight:700;color:${C.o.primario};">
            </a>
          </td>
        </tr>
        <tr>
          <td class="kt-tarjeta" style="background:${C.superficie};border:1px solid ${C.borde};border-radius:20px;padding:40px 36px;">
            <h1 class="kt-titulo" style="margin:0 0 16px;font-size:24px;line-height:32px;font-weight:700;color:${C.texto};">${titulo}</h1>
            ${cuerpo}
            <p class="kt-suave" style="margin:28px 0 0;font-size:16px;line-height:24px;color:${C.suave};">Un saludo,</p>
            <p class="kt-texto" style="margin:4px 0 0;font-size:16px;line-height:24px;font-weight:700;color:${C.texto};">El equipo de ${MARCA.nombre}</p>
          </td>
        </tr>
        <tr>
          <td style="padding:24px 8px 0;">
            <p class="kt-suave" style="margin:0 0 12px;font-size:14px;line-height:20px;color:${C.suave};">¿Tienes alguna duda? Escríbenos a <a href="mailto:${MARCA.soporte}" class="kt-enlace" style="color:${C.primario};">${MARCA.soporte}</a> y te respondemos.</p>
            <p class="kt-suave" style="margin:0 0 12px;font-size:12px;line-height:18px;color:${C.tenue};">${porQue} Por tu seguridad, ${MARCA.nombre} nunca te pide tu contraseña ni códigos por teléfono, chat o redes sociales.</p>
            <p class="kt-suave" style="margin:0 0 12px;font-size:12px;line-height:18px;color:${C.tenue};">${MARCA.nombre} organiza tus finanzas personales. No es un banco: no guarda, mueve ni presta dinero.</p>
            <p class="kt-suave" style="margin:0;font-size:12px;line-height:18px;color:${C.tenue};">
              <a href="${LEGAL}/terminos" class="kt-enlace" style="color:${C.tenue};text-decoration:underline;">Términos de uso</a>
              &nbsp;·&nbsp;
              <a href="${LEGAL}/privacidad" class="kt-enlace" style="color:${C.tenue};text-decoration:underline;">Privacidad</a>
              <br>© ${MARCA.anio} ${MARCA.empresa}. ${MARCA.nombre} es un producto de ${MARCA.empresa}.
            </p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>
`;
}

// ------------------------------------------------------------------ correos

const PORQUE_CUENTA =
  'Te enviamos este correo a {{ .Email }} porque se pidió desde tu cuenta de Koontar.';

/**
 * Cada correo: el archivo, la plantilla de Supabase donde se pega, su asunto y su contenido.
 * `tipo` dice dónde va en config.toml: template (correo que pide algo) o notification (aviso).
 */
export const CORREOS = [
  {
    archivo: 'acceso.html',
    supabase: { tipo: 'template', clave: 'magic_link', panel: 'Magic Link' },
    asunto: 'Tu código para entrar a Koontar',
    preencabezado: 'Escribe este código en Koontar para entrar. Vence en una hora.',
    titulo: 'Tu código para entrar',
    cuerpo: [
      parrafo('Hola. Escribe este código en Koontar para entrar a tu cuenta.'),
      codigo(),
      parrafo('Vence en una hora y sirve una sola vez.', 'text-align:center;font-size:14px;'),
      aviso(
        '¿No fuiste tú?',
        'Puedes ignorar este correo: nadie entra a tu cuenta sin este código. No lo compartas con nadie.',
      ),
    ].join('\n'),
    porQue: PORQUE_CUENTA,
  },
  {
    archivo: 'confirmacion.html',
    supabase: { tipo: 'template', clave: 'confirmation', panel: 'Confirm signup' },
    asunto: 'Confirma tu correo en Koontar',
    preencabezado: 'Te damos la bienvenida. Confirma tu correo con este código.',
    titulo: 'Te damos la bienvenida a Koontar',
    cuerpo: [
      parrafo(
        'Gracias por crear tu cuenta. Escribe este código en Koontar para confirmar tu correo y empezar.',
      ),
      codigo(),
      parrafo('Vence en una hora y sirve una sola vez.', 'text-align:center;font-size:14px;'),
      parrafo(
        'Al entrar, te guiamos en pocos pasos para poner tus cuentas, tu quincena y lo que quieres lograr.',
        'margin-top:8px;',
      ),
      aviso(
        '¿No creaste una cuenta?',
        'Puedes ignorar este correo. Sin el código, la cuenta no se activa.',
      ),
    ].join('\n'),
    porQue:
      'Te enviamos este correo a {{ .Email }} porque se usó para crear una cuenta de Koontar.',
  },
  {
    archivo: 'cambio-correo.html',
    supabase: { tipo: 'template', clave: 'email_change', panel: 'Change Email Address' },
    asunto: 'Confirma tu nuevo correo en Koontar',
    preencabezado: 'Confirma el cambio del correo con el que entras a Koontar.',
    titulo: 'Confirma tu nuevo correo',
    cuerpo: [
      parrafo('Pediste cambiar el correo con el que entras a Koontar.'),
      datos([
        ['Correo actual', '{{ .Email }}'],
        ['Correo nuevo', '{{ .NewEmail }}'],
      ]),
      parrafo('Para terminar, confirma el cambio con este botón:'),
      boton('Confirmar el cambio', '{{ .ConfirmationURL }}'),
      enlaceDeRespaldo('{{ .ConfirmationURL }}'),
      aviso(
        '¿No pediste este cambio?',
        'No toques el botón. Entra a Koontar, cambia tu contraseña en Ajustes &gt; Seguridad y escríbenos.',
      ),
    ].join('\n'),
    porQue: PORQUE_CUENTA,
  },
  {
    archivo: 'recuperar.html',
    supabase: { tipo: 'template', clave: 'recovery', panel: 'Reset Password' },
    asunto: 'Tu código para cambiar la contraseña de Koontar',
    preencabezado: 'Usa este código para poner una contraseña nueva. Vence en una hora.',
    titulo: 'Cambia tu contraseña',
    cuerpo: [
      parrafo('Escribe este código en Koontar para poner una contraseña nueva.'),
      codigo(),
      parrafo('Vence en una hora y sirve una sola vez.', 'text-align:center;font-size:14px;'),
      aviso(
        '¿No lo pediste?',
        'Ignora este correo: tu contraseña sigue igual y tu cuenta, segura.',
      ),
    ].join('\n'),
    porQue: PORQUE_CUENTA,
  },
  {
    archivo: 'reautenticacion.html',
    supabase: { tipo: 'template', clave: 'reauthentication', panel: 'Reauthentication' },
    asunto: 'Confirma que eres tú en Koontar',
    preencabezado: 'Confirma el cambio que pediste con este código.',
    titulo: 'Confirma que eres tú',
    cuerpo: [
      parrafo(
        'Para proteger tu cuenta, escribe este código en Koontar y confirma el cambio que pediste.',
      ),
      codigo(),
      parrafo('Vence en una hora y sirve una sola vez.', 'text-align:center;font-size:14px;'),
      aviso(
        '¿No pediste ningún cambio?',
        'Ignora este correo y cambia tu contraseña en Ajustes &gt; Seguridad.',
      ),
    ].join('\n'),
    porQue: PORQUE_CUENTA,
  },
  {
    archivo: 'aviso-contrasena.html',
    supabase: { tipo: 'notification', clave: 'password_changed', panel: 'Password changed' },
    asunto: 'Cambiaste la contraseña de Koontar',
    preencabezado: 'La contraseña de tu cuenta se cambió. Si fuiste tú, no hace falta hacer nada.',
    titulo: 'Tu contraseña se cambió',
    cuerpo: [
      parrafo('La contraseña de tu cuenta de Koontar se acaba de cambiar.'),
      datos([['Cuenta', '{{ .Email }}']]),
      parrafo('Si fuiste tú, no tienes que hacer nada.'),
      aviso(
        '¿No fuiste tú?',
        `Escríbenos enseguida a <a href="mailto:${MARCA.soporte}" style="color:inherit;text-decoration:underline;">${MARCA.soporte}</a> para proteger tu cuenta.`,
      ),
    ].join('\n'),
    porQue:
      'Te enviamos este aviso a {{ .Email }} porque cambió algo importante en tu cuenta de Koontar.',
  },
  {
    archivo: 'aviso-correo.html',
    supabase: { tipo: 'notification', clave: 'email_changed', panel: 'Email address changed' },
    asunto: 'Cambiaste el correo de Koontar',
    preencabezado: 'El correo con el que entras a Koontar cambió.',
    titulo: 'El correo de tu cuenta cambió',
    cuerpo: [
      parrafo('El correo con el que entras a Koontar se acaba de cambiar.'),
      datos([
        ['Correo anterior', '{{ .OldEmail }}'],
        ['Correo nuevo', '{{ .Email }}'],
      ]),
      parrafo('Si fuiste tú, no tienes que hacer nada.'),
      aviso(
        '¿No fuiste tú?',
        `Escríbenos enseguida a <a href="mailto:${MARCA.soporte}" style="color:inherit;text-decoration:underline;">${MARCA.soporte}</a> para recuperar tu cuenta.`,
      ),
    ].join('\n'),
    porQue: 'Te enviamos este aviso porque cambió el correo de tu cuenta de Koontar.',
  },
];

// ------------------------------------------------------------------ salida

const comprobar = process.argv.includes('--comprobar');
let desfasados = 0;
for (const c of CORREOS) {
  const html = pagina(c);
  const ruta = join(destino, c.archivo);
  if (comprobar) {
    let actual = '';
    try {
      actual = readFileSync(ruta, 'utf8');
    } catch {
      // falta el archivo
    }
    if (actual !== html) {
      console.error(`Desactualizado: supabase/templates/${c.archivo}`);
      desfasados += 1;
    }
  } else {
    writeFileSync(ruta, html);
  }
}
if (comprobar && desfasados) {
  console.error('Corre: node scripts/correos.mjs');
  process.exit(1);
}
if (!comprobar) console.log(`${CORREOS.length} correos escritos en supabase/templates/`);
