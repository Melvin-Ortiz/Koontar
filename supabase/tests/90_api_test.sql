-- Lo que solo falla en Supabase: por la API, un update o un delete sin where da error
-- (extensión safeupdate), también dentro de una función.
select prueba.ok(count(*) = 0, 'ninguna función cambia una tabla sin where: ' || coalesce(string_agg(distinct f, ', '), 'bien'))
from (
  select p.proname as f, s.orden
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace and n.nspname = 'public'
  cross join lateral regexp_split_to_table(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), ';') as s(orden)
  where p.prokind = 'f'
    and s.orden ~* '\m(update\s+(only\s+)?[a-z_.]+(\s+(as\s+)?[a-z_]+)?\s+set|delete\s+from)\M'
    and s.orden !~* '\mwhere\M'
) x;
