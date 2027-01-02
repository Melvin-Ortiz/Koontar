# Marca de Koontar

Dos versiones completas, con las mismas piezas y los mismos nombres:

- `cinta-fluida/`: la que lleva la app.
- `doblada/`: la alternativa, lista para usar.

Para cambiar una por la otra en la app, los íconos y los correos:

```
npm run marca -- doblada
npm run marca -- cinta-fluida
```

Dentro de cada una: `images/` (íconos de la app, notificación y arranque), `marca/` (logo y
símbolo para fondo claro y oscuro), `correo/`, `iconos/` (la app instalada desde el navegador)
y `originales/` (el arte original y los maestros grandes con fondo transparente).

`anterior/` guarda el logo que se usó hasta la 2.1.

Los dibujos que se mueven en las tarjetas de montos están en `fondos/originales`, sobre negro.
`fondos/monta.py` les quita el negro y saca de cada uno las dos capas que se repiten a lo ancho sin
costura:

```
python3 Branding/fondos/monta.py Branding/fondos/originales apps/app/assets/fondos
```

Cómo se piden está en [ilustracion.md](../docs/ilustracion.md). Necesita numpy y Pillow.
