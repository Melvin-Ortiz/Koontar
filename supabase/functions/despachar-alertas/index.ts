/**
 * Despachador de alertas: envía por push y por correo lo que el evaluador SQL
 * dejó en `alertas_generadas`.
 *
 * ── Por qué una Edge Function y no SQL ───────────────────────────────────
 *
 * El evaluador vive en Postgres porque razona sobre los datos. El ENVÍO no:
 * Web Push exige firmar un JWT con ECDSA P-256 y cifrar el payload (RFC 8291),
 * y el correo exige una llamada HTTP a Resend. Meter criptografía y HTTP dentro
 * de plpgsql sería posible y sería una mala idea.
 *
 * ── Qué hace falta para que funcione ─────────────────────────────────────
 *
 * Variables de entorno (Supabase → Edge Functions → Secrets):
 *
 *   SUPABASE_URL                 ya la inyecta Supabase
 *   SUPABASE_SERVICE_ROLE_KEY    ya la inyecta Supabase
 *   VAPID_PUBLIC_KEY             `node scripts/generar-vapid.mjs`
 *   VAPID_PRIVATE_KEY            idem
 *   VAPID_SUBJECT                'mailto:hola@tudominio.com'
 *   RESEND_API_KEY               cuenta de Resend
 *   CORREO_REMITENTE             'Koontar <avisos@tudominio.com>'
 *
 * El push funciona HOY: no depende de ningún dominio. El correo queda en
 * espera de que el dominio esté comprado y verificado en Resend — sin
 * `RESEND_API_KEY` esta función NO falla, se salta el canal de correo y deja
 * las alertas marcadas como pendientes de envío. Es deliberado: que falte el
 * dominio no puede impedir que lleguen las notificaciones al teléfono.
 */

import { createClient } from "jsr:@supabase/supabase-js@2";

/**
 * Los secretos del despacho, leídos de Vault al arrancar la petición.
 *
 * ── Por qué Vault y no `Deno.env` ─────────────────────────────────────────
 *
 * Los secretos de Edge Function solo se escriben con el CLI autenticado o desde
 * el panel, así que poner en marcha las notificaciones exigía copiar una clave
 * privada VAPID a mano. Una clave privada que pasa por la terminal y el
 * portapapeles es una clave privada que se filtra.
 *
 * Vault ya guardaba `service_role_key` y `url_proyecto`, y se escribe por la
 * conexión de Postgres. Mover aquí el resto no añade un almacén: quita uno, y
 * deja la configuración entera en un sitio al que se llega con SQL.
 *
 * `Deno.env` se mantiene como RESPALDO para que un despliegue que ya tuviera
 * los secretos puestos a la antigua siga funcionando sin tocar nada.
 */
type Secretos = Record<string, string | undefined>;

const NOMBRES = [
  "vapid_public_key",
  "vapid_private_key",
  "vapid_subject",
  "resend_api_key",
  "correo_remitente",
] as const;

/** `vapid_private_key` → `VAPID_PRIVATE_KEY`. */
const comoVariable = (nombre: string) => nombre.toUpperCase();

/**
 * Lo único que `cargarSecretos` necesita del cliente: invocar una RPC.
 *
 * Se declara así y no como `ReturnType<typeof createClient>` porque ese tipo
 * arrastra cinco parámetros genéricos que no coinciden entre la instancia real
 * y la inferida, y el error resultante habla de `PostgrestVersion` en vez de
 * de lo que pasa. Pedir solo lo que se usa es más honesto y no se rompe cuando
 * supabase-js cambie sus genéricos.
 */
interface ClienteRpc {
  rpc(nombre: string, argumentos: Record<string, unknown>): Promise<{ data: unknown }>;
}

async function cargarSecretos(supabase: ClienteRpc): Promise<Secretos> {
  const secretos: Secretos = {};

  for (const nombre of NOMBRES) {
    const { data } = await supabase.rpc("fn_secreto_despacho", { p_nombre: nombre });
    // Vault primero, variable de entorno después. Si no hay ninguna, queda
    // `undefined` y el canal correspondiente se salta sin romper el resto.
    secretos[nombre] = (data as string | null) ?? Deno.env.get(comoVariable(nombre)) ?? undefined;
  }

  return secretos;
}

