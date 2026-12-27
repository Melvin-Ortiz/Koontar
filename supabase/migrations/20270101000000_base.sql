-- Koontar 2.0 · Base: catálogos, perfiles, espacios y membresía.
--
-- Reglas que gobiernan todo el esquema (docs/03-modelo-de-datos.md):
--   1. Todo dato del usuario cuelga de un espacio y se protege con RLS por espacio.
--   2. Las referencias entre tablas del usuario llevan el espacio en la clave
--      (claves compuestas): una fila nunca puede apuntar a una fila de otro espacio.
--   3. El dinero se escribe solo por funciones del servidor (las tablas de dinero no
--      tienen permiso de escritura para `authenticated`).
--   4. `create function` concede EXECUTE a PUBLIC: cada función se revoca de
--      `public, anon` y se concede solo a quien la usa.
--   5. Una guarda nunca va dentro de `if auth.uid() is not null`: sin sesión, se rechaza.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ------------------------------------------------------------------ utilidades

create or replace function public.tg_actualizado() returns trigger
language plpgsql as $$
begin
  new.actualizado_en := now();
  return new;
end;
$$;
revoke execute on function public.tg_actualizado() from public, anon, authenticated;

-- La sesión actual, o un error. Toda función que escribe empieza por aquí.
create or replace function public.usuario_actual() returns uuid
language plpgsql stable as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'sesion_requerida' using errcode = '42501';
  end if;
  return uid;
end;
$$;
revoke execute on function public.usuario_actual() from public, anon;
grant execute on function public.usuario_actual() to authenticated, service_role;

-- ------------------------------------------------------------------ catálogos globales

create table public.monedas (
  codigo text primary key check (codigo ~ '^[A-Z]{3}$'),
  nombre text not null,
  simbolo text not null,
  decimales smallint not null default 2 check (decimales between 0 and 4)
);

create table public.paises (
  codigo text primary key check (codigo ~ '^[A-Z]{2}$'),
  nombre text not null,
  moneda text not null references public.monedas,
  zona_horaria text not null,
  prefijo_telefono text
);

create table public.instituciones (
  id text primary key,
  pais text not null references public.paises,
  nombre text not null,
  tipo text not null check (tipo in ('banco', 'asociacion', 'cooperativa', 'billetera', 'otro')),
  orden smallint not null default 100
);

-- Escalas y tasas que cambian por año (ISR, AFP, SFS). Nunca en el código.
create table public.parametros_fiscales (
  pais text not null references public.paises,
  anio smallint not null,
  clave text not null,
  valor jsonb not null,
  fuente text,
  primary key (pais, anio, clave)
);

alter table public.monedas enable row level security;
alter table public.paises enable row level security;
alter table public.instituciones enable row level security;
alter table public.parametros_fiscales enable row level security;

create policy lectura_publica on public.monedas for select to anon, authenticated using (true);
create policy lectura_publica on public.paises for select to anon, authenticated using (true);
create policy lectura_publica on public.instituciones for select to anon, authenticated using (true);
create policy lectura_publica on public.parametros_fiscales for select to authenticated using (true);

revoke all on public.monedas, public.paises, public.instituciones, public.parametros_fiscales
  from anon, authenticated;
grant select on public.monedas, public.paises, public.instituciones to anon, authenticated;
grant select on public.parametros_fiscales to authenticated;

-- ------------------------------------------------------------------ perfiles

