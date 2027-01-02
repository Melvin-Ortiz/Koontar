-- Un espacio nace con las categorías principales; uno de antes recibe solo las que no tiene.
\set nora '00000000-0000-0000-0000-0000000000f4'
\set olga '00000000-0000-0000-0000-0000000000f5'
insert into auth.users (id, email) values (:'nora', 'nora@koontar.test'), (:'olga', 'olga@koontar.test');
select prueba.como(:'nora');
create temp table n as select public.completar_onboarding(jsonb_build_object('pais', 'DO', 'frecuencia_cobro', 'irregular',
  'cuentas', jsonb_build_array(jsonb_build_object('nombre', 'Efectivo', 'tipo', 'efectivo', 'saldo', '1000')))) as e;
select prueba.como(:'olga');
create temp table o as select public.completar_onboarding(jsonb_build_object('pais', 'DO', 'frecuencia_cobro', 'irregular',
  'cuentas', jsonb_build_array(jsonb_build_object('nombre', 'Efectivo', 'tipo', 'efectivo', 'saldo', '1000')))) as e;
reset role;
select prueba.ok((select count(*) from public.categorias where espacio_id = (select e from n)) = 40
  and (select count(*) from public.categorias where espacio_id = (select e from n)
    and nombre in ('Ropa y zapatos', 'Comer fuera', 'Vehículo', 'Tecnología', 'Niños y bebé')) = 5,
  'un espacio nace con las 40 categorías');
select prueba.ok((select count(*) from public.favoritos where espacio_id = (select e from n) and categoria_id is not null) = 4,
  'los favoritos encuentran su categoría');

-- Los dos vuelven a como nacían antes. Nora nunca usó la de ropa; Olga sí, y además tiene su «Gym».
delete from public.categorias where espacio_id in (select e from n union select e from o)
  and nombre in ('Comer fuera', 'Vehículo', 'Cuidado personal', 'Tecnología', 'Niños y bebé', 'Iglesia y donaciones',
    'Gimnasio y deporte', 'Viajes', 'Trabajos extra', 'Alquiler que cobras', 'Regalos y ayuda');
update public.categorias set nombre = 'Ropa y cuidado personal'
  where espacio_id in (select e from n union select e from o) and nombre = 'Ropa y zapatos';
update public.categorias set icono = 'fork-knife' where espacio_id = (select e from n) and nombre = 'Salidas';
update public.categorias set icono = 'confetti' where espacio_id = (select e from o) and nombre = 'Salidas';
insert into public.categorias (espacio_id, nombre, tipo, grupo, icono) select e, 'Gym', 'gasto', 'flexible', 'trophy' from o;
insert into public.categorias (espacio_id, nombre, tipo, grupo, icono, archivada_en) select e, 'Viajes', 'gasto', 'flexible', 'airplane', now() from o;
select prueba.como(:'olga');
select public.registrar_movimiento(jsonb_build_object('espacio_id', (select e from o), 'tipo', 'gasto', 'monto', '300',
  'cuenta_id', (select id from public.cuentas where espacio_id = (select e from o)),
  'categoria_id', (select id from public.categorias where espacio_id = (select e from o) and nombre = 'Ropa y cuidado personal')));
reset role;
\i migrations/20270125000000_categorias_principales.sql
select prueba.ok((select count(*) from public.categorias where espacio_id = (select e from n)) = 40
  and not exists (select 1 from public.categorias where espacio_id = (select e from n) and nombre = 'Ropa y cuidado personal'),
  'al de antes le llegan las que faltan, y la de ropa sin usar se parte en dos');
select prueba.ok((select icono from public.categorias where espacio_id = (select e from n) and nombre = 'Salidas') = 'ticket'
  and (select icono from public.categorias where espacio_id = (select e from o) and nombre = 'Salidas') = 'confetti',
  'Salidas cambia de dibujo solo si nadie lo cambió');
select prueba.ok((select count(*) from public.categorias where espacio_id = (select e from o)
    and nombre in ('Ropa y zapatos', 'Cuidado personal')) = 0
  and (select count(*) from public.movimiento_categorias m join public.categorias c on c.id = m.categoria_id
    where c.espacio_id = (select e from o) and c.nombre = 'Ropa y cuidado personal') = 1,
  'la de ropa con historia se queda como estaba');
select prueba.ok((select count(*) from public.categorias where espacio_id = (select e from o) and nombre = 'Gimnasio y deporte') = 0
  and (select count(*) from public.categorias where espacio_id = (select e from o) and nombre = 'Viajes') = 1,
  'no repite una que ya tenía con otro nombre ni devuelve una archivada');
