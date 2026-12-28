# Cómo colaborar con Koontar

## Ramas

- `main` es lo que está publicado. No se escribe directo en `main`.
- `rediseno` reúne el trabajo de Koontar 2.0 hasta que pase a `main`.
- Cada cambio va en su propia rama, salida de la rama a la que va a volver:
  `pantalla/inicio`, `arreglo/saldo-tarjeta`, `base/tasas-cambio`, `docs/modelo`.
- Un pull request por cambio, con la plantilla llena (Antes, Después, Cómo, Pruebas).

## Commits

- En español, en presente y en una línea corta que diga qué cambia:
  `Agrega el cierre de mes`, `Corrige el saldo de tarjetas en dólares`.
- Un commit hace una sola cosa. Si el mensaje necesita "y", probablemente son dos.
- Sin líneas de autoría generada ni `Co-Authored-By`.

## Antes de abrir el pull request

Corre todo desde la raíz:

```bash
npm run typecheck
npm run lint
npm run format:check   # o `npm run format` para arreglarlo
npm test
npm run guardas
npm run test:sql       # si tocaste supabase/
```

La integración continua corre lo mismo y no se fusiona nada en rojo.

## Pruebas

- La lógica pura va en `packages/core` con su archivo `*.test.ts` al lado.
- Un cambio en la base lleva su prueba en `supabase/tests/`: si toca dinero, una prueba del
  libro; si toca acceso, una prueba de aislamiento entre espacios.
- Las migraciones son nuevas siempre: no se edita una migración ya publicada.

## Guardas

`npm run guardas` (`scripts/guardas.mjs`) recorre las pantallas de `apps/app/src/app` y
`apps/app/src/features` y falla si encuentra:

- colores hex o `rgb()`, `rgba()`, `hsl()` escritos en el código;
- `borderLeftWidth`, `borderLeftColor`, `borderStartWidth` o `borderStartColor`;
- `textTransform: 'uppercase'`;
- `linear-gradient` o `LinearGradient`;
- emoji.

Además avisa (sin fallar) cuando ve `Number(` sobre algo llamado monto, saldo, importe o total.

Si de verdad hace falta una excepción, añade en la misma línea
`// guardas-permitir: motivo` y explica el motivo en el pull request. Lo normal es añadir el
color o el componente que falta a `@koontar/tokens` o a `apps/app/src/ui`.

## Reglas que no se negocian

- El dinero nunca pasa por float.
- Toda escritura de dinero va por una función del servidor, idempotente con `solicitud_id`.
- Todo dato del usuario cuelga de un espacio y se protege con RLS.
- Las pantallas solo usan los componentes y los tokens del sistema de diseño.
- Los textos de la app no van dentro de las imágenes.
