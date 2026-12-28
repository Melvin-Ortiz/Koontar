# Importar estados de cuenta

Cómo lee Koontar un estado de cuenta o de tarjeta y qué tan comprobado está cada banco.

## Qué se puede importar

| Archivo                      | Cómo se lee                                                        |
| ---------------------------- | ------------------------------------------------------------------ |
| PDF con texto                | pdf.js, por la posición de cada palabra. Pide la clave si la tiene |
| PDF escaneado o foto         | tesseract.js en español, con aviso de revisar                      |
| Excel `.xlsx`                | Lector propio (zip y XML)                                          |
| `.xls` que es una página web | Por su tabla                                                       |
| CSV y texto alineado         | UTF-8, Windows-1252 y UTF-16, con o sin títulos                    |
| OFX y QFX                    | Directo                                                            |

El `.xls` antiguo de verdad (binario) no se lee: se pide guardarlo como `.xlsx`.

Nada de esto sale del equipo. `scripts/lector.mjs` copia pdf.js y tesseract.js a `public/lector`
antes de `web` y `export:web`, y la pantalla los descarga solo cuando hacen falta.

## Cómo sabe que leyó bien

1. Cada balance impreso tiene que salir del anterior con el monto de la línea.
2. El saldo final tiene que salir del inicial con todos los movimientos.
3. Si el banco pone al pie cuántos débitos y créditos hubo, tienen que estar todos.

Si algo falla, lo dice y marca la línea donde se pierde la cuenta. Si el archivo no trae saldos,
también lo dice.

## Cobertura

Un banco está **comprobado** solo si se leyó un estado real suyo y cuadró. Lo demás se probó con
copias inventadas (`features/importar/muestras`) y se muestra en la app como "En pruebas".

| Banco                                                    | Cuenta                              | Tarjeta                   |
| -------------------------------------------------------- | ----------------------------------- | ------------------------- |
| BHD                                                      | Comprobada (6 estados reales, PDF)  | Copia inventada           |
| Popular                                                  | Forma conocida, PDF y CSV           | Lector general            |
| Banreservas                                              | Forma conocida en CSV; PDF, general | Lector general            |
| Scotiabank                                               | Forma conocida, PDF                 | Lector general            |
| Santa Cruz                                               | Forma conocida en CSV; PDF, general | Lector general            |
| APAP                                                     | Forma conocida, PDF                 | Lector general            |
| Qik                                                      | Forma conocida, PDF                 | Forma conocida, PDF       |
| Lafise                                                   | Lector general                      | Forma conocida, RD$ y US$ |
| Los demás de `lectura/bancos.ts`, y cualquier otro banco | Lector general                      | Lector general            |

"Forma conocida" quiere decir que la disposición del archivo sale de guías o de código públicos;
aquí nadie la ha comprobado con un estado real.

**Para comprobar un banco:** leer un estado real en local (nunca subirlo al repositorio ni usar
sus datos en una prueba), confirmar que cuadra, copiar su forma con datos inventados a
`muestras/estados.ts` y subir su nivel en `lectura/bancos.ts` y en esta tabla.

## Piezas

- `features/importar/lectura`: de bytes a `Estado[]`. Lógica pura, sin interfaz.
- `features/importar/preparar.ts`: qué es cada línea, su categoría, a qué cuenta va, pases.
- `features/importar/entorno.ts`: pdf.js y tesseract.js en el navegador.
- `supabase/migrations/20270110000000_importar_estados.sql`: guardar en lote y deshacer.

Si el servidor todavía no tiene esa migración, la app registra los movimientos uno por uno: no se
unen pases ni se puede deshacer de una vez.
