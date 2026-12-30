"""Dibuja lo que muestra el iPhone mientras abre la app instalada.

    python3 Branding/arranque/dibuja.py

Los colores de fondo son los de packages/tokens (claro y oscuro). Necesita Pillow.
Si sale un iPhone con otra pantalla, se agrega su medida en MEDIDAS y se corre otra vez.
"""
from pathlib import Path

from PIL import Image

RAIZ = Path(__file__).resolve().parents[2]
PUBLICO = RAIZ / "apps/app/public/iconos"
FONDOS = {"claro": "#ECF0F7", "oscuro": "#1A2236"}
# Píxeles de cada pantalla de iPhone, de pie.
MEDIDAS = [
    (1320, 2868), (1290, 2796), (1284, 2778), (1260, 2736), (1242, 2688), (1242, 2208),
    (1206, 2622), (1179, 2556), (1170, 2532), (1125, 2436), (828, 1792), (750, 1334),
]


def arranque():
    salida = PUBLICO / "arranque"
    salida.mkdir(parents=True, exist_ok=True)
    for tema, fondo in FONDOS.items():
        simbolo = Image.open(RAIZ / f"apps/app/assets/marca/simbolo-{tema}.webp").convert("RGBA")
        for ancho, alto in MEDIDAS:
            lado = round(ancho * 0.26)
            s = simbolo.copy()
            s.thumbnail((lado, lado), Image.LANCZOS)
            hoja = Image.new("RGB", (ancho, alto), fondo)
            hoja.paste(s, ((ancho - s.width) // 2, (alto - s.height) // 2), s)
            hoja.quantize(64, dither=Image.Dither.NONE).save(
                salida / f"{ancho}x{alto}-{tema}.png", optimize=True
            )


if __name__ == "__main__":
    arranque()
