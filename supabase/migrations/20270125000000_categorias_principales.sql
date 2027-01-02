-- Las compras de todos los días tienen su categoría: ropa, comer fuera, vehículo, tecnología, niños.
-- Un espacio nuevo nace con todas; a los que ya existen se les agregan solo las que no tienen.

create or replace function public._categorias_iniciales()
returns table (nombre text, tipo text, grupo text, icono text, orden smallint, sistema text, otros text[])
language sql immutable set search_path = public as $$
  select x.nombre, x.tipo, x.grupo, x.icono, x.orden::smallint, x.sistema, x.otros from (values
    ('Colmado y comida', 'gasto', 'flexible', 'basket', 10, null, '{}'::text[]),
    ('Supermercado', 'gasto', 'flexible', 'shopping-cart', 11, null, '{}'),
    ('Comer fuera', 'gasto', 'flexible', 'fork-knife', 12, null, '{restaurantes,restaurante,comida}'),
    ('Transporte', 'gasto', 'flexible', 'bus', 13, null, '{}'),
    ('Combustible', 'gasto', 'flexible', 'gas-pump', 14, null, '{gasolina}'),
    ('Vehículo', 'gasto', 'flexible', 'car', 15, null, '{carro,auto,motor,vehiculo}'),
    ('Alquiler o hipoteca', 'gasto', 'fijo', 'house', 20, null, '{}'),
    ('Luz', 'gasto', 'fijo', 'lightning', 21, null, '{}'),
    ('Agua', 'gasto', 'fijo', 'drop', 22, null, '{}'),
    ('Internet y teléfono', 'gasto', 'fijo', 'wifi-high', 23, null, '{}'),
    ('Recargas', 'gasto', 'flexible', 'device-mobile', 24, null, '{}'),
    ('Colegio y estudios', 'gasto', 'fijo', 'graduation-cap', 30, null, '{}'),
    ('Salud y farmacia', 'gasto', 'flexible', 'first-aid', 31, null, '{}'),
    ('Seguros', 'gasto', 'fijo', 'shield-check', 32, null, '{}'),
    ('Suscripciones', 'gasto', 'fijo', 'play-circle', 33, null, '{}'),
    ('Salidas', 'gasto', 'flexible', 'ticket', 40, null, '{}'),
    ('Ropa y zapatos', 'gasto', 'flexible', 't-shirt', 41, null, '{}'),
    ('Cuidado personal', 'gasto', 'flexible', 'scissors', 42, null, '{belleza,cuidado}'),
    ('Hogar', 'gasto', 'flexible', 'couch', 43, null, '{}'),
    ('Tecnología', 'gasto', 'flexible', 'laptop', 44, null, '{electronica,tecnologia}'),
    ('Niños y bebé', 'gasto', 'flexible', 'baby-bottle', 45, null, '{bebe,ninos,hijos}'),
    ('Ayuda a la familia', 'gasto', 'flexible', 'hand-heart', 46, null, '{}'),
    ('Regalos', 'gasto', 'flexible', 'gift', 47, null, '{}'),
    ('Iglesia y donaciones', 'gasto', 'flexible', 'church', 48, null, '{diezmo,ofrenda,ofrendas,donaciones}'),
    ('Gimnasio y deporte', 'gasto', 'flexible', 'barbell', 49, null, '{gym,deporte,deportes}'),
    ('Viajes', 'gasto', 'flexible', 'airplane', 50, null, '{vacaciones}'),
    ('Mascotas', 'gasto', 'flexible', 'paw-print', 51, null, '{}'),
    ('Marbete e impuestos', 'gasto', 'fijo', 'receipt', 52, null, '{}'),
    ('Otros gastos', 'gasto', 'flexible', 'dots-three-circle', 90, null, '{}'),
    ('Intereses y cargos', 'gasto', 'fijo', 'percent', 95, 'intereses', '{}'),
    ('Sin categoría', 'gasto', 'flexible', 'question', 99, 'sin_categoria', '{}'),
    ('Sueldo', 'ingreso', null, 'briefcase', 10, null, '{}'),
    ('Trabajos extra', 'ingreso', null, 'hammer', 11, null, '{chiripas,freelance}'),
    ('Negocio y ventas', 'ingreso', null, 'storefront', 12, null, '{}'),
    ('Remesas recibidas', 'ingreso', null, 'globe-hemisphere-west', 13, null, '{}'),
    ('Regalía', 'ingreso', null, 'confetti', 14, null, '{}'),
    ('Alquiler que cobras', 'ingreso', null, 'house', 15, null, '{renta,rentas,alquileres}'),
    ('Regalos y ayuda', 'ingreso', null, 'gift', 16, null, '{}'),
    ('Intereses ganados', 'ingreso', null, 'chart-line-up', 17, null, '{}'),
    ('Otros ingresos', 'ingreso', null, 'plus-circle', 90, null, '{}')
  ) x(nombre, tipo, grupo, icono, orden, sistema, otros);
