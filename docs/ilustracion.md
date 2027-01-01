# Dirección de arte: ilustración

Las ilustraciones acompañan; nunca explican solas. Una pantalla vacía, una bienvenida o una meta
lograda se entienden por su texto, y la ilustración les da calidez.

## Cómo se hacen

- **Los elementos se generan con Nano Banana** (el modelo de imagen de Gemini): objetos,
  personas y escenas. Se generan todas las piezas de una tanda en el mismo chat para que
  compartan trazo y luz.
- **Sin texto dentro de la imagen.** Ni títulos, ni cifras, ni letreros, ni logotipos. Todo el
  texto lo pone la app, con su tipografía y sus traducciones, para que se pueda leer con lector de
  pantalla, cambiar a letra de lectura fácil y corregir sin volver a generar la imagen.
- **Fondo transparente o neutro.** Se entregan en PNG con transparencia (o sobre un fondo neutro
  liso que se recorta), para que queden bien sobre `fondo` y `superficie` en claro y en oscuro.
- **Una versión para tema claro y otra para oscuro.** En oscuro se bajan los blancos y se evitan
  los bordes claros que brillan sobre fondo oscuro.
- La composición final (recorte, tamaño, márgenes) se hace aparte, y la pieza se registra en
  `apps/app/src/ui/ilustraciones.tsx` con `require` estático desde `apps/app/assets/ilustraciones/`.

## Estilos por tipo de pantalla

No todas las piezas tienen que verse iguales; cada tipo de pantalla busca algo distinto.

| Tipo de pantalla                          | Qué busca                    | Estilo                                                                   |
| ----------------------------------------- | ---------------------------- | ------------------------------------------------------------------------ |
| Bienvenida y onboarding                   | Confianza y ganas de empezar | Escenas con personas, cálidas, con profundidad suave y luz de mañana     |
| Estados vacíos (movimientos, metas, plan) | Invitar a dar el primer paso | Un objeto protagonista, simple, con mucho aire alrededor                 |
| Logros (meta lograda, mes cerrado)        | Celebrar sin exagerar        | Más color y movimiento, una persona o un objeto en un momento de alegría |
| Avisos, sin conexión y errores            | Calmar                       | Objetos tranquilos, paleta apagada, nada que parezca alarma              |
| Análisis y patrimonio                     | Claridad                     | Formas geométricas limpias, cercanas a un diagrama, sin decoración       |

Las piezas sueltas están en `NombreIlustracion` (`vacio-*`, `meta-lograda`, `sin-conexion`,
`error`) y se piden sobre fondo magenta puro (#FF00FF), sin magenta ni rosado en el objeto, para
recortarlas con alfa limpio: así no quedan bordes blancos en el tema oscuro. Las escenas de entrada
y bienvenida son imágenes completas a todo el ancho en `assets/escenas/`.

## Fondos de las tarjetas de montos

Cada tarjeta principal lleva su dibujo, para saber dónde estás de un vistazo: en Inicio, cintas de
vidrio azul como las del logo; en Patrimonio, lomas esmeralda que suben; en un viaje, nubes al
atardecer con rutas de avión; en las demás, el grabado fino de un billete. El monto de cada formulario y
el panel lateral llevan cintas lisas del mismo juego, con la luz baja: acompañan y no piden la mirada.

- Se piden a un generador de imágenes en 16:9 sobre **negro puro**, con los bordes izquierdo y
  derecho a la misma altura para que se repitan sin costura, y sin texto, logos, marcos ni gente.
  El pedido nombra el motivo, los colores exactos y lo que no puede salir.
- Los artes están en `Branding/fondos/originales`. `Branding/fondos/monta.py` les quita el negro,
  casa los bordes y guarda dos capas transparentes por tarjeta en `apps/app/assets/fondos`.
- `FondoPanel` las mueve despacio y a ritmos distintos. Con «reducir movimiento» se quedan quietas,
  y donde van las cifras el dibujo se apaga para que se lean.

## Color

- Toma como base la paleta de `@koontar/tokens`: azul marino de la marca, azul de acción, verde
  azulado de las entradas y los tonos de las series. Puede haber colores de apoyo (piel, ropa,
  plantas), siempre suaves.
- El rojo no aparece salvo en `error`, y aun ahí con moderación.
- Sin degradados fuertes, brillos ni efectos de vidrio; luz y sombra suaves están bien.

## Personas y lugar

- **Inclusivas:** personas de distintas edades, tonos de piel, cuerpos y capacidades; parejas,
  familias y personas solas. Nadie como caricatura.
- **Dominicanas:** situaciones y objetos que se reconocen en RD sin caer en el cliché: el colmado,
  el motoconcho, la guagua, la quincena, el SAN entre vecinos, una casa con su marquesina, una
  mata de mango. Sin banderas ni playas de postal como recurso fácil.
- El dinero se muestra como algo cotidiano y manejable: una alcancía, un sobre, una libreta, un
  teléfono. Sin montañas de billetes ni lujo.

## Uso en la app

- Tamaño por defecto 180 px; nunca más ancha que la columna de texto que acompaña.
- Son decorativas para el lector de pantalla (`importantForAccessibility="no"`): el mensaje va en
  el texto de al lado.
- Si una pieza no existe todavía, `Ilustracion` deja un espacio vacío y la
  pantalla sigue funcionando.
