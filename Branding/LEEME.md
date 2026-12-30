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

`fondos/dibuja.py` dibuja los fondos que se mueven en las tarjetas de montos. Cada uno son dos
capas que se repiten a lo ancho sin costura:

```
python3 Branding/fondos/dibuja.py apps/app/assets/fondos inicio
```

También `patrimonio` y `base`. Necesita numpy y Pillow.
