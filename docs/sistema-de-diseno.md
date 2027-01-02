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

| Capa      | Colores                                                                                                                                                                                                                                                                                                                      |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Base      | `tinta` y `tintaAlta` (casi negra: la tarjeta principal), `sobreTinta`, `sobreTintaSuave`, `tintaLinea`; `accion` y `sobreAccion` (el botón principal); `control` (botón secundario y teclas); `primario` (el cobalto del logo: enlaces, lo elegido, el progreso) y sus variantes; `cinta` (el degradado del logo); `acento` |
| Semántica | `fondo`, `superficie`, `superficieAlt`, `elevada`, `texto`, `textoSuave`, `textoTenue`, `borde`, `bordeFuerte`, `divisor`, `exito`, `aviso`, `peligro` (cada uno con su `*Suave`), `sobrePeligro`, `velo`, `foco`                                                                                                            |
| Dinero    | `entrada` y `entradaSuave` (verde azulado), `salida` (el color del texto), `proyectado`                                                                                                                                                                                                                                      |

Además, `series` da seis colores para gráficos, en orden de uso, y `tintes` da siete parejas (fondo e
icono) para las categorías: azul, cian, verde, ámbar, naranja, rosa y violeta. `tinteDe(icono)`
dice cuál le toca, y es el mismo en la fila, en la cuadrícula y en la barra.

El oscuro no es negro: el fondo es un azul gris profundo y cada capa sube aclarándose (`fondo`,
`superficie`, `superficieAlt`, `elevada`, `control`). El claro tampoco es blanco: el fondo es gris
azulado y el blanco queda para las tarjetas.

Reglas de color:

- **El gasto no es rojo.** Una salida va en el color del texto con signo menos; una entrada, en
  verde azulado con signo más (`<Monto tipo="salida" />`, `<Monto tipo="entrada" />`). El rojo
  (`peligro`) queda para problemas: un error, una deuda vencida, un límite pasado.
- **Contraste probado.** Cada par texto/fondo pasa WCAG AA en claro y en oscuro, y `entrada`
  frente a `peligro` se distingue con deuteranopía. Lo prueban `packages/tokens/src/index.test.ts`
  con `contraste()` y `deuteranopia()`.
- **Las capas se distinguen.** Los bordes de campos pasan 3:1 y ninguna capa se confunde con la de
  al lado, en los dos temas. También lo prueba `index.test.ts`.
- **El color nunca es la única pista.** Los montos llevan signo; los gráficos, patrón y una frase
  que los resume; los avisos, icono y texto.

## Tipografía

- **Hanken Grotesk** (400, 500, 600, 700) es la letra para leer: filas, campos, botones y notas. Es
  estrecha y clara, así el nombre y el monto caben en la misma fila.
- **Funnel Display** (600, 700) es la de títulos y cifras grandes.
- **Atkinson Hyperlegible Next** (mismos pesos) reemplaza a las dos cuando la persona activa
  "letra de lectura fácil".
- Las fuentes van empaquetadas (`@expo-google-fonts/*`, `apps/app/src/ui/fuentes.ts`); si fallan,
  se usa la del sistema.

Escala cerrada (`tipo`), en px. Se usa con `t.texto('rol')` o `<Texto rol="..." />`:

| Rol            | Tamaño / línea | Peso        | Letra  | Uso                                   |
| -------------- | -------------- | ----------- | ------ | ------------------------------------- |
| `display`      | 36 / 42        | negrita     | Funnel | Bienvenidas y momentos grandes        |
| `titulo`       | 29 / 35        | negrita     | Funnel | Título de pantalla                    |
| `encabezado`   | 23 / 29        | seminegrita | Funnel | Título de una hoja                    |
| `subtitulo`    | 19 / 25        | seminegrita | Funnel | Secciones y títulos de tarjeta        |
| `cuerpo`       | 17 / 24        | normal      | Hanken | Texto, filas y campos                 |
| `cuerpoFuerte` | 17 / 24        | seminegrita | Hanken | Énfasis y botones                     |
| `etiqueta`     | 15 / 21        | media       | Hanken | Etiquetas de campos y controles       |
| `apoyo`        | 15 / 21        | normal      | Hanken | Frases que explican, junto a la cifra |
| `nota`         | 14 / 20        | normal      | Hanken | Segunda línea y ayudas                |
| `rotulo`       | 13 / 17        | media       | Hanken | Rótulos cortos; el mínimo de la app   |
| `cifraHeroe`   | 50 / 56        | negrita     | Funnel | La cifra principal de una pantalla    |
| `cifraGrande`  | 31 / 37        | negrita     | Funnel | Cifras de tarjetas e indicadores      |
| `cifra`        | 17 / 24        | seminegrita | Hanken | Montos en filas y tablas              |

El peso dice el nivel, y en una pantalla no hay dos cosas del mismo nivel compitiendo:

1. **Negrita:** el título de la pantalla y la cifra que manda. Nada más.
2. **Seminegrita:** títulos de sección y de tarjeta, montos, la acción principal y lo elegido.
3. **Media:** nombres de los campos, preguntas cortas, botones secundarios, enlaces y teclas.
4. **Normal:** lo que se lee o se escribe: nombres en las listas, notas, explicaciones y campos.

En una fila manda el monto: va en seminegrita, y el nombre y el detalle, en normal. Una opción sin
elegir va en normal y, al elegirla, en seminegrita. Un botón toma el peso de su variante.

En las cifras grandes manda el número: `Monto` pone el símbolo y los centavos más pequeños.

Los roles de cifra usan dígitos tabulares para que las columnas de dinero se alineen.

## Espaciado, radios y movimiento

| Token        | Valores                                                                              |
| ------------ | ------------------------------------------------------------------------------------ |
| `espacio`    | `xxs` 2, `xs` 4, `sm` 8, `md` 12, `lg` 16, `xl` 24, `xxl` 32, `xxxl` 48, `enorme` 64 |
| `radio`      | `sm` 8, `md` 14, `lg` 20, `xl` 28, `pildora` 999                                     |
| `movimiento` | `rapido` 120 ms, `medio` 200 ms, `lento` 320 ms, curva `[0.2, 0, 0, 1]`              |

### Nada cortado al entrar

En el teléfono, lo primero que se ve queda entero aunque la pantalla siga hacia abajo:

- **Pantallas con teclado propio (Registrar):** `usePrimeraVista` mide el sitio hasta el botón de
  abajo y `repartirAlto` lo reparte entre las teclas (de 42 a 62 px) y las filas de categorías. En un
  teléfono bajito la moneda se cambia en el símbolo y los bloques van más juntos.
- **Las demás:** `Pantalla` mueve unos píxeles el espacio entre bloques (de -8 a +14) para que el
  borde, o la barra que flota, no parta un texto, un botón ni una fila (`useRespiro` y
  `elegirRespiro`). Se hace antes de pintar y se detiene en cuanto la persona toca o baja.

Se revisa con el alto de la app instalada: la ventana menos la barra de estado y la de gestos.

Los bordes del equipo los mide `ui/base.web.tsx`: Expo Router los da en cero en la web, y con la app
instalada en un iPhone los botones de abajo quedaban sobre la raya de inicio.

### Profundidad

Tres alturas, en `t.sombra`: `tarjeta` (sobre el fondo), `flotante` (la barra de abajo, una hoja de
acciones) y `hoja` (lo que tapa la pantalla). `tinta`, `control` y `cinta` son las de la tarjeta
principal, los controles y el botón de registrar. Las tarjetas no llevan borde: se separan por la
sombra en claro y por un filo de luz arriba en oscuro.

La tarjeta de tinta lleva un fondo dibujado que se mueve siempre, muy despacio (`FondoPanel`, en
`ui/cinta.tsx`): en Inicio, las cintas del logo; en Cuentas, lomas; en un viaje, nubes; en las demás,
el grabado de un billete. El monto de un formulario y el panel lateral llevan cintas lisas, más apagadas. Donde van las cifras el dibujo se apaga: el texto pequeño pasa de 4.5:1 en cualquier momento
de la vuelta. El botón de registrar lleva el degradado de la cinta.