// ── Utilidades de base64url ──────────────────────────────────────────────

function base64UrlADatos(texto: string): Uint8Array {
  const normalizado = texto.replace(/-/g, "+").replace(/_/g, "/");
  const relleno = normalizado.padEnd(
    normalizado.length + ((4 - (normalizado.length % 4)) % 4),
    "=",
  );
  const binario = atob(relleno);
  return Uint8Array.from(binario, (c) => c.charCodeAt(0));
}

function datosABase64Url(datos: ArrayBuffer | Uint8Array): string {
  const bytes = datos instanceof Uint8Array ? datos : new Uint8Array(datos);
  let binario = "";
  for (const b of bytes) binario += String.fromCharCode(b);
  return btoa(binario).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function concatenar(...partes: Uint8Array[]): Uint8Array {
  const total = partes.reduce((n, p) => n + p.length, 0);
  const salida = new Uint8Array(total);
  let offset = 0;
  for (const p of partes) {
    salida.set(p, offset);
    offset += p.length;
  }
  return salida;
}

// ── VAPID (RFC 8292): identifica al servidor ante el push service ────────

async function importarClavePrivadaVapid(privadaB64: string, publicaB64: string) {
  const d = base64UrlADatos(privadaB64);
  const pub = base64UrlADatos(publicaB64); // 65 bytes, formato sin comprimir 0x04||X||Y

  const jwk: JsonWebKey = {
    kty: "EC",
    crv: "P-256",
    d: datosABase64Url(d),
    x: datosABase64Url(pub.slice(1, 33)),
    y: datosABase64Url(pub.slice(33, 65)),
    ext: true,
  };

  return crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
}

async function cabeceraVapid(endpoint: string, secretos: Secretos): Promise<string> {
  const publica = secretos.vapid_public_key!;
  const privada = secretos.vapid_private_key!;
  const sujeto = secretos.vapid_subject ?? "mailto:soporte@koontar.app";

  const origen = new URL(endpoint).origin;
  const cabecera = { typ: "JWT", alg: "ES256" };
  const cuerpo = {
    aud: origen,
    // 12 horas. El máximo que admite la especificación es 24; se usa la mitad
    // para que un reloj desfasado en el push service no invalide el token.
    exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
    sub: sujeto,
  };

  const sinFirmar =
    `${datosABase64Url(new TextEncoder().encode(JSON.stringify(cabecera)))}.` +
    `${datosABase64Url(new TextEncoder().encode(JSON.stringify(cuerpo)))}`;

  const clave = await importarClavePrivadaVapid(privada, publica);
  const firma = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    clave,
    new TextEncoder().encode(sinFirmar),
  );

  return `vapid t=${sinFirmar}.${datosABase64Url(firma)}, k=${publica}`;
}

// ── Cifrado del payload (RFC 8291, aes128gcm) ────────────────────────────

async function hkdf(
  sal: Uint8Array,
  material: Uint8Array,
  info: Uint8Array,
  longitud: number,
): Promise<Uint8Array> {
  const clave = await crypto.subtle.importKey("raw", material, "HKDF", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt: sal, info },
    clave,
    longitud * 8,
  );
  return new Uint8Array(bits);
}

/**
 * Cifra el mensaje para una suscripción concreta.
 *
 * Se implementa a mano porque las librerías de Web Push del ecosistema Node no
 * corren en Deno Deploy sin polyfills de `crypto` de Node. Todo lo que usa aquí
 * es WebCrypto estándar.
 */
