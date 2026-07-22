-- Migration: Subcategorías por defecto en categoria_plantilla
-- Ref: PENDIENTES.md §Deuda Técnica #1 (subcategorías pendientes),
--      documento-maestro-diseno.md 5.2.7 (árbol de categorías)
--
-- La plantilla global es plana (solo padres). Esta migración agrega
-- subcategorías por categoría padre para que el clonado por espacio
-- (sembrarCategoriasIniciales) entregue un árbol completo desde el día 1.
--
-- Diseño: la columna categoria_padre_id ya existe en categoria_plantilla
-- (ver 0003_catalogos_globales.sql). Solo hay que insertar filas hijo.

-- ── Subcategorías de Vivienda ────────────────────────────────────────────
WITH padre AS (SELECT id FROM categoria_plantilla WHERE nombre = 'Vivienda' AND es_sistema = TRUE LIMIT 1)
INSERT INTO categoria_plantilla (nombre, tipo, macro_categoria, orden, categoria_padre_id, es_sistema)
SELECT v.nombre, 'gasto', 'necesidad', v.orden, padre.id, TRUE
FROM (VALUES
  ('Alquiler / hipoteca', 101),
  ('Condominio / mantenimiento', 102),
  ('Seguro de vivienda', 103),
  ('Reparaciones del hogar', 104)
) AS v(nombre, orden), padre;

-- ── Subcategorías de Servicios ───────────────────────────────────────────
WITH padre AS (SELECT id FROM categoria_plantilla WHERE nombre = 'Servicios (luz, agua, internet)' AND es_sistema = TRUE LIMIT 1)
INSERT INTO categoria_plantilla (nombre, tipo, macro_categoria, orden, categoria_padre_id, es_sistema)
SELECT v.nombre, 'gasto', 'necesidad', v.orden, padre.id, TRUE
FROM (VALUES
  ('Electricidad (EDESUR/EDENORTE/EDEESTE)', 111),
  ('Agua potable (CAASD)', 112),
  ('Internet / cable', 113),
  ('Telefonía móvil', 114),
  ('Gas doméstico', 115)
) AS v(nombre, orden), padre;

-- ── Subcategorías de Supermercado ────────────────────────────────────────
WITH padre AS (SELECT id FROM categoria_plantilla WHERE nombre = 'Supermercado' AND es_sistema = TRUE LIMIT 1)
INSERT INTO categoria_plantilla (nombre, tipo, macro_categoria, orden, categoria_padre_id, es_sistema)
SELECT v.nombre, 'gasto', 'necesidad', v.orden, padre.id, TRUE
FROM (VALUES
  ('Alimentos y despensa', 121),
  ('Limpieza del hogar', 122),
  ('Higiene personal', 123),
  ('Colmado / bodega', 124)
) AS v(nombre, orden), padre;

-- ── Subcategorías de Transporte ──────────────────────────────────────────
WITH padre AS (SELECT id FROM categoria_plantilla WHERE nombre = 'Transporte' AND es_sistema = TRUE LIMIT 1)
INSERT INTO categoria_plantilla (nombre, tipo, macro_categoria, orden, categoria_padre_id, es_sistema)
SELECT v.nombre, 'gasto', 'necesidad', v.orden, padre.id, TRUE
FROM (VALUES
  ('Combustible', 131),
  ('Transporte público / OMSA', 132),
  ('Taxi / Uber / Caribe', 133),
  ('Mantenimiento del vehículo', 134),
  ('ITBI / seguros del vehículo', 135)
) AS v(nombre, orden), padre;

-- ── Subcategorías de Salud ───────────────────────────────────────────────
WITH padre AS (SELECT id FROM categoria_plantilla WHERE nombre = 'Salud' AND es_sistema = TRUE LIMIT 1)
INSERT INTO categoria_plantilla (nombre, tipo, macro_categoria, orden, categoria_padre_id, es_sistema)
SELECT v.nombre, 'gasto', 'necesidad', v.orden, padre.id, TRUE
FROM (VALUES
  ('Medicamentos', 141),
  ('Consultas médicas', 142),
  ('Laboratorios / clínicas', 143),
  ('Seguro médico (ARS)', 144),
  ('Óptica / dental', 145)
) AS v(nombre, orden), padre;

-- ── Subcategorías de Educación ───────────────────────────────────────────
WITH padre AS (SELECT id FROM categoria_plantilla WHERE nombre = 'Educación' AND es_sistema = TRUE LIMIT 1)
INSERT INTO categoria_plantilla (nombre, tipo, macro_categoria, orden, categoria_padre_id, es_sistema)
SELECT v.nombre, 'gasto', 'necesidad', v.orden, padre.id, TRUE
FROM (VALUES
  ('Colegio / universidad', 151),
  ('Libros y materiales', 152),
  ('Cursos y capacitación', 153)
) AS v(nombre, orden), padre;

