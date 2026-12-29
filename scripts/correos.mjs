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
  fondo: '#ECF0F7',
  superficie: '#FFFFFF',
  texto: '#0C1222',
  suave: '#3F495C',
  tenue: '#515B6F',
  borde: '#D5DCE8',
  primario: '#0A4BD4',
  accion: '#0C1222',
  control: '#E3E9F3',
  tinta: '#0A1024',
  o: {
    fondo: '#0F1626',
    superficie: '#1B2539',
    texto: '#F1F4FA',
    suave: '#C3CCDC',
    borde: '#33415E',
    primario: '#8FB6FF',
    accion: '#E9EEF8',
    sobreAccion: '#0C1222',
    control: '#29354E',
    tinta: '#1D3590',
  },
};

// La letra de la app. Apple Mail y iOS la cargan; Gmail y Outlook usan la del sistema.
const FUENTE =
  "'Hanken Grotesk', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
const MONO = "'SF Mono', SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace";

// ------------------------------------------------------------------ piezas

const parrafo = (html, extra = '') =>
  `<p class="kt-suave" style="margin:0 0 20px;font-size:17px;line-height:25px;color:${C.suave};${extra}">${html}</p>`;

/** El código, grande: es lo único que hay que ver. */
const codigo = () => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 10px;">
  <tr>
    <td align="center" class="kt-codigo" style="background:${C.control};border-radius:18px;padding:26px 12px;">
      <span style="font-family:${MONO};font-size:40px;line-height:46px;font-weight:700;letter-spacing:10px;color:${C.texto};" class="kt-texto">{{ .Token }}</span>
    </td>
  </tr>
</table>
${parrafo('Vence en una hora.', 'text-align:center;font-size:15px;line-height:21px;margin-bottom:0;')}`;

const boton = (etiqueta, url) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 20px;">
  <tr>
    <td align="center" class="kt-boton" style="border-radius:16px;background:${C.accion};">
      <a href="${url}" target="_blank" class="kt-boton-a" style="display:block;padding:17px 28px;font-family:${FUENTE};font-size:17px;line-height:22px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:16px;">${etiqueta}</a>
    </td>
  </tr>
</table>`;

const enlaceDeRespaldo = (url) =>
  parrafo(
    `¿No abre? Copia este enlace:<br><a href="${url}" style="color:${C.primario};word-break:break-all;" class="kt-enlace">${url}</a>`,
    'font-size:14px;line-height:20px;margin-bottom:0;',
  );

/** Qué hacer si no fue la persona: una línea bajo una raya, sin recuadro que asuste. */
const aviso = (titulo, texto) => `
<p class="kt-suave kt-borde" style="margin:26px 0 0;padding:20px 0 0;border-top:1px solid ${C.borde};font-size:15px;line-height:22px;color:${C.suave};"><strong class="kt-texto" style="color:${C.texto};">${titulo}</strong> ${texto}</p>`;

const datos = (filas) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;">
  ${filas
    .map(
      ([k, v]) => `<tr>
    <td style="padding:0 0 12px;font-size:17px;line-height:24px;color:${C.texto};font-weight:600;word-break:break-all;" class="kt-texto"><span class="kt-suave" style="display:block;font-size:14px;line-height:20px;font-weight:400;color:${C.tenue};">${k}</span>${v}</td>
  </tr>`,
    )
    .join('\n  ')}