### Columnas en lo ancho

- Dos medidas y nada más: **7 y 5** cuando una columna lleva lo principal y la otra lo acompaña;
  **1 y 1** en formularios y en listas que pesan lo mismo. Así el espacio del centro cae siempre en el
  mismo sitio al pasar de una pantalla a otra.
- `Parejas` (`ui/Parejas.tsx`) pone las secciones de los dos lados a la misma altura: empiezan y
  terminan juntas si estirarlas no pasa del 80 %. Si no se puede, no se estira nada a medias.
- Lo que se repite se alinea también en vertical: títulos, cajas y botones comparten borde con lo de
  arriba y lo de abajo. En Registrar, la cabecera, las dos tarjetas y el pie van en las mismas columnas.
- Un formulario va en dos tarjetas en escritorio, en una columna de tarjetas en tableta y en renglones
  cortos en el teléfono: las mismas funciones, cada una con su diseño.
- El pie de guardar es otra tarjeta: deja el mismo aire con el panel que las demás, termina a su altura y
  lo de adentro cae en los bordes de adentro de las de arriba. En el teléfono va pegado abajo.
- Un hueco no se rellena por rellenar. Si sobra sitio, se reparte; una pantalla corta va centrada.

### Movimiento

- Lo que se toca se hunde un poco y vuelve con un resorte (`Tocable`), lo que llega sube y aparece
  (`Aparece`) y las barras se llenan (`useSuave`). En el teléfono, una hoja se baja con el dedo.
- Fuera de los fondos de las tarjetas de tinta, el movimiento es solo para cambios de estado. Todo se
  apaga con "reducir movimiento" del sistema (`t.movimientoReducido`).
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

