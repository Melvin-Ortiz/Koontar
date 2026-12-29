# Avisos del banco por correo

La persona crea su dirección en **Ajustes → Avisos del banco** y reenvía allí los correos de
consumo de su banco. Llegan a Inicio ya convertidos en movimientos, listos para guardar.

Pegar un aviso en "Anótalo por mí" funciona sin nada de esto.

## Cómo se enciende

Primero va el dominio y Resend, como dice [correo-y-dominio.md](correo-y-dominio.md). Después:

1. Tener un dominio propio y, en Resend, agregar `avisos.<dominio>` con recepción encendida.
   Resend muestra el registro MX que va en el DNS.
2. Desplegar la función: `supabase functions deploy correo --no-verify-jwt`.
3. En Resend, crear un webhook `email.received` hacia
   `https://<proyecto>.supabase.co/functions/v1/correo`.
4. Guardar los secretos de la función: `RESEND_API_KEY` y `RESEND_WEBHOOK_SECRET`.
5. Añadir a la política de privacidad que los avisos reenviados pasan por Resend.
6. En Vercel, poner `EXPO_PUBLIC_BUZON_DOMINIO=avisos.<dominio>` y volver a publicar.

Sin el paso 6 la pantalla no aparece.

## Qué se guarda

- Un correo con un código de seguridad se descarta sin guardarlo.
- De los demás se guarda el asunto y el texto hasta que la persona los revisa, o 30 días.
- La dirección es secreta. Si se filtra, se cierra y se crea otra: la vieja deja de recibir.
