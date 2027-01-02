#!/usr/bin/env node
// Guardas de diseño y de dinero para las pantallas de Koontar.
//
// Recorre apps/app/src/app/**/*.tsx y apps/app/src/features/**/*.tsx y falla si encuentra
// algo que el sistema de diseño prohíbe (docs/sistema-de-diseno.md). Los comentarios no
// cuentan; las cadenas sí, porque un color en una cadena es un color en pantalla.
//
// Uso: node scripts/guardas.mjs [carpeta ...]
// Para una excepción justificada, añade en la misma línea: // guardas-permitir: motivo
//
// Sin dependencias: solo Node.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = resolve(fileURLToPath(new URL('..', import.meta.url)));
const CARPETAS = process.argv.slice(2).length
  ? process.argv.slice(2).map((c) => resolve(c))
  : [join(RAIZ, 'apps/app/src/app'), join(RAIZ, 'apps/app/src/features')];

/** Reglas que hacen fallar. */
const ERRORES = [
  {
    nombre: 'color hex suelto (usa t.c.* del tema)',
    patron: /(?<![\w&])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})(?![\w-])/i,
  },
  { nombre: 'rgb()/rgba()/hsl() suelto (usa t.c.* del tema)', patron: /\b(?:rgba?|hsla?)\s*\(/i },
  {
    nombre: 'borde lateral de acento (borderLeft*/borderStart*)',
    patron: /\bborder(?:Left|Start)(?:Width|Color)\b/,
  },
  {
    nombre: "textTransform 'uppercase' (escribe el texto como se lee)",
    patron: /\btextTransform\s*:\s*['"`]uppercase['"`]/,
  },
  {
    nombre: 'degradado (linear-gradient / LinearGradient)',
    patron: /linear-gradient|LinearGradient/,
  },
  {
    nombre: 'emoji (usa <Icono> o una ilustración)',
    // Pictogramas, sin ©, ® ni ™, que también están en ese rango.
    patron: /(?![\u00A9\u00AE\u2122])\p{Extended_Pictographic}/u,
  },
];

/** Reglas que solo avisan. */
const ADVERTENCIAS = [
  {
    nombre: 'Number() sobre un monto (el dinero viaja como texto; usa @koontar/core)',
    patron: /\bNumber\s*\(\s*[^)]*?(?:monto|saldo|importe|total)/i,
  },
];

/**
 * Lo que no abre en un iPhone viejo. Un `(?<=` en cualquier archivo hace que Safari de antes de
 * iOS 16.4 no pueda ni leer la app: se ve una pantalla vacía.
 */
const EN_TODO_EL_CODIGO = [
  { nombre: 'mirada hacia atrás en una expresión (rompe la app en iOS 16.3)', patron: /\(\?<[=!]/ },
];
const FUENTES = process.argv.slice(2).length
  ? []
  : ['apps/app/src', 'apps/app/public', 'packages'].map((c) => join(RAIZ, c));

const PERMITIR = /guardas-permitir:\s*\S/;

function archivos(dir, son = /\.tsx$/) {
  let lista = [];
  let entradas;
  try {
    entradas = readdirSync(dir);
  } catch {
    return lista;
  }
  for (const nombre of entradas) {
    if (nombre === 'node_modules' || nombre === 'lector' || nombre.startsWith('.')) continue;
    const ruta = join(dir, nombre);
    const info = statSync(ruta);
    if (info.isDirectory()) lista = lista.concat(archivos(ruta, son));
    else if (son.test(nombre)) lista.push(ruta);
  }
  return lista;
}

/**
 * Cambia los comentarios por espacios y conserva los saltos de línea, para que los números
 * de línea sigan siendo los del archivo. Las cadenas y las plantillas se respetan.
 */
function sinComentarios(fuente) {
  let salida = '';
  let i = 0;
  const n = fuente.length;
  // Pila de contextos: 'codigo' dentro de ${...} de una plantilla, con su profundidad de llaves.
  const pila = [];
  let llaves = 0;
  while (i < n) {
    const c = fuente[i];
    const s = fuente[i + 1];
    if (c === '/' && s === '/' && fuente[i - 1] !== ':') {
      while (i < n && fuente[i] !== '\n') {
        salida += ' ';
        i++;
      }
      continue;
    }
    if (c === '/' && s === '*') {
      const fin = fuente.indexOf('*/', i + 2);
      const hasta = fin === -1 ? n : fin + 2;
      salida += fuente.slice(i, hasta).replace(/[^\n]/g, ' ');
      i = hasta;
      continue;
    }
    if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < n && fuente[j] !== c && fuente[j] !== '\n') j += fuente[j] === '\\' ? 2 : 1;
      salida += fuente.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    if (c === '`') {
      let j = i + 1;
      while (j < n && fuente[j] !== '`') {
        if (fuente[j] === '\\') j += 2;
        else if (fuente[j] === '$' && fuente[j + 1] === '{') break;
        else j++;
      }
      salida += fuente.slice(i, j + (fuente[j] === '`' ? 1 : 2));
      if (fuente[j] === '$') {
        pila.push(llaves);
        llaves = 0;
      }
      i = j + (fuente[j] === '`' ? 1 : 2);
      continue;
    }
    if (pila.length && c === '{') llaves++;
    if (pila.length && c === '}') {
      if (llaves === 0) {
        // Fin de ${...}: seguimos dentro de la plantilla.
        llaves = pila.pop();
        let j = i + 1;
        while (j < n && fuente[j] !== '`') {
          if (fuente[j] === '\\') j += 2;
          else if (fuente[j] === '$' && fuente[j + 1] === '{') break;
          else j++;
        }
        salida += fuente.slice(i, j + (fuente[j] === '`' ? 1 : 2));
        if (fuente[j] === '$') {
          pila.push(llaves);
          llaves = 0;
        }
        i = j + (fuente[j] === '`' ? 1 : 2);
        continue;
      }
      llaves--;
    }
    salida += c;
    i++;
  }
  return salida;
}

const errores = [];
const advertencias = [];
let revisados = 0;

for (const carpeta of CARPETAS) {
  for (const ruta of archivos(carpeta)) {
    revisados++;
    const original = readFileSync(ruta, 'utf8');
    const lineasOriginales = original.split('\n');
    const lineas = sinComentarios(original).split('\n');
    const nombre = relative(RAIZ, ruta);
    lineas.forEach((linea, k) => {
      if (PERMITIR.test(lineasOriginales[k] ?? '')) return;
      for (const regla of ERRORES) {
        if (regla.patron.test(linea)) errores.push(`${nombre}:${k + 1}: ${regla.nombre}`);
      }
      for (const regla of ADVERTENCIAS) {
        if (regla.patron.test(linea)) advertencias.push(`${nombre}:${k + 1}: ${regla.nombre}`);
      }
    });
  }
}

for (const carpeta of FUENTES) {
  for (const ruta of archivos(carpeta, /(?<!\.test)\.(?:tsx?|m?js)$/)) {
    const original = readFileSync(ruta, 'utf8').split('\n');
    original.forEach((linea, k) => {
      if (PERMITIR.test(linea) || /^\s*(?:\/\/|\*|\/\*)/.test(linea)) return;
      for (const regla of EN_TODO_EL_CODIGO)
        if (regla.patron.test(linea))
          errores.push(`${relative(RAIZ, ruta)}:${k + 1}: ${regla.nombre}`);
    });
  }
}

if (advertencias.length) {
  console.warn(`Advertencias (${advertencias.length}):`);
  for (const a of advertencias) console.warn(`  ${a}`);
}
if (errores.length) {
  console.error(`Guardas: ${errores.length} problema(s) en ${revisados} archivo(s):`);
  for (const e of errores) console.error(`  ${e}`);
  process.exit(1);
}
console.log(`Guardas en verde: ${revisados} archivo(s) revisado(s).`);
