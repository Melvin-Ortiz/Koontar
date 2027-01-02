# La web en Cloudflare

Koontar en la web son archivos fijos y una función pequeña, `/api/tasa`. En Cloudflare Workers los
archivos no cuestan ni tienen tope de visitas, y la función cabe en los 100,000 pedidos diarios
gratis. Por qué se muda: [decisiones.md](decisiones.md) 38.

## Qué hay en el repositorio

| Archivo                  | Qué hace                                                                  |
| ------------------------ | ------------------------------------------------------------------------- |
| `wrangler.jsonc`         | Qué se publica y cómo se abren las pantallas                              |
| `cloudflare/worker.mjs`  | `/api/tasa`, y un 404 para el trozo de una versión vieja                  |
| `scripts/cabeceras.mjs`  | Escribe `_headers` desde `vercel.json`: las reglas viven en un solo sitio |
| `npm run web:cloudflare` | Exporta la web y escribe `_headers`                                       |

Para verla igual que en Cloudflare: `npm run web:cloudflare` y `npx wrangler dev`.

## Pasos de la mudanza

Vercel sigue publicando hasta el último paso, así que se puede volver atrás en cualquier momento.
El dominio se compró el 2 de enero de 2027 y los pasos 1 a 5 se hicieron ese mismo día.

1. **Melvin:** crear la cuenta en cloudflare.com (hecha el 2 de enero de 2027, con el correo de
   Koontar), poner la verificación en dos pasos y comprar
   `koontar.com` en Domain Registration. La renovación automática viene encendida: cobra unos 30
   días antes de vencer y no hay devolución.
2. **Técnico:** Workers & Pages > Create > Import a repository > `Koontar`. Comando para compilar
   `npm run web:cloudflare`; para publicar, `npx wrangler deploy`. En las variables para compilar,
   `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, las mismas de Vercel. Las
   dos son públicas: van dentro de la app. También `NODE_VERSION` en `22`, la misma de la CI.
   La rama de producción (Settings > Builds) es `main`.
3. **Técnico:** probar la dirección `workers.dev`: entrar, `/api/tasa`, abrir sin internet, leer
   una foto (los archivos `.mjs`, `.wasm` y `.onnx` de `/lector/letras/`) y las cabeceras.
4. **Técnico:** `koontar.com` se conecta solo al publicar (`routes` en `wrangler.jsonc`).
   `www.koontar.com` no va al Worker, porque instalada desde ahí sería otra app con otra sesión:
   lleva un registro DNS `AAAA` a `100::` con proxy y una regla de redirección (Rules > Redirect
   Rules) a `https://koontar.com`.
5. **Técnico:** Supabase > Authentication > URL Configuration: `https://koontar.com`, y volver a
   publicar la función `notificar`, que lleva la dirección en `logica.ts`. Las demás funciones no
   miran el dominio. Quien tenga la app instalada o las notificaciones puestas desde la dirección vieja la instala y
   las activa de nuevo.
6. **Técnico:** correo. Resend da sus registros y se copian en DNS de Cloudflare
   ([correo-y-dominio.md](correo-y-dominio.md) 3). Para recibir en `soporte@koontar.com`, Email
   Routing hacia el correo de Koontar: es gratis.
7. **Los dos:** con todo comprobado una semana, desconectar el proyecto de Vercel y quitar
   `vercel.json` y `api/`. Antes hay que mover las cabeceras a `scripts/cabeceras.mjs` y la lógica
   de la tasa a `cloudflare/`.