-- ── Subcategorías de Entretenimiento ────────────────────────────────────
WITH padre AS (SELECT id FROM categoria_plantilla WHERE nombre = 'Entretenimiento' AND es_sistema = TRUE LIMIT 1)
INSERT INTO categoria_plantilla (nombre, tipo, macro_categoria, orden, categoria_padre_id, es_sistema)
SELECT v.nombre, 'gasto', 'deseo', v.orden, padre.id, TRUE
FROM (VALUES
  ('Streaming (Netflix, Spotify, etc.)', 201),
  ('Salidas y actividades', 202),
  ('Juegos y aplicaciones', 203),
  ('Viajes y vacaciones', 204)
) AS v(nombre, orden), padre;

-- ── Subcategorías de Ropa y accesorios ──────────────────────────────────
WITH padre AS (SELECT id FROM categoria_plantilla WHERE nombre = 'Ropa y accesorios' AND es_sistema = TRUE LIMIT 1)
INSERT INTO categoria_plantilla (nombre, tipo, macro_categoria, orden, categoria_padre_id, es_sistema)
SELECT v.nombre, 'gasto', 'deseo', v.orden, padre.id, TRUE
FROM (VALUES
  ('Ropa', 211),
  ('Calzado', 212),
  ('Accesorios y joyería', 213)
) AS v(nombre, orden), padre;

-- ── Subcategorías de Restaurantes y delivery ────────────────────────────
WITH padre AS (SELECT id FROM categoria_plantilla WHERE nombre = 'Restaurantes y delivery' AND es_sistema = TRUE LIMIT 1)
INSERT INTO categoria_plantilla (nombre, tipo, macro_categoria, orden, categoria_padre_id, es_sistema)
SELECT v.nombre, 'gasto', 'deseo', v.orden, padre.id, TRUE
FROM (VALUES
  ('Almuerzo / cena fuera', 221),
  ('Café y snacks', 222),
  ('Delivery (Pinch / yippy / etc.)', 223)
) AS v(nombre, orden), padre;

-- ── Subcategorías de Ingresos ────────────────────────────────────────────
WITH padre AS (SELECT id FROM categoria_plantilla WHERE nombre = 'Salario' AND es_sistema = TRUE LIMIT 1)
INSERT INTO categoria_plantilla (nombre, tipo, macro_categoria, orden, categoria_padre_id, es_sistema)
SELECT v.nombre, 'ingreso', NULL, v.orden, padre.id, TRUE
FROM (VALUES
  ('Quincena / mensualidad', 11),
  ('Regalía pascual', 12),
  ('Décimo mes', 13),
  ('Bonificación', 14)
) AS v(nombre, orden), padre;

-- ── Función: sembrar subcategorías para un espacio ya existente ──────────
-- Permite que espacios creados antes de esta migración obtengan las
-- subcategorías clonando la plantilla extendida.
CREATE OR REPLACE FUNCTION sembrar_subcategorias_espacio(p_espacio_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_insertadas INTEGER := 0;
BEGIN
  -- Solo insertar subcategorías que el espacio no tenga aún (idempotente).
  -- Usa el nombre del padre en categoria_plantilla para encontrar la
  -- categoría padre equivalente en el espacio (por nombre).
  INSERT INTO categorias (espacio_id, nombre, tipo, macro_categoria, orden, categoria_padre_id, icono, color, es_sistema)
  SELECT
    p_espacio_id,
    pt.nombre,
    pt.tipo,
    pt.macro_categoria,
    pt.orden,
    c_padre.id,  -- padre en el espacio (por nombre match con plantilla padre)
    NULL,
    NULL,
    TRUE
  FROM categoria_plantilla pt
  -- resolver padre en plantilla
  JOIN categoria_plantilla pt_padre ON pt_padre.id = pt.categoria_padre_id
  -- resolver padre ya clonado en el espacio
  JOIN categorias c_padre ON c_padre.espacio_id = p_espacio_id
    AND c_padre.nombre = pt_padre.nombre
  -- no duplicar subcategorías que ya existen en el espacio
  WHERE NOT EXISTS (
    SELECT 1 FROM categorias c_hijo
    WHERE c_hijo.espacio_id = p_espacio_id
      AND c_hijo.nombre = pt.nombre
      AND c_hijo.categoria_padre_id = c_padre.id
  )
  AND pt.categoria_padre_id IS NOT NULL  -- solo subcategorías
  AND pt.es_sistema = TRUE;

  GET DIAGNOSTICS v_insertadas = ROW_COUNT;
  RETURN v_insertadas;
END;
$$;

COMMENT ON FUNCTION sembrar_subcategorias_espacio IS 
  'Clona las subcategorías globales al espacio dado, idempotente. '
  'Llamar desde onboarding o desde Configuración/Categorías para obtener el árbol completo. '
  'Retorna el número de subcategorías insertadas.';
