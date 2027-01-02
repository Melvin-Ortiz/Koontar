-- Un nombre dominicano completo no cabía en 40 letras ("María Altagracia de los Santos Encarnación"
-- son 42). Ahora caben 60; la app decide cómo mostrarlo donde hay menos sitio.
do $$
declare
  t text;
  f regprocedure;
  antes text;
  nueva text;
begin
  foreach t in array array['cuentas', 'categorias', 'metas', 'sanes', 'san_participantes', 'viajes'] loop
    execute format('alter table public.%I drop constraint %I', t, t || '_nombre_check');
    execute format(
      'alter table public.%I add constraint %I check (char_length(nombre) between 1 and 60)',
      t, t || '_nombre_check');
  end loop;

  -- Las funciones que recortaban a 40 antes de guardar: lo demás de cada una queda igual.
  foreach f in array array[
    'public._nombre_san(text)', 'public.crear_san(jsonb)', 'public.guardar_viaje(jsonb)',
    'public._cuenta_persona(uuid,text,text)', 'public.anotar_le_debo(jsonb)'
  ]::regprocedure[] loop
    antes := pg_get_functiondef(f);
    nueva := replace(antes, ', 40)', ', 60)');
    if nueva = antes then raise exception 'No recorta a 40: %', f; end if;
    execute nueva;
  end loop;
end $$;
