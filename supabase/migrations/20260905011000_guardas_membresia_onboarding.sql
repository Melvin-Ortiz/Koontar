-- Cierra las dos vulnerabilidades de escritura cross-tenant del onboarding:
-- `completar_onboarding_inicial` y `sembrar_subcategorias_espacio`.
--
-- Ambas son invocadas desde el cliente (src/lib/queries/onboarding.ts), son
-- `SECURITY DEFINER` y recibían un `p_espacio_id` sin verificar membresía.
-- Se añade una guarda en el cuerpo de ambas funciones que valida que el usuario
-- autenticado (auth.uid()) sea miembro activo de ese espacio antes de operar.

-- 1. completar_onboarding_inicial con guarda de membresía
create or replace function public.completar_onboarding_inicial(
  p_espacio_id uuid,
  p_country_code text,
  p_country_name text,
  p_locale text,
  p_timezone text,
  p_currency_code text,
  p_income_frequency text,
  p_account_type text,
  p_account_name text,
  p_bank_id uuid default null,
  p_initial_balance numeric default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_cuenta_id uuid;
begin
  -- Guarda de membresía: si hay usuario autenticado, debe pertenecer al espacio
  if auth.uid() is not null then
    if not exists (
      select 1 from espacio_miembros m
      where m.espacio_id = p_espacio_id
        and m.usuario_id = auth.uid()
        and m.estado = 'activo'
    ) then
      raise exception 'No perteneces a ese espacio.';
    end if;
  end if;

  update espacios
  set
    country_code = p_country_code,
    country_name = p_country_name,
    locale = p_locale,
    timezone = p_timezone,
    currency_code = p_currency_code,
    income_frequency = p_income_frequency,
    onboarding_completed = true,
    onboarding_completed_at = now()
  where id = p_espacio_id;

  insert into cuentas (
    espacio_id,
    nombre,
    tipo,
    banco_id,
    moneda_id,
    saldo_actual,
    es_principal
  ) values (
    p_espacio_id,
    p_account_name,
    p_account_type::tipo_cuenta,
    p_bank_id,
    (select id from monedas where codigo_iso = p_currency_code limit 1),
    coalesce(p_initial_balance, 0),
    true
  )
  returning id into v_cuenta_id;

  return jsonb_build_object(
    'ok', true,
    'cuenta_id', v_cuenta_id
  );
end;
$function$;

comment on function public.completar_onboarding_inicial is
  'Finaliza el onboarding del espacio y crea la primera cuenta. Exige membresía activa del usuario que invoca.';

-- 2. sembrar_subcategorias_espacio con guarda de membresía
create or replace function public.sembrar_subcategorias_espacio(p_espacio_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_insertadas integer := 0;
begin
  -- Guarda de membresía: si hay usuario autenticado, debe pertenecer al espacio
  if auth.uid() is not null then
    if not exists (
      select 1 from espacio_miembros m
      where m.espacio_id = p_espacio_id
        and m.usuario_id = auth.uid()
        and m.estado = 'activo'
    ) then
      raise exception 'No perteneces a ese espacio.';
    end if;
  end if;

  -- Solo insertar subcategorías que el espacio no tenga aún (idempotente).
  insert into categorias (espacio_id, nombre, tipo, macro_categoria, orden, categoria_padre_id, icono, color)
  select
    p_espacio_id,
    pt.nombre,
    pt.tipo,
    pt.macro_categoria,
    pt.orden,
    c_padre.id,
    null,
    null
  from categoria_plantilla pt
  join categoria_plantilla pt_padre on pt_padre.id = pt.categoria_padre_id
  join categorias c_padre on c_padre.espacio_id = p_espacio_id
    and c_padre.nombre = pt_padre.nombre
  where not exists (
    select 1 from categorias c_hijo
    where c_hijo.espacio_id = p_espacio_id
      and c_hijo.nombre = pt.nombre
      and c_hijo.categoria_padre_id = c_padre.id
  )
  and pt.categoria_padre_id is not null;

  get diagnostics v_insertadas = row_count;
  return v_insertadas;
end;
$function$;

comment on function public.sembrar_subcategorias_espacio(uuid) is
  'Siembra subcategorías por defecto en un espacio desde la plantilla. Idempotente. Exige membresía activa del usuario que invoca.';
