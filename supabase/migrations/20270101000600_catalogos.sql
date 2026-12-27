-- Koontar 2.0 · Catálogos: monedas, países, instituciones de RD y parámetros fiscales.

insert into public.monedas (codigo, nombre, simbolo, decimales) values
  ('DOP', 'Peso dominicano', 'RD$', 2),
  ('USD', 'Dólar estadounidense', 'US$', 2),
  ('EUR', 'Euro', '€', 2),
  ('MXN', 'Peso mexicano', 'MX$', 2),
  ('COP', 'Peso colombiano', 'COL$', 2),
  ('PEN', 'Sol peruano', 'S/', 2),
  ('CLP', 'Peso chileno', 'CLP$', 0),
  ('ARS', 'Peso argentino', 'AR$', 2),
  ('GTQ', 'Quetzal', 'Q', 2),
  ('HNL', 'Lempira', 'L', 2),
  ('CRC', 'Colón costarricense', '₡', 2),
  ('PAB', 'Balboa', 'B/.', 2),
  ('CAD', 'Dólar canadiense', 'CA$', 2),
  ('GBP', 'Libra esterlina', '£', 2)
on conflict (codigo) do nothing;

insert into public.paises (codigo, nombre, moneda, zona_horaria, prefijo_telefono) values
  ('DO', 'República Dominicana', 'DOP', 'America/Santo_Domingo', '+1'),
  ('US', 'Estados Unidos', 'USD', 'America/New_York', '+1'),
  ('PR', 'Puerto Rico', 'USD', 'America/Puerto_Rico', '+1'),
  ('ES', 'España', 'EUR', 'Europe/Madrid', '+34'),
  ('MX', 'México', 'MXN', 'America/Mexico_City', '+52'),
  ('CO', 'Colombia', 'COP', 'America/Bogota', '+57'),
  ('PE', 'Perú', 'PEN', 'America/Lima', '+51'),
  ('CL', 'Chile', 'CLP', 'America/Santiago', '+56'),
  ('AR', 'Argentina', 'ARS', 'America/Argentina/Buenos_Aires', '+54'),
  ('GT', 'Guatemala', 'GTQ', 'America/Guatemala', '+502'),
  ('HN', 'Honduras', 'HNL', 'America/Tegucigalpa', '+504'),
  ('CR', 'Costa Rica', 'CRC', 'America/Costa_Rica', '+506'),
  ('PA', 'Panamá', 'USD', 'America/Panama', '+507'),
  ('CA', 'Canadá', 'CAD', 'America/Toronto', '+1'),
  ('GB', 'Reino Unido', 'GBP', 'Europe/London', '+44')
on conflict (codigo) do nothing;

insert into public.instituciones (id, pais, nombre, tipo, orden) values
  ('do-banreservas', 'DO', 'Banreservas', 'banco', 1),
  ('do-popular', 'DO', 'Banco Popular', 'banco', 2),
  ('do-bhd', 'DO', 'Banco BHD', 'banco', 3),
  ('do-scotiabank', 'DO', 'Scotiabank', 'banco', 4),
  ('do-santacruz', 'DO', 'Banco Santa Cruz', 'banco', 5),
  ('do-promerica', 'DO', 'Banco Promerica', 'banco', 6),
  ('do-caribe', 'DO', 'Banco Caribe', 'banco', 7),
  ('do-bdi', 'DO', 'Banco BDI', 'banco', 8),
  ('do-lafise', 'DO', 'Banco Lafise', 'banco', 9),
  ('do-vimenca', 'DO', 'Banco Vimenca', 'banco', 10),
  ('do-ademi', 'DO', 'Banco Ademi', 'banco', 11),
  ('do-banesco', 'DO', 'Banesco', 'banco', 12),
  ('do-qik', 'DO', 'Qik', 'banco', 13),
  ('do-apap', 'DO', 'Asociación Popular (APAP)', 'asociacion', 20),
  ('do-cibao', 'DO', 'Asociación Cibao', 'asociacion', 21),
  ('do-lanacional', 'DO', 'Asociación La Nacional', 'asociacion', 22),
  ('do-coopnama', 'DO', 'Coopnama', 'cooperativa', 30),
  ('do-tpago', 'DO', 'tPago', 'billetera', 40),
  ('otro', 'DO', 'Otra institución', 'otro', 99)
on conflict (id) do nothing;

-- República Dominicana. Escala anual de ISR para asalariados vigente desde 2023
-- (DGII), y aportes del empleado a AFP y SFS (Ley 87-01). Los valores de cada año se
-- revisan contra la publicación de la DGII y la TSS antes de cada enero.
insert into public.parametros_fiscales (pais, anio, clave, valor, fuente) values
  ('DO', 2026, 'isr_escala', '[
     {"desde": "0", "hasta": "416220.00", "fijo": "0", "tasa": "0"},
     {"desde": "416220.01", "hasta": "624329.00", "fijo": "0", "tasa": "15"},
     {"desde": "624329.01", "hasta": "867123.00", "fijo": "31216.00", "tasa": "20"},
     {"desde": "867123.01", "hasta": null, "fijo": "79776.00", "tasa": "25"}
   ]', 'DGII, escala anual de retenciones a asalariados (vigente desde 2023; revisar cada año)'),
  ('DO', 2026, 'afp_empleado_pct', '"2.87"', 'Ley 87-01'),
  ('DO', 2026, 'sfs_empleado_pct', '"3.04"', 'Ley 87-01')
on conflict do nothing;
