-- Fase 5 -- Aplicar presupuesto (plantillas porcentuales 50/30/20 y variantes).
-- Ref: documento-maestro-diseno.md 5.2.2, 5.2.4, 5.2.7, 5.2.8.
--
-- Las líneas de presupuesto generadas por una plantilla porcentual necesitan
-- quedar trazables (no se puede saber hoy si una línea vino de "aplicar
-- 50/30/20" o de asignación manual). `motivo_estado` no sirve para esto: ese
-- campo documenta el motivo de un cambio de `estado` (anular/archivar), y se
-- sobrescribiría en cuanto la línea se archive, perdiendo el origen. Columna
-- nueva, nullable (una línea manual no tiene origen de plantilla), no bloquea
-- la edición posterior -- es solo metadata.
alter table presupuesto_lineas
  add column origen text;

comment on column presupuesto_lineas.origen is
  'Trazabilidad de dónde salió la línea: nombre de la plantilla porcentual aplicada (ej. "50/30/20 (Elizabeth Warren)") o null si se creó/editó manualmente.';
