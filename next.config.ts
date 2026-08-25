import type { NextConfig } from "next";
import withSerwistInit from "@serwist/next";

// `@serwist/next` v9 integra vía plugin de webpack y no soporta Turbopack
// todavía (serwist/serwist#54). Por eso `npm run build` pasa `--webpack`:
// Next 16 mantiene webpack como opción de primera clase y el propio mensaje de
// error de Next sugiere ese flag. `next dev` sigue con Turbopack, donde el SW
// está desactivado de todas formas. Aquí solo se silencia el aviso, ya que la
// decisión está tomada conscientemente.
process.env.SERWIST_SUPPRESS_TURBOPACK_WARNING = "1";

/**
 * El service worker solo se compila para producción. En desarrollo un SW activo
 * sirve assets rancios y hace perder horas persiguiendo cambios que sí se
 * guardaron pero no se ven.
 */
const withSerwist = withSerwistInit({
  swSrc: "src/app/sw.ts",
  swDest: "public/sw.js",
  disable: process.env.NODE_ENV === "development",
  // El SW se registra desde <RegistroServiceWorker/>, no automáticamente, para
  // controlar el momento exacto y poder reaccionar a las actualizaciones.
  register: false,
  reloadOnOnline: true,

  // Nada de `public/` entra al precaché, a propósito. El precaché se descarga
  // ENTERO al instalar el SW, muchas veces con datos móviles: meter ahí los
  // logos, los 15 iconos y las capturas del manifiesto serían cientos de KB
  // que el usuario paga por adelantado para ver una pantalla de "sin conexión".
  // Esos assets los sirve la regla `koontar-imagenes` (StaleWhileRevalidate) la
  // primera vez que de verdad se piden, y el icono de la app ya lo guarda el
  // sistema operativo al instalar.
  globPublicPatterns: [],

  additionalPrecacheEntries: [
    // El fallback offline TIENE que estar precacheado: sin red no hay forma de
    // ir a buscarlo, y sin él una navegación sin conexión muestra el error
    // genérico del navegador en vez de nuestra pantalla.
    { url: "/sin-conexion", revision: null },
  ],

  manifestTransforms: [
    // En Windows, el globbing de `public/` devuelve rutas con `\` y acaban
    // literalmente dentro del manifiesto ('/icons\\icon-192.png'). Esas URLs
    // dan 404 y, como el precaché es todo-o-nada, la instalación COMPLETA del
    // service worker falla — la PWA queda inservible. En Linux (Vercel) no
    // ocurre, así que es un fallo que solo se ve construyendo en local.
    async (entradas) => ({
      manifest: entradas.map((e) => ({ ...e, url: e.url.replace(/\\/g, "/") })),
      warnings: [],
    }),
  ],
});

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        // El navegador debe revalidar el SW en cada carga; si lo cachea, un
        // deploy nuevo puede tardar días en llegar a un usuario.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        source: "/manifest.webmanifest",
        headers: [{ key: "Cache-Control", value: "public, max-age=3600" }],
      },
    ];
  },
};

export default withSerwist(nextConfig);
