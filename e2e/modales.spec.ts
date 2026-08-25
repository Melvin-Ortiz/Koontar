import { test, expect, type Page } from "@playwright/test";

/**
 * Auditoría responsive de los formularios emergentes.
 *
 * Los modales se descubren abriéndolos, no enumerándolos: cualquier lista
 * escrita a mano se queda obsoleta en cuanto alguien añade un diálogo, y
 * justamente el diálogo nuevo es el que nadie probó. Aquí se recorre cada
 * página, se pulsa cada disparador y se mide el diálogo que aparezca.
 *
 * Un modal desbordado es peor que una página desbordada: no se puede hacer
 * scroll lateral dentro de un overlay, así que el botón de guardar simplemente
 * queda inalcanzable.
 */

// La sesión la aporta el proyecto (`playwright.config.ts`): cada ancho tiene su
// propia identidad y su propio espacio.
//
// Ya NO va en serie. Se serializaba porque los cuatro proyectos compartían un
// usuario y, al pulsar botones que mutan datos, se pisaban entre sí. Con un
// espacio por proyecto la RLS hace el aislamiento y el paralelo es seguro.

// Recorrer cientos de botones de uno en uno no cabe en el timeout por defecto.
test.describe.configure({ timeout: 180_000 });

/**
 * Tope de modales distintos auditados por página.
 *
 * /configuracion/categorias tiene 212 botones, y la enorme mayoría son el mismo
 * diálogo de edición repetido una vez por fila: auditar 21 copias idénticas no
 * añade cobertura y agota el tiempo de la prueba. Cuando el tope recorta algo,
 * se dice en el log — un recorte silencioso se leería como "se auditó todo".
 */
const MAX_MODALES_POR_PAGINA = 12;

/**
 * Tope de botones SONDEADOS por página.
 *
 * Limitar solo los modales abiertos no bastaba: el bucle seguía pulsando los
 * 212 botones de /configuracion/categorias, y cada uno que no abre nada cuesta
 * la espera negativa completa. Eran casi cuatro minutos de esperas inútiles y
 * la prueba moría por timeout — un fallo del test, no de la aplicación.
 */
const MAX_BOTONES_SONDEADOS = 45;

/**
 * Cuánto se espera a que aparezca un diálogo tras pulsar.
 *
 * Se paga en CADA botón que no era un disparador, así que domina el tiempo
 * total. 600ms basta de sobra: los Sheet de Base UI montan de inmediato, sin
 * ir a la red.
 */
const ESPERA_APARICION_MS = 600;

/**
 * Presupuesto de TIEMPO por página, en milisegundos.
 *
 * Los topes por CANTIDAD (botones sondeados, modales abiertos) no bastan: lo
 * que tarda cada modal depende del ancho emulado y de la red, así que la misma
 * cuenta de 12 modales cabía en el timeout a 320px y lo desbordaba a 768px,
 * donde el perfil de iPad emula toque y cada interacción cuesta más. La prueba
 * moría por timeout — un fallo del test, no de la aplicación, y encima
 * intermitente según la máquina.
 *
 * Con un presupuesto explícito la prueba TERMINA siempre y dice cuánto alcanzó
 * a auditar. Se prefiere una cobertura parcial declarada a un rojo que no
 * significa nada. 150s deja margen sobre el timeout de 180s del describe.
 */
const PRESUPUESTO_POR_PAGINA_MS = 150_000;

/**
 * Verbos de botones que NO se pulsan durante la auditoría.
 *
 * El descubrimiento de modales pulsa botones a ciegas, y en esta app hay
 * botones que ejecutan de inmediato: archivar una cuenta, anular un movimiento,
 * cerrar el mes o eliminar la cuenta de usuario. Auditar el layout no puede
 * costar la destrucción del propio entorno de prueba a mitad de la corrida.
 */
const VERBOS_DESTRUCTIVOS =
  /elimin|borrar|archivar|anular|cerrar mes|confirmar|guardar|salir|cerrar sesi|restaurar|vaciar/i;

const PAGINAS_CON_MODALES = [
  "/transacciones",
  "/cuentas",
  "/deudas",
  "/metas",
  "/presupuesto",
  "/patrimonio",
  "/inversiones",
  "/san",
  "/configuracion",
  "/configuracion/categorias",
  "/transacciones/programadas",
];

