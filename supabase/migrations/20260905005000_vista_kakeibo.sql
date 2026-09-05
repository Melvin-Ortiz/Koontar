-- Vista Kakeibo: el mapeo de categorías a los cuatro grupos.
--
-- ── Qué es y qué NO es ───────────────────────────────────────────────────
--
-- El documento maestro es tajante sobre esto (§5.2, tabla de métodos, y
-- conclusión 2 de §6): Kakeibo es una **vista** sobre el mismo motor de
-- presupuesto, no una metodología con su propia contabilidad. Literal:
--
--   "El usuario elige UN método activo como estructura, pero las vistas de
--    otros métodos (ej. vista Kakeibo, vista 50/30/20) pueden activarse como
--    lentes de lectura sobre los mismos datos"
--
-- Así que aquí NO hay presupuestos kakeibo, ni líneas kakeibo, ni un segundo
-- motor. Hay una tabla de mapeo: qué grupo japonés le corresponde a cada
-- categoría del usuario. Los importes salen de `movimientos`, los mismos que
-- alimentan el presupuesto normal.
--
-- ── Por qué una tabla y no derivarlo de `macro_categoria` ────────────────
--
-- `macro_categoria` ya clasifica en necesidad / deseo / ahorro_deuda, y la
-- tentación es mapear necesidad→supervivencia, deseo→opcional y acabar. No
-- sirve: Kakeibo tiene CUATRO grupos y dos de ellos —cultura y extra— no se
-- deducen de esa columna. "Libros" y "cine" son deseos en 50/30/20 y cultura en
-- Kakeibo; una reparación del carro es una necesidad y un extra. Derivarlo
-- produciría dos grupos siempre vacíos y una vista que no enseña nada.
--
-- La tabla se SIEMBRA desde `macro_categoria` para que la vista funcione desde
-- el primer día, y el usuario reclasifica lo que quiera. Es el mismo patrón que
-- `etiquetas_por_categoria`: un default razonable, editable.

create type grupo_kakeibo as enum ('supervivencia', 'opcional', 'cultura', 'extra');

comment on type grupo_kakeibo is
  'Los cuatro grupos de gasto del método Kakeibo (§5.2): supervivencia, opcional, cultura y extra.';

create table kakeibo_grupo_por_categoria (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references espacios(id),
  categoria_id uuid not null references categorias(id) on delete cascade,
  grupo grupo_kakeibo not null,
  estado estado_registro not null default 'activo',
  fecha_estado timestamptz,
  motivo_estado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Una categoría pertenece a un solo grupo a la vez. Sin esto, un gasto se
-- contaría en dos grupos y los cuatro totales no sumarían el gasto real.
create unique index uq_kakeibo_grupo_categoria_activa
  on kakeibo_grupo_por_categoria (espacio_id, categoria_id)
  where estado = 'activo';

create index idx_kakeibo_grupo_espacio
  on kakeibo_grupo_por_categoria (espacio_id) where estado = 'activo';

create trigger trg_kakeibo_grupo_updated_at
  before update on kakeibo_grupo_por_categoria
  for each row execute function fn_set_updated_at();

alter table kakeibo_grupo_por_categoria enable row level security;

create policy kakeibo_grupo_select on kakeibo_grupo_por_categoria for select
  using (espacio_id = any (fn_espacios_usuario_actual()));
create policy kakeibo_grupo_insert on kakeibo_grupo_por_categoria for insert
  with check (espacio_id = any (fn_espacios_usuario_actual()));
create policy kakeibo_grupo_update on kakeibo_grupo_por_categoria for update
  using (espacio_id = any (fn_espacios_usuario_actual()))
  with check (espacio_id = any (fn_espacios_usuario_actual()));

comment on table kakeibo_grupo_por_categoria is
  'Mapeo editable categoría → grupo Kakeibo. La vista Kakeibo es una lente sobre los mismos movimientos, no un segundo presupuesto.';

/**
 * Siembra el mapeo de un espacio desde `macro_categoria`.
 *
 * Idempotente: solo añade lo que falte, nunca reescribe lo que el usuario
 * reclasificó. Se puede llamar al entrar en la vista sin miedo.
 *
 * El default reparte lo que la columna permite (necesidad→supervivencia,
 * deseo→opcional, ahorro_deuda→extra) y deja `cultura` vacío a propósito: es el
 * grupo que el usuario tiene que decidir, y ese acto de decidir es literalmente
 * el método. Kakeibo funciona porque obliga a mirar en qué se gasta, no porque
 * clasifique solo.
 */
create or replace function fn_sembrar_kakeibo(p_espacio_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_creadas integer := 0;
begin
  insert into kakeibo_grupo_por_categoria (espacio_id, categoria_id, grupo)
  select
    p_espacio_id,
    c.id,
    (case c.macro_categoria
       when 'necesidad'    then 'supervivencia'
       when 'deseo'        then 'opcional'
       when 'ahorro_deuda' then 'extra'
       else 'opcional'
     end)::grupo_kakeibo
  from categorias c
  where c.espacio_id = p_espacio_id
    and c.estado = 'activo'
    and c.tipo = 'gasto'
    and not exists (
      select 1 from kakeibo_grupo_por_categoria k
      where k.espacio_id = p_espacio_id and k.categoria_id = c.id and k.estado = 'activo'
    );

  get diagnostics v_creadas = row_count;
  return v_creadas;
end;
$$;

comment on function fn_sembrar_kakeibo(uuid) is
  'Siembra el mapeo Kakeibo de un espacio desde macro_categoria. Idempotente: nunca pisa una reclasificación del usuario.';

grant execute on function fn_sembrar_kakeibo(uuid) to authenticated;

/**
 * Gasto por grupo Kakeibo en un rango.
 *
 * Devuelve SIEMPRE los cuatro grupos, incluso con cero: un grupo que
 * desaparece de la vista porque no tuvo gasto es exactamente la información que
 * el método quiere dar ("este mes no gastaste nada en cultura"). Omitirlo
 * convertiría un dato en un silencio.
 */
create or replace function fn_kakeibo_por_grupo(
  p_espacio_id uuid,
  p_desde date,
  p_hasta date
)
returns table (grupo grupo_kakeibo, total numeric, movimientos integer)
language sql
stable
security invoker
set search_path = public
as $$
  with grupos as (
    select unnest(enum_range(null::grupo_kakeibo)) as grupo
  ),
  gastos as (
    select k.grupo, sum(m.monto) as total, count(*)::integer as movimientos
    from movimientos m
    join kakeibo_grupo_por_categoria k
      on k.categoria_id = m.categoria_id
     and k.espacio_id = m.espacio_id
     and k.estado = 'activo'
    where m.espacio_id = p_espacio_id
      and m.estado = 'activo'
      and m.tipo = 'gasto'
      and m.fecha::date between p_desde and p_hasta
    group by k.grupo
  )
  select g.grupo, coalesce(x.total, 0)::numeric, coalesce(x.movimientos, 0)
  from grupos g
  left join gastos x on x.grupo = g.grupo
  order by g.grupo;
$$;

comment on function fn_kakeibo_por_grupo(uuid, date, date) is
  'Gasto por grupo Kakeibo en un rango. Devuelve los cuatro grupos siempre, incluso con cero.';

grant execute on function fn_kakeibo_por_grupo(uuid, date, date) to authenticated;
