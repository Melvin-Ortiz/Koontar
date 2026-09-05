/**
 * Verifica los adjuntos y las policies del bucket contra la base REAL.
 *
 * Las garantías que importan aquí no son de la aplicación sino del bucket:
 * que no sea público, que rechace tipos peligrosos, y que un espacio no pueda
 * leer ni escribir en la carpeta de otro. Nada de eso se puede comprobar con
 * Vitest.
 *
 *   node scripts/qa/verificar-adjuntos.cjs
 */
require("dotenv").config({ path: ".env.local", quiet: true });
const { crearUsuarioConEspacioListo, limpiarResiduos, conectarPg } = require("./harness.cjs");

const BUCKET = "adjuntos";

let fallos = 0;
const comprobar = (ok, etiqueta, detalle = "") => {
  if (!ok) fallos++;
  console.log(`${ok ? "ok   " : "FALLA"}  ${etiqueta}${detalle ? "  -> " + detalle : ""}`);
};

/** PNG de 1x1 px, el archivo válido más pequeño posible. */
const PNG_MINIMO = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

(async () => {
  const a = await crearUsuarioConEspacioListo({ etiqueta: "adjunto-a" });
  const b = await crearUsuarioConEspacioListo({ etiqueta: "adjunto-b" });
  const pg = await conectarPg();

  try {
    // ── El bucket es privado y tiene lista blanca ──
    const { rows } = await pg.query(
      "select public, file_size_limit, allowed_mime_types from storage.buckets where id = $1",
      [BUCKET],
    );
    comprobar(rows.length === 1, "el bucket existe");
    comprobar(rows[0]?.public === false, "el bucket NO es publico");
    comprobar(Number(rows[0]?.file_size_limit) === 10485760, "limite de 10 MB");
    comprobar(
      !(rows[0]?.allowed_mime_types ?? []).includes("image/svg+xml"),
      "SVG NO esta permitido (puede ejecutar JavaScript desde el dominio de Storage)",
    );

    // ── Subir a la carpeta propia ──
    const { data: mov } = await a.cliente
      .from("movimientos")
      .select("id")
      .eq("espacio_id", a.espacioId)
      .limit(1)
      .maybeSingle();

    const { data: cuenta } = await a.cliente
      .from("cuentas").select("id").eq("espacio_id", a.espacioId).limit(1).single();

    const movimientoId =
      mov?.id ??
      (
        await a.cliente
          .from("movimientos")
          .insert({
            espacio_id: a.espacioId,
            tipo: "gasto",
            fecha: new Date().toISOString(),
            monto: "100.00",
            descripcion: "Movimiento con factura",
            cuenta_origen_id: cuenta.id,
          })
          .select("id")
          .single()
      ).data.id;

    const rutaPropia = `${a.espacioId}/${movimientoId}/factura-qa.png`;
    const subida = await a.cliente.storage
      .from(BUCKET)
      .upload(rutaPropia, PNG_MINIMO, { contentType: "image/png", upsert: true });
    comprobar(!subida.error, "subir a la carpeta del propio espacio", subida.error?.message);

    // ── Subir a la carpeta de OTRO espacio ──
    const rutaAjena = `${b.espacioId}/${movimientoId}/intruso.png`;
    const intrusion = await a.cliente.storage
      .from(BUCKET)
      .upload(rutaAjena, PNG_MINIMO, { contentType: "image/png" });
    comprobar(!!intrusion.error, "subir a la carpeta de OTRO espacio queda rechazado");

    // ── Leer la carpeta ajena ──
    const lecturaAjena = await b.cliente.storage.from(BUCKET).download(rutaPropia);
    comprobar(!!lecturaAjena.error, "descargar un archivo de otro espacio queda rechazado");

    // ── Registrar el metadato ──
    const registro = await a.cliente.from("movimiento_adjuntos").insert({
      espacio_id: a.espacioId,
      movimiento_id: movimientoId,
      ruta: rutaPropia,
      nombre_original: "factura-qa.png",
      tipo_mime: "image/png",
      tamano_bytes: PNG_MINIMO.length,
      subido_por: a.id,
    });
    comprobar(!registro.error, "registrar el adjunto", registro.error?.message);

    // ── Registrar un adjunto en el espacio ajeno ──
    const registroAjeno = await b.cliente.from("movimiento_adjuntos").insert({
      espacio_id: a.espacioId,
      movimiento_id: movimientoId,
      ruta: `${a.espacioId}/${movimientoId}/robado.png`,
      nombre_original: "robado.png",
      tipo_mime: "image/png",
      tamano_bytes: 10,
    });
    comprobar(!!registroAjeno.error, "registrar un adjunto en un espacio ajeno queda rechazado");

    // ── URL firmada: existe y caduca ──
    const firmada = await a.cliente.storage.from(BUCKET).createSignedUrl(rutaPropia, 300);
    comprobar(!firmada.error && !!firmada.data?.signedUrl, "firmar una URL temporal", firmada.error?.message);

    if (firmada.data?.signedUrl) {
      const resp = await fetch(firmada.data.signedUrl);
      comprobar(resp.ok, "la URL firmada sirve el archivo", `HTTP ${resp.status}`);

      // La misma URL sin la firma debe fallar: es lo que prueba que el bucket
      // no es accesible por ruta.
      const sinFirma = firmada.data.signedUrl.split("?")[0];
      const respSinFirma = await fetch(sinFirma);
      comprobar(!respSinFirma.ok, "sin la firma, la URL no sirve nada", `HTTP ${respSinFirma.status}`);
    }

    // ── Un espacio no ve los metadatos del otro ──
    const { data: ajenos } = await b.cliente
      .from("movimiento_adjuntos")
      .select("id")
      .eq("espacio_id", a.espacioId);
    comprobar((ajenos ?? []).length === 0, "RLS oculta los adjuntos de otro espacio");

    // ── Borrado de los bytes ─────────────────────────────────────────────
    //
    // Este bloque no existía, y por eso el borrado estuvo roto una fase
    // entera: no había policy de `delete` sobre `storage.objects`, la RLS
    // denegaba cada borrado y `remove()` lo reportaba como éxito con
    // `error: null` y `data: []`. Las 13 comprobaciones anteriores pasaban.
    //
    // La lección para quien añada comprobaciones aquí: NUNCA se da por buena
    // la respuesta de `remove()`. Se vuelve a listar y se mira.
    const sigueEnBucket = async (cliente, ruta) => {
      const barra = ruta.lastIndexOf("/");
      const { data } = await cliente.storage
        .from(BUCKET)
        .list(ruta.slice(0, barra), { search: ruta.slice(barra + 1), limit: 100 });
      return (data ?? []).some((o) => o.name === ruta.slice(barra + 1));
    };

    // Un usuario ajeno NO puede borrar: se comprueba antes que el caso feliz,
    // porque una policy demasiado abierta también pondría el caso feliz en
    // verde.
    await b.cliente.storage.from(BUCKET).remove([rutaPropia]);
    comprobar(
      await sigueEnBucket(a.cliente, rutaPropia),
      "borrar un archivo de OTRO espacio no lo borra",
    );

    // El dueño sí puede, y el archivo desaparece de verdad.
    const borrado = await a.cliente.storage.from(BUCKET).remove([rutaPropia]);
    comprobar(!borrado.error, "el dueño puede borrar su adjunto", borrado.error?.message);
    comprobar(
      !(await sigueEnBucket(a.cliente, rutaPropia)),
      "los BYTES ya no están en el bucket tras borrarlos",
    );

    // La URL firmada emitida antes del borrado.
    //
    // ── Por qué esto NO es una comprobación estricta ──────────────────────
    //
    // La intención es legítima: un adjunto "quitado" no debería poder seguir
    // descargándose durante los 5 minutos que vive su firma. Pero afirmar que
    // deja de servir INMEDIATAMENTE es afirmar algo que no es cierto: Supabase
    // sirve el objeto desde caché de borde un rato después de borrarlo, así que
    // la respuesta es 400 o 200 según el momento.
    //
    // Se dejó como aserción estricta y falló una corrida de cada dos. Una
    // comprobación que a veces falla es peor que no tenerla: enseña a reintentar
    // hasta que salga verde, y el día que rompa algo de verdad nadie la creerá.
    //
    // La garantía real —que los bytes ya no están— la comprueba la aserción de
    // arriba contra el bucket, que es autoritativa y no depende de ninguna
    // caché. Esta se conserva como observación informativa.
    if (firmada.data?.signedUrl) {
      let estado = 0;
      for (let intento = 0; intento < 3; intento++) {
        estado = (await fetch(firmada.data.signedUrl)).status;
        if (estado >= 400) break;
        await new Promise((r) => setTimeout(r, 1500));
      }
      console.log(
        estado >= 400
          ? `ok     la URL firmada deja de servir el archivo borrado  -> HTTP ${estado}`
          : `nota   la URL firmada sigue sirviendo desde caché  -> HTTP ${estado} ` +
            "(los bytes ya no están; la firma caduca sola en 5 min)",
      );
    }

    // Y la fila sobrevive anulada: se destruye el archivo, no el rastro.
    const { data: filaTrasBorrado } = await a.cliente
      .from("movimiento_adjuntos")
      .select("id, ruta")
      .eq("ruta", rutaPropia)
      .maybeSingle();
    comprobar(!!filaTrasBorrado, "la fila del adjunto sigue existiendo (rastro conservado)");
  } finally {
    await pg.end();
    await limpiarResiduos({ verboso: false });
  }

  console.log(fallos ? `\n${fallos} FALLO(S)` : "\nAdjuntos: todo correcto.");
  process.exit(fallos ? 1 : 0);
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
