# Sistema de diseño

Koontar se ve igual de tranquilo en un teléfono viejo y en una computadora grande. Todo lo
visual sale de dos lugares:

- `packages/tokens/src/index.ts`: colores, tipografía, espacios, radios, movimiento y tamaños de
  ventana. Es la única fuente de colores.
- `apps/app/src/ui/`: el catálogo cerrado de componentes, que lee el tema activo.

Ninguna pantalla escribe un color, un tamaño de letra o una sombra por su cuenta.
`npm run guardas` lo vigila (ver [Reglas prohibidas](#reglas-prohibidas)).

## Paletas

Hay dos paletas, `claro` y `oscuro`, con los mismos nombres. Se elige según la preferencia de la
persona (`sistema`, `claro`, `oscuro`) y se leen con `useTema().c`.

La paleta tiene tres capas:

| Capa      | Colores                                                                                                                                                                                                           |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Base      | `tinta` (el azul marino del logo) y `sobreTinta`; `primario` (azul de acción), `primarioPresionado`, `primarioSuave`, `sobrePrimario`; `acento`                                                                   |
| Semántica | `fondo`, `superficie`, `superficieAlt`, `elevada`, `texto`, `textoSuave`, `textoTenue`, `borde`, `bordeFuerte`, `divisor`, `exito`, `aviso`, `peligro` (cada uno con su `*Suave`), `sobrePeligro`, `velo`, `foco` |
| Dinero    | `entrada` y `entradaSuave` (verde azulado), `salida` (el color del texto), `proyectado`                                                                                                                           |

Además, `series` da seis colores para gráficos, en orden de uso.

Reglas de color:

- **El gasto no es rojo.** Una salida va en el color del texto con signo menos; una entrada, en
  verde azulado con signo más (`<Monto tipo="salida" />`, `<Monto tipo="entrada" />`). El rojo
  (`peligro`) queda para problemas: un error, una deuda vencida, un límite pasado.
- **Contraste probado.** Cada par texto/fondo pasa WCAG AA en claro y en oscuro, y `entrada`
  frente a `peligro` se distingue con deuteranopía. Lo prueban `packages/tokens/src/index.test.ts`
  con `contraste()` y `deuteranopia()`.
- **El color nunca es la única pista.** Los montos llevan signo; los gráficos, patrón y una frase
  que los resume; los avisos, icono y texto.

## Tipografía

- **Plus Jakarta Sans** (400, 500, 600, 700) es la letra de la app.
- **Atkinson Hyperlegible Next** (mismos pesos) reemplaza a la anterior cuando la persona activa
  "letra de lectura fácil".
- Las fuentes van empaquetadas (`@expo-google-fonts/*`, `apps/app/src/ui/fuentes.ts`); si fallan,
  se usa la del sistema.

Escala cerrada (`tipo`), en px. Se usa con `t.texto('rol')` o `<Texto rol="..." />`:

| Rol            | Tamaño / línea | Peso        | Uso                                    |
| -------------- | -------------- | ----------- | -------------------------------------- |
| `display`      | 34 / 40        | negrita     | Bienvenidas y momentos grandes         |
| `titulo`       | 26 / 32        | negrita     | Título de pantalla                     |
| `encabezado`   | 20 / 26        | seminegrita | Encabezado de sección                  |
| `subtitulo`    | 17 / 24        | seminegrita | Subtítulos y títulos de tarjeta        |
| `cuerpo`       | 16 / 24        | normal      | Texto corrido y campos                 |
| `cuerpoFuerte` | 16 / 24        | seminegrita | Énfasis dentro del cuerpo              |
| `etiqueta`     | 14 / 20        | media       | Etiquetas de campos y botones pequeños |
| `nota`         | 13 / 18        | normal      | Ayudas y notas                         |
| `rotulo`       | 12 / 16        | seminegrita | Rótulos cortos; el mínimo de la app    |
| `cifraHeroe`   | 44 / 50        | negrita     | La cifra principal de una pantalla     |
| `cifraGrande`  | 28 / 34        | negrita     | Cifras de tarjetas e indicadores       |
| `cifra`        | 16 / 22        | seminegrita | Montos en filas y tablas               |

Los roles de cifra usan dígitos tabulares para que las columnas de dinero se alineen.

## Espaciado, radios y movimiento

| Token        | Valores                                                                              |
| ------------ | ------------------------------------------------------------------------------------ |
| `espacio`    | `xxs` 2, `xs` 4, `sm` 8, `md` 12, `lg` 16, `xl` 24, `xxl` 32, `xxxl` 48, `enorme` 64 |
| `radio`      | `sm` 6, `md` 10, `lg` 14, `xl` 20, `pildora` 999                                     |
| `movimiento` | `rapido` 120 ms, `medio` 200 ms, `lento` 320 ms, curva `[0.2, 0, 0, 1]`              |

- El movimiento es solo para cambios de estado y se apaga con "reducir movimiento" del sistema
  (`t.movimientoReducido`).
- Objetivo táctil mínimo: `tactilMinimo` = 44 px.
- Ancho máximo solo para texto largo (`anchoLectura` 680) y formularios (`anchoFormulario` 560);
  las pantallas de datos van a todo el ancho.

## Ventanas

`claseVentana(ancho)` y `useVentana()` dan la clase actual:

| Clase        | Desde   |
| ------------ | ------- |
| `telefono`   | 0 px    |
| `tablet`     | 600 px  |
| `escritorio` | 1024 px |
| `ancho`      | 1440 px |

`rejilla()` reparte tarjetas en columnas según el ancho disponible.

## Componentes

Catálogo cerrado en `apps/app/src/ui/`. Cada componente lee el tema, tiene sus estados
(presionado, deshabilitado, cargando, error) y su accesibilidad. Está previsto verlos todos juntos en
una ruta `/sistema` (aún no existe).

| Archivo             | Componentes                                                                                                                                                                                                                                                                                                           |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `componentes.tsx`   | `Texto`, `Titulo`, `Tarjeta`, `Seccion`, `Divisor`, `Boton` (primario, secundario, fantasma, peligro, tinta), `BotonIcono`, `Enlace`, `Fila`, `FilaInterruptor`, `Campo`, `MensajeError`, `Aviso` (info, aviso, éxito, peligro), `Segmentado`, `Chips`, `Barra`, `Kpi`, `Esqueleto`, `Cargando`, `Insignia`, `Avatar` |
| `estructura.tsx`    | `Pantalla`, `Cabecera`, `EstadoVacio`, `EstadoError`, `BandaSinConexion`, `Hoja` (hoja abajo en teléfono, panel lateral en pantallas grandes), `ProveedorEmergente` y `useEmergente` (aviso emergente con Deshacer)                                                                                                   |
| `dinero.tsx`        | `Monto` y `textoMonto`: cómo se dibuja el dinero, con "ocultar montos"                                                                                                                                                                                                                                                |
| `graficos.tsx`      | `GraficoBarras`, `GraficoLinea`, `BarrasHorizontales`, `Leyenda`, en SVG propio                                                                                                                                                                                                                                       |
| `iconos.tsx`        | `Icono`: iconos de Phosphor importados uno a uno; el nombre se guarda en la base para las categorías                                                                                                                                                                                                                  |
| `ilustraciones.tsx` | `Ilustracion`: piezas propias con versión clara y oscura (ver [ilustracion.md](ilustracion.md))                                                                                                                                                                                                                       |
| `marca.tsx`         | `Simbolo` y `Marca`: el logo de Branding/; se cambia con `npm run marca`                                                                                                                                                                                                                                              |
| `tema.tsx`          | `ProveedorTema`, `useTema`, `crearEstilos`                                                                                                                                                                                                                                                                            |
| `fallo.tsx`         | `PantallaFallo`: algo se rompió al dibujar y se puede reintentar                                                                                                                                                                                                                                                      |
| `hapticos.ts`       | Vibraciones cortas (toque, impacto, éxito, aviso), solo en el teléfono y si la persona las tiene activas                                                                                                                                                                                                              |

Si una pantalla necesita algo que no está en el catálogo, se añade al catálogo (con sus estados y
su accesibilidad) y después se usa; no se arma a mano en la pantalla.

Estilos de una pantalla:

```tsx
const useEstilos = crearEstilos((t) => ({
  caja: { gap: t.esp.md, padding: t.esp.lg, backgroundColor: t.c.superficie },
}));
```

## Iconos

- Phosphor, un solo estilo en toda la app.
- Un icono no se repite en la misma pantalla para cosas distintas.
- Un botón solo con icono lleva etiqueta accesible (`BotonIcono`).

## Reglas prohibidas

En `apps/app/src/app` y `apps/app/src/features`, `npm run guardas` falla si encuentra:

- **Colores sueltos:** hex (`#abc`, `#aabbcc`, `#aabbccdd`), `rgb()`, `rgba()`, `hsl()`. Usa
  `t.c.*`.
- **Bordes laterales de acento:** `borderLeftWidth`, `borderLeftColor`, `borderStartWidth`,
  `borderStartColor`. Para destacar, usa `Tarjeta`, `Insignia` o `Aviso`.
- **Mayúsculas por estilo:** `textTransform: 'uppercase'`. El texto se escribe como se lee.
- **Degradados:** `linear-gradient` o `LinearGradient`. Koontar usa colores planos.
- **Emoji:** usa `Icono` o una ilustración.

Y advierte de `Number(` sobre algo llamado monto, saldo, importe o total: el dinero se maneja con
`@koontar/core`, nunca como float.

Además, por diseño:

- sin brillos, sombras de colores ni efectos de vidrio;
- sin textos dentro de imágenes;
- sin letra por debajo de 12 px.
