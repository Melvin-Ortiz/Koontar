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