| Archivo             | Componentes                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `componentes.tsx`   | `Texto`, `Titulo`, `Tarjeta`, `Seccion`, `Divisor`, `Boton` (primario, secundario, fantasma, peligro, borrar, tinta: dentro del panel oscuro), `BotonIcono`, `Enlace`, `Fila`, `FilaInterruptor`, `Campo`, `MensajeError`, `Aviso` (info, aviso, éxito, peligro), `Segmentado`, `Chips`, `Barra`, `Kpi`, `Esqueleto`, `Cargando`, `Insignia`, `Sello`, `Avatar`, `Acciones` |
| `estructura.tsx`    | `Pantalla`, `Cabecera`, `EstadoVacio`, `EstadoError`, `BandaSinConexion`, `Hoja` (hoja abajo en teléfono, panel lateral en pantallas grandes, o al centro si es `corta`), `ProveedorEmergente` y `useEmergente` (aviso emergente con Deshacer)                                                                                                                              |
| `dinero.tsx`        | `Monto`, `textoMonto` y `TituloConOjo`: cómo se dibuja el dinero, con "ocultar montos" a un toque                                                                                                                                                                                                                                                                           |
| `graficos.tsx`      | `GraficoBarras`, `GraficoLinea`, `BarrasHorizontales`, `Leyenda`, rosca, medidor y mapa de días, en SVG propio. Todos se tocan: arriba se lee la cifra de lo señalado                                                                                                                                                                                                       |
| `iconos/`           | `Icono` y `tinteDe`: los dibujos propios de Koontar, en dos familias; el nombre se guarda en la base para las categorías                                                                                                                                                                                                                                                    |
| `ilustraciones.tsx` | `Ilustracion`: piezas propias con versión clara y oscura (ver [ilustracion.md](ilustracion.md))                                                                                                                                                                                                                                                                             |
| `marca.tsx`         | `Simbolo` y `Marca`: el logo de Branding/; se cambia con `npm run marca`                                                                                                                                                                                                                                                                                                    |
| `cinta.tsx`         | `RelieveTinta`, `FondoCinta`, `Desvanecido`: el degradado del logo                                                                                                                                                                                                                                                                                                          |
| `lateral.tsx`       | `FondoLateral`, `FichaElegida`, `CasillaIcono`, `Tecla`: el panel de navegación en lo ancho                                                                                                                                                                                                                                                                                 |
| `formulario.tsx`    | `PanelMonto`, `FichasElegir`, `BotonLista`, `FilaElegir`, `DosColumnas`, `Apartados`, `Apartado`, `PieFormulario`: las piezas de todo formulario. El monto primero, lo demás en apartados, y el pie dice en una frase qué se va a guardar                                                                                                                                   |
| `desplegable.tsx`   | `Desplegable`, `DesplegableVarias`, `AbreLista`, `DosCampos`: un campo que abre su lista; bajo el campo en lo ancho, en una hoja en el teléfono                                                                                                                                                                                                                             |
| `fichas.tsx`        | `FichasIr`, `Puntos`: accesos y explicaciones cortas para lo que sobra en lo ancho                                                                                                                                                                                                                                                                                          |
| `paginas.tsx`       | `RejillaPaginas` (fichas), `ListaPaginas` (renglones): lo que no cabe, por páginas en el mismo espacio. Las flechas son `Pasador`, en `componentes.tsx`                                                                                                                                                                                                                     |
| `Parejas.tsx`       | Dos columnas con las secciones a la misma altura                                                                                                                                                                                                                                                                                                                            |
| `movimiento.tsx`    | `Tocable`, `Aparece`, `Destello`, `Flota`, `useSuave`, `useEntrada`, `useConteo`. Todo se queda quieto si la persona pidió menos movimiento                                                                                                                                                                                                                                 |
| `cuadricula.tsx`    | `CuadriculaIconos`: elegir un ícono, con las columnas que llenan el ancho                                                                                                                                                                                                                                                                                                   |
| `tema.tsx`          | `ProveedorTema`, `useTema`, `crearEstilos`                                                                                                                                                                                                                                                                                                                                  |
| `deslizar.tsx`      | `Deslizar`: una fila que se desliza para borrar o duplicar; siempre un atajo de algo escrito                                                                                                                                                                                                                                                                                |
| `teclado.tsx`       | `TecladoNumerico`: el de registrar y el del PIN                                                                                                                                                                                                                                                                                                                             |
| `fallo.tsx`         | `PantallaFallo`: algo se rompió al dibujar y se puede reintentar                                                                                                                                                                                                                                                                                                            |
| `hapticos.ts`       | Vibraciones cortas (toque, impacto, éxito, aviso), si la persona las tiene activas; en la web, solo éxito y aviso, en Android                                                                                                                                                                                                                                               |

Si una pantalla necesita algo que no está en el catálogo, se añade al catálogo (con sus estados y
su accesibilidad) y después se usa; no se arma a mano en la pantalla.

Estilos de una pantalla:

```tsx
const useEstilos = crearEstilos((t) => ({
  caja: { gap: t.esp.md, padding: t.esp.lg, backgroundColor: t.c.superficie },
}));
```

## Qué se ve primero

Cada pantalla tiene un punto focal y un solo botón principal. La lista, pantalla por pantalla, y
cómo revisarlo están en [jerarquia-visual.md](jerarquia-visual.md).

### Lo último que usaste va primero

Donde se elige algo que la persona ya usó (categoría, cuenta, persona, moneda, etiqueta), la lista la
ordena `useRecientes().ordenar(lista, papel)`: primero lo último usado, detrás lo demás en su orden.

- El orden sale de sus últimos movimientos, así que es el mismo en todos sus equipos. Lo anotado sin
  internet cuenta; lo que se repite solo o viene del banco, no.
- En cuentas se dice el papel: `sale` o `entra`. Recibir una transferencia no adelanta una cuenta donde
  se elige de cuál pagar. La cuenta principal sigue elegida al abrir.