$$;
revoke execute on function public._categorias_iniciales() from public, anon, authenticated;

create or replace function public._sembrar_categorias(p_espacio uuid) returns void
language sql security definer set search_path = public as $$
  insert into public.categorias (espacio_id, nombre, tipo, grupo, icono, orden, sistema)
  select p_espacio, c.nombre, c.tipo, c.grupo, c.icono, c.orden, c.sistema
  from public._categorias_iniciales() c;
$$;
revoke execute on function public._sembrar_categorias(uuid) from public, anon, authenticated;

-- ------------------------------------------------------------------ los espacios que ya existen

-- «Ropa y cuidado personal» se parte en dos solo donde nunca se usó. Si tiene historia se queda
-- como está: partirla pondría la barbería de antes en la ropa.
update public.categorias c set nombre = 'Ropa y zapatos'
where c.nombre = 'Ropa y cuidado personal' and c.tipo = 'gasto' and c.padre_id is null
  and not exists (select 1 from public.movimiento_categorias m where m.categoria_id = c.id)
  and not exists (select 1 from public.presupuestos p where p.categoria_id = c.id)
  and not exists (select 1 from public.recurrentes r where r.categoria_id = c.id)
  and not exists (select 1 from public.favoritos f where f.categoria_id = c.id)
  and not exists (select 1 from public.categorias h where h.padre_id = c.id)
  and not exists (select 1 from public.categorias o where o.espacio_id = c.espacio_id and o.tipo = 'gasto'
    and o.padre_id is null and lower(o.nombre) = 'ropa y zapatos');

-- El tenedor pasa a «Comer fuera»; «Salidas» lleva una entrada, si nadie le cambió el dibujo.
update public.categorias set icono = 'ticket'
where nombre = 'Salidas' and tipo = 'gasto' and padre_id is null and icono = 'fork-knife';

-- El orden nuevo, solo en las que conservan su nombre y el lugar con que nacieron.
update public.categorias c set orden = n.orden
from public._categorias_iniciales() n
where c.nombre = n.nombre and c.tipo = n.tipo and c.padre_id is null and c.sistema is null
  and c.orden between 10 and 60 and c.orden <> n.orden;

-- Las que faltan. No se repite una que la persona ya tiene con otro nombre («Gimnasio», «Carro»),
-- ni vuelve una que archivó.
insert into public.categorias (espacio_id, nombre, tipo, grupo, icono, orden)
select e.espacio_id, n.nombre, n.tipo, n.grupo, n.icono, n.orden
from (select distinct espacio_id from public.categorias) e
cross join public._categorias_iniciales() n
where n.nombre in ('Comer fuera', 'Vehículo', 'Ropa y zapatos', 'Cuidado personal', 'Tecnología',
    'Niños y bebé', 'Iglesia y donaciones', 'Gimnasio y deporte', 'Viajes',
    'Trabajos extra', 'Alquiler que cobras', 'Regalos y ayuda')
  and not exists (
    select 1 from public.categorias c,
      lateral (select split_part(translate(lower(c.nombre), 'áéíóúñ', 'aeioun'), ' ', 1) as una) p
    where c.espacio_id = e.espacio_id and c.tipo = n.tipo and c.padre_id is null
      and (p.una = split_part(translate(lower(n.nombre), 'áéíóúñ', 'aeioun'), ' ', 1)
        or p.una = any (n.otros)
        or (n.nombre = 'Cuidado personal' and c.nombre = 'Ropa y cuidado personal')));