/** Excedente horizontal del propio diálogo respecto al viewport. */
async function medirDialogo(page: Page) {
  return page.evaluate(() => {
    // NO `querySelector('[role="dialog"]')` a secas: el aviso de instalacion de
    // la PWA es tambien un `role="dialog"` y, segun el orden del DOM, se medía
    // ese en vez del modal recien abierto. Se descarta por su nombre accesible.
    const dialogo = Array.from(
      document.querySelectorAll<HTMLElement>('[role="dialog"]'),
    ).find((d) => !/instalar koontar/i.test(d.getAttribute("aria-label") ?? ""));
    if (!dialogo) return null;

    const limite = document.documentElement.clientWidth;
    const caja = dialogo.getBoundingClientRect();

    // Subárbol más profundo del diálogo cuyo contenido no cabe.
    // Tolerancia de 2px: los controles nativos (<select> sobre todo) informan
    // un `scrollWidth` un pelo mayor que su caja por su renderizado interno,
    // sin recortar nada visible. Por debajo de ese umbral solo se genera ruido.
    const TOLERANCIA = 2;

    const culpables: string[] = [];
    for (const el of Array.from(dialogo.querySelectorAll<HTMLElement>("*"))) {
      const exceso = el.scrollWidth - el.clientWidth;
      if (exceso <= TOLERANCIA || el.clientWidth === 0) continue;
      const ox = getComputedStyle(el).overflowX;
      if (ox === "auto" || ox === "scroll") continue;
      const hijoIgual = Array.from(el.children).some(
        (h) => (h as HTMLElement).scrollWidth - (h as HTMLElement).clientWidth > TOLERANCIA,
      );
      if (hijoIgual) continue;
      const clases = typeof el.className === "string" ? el.className.slice(0, 70) : "";
      culpables.push(`<${el.tagName.toLowerCase()} class="${clases}"> ${el.scrollWidth}px en ${el.clientWidth}px`);
    }

    return {
      ancho: Math.round(caja.width),
      derecha: Math.round(caja.right),
      izquierda: Math.round(caja.left),
      limite,
      desbordeDocumento: Math.max(
        0,
        document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
      culpables: [...new Set(culpables)].slice(0, 5),
      titulo: dialogo.textContent?.trim().slice(0, 40) ?? "",
    };
  });
}

for (const ruta of PAGINAS_CON_MODALES) {
  test(`los modales de ${ruta} caben en la pantalla`, async ({ page }) => {
    await page.goto(ruta, { waitUntil: "networkidle" });
    expect(page.url(), `${ruta} no debería redirigir a login`).not.toContain("/login");

    // Solo disparadores del contenido principal: la navegación no abre modales
    // y clicarla nos sacaría de la página.
    const disparadores = page.locator("main button:visible");
    const total = await disparadores.count();

    const problemas: string[] = [];
    let abiertos = 0;

    let recortado = false;

    const aSondear = Math.min(total, MAX_BOTONES_SONDEADOS);
    if (aSondear < total) recortado = true;

    const inicio = Date.now();
    let sinTiempo = false;

    for (let i = 0; i < aSondear; i++) {
      if (abiertos >= MAX_MODALES_POR_PAGINA) {
        recortado = true;
        break;
      }

      if (Date.now() - inicio > PRESUPUESTO_POR_PAGINA_MS) {
        recortado = true;
        sinTiempo = true;
        break;
      }

      const boton = disparadores.nth(i);
      if (!(await boton.isVisible().catch(() => false))) continue;

      const etiquetaBoton = ((await boton.textContent().catch(() => "")) ?? "").trim();
      const aria = (await boton.getAttribute("aria-label").catch(() => null)) ?? "";
      if (VERBOS_DESTRUCTIVOS.test(etiquetaBoton) || VERBOS_DESTRUCTIVOS.test(aria)) continue;

      await boton.click({ timeout: 5000 }).catch(() => {});
      // Mismo motivo: excluir el aviso de instalacion, o cada boton pulsado
      // parecería abrir un modal aunque no abriera nada.
      const dialogo = page
        .locator('[role="dialog"]')
        .filter({ hasNot: page.getByRole("button", { name: /ahora no/i }) });

      if (!(await dialogo.first().isVisible({ timeout: ESPERA_APARICION_MS }).catch(() => false))) {
        // No era un disparador de modal; seguimos.
        continue;
      }

      abiertos++;
      const m = await medirDialogo(page);

      if (m) {
        const etiqueta = `${ruta} · «${m.titulo}»`;
        if (m.desbordeDocumento > 0) {
          problemas.push(`${etiqueta}: el documento desborda ${m.desbordeDocumento}px con el modal abierto`);
        }
        if (m.derecha > m.limite + 1 || m.izquierda < -1) {
          problemas.push(
            `${etiqueta}: el modal se sale del viewport (izq=${m.izquierda}, der=${m.derecha}, límite=${m.limite})`,
          );
        }
        if (m.culpables.length > 0) {
          problemas.push(`${etiqueta}: contenido que no cabe →\n    ${m.culpables.join("\n    ")}`);
        }
      }

      await page.keyboard.press("Escape");
      await dialogo
        .first()
        .waitFor({ state: "hidden", timeout: 3000 })
        .catch(() => {});
      // Vuelta a un estado limpio: un modal que no cerró contaminaría el resto.
      if (await dialogo.first().isVisible().catch(() => false)) {
        await page.goto(ruta, { waitUntil: "networkidle" });
      }
    }

    // Si una página no abrió ningún modal, o los selectores cambiaron o de
    // verdad no tiene: se informa, pero no se falla por ello.
    console.log(
      `${ruta}: ${abiertos} modal(es) auditado(s), ${aSondear} de ${total} botones sondeados` +
        (recortado
          ? sinTiempo
            ? ` — se agotó el presupuesto de ${PRESUPUESTO_POR_PAGINA_MS / 1000}s, quedaron botones sin revisar`
            : ` — TOPE alcanzado, quedaron botones sin revisar`
          : ""),
    );

    expect(problemas, `Modales con problemas de layout:\n${problemas.join("\n")}`).toEqual([]);
  });
}