- Lo que la app sugiere por el nombre va delante de todo. «Sin categoría» nunca se adelanta.
- Las listas que se leen, no se eligen (Cuentas, Plan, Ajustes), conservan su orden.

### Elegir dentro de un formulario

Un formulario lateral es una columna de campos, no una pila de botones. Debe verse entero sin bajar.

- Hasta cuatro opciones cortas y fijas (cada cuánto, tipo de gasto): `Segmentado`.
- Lo demás (categoría, cuenta, persona, banco, moneda): `Desplegable`. Con más de 8 opciones trae
  buscador. `listaCuentas` y `listaCategorias` arman las opciones.
- Dos campos cortos que se leen juntos (fecha y hasta cuándo) van en `DosCampos`.
- Con pocos campos la `Hoja` es `corta`: al centro, no un panel medio vacío.
- Una fecha opcional es un solo campo que puede quedar vacío, no un interruptor más un campo.
- Las fichas grandes quedan para Registrar, donde elegir es la tarea y se hace a diario.

### Con muchísimos datos

Una pantalla mide casi lo mismo con 5 cuentas que con 130.

- **Listas:** `ListaPaginas` con `porPaginaDe(total)`: hasta 10 se ven enteras; más, de 8 en 8.
- **Elegir una cuenta:** `ElegirCuenta` pasa a páginas con más de 10 y agrega un buscador con más de 16.
  Con varios grupos en la misma columna (Transferir), 4 por grupo y un solo buscador arriba. En el
  teléfono, un renglón abre la lista, que también se busca.
- **Personas:** salen las ocho últimas; al escribir un nombre salen las que se llaman así.

### Sin ningún dato

- Una pantalla vacía dice qué va ahí y tiene un solo botón principal: el del centro, no otro arriba.
- Un campo que no se puede llenar todavía (pagar una deuda sin deudas) lo dice y lleva a crearlo.
- Cero no lleva signo, y un bloque que solo tendría ceros no sale.

## Ayudar a quien empieza

- **Primeros pasos** (`features/ayuda/pasos.ts`): en Inicio, uno a la vez, con su porqué y un botón que
  abre justo lo que pide. Un paso está hecho cuando los datos lo dicen, no cuando se toca.
- **Cada campo** dice si es `Obligatorio` u `Opcional`, y al quedar bien pone un visto dentro del
  campo, al final, si cabe. El signo de pregunta (`guia`), en gris y sin fondo, abre qué es y un ejemplo; funciona al tocar, sin depender del ratón.
- **Ver más no estira la pantalla** (`ui/paginas.tsx`): lo que no cabe de una vez pasa por páginas en el
  mismo sitio que ya ocupa lo primero. Las flechas se ven siempre, dicen en cuál vas ("2 de 3") y no se
  mueven al pasar; la última página va llena. En el teléfono también se desliza con el dedo, y la
  siguiente asoma cortada en el borde: esa es la señal de que hay más. Abre en la página de lo elegido,
  o en lo que toca hoy (la cuota que viene, la ronda por pagar). Nada de un scroll dentro de otro.
- **Un estado se dice una vez.** Si la fila ya pone "Por confirmar", no lleva además un punto.
- **Sin datos no se afirma nada.** Un "sí", un puntaje o un "bien" con todo en cero es inventado: se dice
  qué dato falta y dónde ponerlo.
- **Un consejo por pantalla** (`Consejo`), la primera vez y en una frase. Se quita y no vuelve.

## Movimiento

- Lo que se llena por algo bueno (metas, primeros pasos, puntaje) lleva un destello en la dirección en que
  crece. Una barra que se acerca a un límite no lo lleva: gastar más no se celebra.
- Solo el botón que se espera que se toque late (`llamado`), y solo uno por pantalla.

## Textos

La gente mira, no lee. En cada pantalla:

- lo primero es la cifra o la acción, no la explicación;
- una idea por línea y como mucho una línea de ayuda por campo, solo si sin ella se equivocarían;
- sin subtítulos que repitan el título, ni notas que repitan lo que ya se ve;
- se queda siempre lo que protege: qué se borra, qué no se puede deshacer, qué se envía y a dónde.

