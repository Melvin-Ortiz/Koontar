-- Los precios de las equivalencias del gasto hormiga, como parámetros.
--
-- ── Por qué ──────────────────────────────────────────────────────────────
--
-- §5.14 pide que el reporte de gasto hormiga traduzca el total a algo
-- reconocible ("= 1.4 pasajes a Punta Cana"). La primera versión llevaba los
-- precios en un array de TypeScript:
--
--   { descripcion: "tanques de gasolina", precio: 3500 }
--
-- Eso incumple una de las reglas duras del proyecto —"cero números mágicos en
-- código: todo umbral, tasa o plazo es parámetro configurable"— y además
-- envejece solo: un tanque de gasolina no cuesta lo mismo dentro de dos años, y
-- un usuario fuera de RD no reconoce ninguna de las cuatro referencias.
--
-- Con los precios en `parametros_catalogo` heredan la precedencia del sistema
-- entera: default global, override por espacio en `parametros_espacio`. El día
-- que exista la pantalla de parámetros, se editan sin tocar código.
--
-- Las DESCRIPCIONES se quedan en TypeScript a propósito: son copia de interfaz,
-- no umbrales. Meter texto de pantalla en una tabla de parámetros lo convertiría
-- en un sistema de traducción a medias.

insert into parametros_catalogo (clave, etiqueta, descripcion, tipo_dato, valor_default, modulo, unidad)
values
  ('hormiga.referencia.internet', 'Equivalencia: mes de internet',
   'Precio de referencia de un mes de internet, para traducir el gasto hormiga a algo reconocible.',
   'numero', '1800'::jsonb, 'gastos', 'RD$'),
  ('hormiga.referencia.gasolina', 'Equivalencia: tanque de gasolina',
   'Precio de referencia de un tanque de gasolina.',
   'numero', '3500'::jsonb, 'gastos', 'RD$'),
  ('hormiga.referencia.despensa', 'Equivalencia: compra de despensa',
   'Precio de referencia de una compra de supermercado del mes.',
   'numero', '6000'::jsonb, 'gastos', 'RD$'),
  ('hormiga.referencia.viaje', 'Equivalencia: pasaje a Punta Cana',
   'Precio de referencia de un pasaje, la equivalencia que el documento maestro pone como ejemplo.',
   'numero', '12000'::jsonb, 'gastos', 'RD$')
on conflict (clave) do nothing;