</table>`;

const LEGAL = `${MARCA.sitio}/legal`;

function pagina({ asunto, preencabezado, titulo, cuerpo }) {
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
<link href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;600;700&display=swap" rel="stylesheet">
<style>
  body { margin:0; padding:0; width:100% !important; -webkit-text-size-adjust:100%; }
  img { border:0; outline:none; text-decoration:none; }
  a { text-decoration:none; }
  @media (max-width:520px) {
    .kt-dentro { padding:30px 22px 32px !important; }
    .kt-banda { padding:24px 22px !important; }
  }
  @media (prefers-color-scheme: dark) {
    .kt-fondo { background:${C.o.fondo} !important; }
    .kt-tarjeta { background:${C.o.superficie} !important; }
    .kt-banda { background:${C.o.tinta} !important; }
    .kt-texto, .kt-titulo { color:${C.o.texto} !important; }
    .kt-suave { color:${C.o.suave} !important; }
    .kt-borde { border-color:${C.o.borde} !important; }
    .kt-codigo { background:${C.o.control} !important; }
    .kt-boton { background:${C.o.accion} !important; }
    .kt-boton-a { color:${C.o.sobreAccion} !important; }
    .kt-enlace { color:${C.o.primario} !important; }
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
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="kt-tarjeta" style="max-width:500px;background:${C.superficie};border-radius:26px;overflow:hidden;">
        <tr>
          <td class="kt-banda" style="background:${C.tinta};padding:28px 36px;">
            <a href="${MARCA.sitio}" target="_blank" style="display:inline-block;">
              <img src="${MARCA.logo.oscuro}" width="${MARCA.logo.ancho}" height="${MARCA.logo.alto}" alt="${MARCA.nombre}" style="display:block;width:${MARCA.logo.ancho}px;height:auto;font-family:${FUENTE};font-size:26px;font-weight:700;color:#FFFFFF;">
            </a>
          </td>
        </tr>
        <tr>
          <td class="kt-dentro" style="padding:36px 36px 38px;">
            <h1 class="kt-titulo" style="margin:0 0 10px;font-size:29px;line-height:35px;font-weight:700;letter-spacing:-0.5px;color:${C.texto};">${titulo}</h1>
            ${cuerpo}
          </td>
        </tr>
      </table>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:500px;">
        <tr>
          <td align="center" style="padding:24px 16px 0;">
            <p class="kt-suave" style="margin:0 0 10px;font-size:14px;line-height:21px;color:${C.suave};">Nunca te pedimos tu contraseña ni tus códigos.<br>¿Dudas? <a href="mailto:${MARCA.soporte}" class="kt-enlace" style="color:${C.primario};">${MARCA.soporte}</a></p>
            <p class="kt-suave" style="margin:0;font-size:13px;line-height:20px;color:${C.tenue};">
              Para {{ .Email }}<br>
              <a href="${LEGAL}/terminos" class="kt-suave" style="color:${C.tenue};text-decoration:underline;">Términos</a>
              &nbsp;·&nbsp;
              <a href="${LEGAL}/privacidad" class="kt-suave" style="color:${C.tenue};text-decoration:underline;">Privacidad</a>
              &nbsp;·&nbsp; © ${MARCA.anio} ${MARCA.empresa}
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

/**
 * Cada correo: el archivo, la plantilla de Supabase donde se pega, su asunto y su contenido.
 * `tipo` dice dónde va en config.toml: template (correo que pide algo) o notification (aviso).
 */
export const CORREOS = [
  {
    archivo: 'acceso.html',
    supabase: { tipo: 'template', clave: 'magic_link', panel: 'Magic Link' },
    asunto: 'Tu código para entrar a Koontar',
    preencabezado: 'Escríbelo en Koontar. Vence en una hora.',
    titulo: 'Tu código para entrar',
    cuerpo: [
      codigo(),
      aviso('¿No fuiste tú?', 'Ignora este correo y no compartas el código.'),
    ].join('\n'),
  },
  {
    archivo: 'confirmacion.html',
    supabase: { tipo: 'template', clave: 'confirmation', panel: 'Confirm signup' },
    asunto: 'Confirma tu correo en Koontar',
    preencabezado: 'Escribe este código en Koontar y empieza.',
    titulo: 'Te damos la bienvenida',
    cuerpo: [
      parrafo('Escribe este código en Koontar y empieza.'),
      codigo(),
      aviso('¿No creaste una cuenta?', 'Ignora este correo: sin el código no se activa.'),
    ].join('\n'),
  },
  {
    archivo: 'cambio-correo.html',
    supabase: { tipo: 'template', clave: 'email_change', panel: 'Change Email Address' },
    asunto: 'Confirma tu nuevo correo en Koontar',
    preencabezado: 'Falta un toque para terminar el cambio.',
    titulo: 'Confirma tu nuevo correo',
    cuerpo: [
      datos([
        ['Ahora', '{{ .Email }}'],
        ['Nuevo', '{{ .NewEmail }}'],
      ]),
      boton('Confirmar el cambio', '{{ .ConfirmationURL }}'),
      enlaceDeRespaldo('{{ .ConfirmationURL }}'),
      aviso(
        '¿No lo pediste?',
        'No toques el botón y cambia tu contraseña en Ajustes &gt; Seguridad.',
      ),
    ].join('\n'),
  },
  {
    archivo: 'recuperar.html',
    supabase: { tipo: 'template', clave: 'recovery', panel: 'Reset Password' },
    asunto: 'Tu código para cambiar la contraseña de Koontar',
    preencabezado: 'Escríbelo en Koontar. Vence en una hora.',
    titulo: 'Cambia tu contraseña',
    cuerpo: [
      parrafo('Escribe este código en Koontar y pon una nueva.'),
      codigo(),
      aviso('¿No lo pediste?', 'Ignora este correo: tu contraseña sigue igual.'),
    ].join('\n'),
  },
  {
    archivo: 'reautenticacion.html',
    supabase: { tipo: 'template', clave: 'reauthentication', panel: 'Reauthentication' },
    asunto: 'Confirma que eres tú en Koontar',
    preencabezado: 'Escríbelo en Koontar para seguir.',
    titulo: 'Confirma que eres tú',
    cuerpo: [
      parrafo('Escribe este código en Koontar para seguir.'),
      codigo(),
      aviso('¿No pediste ningún cambio?', 'Cambia tu contraseña en Ajustes &gt; Seguridad.'),
    ].join('\n'),
  },
  {
    archivo: 'aviso-contrasena.html',
    supabase: { tipo: 'notification', clave: 'password_changed', panel: 'Password changed' },
    asunto: 'Cambiaste la contraseña de Koontar',
    preencabezado: '¿Fuiste tú? No tienes que hacer nada.',
    titulo: 'Tu contraseña cambió',
    cuerpo: [
      parrafo('¿Fuiste tú? No tienes que hacer nada.', 'margin-bottom:0;'),
      aviso(
        '¿No fuiste tú?',
        `<a href="mailto:${MARCA.soporte}" class="kt-enlace" style="color:${C.primario};">Escríbenos</a> ahora y la protegemos.`,
      ),
    ].join('\n'),
  },
  {
    archivo: 'aviso-correo.html',
    supabase: { tipo: 'notification', clave: 'email_changed', panel: 'Email address changed' },
    asunto: 'Cambiaste el correo de Koontar',
    preencabezado: '¿Fuiste tú? No tienes que hacer nada.',
    titulo: 'Tu correo cambió',
    cuerpo: [
      datos([
        ['Antes', '{{ .OldEmail }}'],
        ['Ahora', '{{ .Email }}'],
      ]),
      parrafo('¿Fuiste tú? No tienes que hacer nada.', 'margin-bottom:0;'),
      aviso(
        '¿No fuiste tú?',
        `<a href="mailto:${MARCA.soporte}" class="kt-enlace" style="color:${C.primario};">Escríbenos</a> ahora y la protegemos.`,
      ),
    ].join('\n'),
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
