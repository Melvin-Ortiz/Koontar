-- Koontar · La foto del perfil.
--
-- Guarda una de dos cosas: la clave de un avatar de la app ("persona-3") o la foto que puso la
-- persona, ya recortada a 256 por 256 y comprimida en su equipo (unos 15 KB). Va en su propia
-- fila del perfil, que solo ella puede leer: no hay archivos públicos, ni enlaces que caduquen,
-- y se borra con su cuenta. Sin nada, la app enseña sus iniciales.

alter table public.perfiles
  add column avatar text check (
    avatar ~ '^[a-z]{3,20}-[0-9]{1,2}$'
    or (
      char_length(avatar) <= 80000
      and avatar ~ '^data:image/(webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$'
    )
  );
comment on column public.perfiles.avatar is
  'Clave de un avatar de la app, o la foto como data:image pequeño. Null: iniciales.';
grant update (avatar) on public.perfiles to authenticated;
