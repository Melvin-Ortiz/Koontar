-- Impuesto sobre la renta de 2027 y topes de la Seguridad Social, guardados por año.
--
-- ISR: Ley 30-26, art. 10 (modifica el art. 296 del Código Tributario). Rige desde el ejercicio
-- fiscal 2027; hasta el 31 de diciembre de 2026 vale la escala anterior.
-- Topes: Tesorería de la Seguridad Social, sobre un salario mínimo nacional de RD$23,223.00
-- vigente desde el 1 de febrero de 2026: 20 salarios en AFP y 10 en SFS. Siguen siendo los
-- vigentes al empezar 2027; cuando la TSS publique otros, van en una migración nueva.
insert into public.parametros_fiscales (pais, anio, clave, valor, fuente) values
  ('DO', 2027, 'isr_escala', '[
     {"desde": "0", "hasta": "480000.00", "fijo": "0", "tasa": "0"},
     {"desde": "480000.01", "hasta": "685000.00", "fijo": "0", "tasa": "15"},
     {"desde": "685000.01", "hasta": "910000.00", "fijo": "30750.00", "tasa": "20"},
     {"desde": "910000.01", "hasta": "4800000.00", "fijo": "75750.00", "tasa": "25"},
     {"desde": "4800000.01", "hasta": null, "fijo": "1048250.00", "tasa": "27"}
   ]', 'DGII, Ley 30-26, artículo 10'),
  ('DO', 2027, 'afp_empleado_pct', '"2.87"', 'Ley 87-01'),
  ('DO', 2027, 'sfs_empleado_pct', '"3.04"', 'Ley 87-01'),
  ('DO', 2026, 'afp_tope_mensual', '"464460.00"', 'TSS, 20 salarios mínimos de RD$23,223.00 desde febrero de 2026'),
  ('DO', 2026, 'sfs_tope_mensual', '"232230.00"', 'TSS, 10 salarios mínimos de RD$23,223.00 desde febrero de 2026'),
  ('DO', 2027, 'afp_tope_mensual', '"464460.00"', 'TSS, 20 salarios mínimos de RD$23,223.00 desde febrero de 2026'),
  ('DO', 2027, 'sfs_tope_mensual', '"232230.00"', 'TSS, 10 salarios mínimos de RD$23,223.00 desde febrero de 2026')
on conflict (pais, anio, clave) do update set valor = excluded.valor, fuente = excluded.fuente;