create table public.perfiles (
  usuario_id uuid primary key references auth.users on delete cascade,
  nombre text check (char_length(nombre) between 1 and 60),
  vista text not null default 'sencilla' check (vista in ('sencilla', 'completa')),
  tema text not null default 'sistema' check (tema in ('sistema', 'claro', 'oscuro')),
  letra_facil boolean not null default false,
  ocultar_montos boolean not null default false,
  espacio_activo uuid,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create trigger perfiles_actualizado before update on public.perfiles
  for each row execute function public.tg_actualizado();

alter table public.perfiles enable row level security;
create policy propio_leer on public.perfiles for select to authenticated
  using (usuario_id = (select auth.uid()));
create policy propio_editar on public.perfiles for update to authenticated
  using (usuario_id = (select auth.uid()))
  with check (usuario_id = (select auth.uid()));

revoke all on public.perfiles from anon, authenticated;
grant select on public.perfiles to authenticated;
grant update (nombre, vista, tema, letra_facil, ocultar_montos, espacio_activo)
  on public.perfiles to authenticated;

-- Cada cuenta nueva nace con su perfil.
create or replace function public.tg_crear_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfiles (usuario_id, nombre)
  values (new.id, nullif(left(coalesce(new.raw_user_meta_data ->> 'nombre', ''), 60), ''))
  on conflict (usuario_id) do nothing;
  return new;
end;
$$;
revoke execute on function public.tg_crear_perfil() from public, anon, authenticated;

create trigger crear_perfil after insert on auth.users
  for each row execute function public.tg_crear_perfil();

-- ------------------------------------------------------------------ espacios

create table public.espacios (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(nombre) between 1 and 60),
  pais text not null references public.paises,
  moneda_base text not null references public.monedas,
  zona_horaria text not null,
  -- Cobro: cuándo entra el dinero. Gobierna "disponible hasta tu próximo cobro".
  frecuencia_cobro text not null default 'quincenal'
    check (frecuencia_cobro in ('semanal', 'quincenal', 'mensual', 'irregular')),
  dias_cobro smallint[] not null default '{15,30}',
  proximo_cobro date,
  metodo_presupuesto text not null default 'sencillo'
    check (metodo_presupuesto in ('sencillo', 'categorias', 'base_cero')),
  -- Respuestas del onboarding (experiencia y objetivo), para recomendar vista.
  experiencia text check (experiencia in ('nueva', 'algo', 'mucha')),
  objetivo text check (objetivo in ('controlar', 'ahorrar', 'deudas', 'todo')),
  creado_por uuid references auth.users on delete set null,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create trigger espacios_actualizado before update on public.espacios
  for each row execute function public.tg_actualizado();

create table public.espacio_miembros (
  espacio_id uuid not null references public.espacios on delete cascade,
  usuario_id uuid not null references auth.users on delete cascade,
  rol text not null default 'dueno' check (rol in ('dueno', 'miembro')),
  creado_en timestamptz not null default now(),
  primary key (espacio_id, usuario_id)
);
create index espacio_miembros_usuario on public.espacio_miembros (usuario_id);

alter table public.perfiles
  add constraint perfiles_espacio_activo_fk foreign key (espacio_activo)
  references public.espacios on delete set null;

-- ¿La sesión actual pertenece al espacio? Se usa en todas las reglas de acceso,
-- envuelta en (select ...) para que se evalúe una vez por consulta.
create or replace function public.es_miembro(p_espacio uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.espacio_miembros
    where espacio_id = p_espacio and usuario_id = auth.uid()
  );
$$;
revoke execute on function public.es_miembro(uuid) from public, anon;
grant execute on function public.es_miembro(uuid) to authenticated, service_role;

-- Los espacios de la sesión, como conjunto (para reglas sobre muchas filas).
create or replace function public.mis_espacios() returns setof uuid
language sql stable security definer set search_path = public as $$
  select espacio_id from public.espacio_miembros where usuario_id = auth.uid();
$$;
revoke execute on function public.mis_espacios() from public, anon;
grant execute on function public.mis_espacios() to authenticated, service_role;

-- Guarda para las funciones que escriben: sesión + membresía, o error.
create or replace function public.exigir_miembro(p_espacio uuid) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare
  uid uuid := public.usuario_actual();
begin
  if p_espacio is null or not exists (
    select 1 from public.espacio_miembros where espacio_id = p_espacio and usuario_id = uid
  ) then
    raise exception 'sin_acceso' using errcode = '42501';
  end if;
  return uid;
end;
$$;
revoke execute on function public.exigir_miembro(uuid) from public, anon;
grant execute on function public.exigir_miembro(uuid) to authenticated, service_role;

alter table public.espacios enable row level security;
alter table public.espacio_miembros enable row level security;

create policy miembros_leen on public.espacios for select to authenticated
  using (id in (select public.mis_espacios()));
create policy miembros_editan on public.espacios for update to authenticated
  using (id in (select public.mis_espacios()))
  with check (id in (select public.mis_espacios()));

-- La membresía solo se lee; nace y muere por funciones del servidor.
create policy propia_leer on public.espacio_miembros for select to authenticated
  using (espacio_id in (select public.mis_espacios()));

revoke all on public.espacios, public.espacio_miembros from anon, authenticated;
grant select on public.espacios, public.espacio_miembros to authenticated;
grant update (nombre, frecuencia_cobro, dias_cobro, proximo_cobro, metodo_presupuesto, zona_horaria)
  on public.espacios to authenticated;

-- "Hoy" en la zona del espacio. Única fuente de la fecha contable actual.
create or replace function public.hoy_espacio(p_espacio uuid) returns date
language sql stable security definer set search_path = public as $$
  select (now() at time zone coalesce(
    (select zona_horaria from public.espacios where id = p_espacio),
    'America/Santo_Domingo'
  ))::date;
$$;
revoke execute on function public.hoy_espacio(uuid) from public, anon;
grant execute on function public.hoy_espacio(uuid) to authenticated, service_role;