async function cifrarPayload(
  textoPlano: string,
  p256dhB64: string,
  authB64: string,
): Promise<Uint8Array> {
  const clienteP256dh = base64UrlADatos(p256dhB64);
  const clienteAuth = base64UrlADatos(authB64);

  // Par efímero del servidor para este único mensaje.
  const efimero = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"],
  );
  const efimeraPublica = new Uint8Array(
    await crypto.subtle.exportKey("raw", efimero.publicKey),
  );

  const clienteClave = await crypto.subtle.importKey(
    "raw",
    clienteP256dh,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );

  const compartido = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "ECDH", public: clienteClave },
      efimero.privateKey,
      256,
    ),
  );

  // PRK del secreto compartido, ligado a las dos claves públicas.
  const infoIkm = concatenar(
    new TextEncoder().encode("WebPush: info\0"),
    clienteP256dh,
    efimeraPublica,
  );
  const ikm = await hkdf(clienteAuth, compartido, infoIkm, 32);

  const sal = crypto.getRandomValues(new Uint8Array(16));
  const claveContenido = await hkdf(
    sal,
    ikm,
    new TextEncoder().encode("Content-Encoding: aes128gcm\0"),
    16,
  );
  const nonce = await hkdf(
    sal,
    ikm,
    new TextEncoder().encode("Content-Encoding: nonce\0"),
    12,
  );

  const claveAes = await crypto.subtle.importKey("raw", claveContenido, "AES-GCM", false, [
    "encrypt",
  ]);

  // El relleno de aes128gcm exige un 0x02 al final del último registro.
  const contenido = concatenar(new TextEncoder().encode(textoPlano), new Uint8Array([2]));
  const cifrado = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, claveAes, contenido),
  );

  // Cabecera: salt(16) || rs(4, big-endian) || idlen(1) || clave pública(65)
  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, 4096);

  return concatenar(sal, rs, new Uint8Array([efimeraPublica.length]), efimeraPublica, cifrado);
}

