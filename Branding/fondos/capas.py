# capas.py <originales> <salida>: los artes que no se repiten (el panel lateral y el monto de Registrar),
# de negro a capas transparentes. Se mueven yendo y viniendo, así que no hace falta casar los bordes.
import sys, os, numpy as np
from PIL import Image, ImageFilter
IN, OUT = sys.argv[1], sys.argv[2]

def capa(n, ancho, tinte, mezcla, fuerza, suave, piso=.006, q=72, aq=90):
    """tinte: el azul de la app al que se lleva el vidrio; mezcla: cuánto. El borde dorado se respeta."""
    im = Image.open(f'{IN}/{n}.webp').convert('RGB')
    a = np.asarray(im).astype('f4') / 255
    b = np.asarray(im.filter(ImageFilter.GaussianBlur(suave))).astype('f4') / 255
    # Las caras del vidrio se alisan; los filos, que es donde cambia la luz, se quedan nítidos.
    filo = np.clip(np.abs(a - b).max(2) * 26 - .35, 0, 1)
    filo = np.asarray(Image.fromarray((filo * 255).astype('u1')).filter(ImageFilter.GaussianBlur(1.2))).astype('f4')[..., None] / 255
    a = np.clip((b * (1 - filo) + a * filo - piso) / (1 - piso), 0, 1)
    al = a.max(2); c = a / np.maximum(al, 1e-3)[..., None]
    dorado = np.clip((c[..., 0] - c[..., 2]) * 6, 0, 1)[..., None] * filo
    t = np.array([int(tinte[i:i + 2], 16) for i in (1, 3, 5)], 'f4') / 255; t = t / t.max()
    c = c * (1 - mezcla * (1 - dorado)) + t * mezcla * (1 - dorado)
    al = np.clip(al * fuerza, 0, 1); al[al < .004] = 0
    # Un grano mínimo: sin él, un degradado tan oscuro se ve en escalones.
    al = np.where(al > 0, np.clip(al + np.random.default_rng(7).uniform(-.004, .004, al.shape), 0, 1), 0)
    o = Image.fromarray((np.dstack([c, al]) * 255).round().clip(0, 255).astype('u1'), 'RGBA')
    o = o.resize((ancho, round(o.height * ancho / o.width)), Image.LANCZOS)
    o.save(f'{OUT}/{n}.webp', quality=q, alpha_quality=aq, method=6)
    print(n, o.size, os.path.getsize(f'{OUT}/{n}.webp') // 1024, 'KB')

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    capa('panel-1', 560, '#7C9CEB', .55, 1.25, 5)
    capa('panel-2', 480, '#5F82DC', .6, 1.1, 8, aq=80)
    capa('monto-1', 1200, '#8FA9F0', .5, 1.35, 4)
    capa('monto-2', 1000, '#6F8FE6', .6, 1.1, 7, aq=80)
