import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));

const archivos = (carpeta: string): string[] =>
  readdirSync(carpeta).flatMap((n) => {
    const p = join(carpeta, n);
    return statSync(p).isDirectory()
      ? archivos(p)
      : /\.tsx?$/.test(n) && !/\.test\./.test(n)
        ? [p]
        : [];
  });

it('ningún botón lleva a una pantalla que no existe', () => {
  const pantallas = archivos(join(RAIZ, 'app'))
    .map((p) => `/${relative(join(RAIZ, 'app'), p).replaceAll('\\', '/')}`)
    .filter((p) => !/\/[_+][^/]*$/.test(p))
    .map(
      (p) =>
        p
          .replace(/\/\([^)]*\)/g, '')
          .replace(/\.tsx?$/, '')
          .replace(/\/index$/, '') || '/',
    )
    .map((p) => new RegExp(`^${p.replace(/\[[^\]]+\]/g, '[^/]+')}$`));
  const perdidas = archivos(RAIZ).flatMap((archivo) =>
    [
      ...readFileSync(archivo, 'utf8').matchAll(
        /(?:push|replace|ruta|pathname|navigate|href)[=:(\s{]*[`'"](\/[^`'"?]*)/g,
      ),
    ]
      .map((g) => g[1]!.replace(/\$\{[^}]*\}/g, 'x'))
      .filter((ruta) => !pantallas.some((p) => p.test(ruta)))
      .map((ruta) => `${relative(RAIZ, archivo)}: ${ruta}`),
  );
  expect(perdidas).toEqual([]);
});