interface Suscripcion {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

async function enviarPush(
  suscripcion: Suscripcion,
  payload: unknown,
  secretos: Secretos,
): Promise<{ ok: boolean; caducada: boolean; error?: string }> {
  try {
    const cuerpo = await cifrarPayload(
      JSON.stringify(payload),
      suscripcion.p256dh,
      suscripcion.auth,
    );

    const respuesta = await fetch(suscripcion.endpoint, {
      method: "POST",
      headers: {
        Authorization: await cabeceraVapid(suscripcion.endpoint, secretos),
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: "86400",
        Urgency: "normal",
      },
      body: cuerpo,
    });

    // 404/410 = el navegador desinstaló la PWA o revocó el permiso. No es un
    // fallo transitorio: reintentarlo cada noche para siempre no sirve de nada.
    if (respuesta.status === 404 || respuesta.status === 410) {
      return { ok: false, caducada: true };
    }

    if (!respuesta.ok) {
      return { ok: false, caducada: false, error: `${respuesta.status} ${await respuesta.text()}` };
    }

    return { ok: true, caducada: false };
  } catch (e) {
    return { ok: false, caducada: false, error: String(e) };
  }
}

// ── Correo (Resend) ──────────────────────────────────────────────────────

/**
 * Escapa texto para incrustarlo en HTML.
 *
 * ── Por qué hace falta ahora y antes no ──────────────────────────────────
 *
 * El título y el cuerpo de una alerta los componía SQL a partir de datos del
 * sistema: nombres de deuda, alias de tarjeta, nombres de categoría. Desde que
 * el evaluador es dirigido por reglas (`20260905003000`), la condición
 * `gasto_inusual` mete `movimientos.descripcion` —texto libre que escribe el
 * usuario— directamente en el cuerpo del aviso.
 *
 * En un espacio compartido eso significa que un miembro puede escribir la
 * descripción de un gasto y acabar inyectando HTML en el correo que recibe
 * otro. No es un XSS clásico (los clientes de correo no ejecutan JavaScript),
 * pero sí permite colar un `<a href>` con aspecto legítimo dentro de un correo
 * que viene del dominio de Koontar. Eso es phishing con nuestro sello encima.
 *
 * Se hace aquí y no en SQL a propósito: es una preocupación de la capa que
 * RENDERIZA. El canal in-app pasa por React, que ya escapa solo; solo el correo
 * concatena HTML a mano, y solo el correo necesita esto.
 */
function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function plantillaCorreo(titulo: string, cuerpo: string, ruta: string | null, sitio: string) {
  // Hex y tablas, no OKLCH ni flexbox: los clientes de correo no soportan CSS
  // moderno de forma fiable. Mismo criterio que la plantilla de confirmación
  // ya redactada en PENDIENTES.md.
  const enlace = ruta ? `${sitio}${ruta}` : sitio;
  return `<!DOCTYPE html>
<html><body style="margin:0;padding:0;background-color:#F4F6FB;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#F4F6FB;padding:32px 16px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:420px;background-color:#FFFFFF;border-radius:16px;overflow:hidden;">
<tr><td style="padding:28px 32px 4px 32px;text-align:center;">
<span style="font-size:20px;font-weight:800;color:#0F1E3D;letter-spacing:-0.3px;">Koontar</span>
</td></tr>
<tr><td style="padding:12px 32px 0 32px;">
<h1 style="margin:0;font-size:18px;font-weight:700;color:#0F1E3D;">${escaparHtml(titulo)}</h1>
</td></tr>
<tr><td style="padding:10px 32px 24px 32px;">
<p style="margin:0;font-size:14px;line-height:1.6;color:#5B6479;">${escaparHtml(cuerpo)}</p>
</td></tr>
<tr><td style="padding:0 32px 32px 32px;">
<a href="${enlace}" style="display:inline-block;background-color:#2554EB;color:#FFFFFF;font-size:15px;font-weight:700;text-decoration:none;padding:12px 28px;border-radius:999px;">Abrir Koontar</a>
</td></tr>
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:420px;">
<tr><td style="padding:18px 32px;text-align:center;">
<p style="margin:0;font-size:11px;color:#9AA2B4;">Puedes desactivar estos avisos en Configuración → Notificaciones.</p>
</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

async function enviarCorreo(
  destinatario: string,
  titulo: string,
  cuerpo: string,
  ruta: string | null,
  secretos: Secretos,
): Promise<{ ok: boolean; error?: string }> {
  const clave = secretos.resend_api_key;
  const remitente = secretos.correo_remitente;
  const sitio = Deno.env.get("SITE_URL") ?? "https://koontar.vercel.app";

  // Sin dominio verificado todavía: el canal se salta en silencio y la alerta
  // queda pendiente. No es un error — es el estado esperado hasta que el
  // dominio esté comprado.
  if (!clave || !remitente) {
    return { ok: false, error: "SMTP pendiente: falta RESEND_API_KEY o CORREO_REMITENTE" };
  }

  try {
    const respuesta = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${clave}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: remitente,
        to: [destinatario],
        subject: titulo,
        html: plantillaCorreo(titulo, cuerpo, ruta, sitio),
      }),
    });

    if (!respuesta.ok) {
      return { ok: false, error: `Resend ${respuesta.status}: ${await respuesta.text()}` };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

// ── Despacho ─────────────────────────────────────────────────────────────

Deno.serve(async (peticion) => {
  // Solo invocable con la service_role: esta función lee alertas de TODOS los
  // espacios y salta RLS por diseño.
  const autorizacion = peticion.headers.get("Authorization") ?? "";
  const servicio = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  if (autorizacion !== `Bearer ${servicio}`) {
    return new Response("No autorizado", { status: 401 });
  }

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, servicio, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Una sola lectura de Vault por invocación, no una por alerta.
  //
  // El cast es necesario y tiene motivo: el cliente se crea sin los tipos
  // generados de la base, así que supabase-js no sabe que
  // `fn_secreto_despacho` existe y tipa sus argumentos como `undefined`.
  // Generar los tipos del esquema entero para una sola RPC sería el remedio
  // peor que la enfermedad.
  const secretos = await cargarSecretos(supabase as unknown as ClienteRpc);

  // Sin par VAPID no hay push posible. Se sale pronto y se dice por qué, en
  // vez de recorrer todas las alertas fallando una a una con un error de
  // cifrado que no apunta a la causa.
  if (!secretos.vapid_private_key || !secretos.vapid_public_key) {
    return Response.json(
      {
        error:
          "Faltan las claves VAPID. Genéralas con `node scripts/vapid-a-vault.cjs`: " +
          "se guardan en Vault y esta función las lee de ahí.",
      },
      { status: 503 },
    );
  }

  const { data: alertas } = await supabase
    .from("alertas_generadas")
    .select("id,espacio_id,codigo,severidad,titulo,cuerpo,ruta,canal,push_enviada_at,correo_enviado_at")
    .eq("estado", "activo")
    .is("push_enviada_at", null)
    // Solo lo reciente: reintentar una alerta de hace un mes no ayuda a nadie.
    .gte("created_at", new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString())
    .limit(200);

  let pushEnviados = 0;
  let correosEnviados = 0;
  const errores: string[] = [];

  for (const alerta of alertas ?? []) {
    // El canal lo decidió la REGLA que disparó el aviso y viajó con él hasta
    // aquí (`alertas_generadas.canal`, migración 20260905002000).
    //
    // Antes esto no existía: el despachador mandaba push a todo dispositivo
    // registrado del espacio, mirara el usuario lo que mirara. Los parámetros
    // `alertas.canal.in_app`, `.push` y `.correo` llevaban una fase entera
    // sembrados sin que ningún código los leyera, así que la única forma de no
    // recibir push era revocarle el permiso al navegador.
    //
    // El respaldo es `{in_app}` y no "todos": ante la duda, el canal que no
    // molesta. Un aviso de más en la campana no despierta a nadie a las 3 a.m.
    const canales: string[] = Array.isArray(alerta.canal) && alerta.canal.length > 0
      ? alerta.canal
      : ["in_app"];

    let suscripciones: Suscripcion[] = [];
    if (canales.includes("push")) {
      const { data } = await supabase
        .from("suscripciones_push")
        .select("id,endpoint,p256dh,auth")
        .eq("espacio_id", alerta.espacio_id)
        .eq("estado", "activo");
      suscripciones = (data ?? []) as Suscripcion[];
    }

    let algunPushOk = false;

    for (const s of suscripciones) {
      const res = await enviarPush(
        s,
        {
          titulo: alerta.titulo,
          cuerpo: alerta.cuerpo,
          ruta: alerta.ruta,
          alertaId: alerta.id,
          severidad: alerta.severidad,
        },
        secretos,
      );

      if (res.ok) {
        algunPushOk = true;
        pushEnviados++;
        await supabase
          .from("suscripciones_push")
          .update({ ultimo_envio_at: new Date().toISOString(), fallos_consecutivos: 0 })
          .eq("id", s.id);
      } else if (res.caducada) {
        // Se retira, no se reintenta: el dispositivo ya no existe.
        await supabase
          .from("suscripciones_push")
          .update({
            estado: "anulado",
            fecha_estado: new Date().toISOString(),
            motivo_estado: "Endpoint caducado (404/410)",
          })
          .eq("id", s.id);
      } else {
        errores.push(`push ${s.id}: ${res.error}`);
      }
    }

    // Correo: al propietario del espacio.
    let correoOk = false;
    let errorCorreo: string | undefined;

    const { data: miembro } = await supabase
      .from("espacio_miembros")
      .select("usuario_id")
      .eq("espacio_id", alerta.espacio_id)
      .eq("estado", "activo")
      .limit(1)
      .maybeSingle();

    if (canales.includes("correo") && miembro?.usuario_id && !alerta.correo_enviado_at) {
      const { data: usuario } = await supabase.auth.admin.getUserById(miembro.usuario_id);
      const correo = usuario?.user?.email;
      if (correo) {
        const res = await enviarCorreo(
          correo,
          alerta.titulo,
          alerta.cuerpo,
          alerta.ruta,
          secretos,
        );
        correoOk = res.ok;
        errorCorreo = res.error;
        if (res.ok) correosEnviados++;
      }
    }

    await supabase
      .from("alertas_generadas")
      .update({
        ...(algunPushOk ? { push_enviada_at: new Date().toISOString() } : {}),
        ...(correoOk ? { correo_enviado_at: new Date().toISOString() } : {}),
        ...(errorCorreo ? { error_envio: errorCorreo } : {}),
      })
      .eq("id", alerta.id);
  }

  return Response.json({
    alertas: alertas?.length ?? 0,
    pushEnviados,
    correosEnviados,
    errores: errores.slice(0, 10),
  });
});
