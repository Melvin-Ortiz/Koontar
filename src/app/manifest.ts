import type { MetadataRoute } from "next";

/**
 * Manifest de la PWA. Next lo sirve en `/manifest.webmanifest`.
 *
 * Se usa la ruta tipada de Next en vez de un `.json` estático para que un
 * cambio de nombre de icono rompa el build en vez de romper la instalación en
 * silencio (un icono 404 hace que Android simplemente no ofrezca instalar).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Koontar — Finanzas personales",
    short_name: "Koontar",
    description:
      "Presupuestos, metas, deudas y patrimonio en un solo lugar. Cada decisión cuenta.",
    id: "/dashboard",

    // `start_url` apunta al dashboard, no a `/`: quien instaló la app ya se
    // registró. El middleware redirige a /login si la sesión expiró.
    start_url: "/dashboard",
    scope: "/",

    // `standalone` oculta la barra del navegador — es lo que hace que se sienta
    // una app y no una pestaña.
    display: "standalone",
    orientation: "portrait",

    // Ambos son `--background` del tema claro (oklch(0.972 0.005 250)) en sRGB.
    // `background_color` pinta la pantalla de arranque; si no coincide con el
    // fondo real, el lanzamiento parpadea. `theme_color` pinta la barra de
    // estado y debe igualar al TopBar (`bg-background/85`), no al azul de
    // marca: un azul saturado sobre un TopBar claro se ve como un error.
    background_color: "#f3f6f9",
    theme_color: "#f3f6f9",

    lang: "es-DO",
    dir: "ltr",
    categories: ["finance", "productivity", "business"],

    icons: [
      // Familia `any`: el isotipo llena el lienzo.
      { src: "/icons/icon-48.png", sizes: "48x48", type: "image/png", purpose: "any" },
      { src: "/icons/icon-72.png", sizes: "72x72", type: "image/png", purpose: "any" },
      { src: "/icons/icon-96.png", sizes: "96x96", type: "image/png", purpose: "any" },
      { src: "/icons/icon-128.png", sizes: "128x128", type: "image/png", purpose: "any" },
      { src: "/icons/icon-144.png", sizes: "144x144", type: "image/png", purpose: "any" },
      { src: "/icons/icon-152.png", sizes: "152x152", type: "image/png", purpose: "any" },
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-256.png", sizes: "256x256", type: "image/png", purpose: "any" },
      { src: "/icons/icon-384.png", sizes: "384x384", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },

      // Familia `maskable`: Android recorta a la forma del launcher. Van
      // declarados por separado, nunca como `purpose: "any maskable"` — un
      // icono no puede cumplir bien las dos cosas y Chrome prefiere el
      // específico cuando existe.
      {
        src: "/icons/maskable-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icons/maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],

    // Capturas de la tarjeta de instalación (Android) y base de la ficha de
    // Play Store. Sin ellas, Chrome ofrece la tarjeta MÍNIMA —icono y un botón—
    // en vez de la rica con nombre, descripción y carrusel.
    //
    // Chrome exige que haya al menos una `wide` y una `narrow`: si solo hay de
    // un tipo, ignora TODAS en silencio y vuelve a la tarjeta mínima. Por eso
    // van las dos familias.
    //
    // Se regeneran con `node scripts/capturar-screenshots.mjs` contra el build
    // de producción y una identidad de prueba poblada.
    screenshots: [
      {
        src: "/screenshots/movil-dashboard.png",
        sizes: "780x1688",
        type: "image/png",
        form_factor: "narrow",
        label: "Tu salud financiera de un vistazo",
      },
      {
        src: "/screenshots/movil-presupuesto.png",
        sizes: "780x1688",
        type: "image/png",
        form_factor: "narrow",
        label: "Presupuesto por categorías, con lo que llevas gastado",
      },
      {
        src: "/screenshots/movil-metas.png",
        sizes: "780x1688",
        type: "image/png",
        form_factor: "narrow",
        label: "Metas de ahorro con fecha y progreso real",
      },
      {
        src: "/screenshots/movil-transacciones.png",
        sizes: "780x1688",
        type: "image/png",
        form_factor: "narrow",
        label: "Cada movimiento, con su categoría y su cuenta",
      },
      {
        src: "/screenshots/escritorio-dashboard.png",
        sizes: "2560x1600",
        type: "image/png",
        form_factor: "wide",
        label: "Koontar en escritorio",
      },
      {
        src: "/screenshots/escritorio-patrimonio.png",
        sizes: "2560x1600",
        type: "image/png",
        form_factor: "wide",
        label: "Patrimonio neto y su evolución",
      },
    ],

    // Atajos del menú contextual del icono (mantener pulsado en Android).
    shortcuts: [
      {
        name: "Registrar movimiento",
        short_name: "Registrar",
        url: "/transacciones?registrar=1",
        icons: [{ src: "/icons/icon-96.png", sizes: "96x96" }],
      },
      {
        name: "Ver presupuesto",
        short_name: "Presupuesto",
        url: "/presupuesto",
        icons: [{ src: "/icons/icon-96.png", sizes: "96x96" }],
      },
      {
        name: "Mis metas",
        short_name: "Metas",
        url: "/metas",
        icons: [{ src: "/icons/icon-96.png", sizes: "96x96" }],
      },
    ],
  };
}
