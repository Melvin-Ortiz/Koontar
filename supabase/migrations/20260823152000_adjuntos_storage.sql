-- Adjuntos de movimientos (facturas, recibos, pólizas).
--
-- Ref: PENDIENTES.md §4 y §1.F. La deuda documentada decía "columna `adjunto`
-- de texto" — y decía bien que eso no basta: un `text` suelto no soporta más
-- de un archivo por movimiento, no guarda el tipo ni el tamaño, y no se puede
-- limpiar cuando el movimiento desaparece. Va como tabla.
--
-- ── Dónde viven los bytes ────────────────────────────────────────────────
--
-- En un bucket PRIVADO de Supabase Storage. Nunca público: un bucket público
-- convierte cada factura en una URL que funciona para cualquiera que la tenga,
-- para siempre. Se sirven con URL firmada de vida corta, generada solo cuando
-- el usuario pulsa el archivo.
--
-- La ruta es `{espacio_id}/{movimiento_id}/{uuid}-{nombre}`. El espacio va
-- PRIMERO a propósito: las policies de `storage.objects` solo pueden razonar
-- sobre el nombre del objeto, así que el primer segmento tiene que ser la
-- llave de aislamiento — el mismo `espacio_id` con el que RLS protege las 41
-- tablas. Poner ahí el `user_id` habría roto los espacios compartidos.

create table movimiento_adjuntos (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references espacios(id),
  movimiento_id uuid not null references movimientos(id),
  -- Ruta completa dentro del bucket. Es la llave para firmar la URL.
  ruta text not null unique,
  nombre_original text not null,
  tipo_mime text not null,
  tamano_bytes bigint not null check (tamano_bytes > 0),
  subido_por uuid references auth.users(id),
  estado estado_registro not null default 'activo',
  fecha_estado timestamptz,
  motivo_estado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_movimiento_adjuntos_movimiento
  on movimiento_adjuntos(movimiento_id) where estado = 'activo';
create index idx_movimiento_adjuntos_espacio
  on movimiento_adjuntos(espacio_id) where estado = 'activo';

create trigger trg_movimiento_adjuntos_updated_at
  before update on movimiento_adjuntos
  for each row execute function fn_set_updated_at();

-- RLS: patrón uniforme espacio_id (ver 0002 para el comentario del patrón).
alter table movimiento_adjuntos enable row level security;

create policy movimiento_adjuntos_select on movimiento_adjuntos for select
  using (espacio_id = any (fn_espacios_usuario_actual()));
create policy movimiento_adjuntos_insert on movimiento_adjuntos for insert
  with check (espacio_id = any (fn_espacios_usuario_actual()));
create policy movimiento_adjuntos_update on movimiento_adjuntos for update
  using (espacio_id = any (fn_espacios_usuario_actual()))
  with check (espacio_id = any (fn_espacios_usuario_actual()));

-- ── Bucket ───────────────────────────────────────────────────────────────
--
-- `public = false`: sin esto, cualquier URL del bucket sería accesible sin
-- sesión y la RLS de arriba no serviría de nada.
--
-- Límite de 10 MB por archivo y lista blanca de tipos. La lista blanca no es
-- decorativa: sin ella, el bucket acepta HTML y SVG, y un SVG servido desde el
-- dominio de Storage puede ejecutar JavaScript. Se admiten imágenes de foto y
-- PDF, que es lo que de verdad se fotografía o descarga de un banco.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'adjuntos',
  'adjuntos',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- ── Policies del bucket ──────────────────────────────────────────────────
--
-- El primer segmento de la ruta es el espacio; se compara contra los espacios
-- del usuario autenticado. Un usuario de otro espacio no puede ni leer, ni
-- subir, ni sobrescribir, ni borrar.
--
-- Sin DELETE a propósito: los adjuntos se anulan (soft delete en la tabla) y
-- los bytes los retira la purga junto con el movimiento. Dar DELETE aquí
-- permitiría destruir el archivo de una factura ya conciliada sin dejar rastro.

drop policy if exists adjuntos_leer on storage.objects;
create policy adjuntos_leer on storage.objects for select to authenticated
  using (
    bucket_id = 'adjuntos'
    and (storage.foldername(name))[1] = any (
      array(select e::text from unnest(fn_espacios_usuario_actual()) e))
  );

drop policy if exists adjuntos_subir on storage.objects;
create policy adjuntos_subir on storage.objects for insert to authenticated
  with check (
    bucket_id = 'adjuntos'
    and (storage.foldername(name))[1] = any (
      array(select e::text from unnest(fn_espacios_usuario_actual()) e))
  );

drop policy if exists adjuntos_actualizar on storage.objects;
create policy adjuntos_actualizar on storage.objects for update to authenticated
  using (
    bucket_id = 'adjuntos'
    and (storage.foldername(name))[1] = any (
      array(select e::text from unnest(fn_espacios_usuario_actual()) e))
  )
  with check (
    bucket_id = 'adjuntos'
    and (storage.foldername(name))[1] = any (
      array(select e::text from unnest(fn_espacios_usuario_actual()) e))
  );
