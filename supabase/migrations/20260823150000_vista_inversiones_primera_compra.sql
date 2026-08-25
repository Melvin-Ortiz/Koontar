-- Añade `primera_compra_fecha` a v_inversion_posiciones.
--
-- Por qué: el motor de cartera (`src/lib/inversiones.ts`) ya calcula CAGR y ya
-- tiene sus tests, pero la interfaz le pasaba `fechaPrimeraCompra: null` porque
-- la vista solo exponía `ultimo_precio_fecha` — la fecha en que se capturó el
-- precio, que no tiene nada que ver con cuándo se compró. Sin fecha de compra
-- no hay periodo que anualizar, así que el CAGR salía como guion en TODAS las
-- posiciones. Este es el dato que faltaba, no una fórmula nueva.
--
-- Se toma el MIN(fecha) de las operaciones de compra activas. Las ventas no
-- cuentan: el periodo de tenencia empieza cuando entró el primer lote.
--
-- Nota sobre ventas parciales: si el usuario vendió parte de la posición, el
-- CAGR se sigue midiendo desde la primera compra. Es una aproximación honesta
-- para el MVP; el cálculo exacto requiere lot-matching (emparejar cada venta
-- con el lote concreto que la surtió), que ya está declarado como pendiente
-- desde 0012 y no se resuelve aquí.

create or replace view v_inversion_posiciones
with (security_invoker = true)
as
with compras as (
  select activo_inversion_id,
    sum(cantidad) as cantidad_comprada,
    sum(cantidad * coalesce(precio_unitario, 0) + comision) as costo_total,
    min(fecha) as primera_compra
  from inversion_operaciones
  where estado = 'activo' and tipo = 'compra'
  group by activo_inversion_id
),
ventas as (
  select activo_inversion_id, sum(cantidad) as cantidad_vendida
  from inversion_operaciones
  where estado = 'activo' and tipo = 'venta'
  group by activo_inversion_id
),
ultimo_precio as (
  select distinct on (activo_inversion_id) activo_inversion_id, precio, fecha
  from inversion_precios_historicos
  where estado = 'activo'
  order by activo_inversion_id, fecha desc
)
select
  a.id as activo_inversion_id,
  a.espacio_id,
  a.nombre,
  a.clase,
  (coalesce(c.cantidad_comprada, 0) - coalesce(v.cantidad_vendida, 0)) as cantidad_actual,
  case when coalesce(c.cantidad_comprada, 0) > 0 then round(c.costo_total / c.cantidad_comprada, 8) end as costo_promedio_ponderado,
  up.precio as ultimo_precio,
  up.fecha as ultimo_precio_fecha,
  (coalesce(c.cantidad_comprada, 0) - coalesce(v.cantidad_vendida, 0)) * up.precio as valor_mercado,
  (coalesce(c.cantidad_comprada, 0) - coalesce(v.cantidad_vendida, 0)) * up.precio
    - (coalesce(c.cantidad_comprada, 0) - coalesce(v.cantidad_vendida, 0))
      * (case when coalesce(c.cantidad_comprada, 0) > 0 then c.costo_total / c.cantidad_comprada else 0 end)
    as ganancia_perdida_no_realizada,
  -- La columna nueva va AL FINAL, no en su lugar "lógico" junto a
  -- `ultimo_precio_fecha`: `create or replace view` solo admite AÑADIR columnas
  -- al final. Insertarla en medio renombra las posteriores y Postgres lo
  -- rechaza con "cannot change name of view column". La alternativa —drop y
  -- recrear— tumbaría cualquier objeto que dependa de la vista.
  --
  -- `inversion_operaciones.fecha` es timestamptz y el motor de CAGR trabaja con
  -- 'YYYY-MM-DD': se castea aquí para que el borde de lectura no tenga que
  -- adivinar el formato ni recortar cadenas.
  c.primera_compra::date as primera_compra_fecha
from activos_inversion a
left join compras c on c.activo_inversion_id = a.id
left join ventas v on v.activo_inversion_id = a.id
left join ultimo_precio up on up.activo_inversion_id = a.id
where a.estado = 'activo';
