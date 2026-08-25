-- Confirmar una ocurrencia sugerida pasa a ser UNA operación atómica.
--
-- ── El fallo que evita ───────────────────────────────────────────────────
--
-- `confirmarOcurrencia` hacía tres viajes a la base desde TypeScript: insertar
-- el movimiento, pedir la fecha siguiente (`fn_sumar_periodo`) y actualizar la
-- plantilla. Si el segundo o el tercero fallaban —red caída, timeout, un
-- despliegue a mitad— el movimiento quedaba insertado y `proxima_fecha` sin
-- avanzar. La sugerencia seguía apareciendo como pendiente y el usuario, que
-- ve un aviso que no se va, la confirma otra vez: dos movimientos idénticos
-- para el mismo mes, y el saldo de la cuenta descuadrado.
--
-- Nada de eso puede pasar dentro de una función: o se hace todo o no se hace
-- nada. Además ahorra dos viajes de red en el camino más usado de la pantalla.
--
-- ── Por qué el monto es un parámetro ────────────────────────────────────
--
-- El sentido de una plantilla 'sugerida' es justo que el importe real cambia
-- cada vez (la factura de la luz de este mes no es la del mes pasado). El monto
-- de la plantilla se conserva como referencia para la próxima sugerencia; el
-- que se registra es el que el usuario confirma.
--
-- SECURITY INVOKER a propósito: así la RLS de `movimientos` y de
-- `plantillas_recurrentes` sigue aplicando exactamente igual que si el insert
-- viniera de la aplicación. Una función DEFINER aquí solo serviría para
-- saltarse las policies que queremos que actúen.

create or replace function fn_confirmar_ocurrencia(
  p_plantilla_id uuid,
  p_monto numeric
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  p record;
  v_movimiento_id uuid;
  v_siguiente date;
begin
  if p_monto is null or p_monto <= 0 then
    raise exception 'El monto debe ser mayor que cero.';
  end if;

  -- `for update` bloquea la fila mientras dura la transacción: dos pulsaciones
  -- rápidas del mismo botón (o dos pestañas abiertas) se serializan en vez de
  -- generar dos movimientos para la misma ocurrencia. La segunda encontrará
  -- `proxima_fecha` ya avanzada.
  select * into p
  from plantillas_recurrentes
  where id = p_plantilla_id and estado = 'activo'
  for update;

  if not found then
    raise exception 'La programación ya no existe.';
  end if;

  if not p.activa then
    raise exception 'La programación está en pausa.';
  end if;

  insert into movimientos (
    espacio_id, tipo, fecha, monto, descripcion,
    categoria_id, cuenta_origen_id, cuenta_destino_id, tarjeta_id,
    es_hormiga, es_extraordinario, plantilla_recurrente_id
  ) values (
    p.espacio_id, p.tipo, p.proxima_fecha::timestamptz, p_monto, p.descripcion,
    p.categoria_id, p.cuenta_origen_id, p.cuenta_destino_id, p.tarjeta_id,
    p.es_hormiga, p.es_extraordinario, p.id
  )
  returning id into v_movimiento_id;

  v_siguiente := fn_sumar_periodo(p.proxima_fecha, p.frecuencia, p.intervalo, p.dia_mes);

  update plantillas_recurrentes
  set proxima_fecha = v_siguiente,
      ultima_generacion = now(),
      activa = case
                 when p.fecha_fin is not null and v_siguiente > p.fecha_fin then false
                 else activa
               end
  where id = p_plantilla_id;

  return v_movimiento_id;
end;
$$;

comment on function fn_confirmar_ocurrencia(uuid, numeric) is
  'Registra la ocurrencia pendiente de una plantilla sugerida y avanza su proxima_fecha, todo en una transacción. Evita el movimiento duplicado que producía hacerlo en tres viajes desde la aplicación.';

grant execute on function fn_confirmar_ocurrencia(uuid, numeric) to authenticated;
