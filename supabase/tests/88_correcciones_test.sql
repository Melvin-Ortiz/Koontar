-- Correcciones de la 2.5.1: cada bloque reproduce un fallo que tuvo la app.
\set dora '00000000-0000-0000-0000-0000000000d0'

-- ------------------------------------------------------- impuestos y topes por año
select prueba.ok((select valor -> 4 ->> 'tasa' from public.parametros_fiscales
  where pais = 'DO' and anio = 2027 and clave = 'isr_escala') = '27', 'la escala del ISR de 2027 está, con su tramo del 27 %');
select prueba.ok((select valor -> 0 ->> 'hasta' from public.parametros_fiscales
  where pais = 'DO' and anio = 2026 and clave = 'isr_escala') = '416220.00', 'y la de 2026 no cambió');
select prueba.ok((select bool_and(abs((s.t ->> 'fijo')::numeric
    + ((s.t ->> 'hasta')::numeric - (s.t ->> 'desde')::numeric + 0.01) * (s.t ->> 'tasa')::numeric / 100
    - (s.sig ->> 'fijo')::numeric) < 0.01)
  from (select t, lead(t) over (order by n) as sig from public.parametros_fiscales,
    jsonb_array_elements(valor) with ordinality x(t, n)
    where pais = 'DO' and anio = 2027 and clave = 'isr_escala') s where s.sig is not null),
  'el monto fijo de cada tramo es lo acumulado de los anteriores');
select prueba.ok((select count(*) from public.parametros_fiscales
  where pais = 'DO' and anio in (2026, 2027) and clave in ('afp_tope_mensual', 'sfs_tope_mensual')) = 4,
  'los topes de la TSS se guardan por año');