### Lo que escribe la persona

El contenido se adapta a la estructura, nunca al revés (`lib/nombres.ts`):

- **Al escribir:** un nombre admite 60 letras y una descripción, 80, igual que en la base. La cuenta
  ("48/60") sale solo al acercarse al límite.
- **Al mostrar:** en una lista, el título ocupa dos líneas como mucho, y una en los movimientos; luego,
  puntos. Debajo de una cara va nombre e inicial ("María A."), con otra inicial si dos coinciden. En una
  frase o un botón, `corto()` corta en palabra entera.
- **Una palabra enorme** se parte con guion; nunca ensancha su tarjeta ni pisa la de al lado.
- **Entero** se ve siempre al abrirlo, y el lector de pantalla lo lee completo.

### Palabras que entiende cualquiera

- Se dice lo que pasa, no el término: "Corregir saldo" y no "cuadrar"; "Baja la deuda" y no "capital";
  "Cuentas" y no "patrimonio"; "interés" para lo que cobra una deuda y "tasa" solo para cambiar moneda.
- Si el banco usa otra palabra, va en la ayuda ("El banco le dice capital") y en Palabras que usamos.
- Una pregunta se entiende sola, sin mirar lo de arriba: "¿Cuánto piensas gastar?", no "¿Con cuánto?".

## Navegación

En el teléfono, una barra que flota: Inicio, Movimientos, registrar en el centro, Plan y Cuentas.
Análisis se abre desde Inicio ("Ver análisis") y desde Movimientos. En tableta, riel; en escritorio,
barra lateral con las cinco áreas. Los dos son un panel azul noche que flota, igual en claro y en
oscuro: usan la paleta `lateral` dentro de `TemaOscuro` y las piezas de `ui/lateral.tsx` (la cinta del
logo, la ficha que viaja a la sección donde estás y la tecla que hace lo mismo). Las acciones de una cuenta o un movimiento van con `Acciones`:
botones redondos con su nombre en el teléfono, botones normales en lo ancho.

## Iconos

- Dibujos propios, ninguno de catálogo, en dos familias:
  - **Principal:** dos tonos del mismo color, cuerpo lleno y un detalle más claro. Dice de qué se
    trata: navegación, categorías, cuentas, avisos.
  - **Secundaria:** trazo de 2 px con puntas redondas. Dice qué hace: volver, cerrar, sumar, editar.
- En una fila, el ícono va en su ficha (`FichaIcono`) con el tinte de su tema: siempre el mismo.
- Un icono no se repite en la misma pantalla para cosas distintas.
- Un botón solo con icono lleva etiqueta accesible (`BotonIcono`).

## Reglas prohibidas

En `apps/app/src/app` y `apps/app/src/features`, `npm run guardas` falla si encuentra:

- **Colores sueltos:** hex (`#abc`, `#aabbcc`, `#aabbccdd`), `rgb()`, `rgba()`, `hsl()`. Usa
  `t.c.*`.
- **Bordes laterales de acento:** `borderLeftWidth`, `borderLeftColor`, `borderStartWidth`,
  `borderStartColor`. Para destacar, usa `Tarjeta`, `Insignia` o `Aviso`.
- **Mayúsculas por estilo:** `textTransform: 'uppercase'`. El texto se escribe como se lee.
- **Degradados:** `linear-gradient` o `LinearGradient`. Las pantallas usan colores planos; la
  cinta del logo vive en `ui/cinta.tsx`.
- **Emoji:** usa `Icono` o una ilustración.

Y advierte de `Number(` sobre algo llamado monto, saldo, importe o total: el dinero se maneja con
`@koontar/core`, nunca como float.

Además, por diseño:

- sin brillos ni efectos de vidrio, y sin más sombra de color que la del botón de registrar;
- sin textos dentro de imágenes;
- sin letra por debajo de 13 px.
