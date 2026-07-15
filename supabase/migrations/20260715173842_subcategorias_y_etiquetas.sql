-- Fase 5 — Subcategorías y mapeo dinámico de etiquetas por espacio
-- Ref: PENDIENTES.md (Sección Deuda Técnica, 1.C y 1.E)

-- 1. Modificar categoria_plantilla para soportar la etiqueta por defecto
alter table categoria_plantilla add column etiqueta_default text;

-- 2. Sembrar subcategorías por defecto en la plantilla global
do $$
declare
  vivienda_id uuid;
  servicios_id uuid;
  supermercado_id uuid;
  transporte_id uuid;
  salud_id uuid;
  educacion_id uuid;
  seguros_id uuid;
  impuestos_id uuid;
  entretenimiento_id uuid;
  ropa_id uuid;
  restaurantes_id uuid;
  otros_gastos_id uuid;
  salario_id uuid;
  negocio_id uuid;
  otros_ingresos_id uuid;
begin
  select id into vivienda_id from categoria_plantilla where nombre = 'Vivienda' and estado = 'activo';
  select id into servicios_id from categoria_plantilla where nombre = 'Servicios (luz, agua, internet)' and estado = 'activo';
  select id into supermercado_id from categoria_plantilla where nombre = 'Supermercado' and estado = 'activo';
  select id into transporte_id from categoria_plantilla where nombre = 'Transporte' and estado = 'activo';
  select id into salud_id from categoria_plantilla where nombre = 'Salud' and estado = 'activo';
  select id into educacion_id from categoria_plantilla where nombre = 'Educación' and estado = 'activo';
  select id into seguros_id from categoria_plantilla where nombre = 'Seguros' and estado = 'activo';
  select id into impuestos_id from categoria_plantilla where nombre = 'Impuestos' and estado = 'activo';
  select id into entretenimiento_id from categoria_plantilla where nombre = 'Entretenimiento' and estado = 'activo';
  select id into ropa_id from categoria_plantilla where nombre = 'Ropa y accesorios' and estado = 'activo';
  select id into restaurantes_id from categoria_plantilla where nombre = 'Restaurantes y delivery' and estado = 'activo';
  select id into otros_gastos_id from categoria_plantilla where nombre = 'Otros gastos' and estado = 'activo';
  select id into salario_id from categoria_plantilla where nombre = 'Salario' and estado = 'activo';
  select id into negocio_id from categoria_plantilla where nombre = 'Negocio propio' and estado = 'activo';
  select id into otros_ingresos_id from categoria_plantilla where nombre = 'Otros ingresos' and estado = 'activo';

  -- Vivienda
  insert into categoria_plantilla (nombre, tipo, macro_categoria, categoria_padre_id, orden, etiqueta_default) values
    ('Alquiler / Hipoteca', 'gasto', 'necesidad', vivienda_id, 101, 'Fijo'),
    ('Mantenimiento / Reparaciones', 'gasto', 'necesidad', vivienda_id, 102, 'Ocasional'),
    ('Artículos de vivienda', 'gasto', 'necesidad', vivienda_id, 103, 'Ocasional');

  -- Servicios
  insert into categoria_plantilla (nombre, tipo, macro_categoria, categoria_padre_id, orden, etiqueta_default) values
    ('Luz / Electricidad', 'gasto', 'necesidad', servicios_id, 111, 'Fijo'),
    ('Internet / Teléfono', 'gasto', 'necesidad', servicios_id, 112, 'Fijo'),
    ('Agua', 'gasto', 'necesidad', servicios_id, 113, 'Fijo'),
    ('Suscripciones / Streaming', 'gasto', 'necesidad', servicios_id, 114, 'Fijo');

  -- Supermercado
  insert into categoria_plantilla (nombre, tipo, macro_categoria, categoria_padre_id, orden, etiqueta_default) values
    ('Compras de despensa', 'gasto', 'necesidad', supermercado_id, 121, 'Semanal'),
    ('Higiene y limpieza', 'gasto', 'necesidad', supermercado_id, 122, 'Ocasional');

  -- Transporte
  insert into categoria_plantilla (nombre, tipo, macro_categoria, categoria_padre_id, orden, etiqueta_default) values
    ('Combustible', 'gasto', 'necesidad', transporte_id, 131, 'Semanal'),
    ('Transporte público / Uber', 'gasto', 'necesidad', transporte_id, 132, 'Semanal'),
    ('Mantenimiento de vehículo', 'gasto', 'necesidad', transporte_id, 133, 'Ocasional'),
    ('Seguro de vehículo', 'gasto', 'necesidad', transporte_id, 134, 'Fijo');

  -- Salud
  insert into categoria_plantilla (nombre, tipo, macro_categoria, categoria_padre_id, orden, etiqueta_default) values
    ('Medicamentos / Farmacia', 'gasto', 'necesidad', salud_id, 141, 'Ocasional'),
    ('Consultas y laboratorios', 'gasto', 'necesidad', salud_id, 142, 'Ocasional'),
    ('Seguro médico', 'gasto', 'necesidad', salud_id, 143, 'Fijo');

  -- Educación
  insert into categoria_plantilla (nombre, tipo, macro_categoria, categoria_padre_id, orden, etiqueta_default) values
    ('Colegiaturas / Matrículas', 'gasto', 'necesidad', educacion_id, 151, 'Fijo'),
    ('Cursos / Libros', 'gasto', 'necesidad', educacion_id, 152, 'Ocasional');

  -- Seguros
  insert into categoria_plantilla (nombre, tipo, macro_categoria, categoria_padre_id, orden, etiqueta_default) values
    ('Seguro de vida', 'gasto', 'necesidad', seguros_id, 161, 'Fijo'),
    ('Seguro de hogar', 'gasto', 'necesidad', seguros_id, 162, 'Fijo');

  -- Impuestos
  insert into categoria_plantilla (nombre, tipo, macro_categoria, categoria_padre_id, orden, etiqueta_default) values
    ('Declaración anual / ISR', 'gasto', 'necesidad', impuestos_id, 171, 'Ocasional');

  -- Entretenimiento
  insert into categoria_plantilla (nombre, tipo, macro_categoria, categoria_padre_id, orden, etiqueta_default) values
    ('Cine / Teatro / Conciertos', 'gasto', 'deseo', entretenimiento_id, 201, 'Ocio'),
    ('Hobbies / Juegos', 'gasto', 'deseo', entretenimiento_id, 202, 'Ocio'),
    ('Salidas de fin de semana', 'gasto', 'deseo', entretenimiento_id, 203, 'Ocio');

  -- Ropa y accesorios
  insert into categoria_plantilla (nombre, tipo, macro_categoria, categoria_padre_id, orden, etiqueta_default) values
    ('Ropa', 'gasto', 'deseo', ropa_id, 211, 'Ocasional'),
    ('Zapatos y accesorios', 'gasto', 'deseo', ropa_id, 212, 'Ocasional');

  -- Restaurantes y delivery
  insert into categoria_plantilla (nombre, tipo, macro_categoria, categoria_padre_id, orden, etiqueta_default) values
    ('Almuerzos de trabajo', 'gasto', 'deseo', restaurantes_id, 221, 'Semanal'),
    ('Delivery y cenas', 'gasto', 'deseo', restaurantes_id, 222, 'Ocio'),
    ('Café y snacks', 'gasto', 'deseo', restaurantes_id, 223, 'Ocio');

  -- Otros gastos
  insert into categoria_plantilla (nombre, tipo, macro_categoria, categoria_padre_id, orden, etiqueta_default) values
    ('Imprevistos', 'gasto', 'deseo', otros_gastos_id, 231, 'Ocasional'),
    ('Regalos', 'gasto', 'deseo', otros_gastos_id, 232, 'Ocasional');

  -- Salario
  insert into categoria_plantilla (nombre, tipo, macro_categoria, categoria_padre_id, orden, etiqueta_default) values
    ('Nómina principal', 'ingreso', null, salario_id, 301, null),
    ('Horas extras / Bonos', 'ingreso', null, salario_id, 302, null);

  -- Negocio propio
  insert into categoria_plantilla (nombre, tipo, macro_categoria, categoria_padre_id, orden, etiqueta_default) values
    ('Ventas', 'ingreso', null, negocio_id, 311, null),
    ('Servicios profesionales', 'ingreso', null, negocio_id, 312, null);

  -- Otros ingresos
  insert into categoria_plantilla (nombre, tipo, macro_categoria, categoria_padre_id, orden, etiqueta_default) values
    ('Dividendos / Rendimientos', 'ingreso', null, otros_ingresos_id, 321, null),
    ('Regalos / Donaciones', 'ingreso', null, otros_ingresos_id, 322, null);
end $$;

-- 3. Crear la tabla de mapeo de etiquetas por espacio
create table etiquetas_por_categoria (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references espacios(id),
  categoria_id uuid not null references categorias(id) on delete cascade,
  etiqueta text not null,
  estado estado_registro not null default 'activo',
  fecha_estado timestamptz,
  motivo_estado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Triggers y Restricciones
create unique index uq_etiquetas_por_categoria_activa
  on etiquetas_por_categoria(espacio_id, categoria_id)
  where estado = 'activo';

create trigger trg_etiquetas_por_categoria_updated_at 
  before update on etiquetas_por_categoria 
  for each row execute function fn_set_updated_at();

-- 5. Row Level Security (RLS)
alter table etiquetas_por_categoria enable row level security;

create policy etiquetas_por_categoria_select on etiquetas_por_categoria for select 
  using (espacio_id = any (fn_espacios_usuario_actual()));

create policy etiquetas_por_categoria_insert on etiquetas_por_categoria for insert 
  with check (espacio_id = any (fn_espacios_usuario_actual()));

create policy etiquetas_por_categoria_update on etiquetas_por_categoria for update
  using (espacio_id = any (fn_espacios_usuario_actual()))
  with check (espacio_id = any (fn_espacios_usuario_actual()));
