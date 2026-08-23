import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/**
 * Borra la identidad desechable y su espacio al terminar la corrida.
 *
 * Se apoya en el barrido por patrón del arnés, no en recordar qué se creó: si
 * la corrida murió a mitad, el barrido limpia igual.
 */
async function globalTeardown() {
  try {
    execFileSync("node", ["scripts/qa/harness.cjs"], {
      encoding: "utf8",
      cwd: path.join(__dirname, ".."),
    });
  } catch (e) {
    // Que falle la limpieza no debe enmascarar el resultado de las pruebas,
    // pero tiene que verse: deja residuos en producción.
    console.error("La limpieza de datos QA falló:", (e as Error).message);
  }

  fs.rmSync(path.join(__dirname, ".auth"), { recursive: true, force: true });
}

export default globalTeardown;
