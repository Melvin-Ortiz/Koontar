# Dominio koontar.com y correos de acceso (Resend)

Estado al 28 de diciembre de 2026: la compra de **koontar.com** quedó para el 30 de diciembre
(Vercel, US$11.90 al año, renueva igual). Hasta entonces, Supabase manda los códigos con su
servidor de prueba, que solo entrega unos pocos por hora y casi siempre cae en spam. Por eso el
registro con código todavía no sirve para personas reales.

Todo lo que no exige pagar ni abrir cuentas ya está hecho:

- Siete correos en español en `supabase/templates/`, generados desde una sola plantilla con
  `npm run correos` (`scripts/correos.mjs`). Llevan el logo, el cuerpo, la firma "El equipo de
  Koontar", la ayuda de soporte, el aviso de seguridad y el pie legal, y se ven bien en
  teléfono y escritorio, en claro y oscuro.
- El logo de los correos vive en `apps/app/public/correo/` (`logo-claro.png` y
  `logo-oscuro.png`) y se sirve desde `https://koontar.com/correo/`. Para cambiar el logo, se
  reemplazan esos dos archivos con el mismo nombre; si cambia el nombre o el dominio, se edita
  solo `MARCA` en `scripts/correos.mjs` y se corre `npm run correos`.
- La CI falla si alguien edita un HTML a mano sin pasar por el generador.
- `supabase/config.toml` los usa en local, con sus asuntos.

Lo que todavía no lleva el pie porque no consta en ningún lado: dirección postal, teléfono, RNC
o razón social. Si se agregan, van en `MARCA` y salen en todos los correos a la vez.

## Pasos el día de la compra

Cada paso dice quién lo hace. Ninguna clave se escribe en el chat ni en el repositorio.

### 1. Comprar el dominio (Melvin)

En Vercel, equipo _melvin-ortiz's projects_ > Domains > buscar `koontar.com` > comprarlo. El pago
es suyo. Dejar activada la renovación automática.

### 2. Apuntar el dominio a la app

Vercel > proyecto `koontar` > Settings > Domains:

1. Agregar `koontar.com` y `www.koontar.com`.
2. Elegir `koontar.com` como principal; `www` redirige a él.
3. `koontar.vercel.app` sigue funcionando.

### 3. Resend (cuenta: Melvin crea la cuenta e inicia sesión)

1. Crear la cuenta en resend.com con el correo de Koontar (info.koontar@gmail.com).
2. Domains > Add Domain > `koontar.com`, región **us-east-1** (la más cerca de Supabase, Ohio).
3. Resend muestra registros DNS (MX y TXT de `send`, DKIM `resend._domainkey`, y opcional DMARC).
   Copiarlos en Vercel > Domains > `koontar.com` > DNS Records, tal cual.
4. Agregar también un DMARC básico si Resend no lo pone:
   `_dmarc` TXT `v=DMARC1; p=none; rua=mailto:info.koontar@gmail.com`
5. Esperar a que Resend marque el dominio como _Verified_ (minutos, a veces una hora).
6. API Keys > Create API Key, permiso **Sending access**, solo para `koontar.com`.
   Melvin la pega directo en Supabase (paso 4) y no la comparte.

### 4. Supabase: enviar con Resend

Proyecto Koontar (ref `mecrhqjggybmwmmvrjkl`) > Authentication > Emails > SMTP Settings:

| Campo              | Valor                                  |
| ------------------ | -------------------------------------- |
| Enable custom SMTP | sí                                     |
| Sender email       | `no-responder@koontar.com`             |
| Sender name        | `Koontar`                              |
| Host               | `smtp.resend.com`                      |
| Port               | `465`                                  |
| Username           | `resend`                               |
| Password           | la clave del paso 3.6 (la pega Melvin) |
| Minimum interval   | 60 segundos                            |

Después, Authentication > Rate Limits: subir _emails per hour_ a 100 para empezar.

### 5. Supabase: textos en español

Authentication > Emails > Templates. En cada una, poner el asunto y pegar el HTML del archivo:

| Plantilla en Supabase | Asunto                                          | Archivo                                   |
| --------------------- | ----------------------------------------------- | ----------------------------------------- |
| Magic Link            | Tu código para entrar a Koontar                 | `supabase/templates/acceso.html`          |
| Confirm signup        | Confirma tu correo en Koontar                   | `supabase/templates/confirmacion.html`    |
| Change Email Address  | Confirma tu nuevo correo en Koontar             | `supabase/templates/cambio-correo.html`   |
| Reset Password        | Tu código para cambiar la contraseña de Koontar | `supabase/templates/recuperar.html`       |
| Reauthentication      | Confirma que eres tú en Koontar                 | `supabase/templates/reautenticacion.html` |

Authentication > Emails > Security notifications (avisos de seguridad). Activar estos dos y
pegar su HTML:

| Aviso en Supabase     | Asunto                             | Archivo                                    |
| --------------------- | ---------------------------------- | ------------------------------------------ |
| Password changed      | Cambiaste la contraseña de Koontar | `supabase/templates/aviso-contrasena.html` |
| Email address changed | Cambiaste el correo de Koontar     | `supabase/templates/aviso-correo.html`     |

La app entra con el código (`{{ .Token }}`), no con un enlace. Solo el cambio de correo usa
enlace (`{{ .ConfirmationURL }}`). La plantilla "Invite user" no se usa: Koontar no invita por
correo.

### 6. Supabase: direcciones de la app

Authentication > URL Configuration:

- Site URL: `https://koontar.com`
- Redirect URLs: `https://koontar.com/**`, `https://www.koontar.com/**`,
  `https://koontar.vercel.app/**`, `koontar://**`

Sin esto, el enlace del cambio de correo lleva a una dirección vieja.

### 7. Correo de soporte

La app y los textos legales dicen `soporte@koontar.com`. Opciones sin costo: reenvío de correo
del registrador o de Cloudflare Email Routing hacia info.koontar@gmail.com. Resend solo envía, no
recibe.

### 8. Probar en vivo

Con cuentas nuevas reales (Gmail y Outlook), en teléfono, tableta y escritorio:

1. Registro con código: llega en menos de un minuto, en español, en la bandeja de entrada.
2. Entrar con código y con contraseña.
3. Cambiar el correo desde Ajustes > Seguridad y confirmar con el enlace.
4. Revisar el correo en tema claro y oscuro del cliente de correo.
5. Mirar en Resend > Emails que todo salió _Delivered_.
