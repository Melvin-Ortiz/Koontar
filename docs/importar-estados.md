# Importar estados de cuenta

Cómo lee Koontar un estado de cuenta o de tarjeta y qué tan comprobado está cada banco.

## Qué se puede importar

| Archivo                      | Cómo se lee                                                        |
| ---------------------------- | ------------------------------------------------------------------ |
| PDF con texto                | pdf.js, por la posición de cada palabra. Pide la clave si la tiene |
| PDF escaneado o foto         | `lectura/letras.ts` en el equipo, con aviso de revisar             |
| Excel `.xlsx`                | Lector propio (zip y XML)                                          |
| Excel `.xls` (97 a 2003)     | Lector propio (`lectura/xls.ts`), sin fórmulas ni macros           |
| `.xls` que es una página web | Por su tabla                                                       |
| CSV y texto alineado         | UTF-8, Windows-1252 y UTF-16, con o sin títulos                    |
| OFX y QFX                    | Directo                                                            |
| Texto pegado                 | `lectura/pegado.ts`: de una web, un PDF, una tabla o la app        |

Un `.xls` de antes de 1997 o con clave no se lee: se pide guardarlo como `.xlsx`.

Nada de esto sale del equipo. `scripts/lector.mjs` copia pdf.js, las redes que leen letras y
tesseract.js (el respaldo) a `public/lector` antes de `web` y `export:web`, y la pantalla los descarga solo cuando hacen falta.

### Lo que se pega

Al copiar, las columnas llegan de tres maneras: separadas con tabulaciones, todo en un renglón, o
cada casilla en el suyo. Se prueban las tres y gana la que cuadra con los saldos. La app de un banco
no trae saldos: ahí se lee la fecha, el nombre y el monto con su signo, y la pantalla lo dice.

No se adivina: si el texto llega columna por columna, o trae RD$ y US$ en columnas aparte, se pide el
archivo. Los 17 estados reales de BHD, copiados de su PDF, dan los mismos movimientos que el archivo.
De los demás bancos solo se han probado copias inventadas.

## Cómo sabe que leyó bien

1. Cada balance impreso tiene que salir del anterior con el monto de la línea.
2. El saldo final tiene que salir del inicial con todos los movimientos.
3. Si el banco pone al pie cuántos débitos y créditos hubo, tienen que estar todos.

4. Si un estado de tarjeta trae dos resúmenes con las mismas palabras (la tarjeta y la línea de
   cuotas), valen los saldos que explican los movimientos leídos.

Si algo falla, lo dice y marca la línea donde se pierde la cuenta. Si el archivo no trae saldos,
también lo dice.

## Cobertura

Un banco está **comprobado** solo si se leyó un estado real suyo y cuadró. Lo demás se prueba con
copias inventadas (`features/importar/muestras`). En la app salen en tres grupos: comprobados,
con el formato que publica el banco, y por sus columnas.

| Banco                                                    | Cuenta                                   | Tarjeta                             |
| -------------------------------------------------------- | ---------------------------------------- | ----------------------------------- |
| BHD                                                      | Comprobada (17 estados reales de 2, PDF) | Guía oficial, con Cuotas BHD aparte |
| Scotiabank                                               | Forma conocida, PDF                      | Guía oficial                        |
| APAP                                                     | Forma conocida, PDF; histórico, guía     | Lector general                      |
| Popular                                                  | Forma conocida, PDF y CSV                | Lector general                      |
| Banreservas                                              | Forma conocida en CSV; PDF, general      | Lector general                      |
| Santa Cruz                                               | Forma conocida en CSV; PDF, general      | Lector general                      |
| Qik                                                      | Forma conocida, PDF                      | Forma conocida, PDF                 |
| Lafise                                                   | Lector general                           | Forma conocida, RD$ y US$           |
| Los demás de `lectura/bancos.ts`, y cualquier otro banco | Lector general                           | Lector general                      |

"Forma conocida" quiere decir que la disposición sale de guías de terceros o de código público.

### De dónde sale cada forma

Consultado el 29 de diciembre de 2026:

- BHD, tarjeta: "Cómo leer el estado de cuenta" (static.bhd.com.do). Trae la línea de Cuotas BHD
  con su propio "Balance anterior" y "Balance al corte": no son los de la tarjeta.
- Scotiabank, tarjeta: guía del estado (do.scotiabank.com, documento 12061). Escribe "Última fecha
  de pago", "Total pago mínimo", "Saldo actual" y centavos sin cero (".85").
- APAP: Guía de uso de En Línea Empresas (apap.com.do). El histórico exporta PDF y Excel, con
  Moneda y Estatus: lo que diga Fallido, En proceso, Nuevo o Incompleto no se importa.
- Promerica: guías de Promerica Móvil RD (promerica.com.do), para saber dónde se baja.
- Banesco, BDI y Banreservas: sus páginas dicen dónde se baja, no cómo es el archivo.
- Superintendencia de Bancos: el Reglamento de Tarjetas de Crédito (art. 13) y su instructivo
  mandan a mostrar el crédito diferido aparte, sin sumarlo al balance de la tarjeta, y a poner la
  fecha de posteo y la de la transacción. Por eso el lector hace lo mismo con todos.

Popular, Banreservas, Santa Cruz, Qik y Lafise no publican una muestra de su estado de cuenta.

**Para comprobar un banco:** leer un estado real en local (nunca subirlo al repositorio ni usar
sus datos en una prueba), confirmar que cuadra, copiar su forma con datos inventados a
`muestras/estados.ts` y subir su nivel en `lectura/bancos.ts` y en esta tabla.

## Piezas

- `features/importar/lectura`: de bytes a `Estado[]`. Lógica pura, sin interfaz.
- `features/importar/preparar.ts`: qué es cada línea, su categoría, a qué cuenta va, pases.
- `features/importar/entorno.ts`: pdf.js, las redes y tesseract.js en el navegador.
- `supabase/migrations/20270110000000_importar_estados.sql`: guardar en lote y deshacer.

Si el servidor todavía no tiene esa migración, la app registra los movimientos uno por uno: no se
unen pases ni se puede deshacer de una vez.
