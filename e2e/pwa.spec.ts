import { test, expect } from "@playwright/test";

/**
 * Verifica que Koontar es instalable de verdad y que el service worker respeta
 * la regla de no cachear nada autenticado.
 *
 * Estas pruebas no necesitan sesión: todo lo que comprueban vive en el borde
 * público de la app (manifest, iconos, SW, pantalla offline).
 */

test.describe("PWA — instalabilidad", () => {
  test("el manifest se sirve y declara lo que Android exige para instalar", async ({
    request,
  }) => {
    const respuesta = await request.get("/manifest.webmanifest");
    expect(respuesta.status()).toBe(200);

    const manifest = await respuesta.json();

    // Los cuatro campos sin los cuales Chrome no ofrece "Instalar".
    expect(manifest.name).toBeTruthy();
    expect(manifest.short_name).toBeTruthy();
    expect(manifest.start_url).toBeTruthy();
    expect(manifest.display).toBe("standalone");

    // Android exige al menos un icono de 192 y uno de 512.
    const tamanos = manifest.icons.map((i: { sizes: string }) => i.sizes);
    expect(tamanos).toContain("192x192");
    expect(tamanos).toContain("512x512");

    // Y al menos un `maskable`, o el launcher recorta el isotipo.
    const maskables = manifest.icons.filter((i: { purpose?: string }) =>
      i.purpose?.includes("maskable"),
    );
    expect(maskables.length).toBeGreaterThanOrEqual(1);
  });

  test("todos los iconos del manifest existen (un 404 impide instalar)", async ({
    request,
  }) => {
    const manifest = await (await request.get("/manifest.webmanifest")).json();

    const rutas: string[] = [
      ...manifest.icons.map((i: { src: string }) => i.src),
      ...(manifest.shortcuts ?? []).flatMap(
        (s: { icons?: { src: string }[] }) => s.icons?.map((i) => i.src) ?? [],
      ),
    ];

    for (const ruta of [...new Set(rutas)]) {
      const r = await request.get(ruta);
      expect(r.status(), `El icono ${ruta} debería existir`).toBe(200);
      expect(r.headers()["content-type"]).toContain("image");
    }
  });

  test("el service worker se registra y toma control", async ({ page }) => {
    await page.goto("/login");

    // `serviceWorker.ready` resuelve en cuanto `registration.active` existe, y
    // eso ocurre ya en estado "activating". Sondear hasta "activated" evita una
    // carrera que hace fallar el test de forma intermitente sin que la app
    // tenga nada mal.
    await expect
      .poll(
        () =>
          page.evaluate(async () => {
            if (!("serviceWorker" in navigator)) return "sin-soporte";
            const reg = await navigator.serviceWorker.ready;
            return reg.active?.state ?? "sin-activo";
          }),
        { timeout: 15_000 },
      )
      .toBe("activated");

    // Y que además controle la página: un SW activo pero sin control no
    // intercepta ni una sola petición.
    const controla = await page.evaluate(() => !!navigator.serviceWorker.controller);
    expect(controla).toBe(true);
  });

  test("el precaché no contiene NADA autenticado", async ({ request }) => {
    const sw = await (await request.get("/sw.js")).text();

    const urls = [...sw.matchAll(/'url':'([^']+)'/g)].map((m) => m[1]);
    expect(urls.length).toBeGreaterThan(0);

    // Solo se admiten bundles inmutables de Next y la pantalla offline.
    // Cualquier otra cosa (una página de datos, una respuesta de API) sería una
    // fuga de información financiera al disco del dispositivo.
    const sospechosas = urls.filter(
      (u) => !u.startsWith("/_next/static/") && u !== "/sin-conexion",
    );
    expect(sospechosas, "URLs inesperadas en el precaché").toEqual([]);

    // Las rutas con `\` (globbing en Windows) rompen la instalación entera.
    expect(urls.filter((u) => u.includes("\\"))).toEqual([]);
  });

  test("la pantalla sin conexión se renderiza", async ({ page }) => {
    await page.goto("/sin-conexion");
    await expect(page.getByRole("heading", { name: /sin conexión/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /reintentar/i })).toBeVisible();
  });
});

/**
 * El borde que lee una MÁQUINA sin sesión.
 *
 * Estas pruebas anulan `storageState` a propósito. Los cuatro proyectos de
 * `playwright.config.ts` llevan sesión, así que el fixture `request` de las
 * pruebas de arriba va autenticado — y por eso ninguna podía destapar el fallo
 * que sigue: `/.well-known/assetlinks.json` respondía 307 a /login en
 * producción, y con una sesión encima devuelve 200 tan tranquilo.
 *
 * Quien lea esto en el futuro: si añades una ruta que la vaya a pedir un robot
 * (un verificador de tienda, un rastreador, un `.well-known` nuevo), pruébala
 * AQUÍ. Una prueba con sesión no prueba nada de lo que hace un robot.
 */
test.describe("Borde público — sin sesión", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("assetlinks.json se sirve como JSON y no redirige al login", async ({ request }) => {
    const respuesta = await request.get("/.well-known/assetlinks.json", {
      maxRedirects: 0,
    });

    // El 307 a /login es el fallo exacto que esto fija: Android pide este
    // archivo sin sesión al instalar la TWA, y un redirect en vez del JSON
    // rompe la verificación de Digital Asset Links.
    expect(
      respuesta.status(),
      "Debe responder 200, no un redirect al login",
    ).toBe(200);
    expect(respuesta.headers()["content-type"]).toContain("application/json");

    // Un array vacío es la respuesta correcta de un dominio que aún no ha
    // delegado en ninguna app; lo que no puede ser es HTML.
    const cuerpo = await respuesta.json();
    expect(Array.isArray(cuerpo)).toBe(true);
  });

  test("el manifest y el service worker tampoco piden sesión", async ({ request }) => {
    for (const ruta of ["/manifest.webmanifest", "/sw.js"]) {
      const r = await request.get(ruta, { maxRedirects: 0 });
      expect(r.status(), `${ruta} no debería redirigir`).toBe(200);
    }
  });

  test("las páginas legales son alcanzables (las tiendas exigen su URL)", async ({
    request,
  }) => {
    // Apple rechaza fichas cuya política de privacidad no abra sin sesión, y
    // Play Console pide la misma URL pública.
    for (const ruta of ["/privacidad", "/terminos", "/derechos-de-autor"]) {
      const r = await request.get(ruta, { maxRedirects: 0 });
      expect(r.status(), `${ruta} debe ser pública`).toBe(200);
    }
  });

  test("una ruta privada SÍ redirige (la guarda sigue puesta)", async ({ request }) => {
    // La contraprueba. Sin ella, un matcher que dejara pasar todo también
    // pondría en verde las tres pruebas de arriba.
    const r = await request.get("/dashboard", { maxRedirects: 0 });
    expect(r.status()).toBe(307);
    expect(r.headers()["location"]).toContain("/login");
  });
});
