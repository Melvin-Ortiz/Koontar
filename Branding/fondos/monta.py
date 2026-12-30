# monta.py <originales> <salida>: de los artes sobre negro a capas transparentes que se repiten sin costura.
# Los artes se generan con IA (los textos de cada uno, en docs/ilustracion.md); aquí se les quita el
# negro, se igualan los dos bordes y se guardan en WebP.
import sys, os, numpy as np
from PIL import Image, ImageFilter
IN, OUT = sys.argv[1], sys.argv[2]
ALTO = 640

def carga(n):
    a = np.asarray(Image.open(f'{IN}/{n}.webp').convert('RGB')).astype('f4') / 255
    a = a[: a.shape[0] - 2]  # la captura trae una raya abajo
    return np.clip((a - .012) / (1 - .012), 0, 1)

def inclina(a, dy):
    """Sube el borde derecho `dy` puntos y el resto en proporción: así los dos bordes coinciden."""
    h, w, _ = a.shape; y = np.arange(h)[:, None]; d = np.linspace(0, dy, w)[None]
    s = np.clip(y + d, 0, h - 1.001); i = s.astype(int); f = (s - i)[..., None]; x = np.arange(w)[None]
    return a[i, x] * (1 - f) + a[i + 1, x] * f

def mejor(a, m=60):
    """Cuánto hay que subir el borde derecho para que caiga donde está el izquierdo."""
    iz = a[:, :m].mean((1, 2)); de = a[:, -m:].mean((1, 2)); h = len(iz)
    return max(range(-h // 3, h // 3), key=lambda d: float((iz * np.roll(de, -d)).sum()))

def cose(a, m):
    """Funde el final con el principio en `m` puntos."""
    t = np.linspace(0, 1, m)[None, :, None]; t = t * t * (3 - 2 * t)
    return np.concatenate([a[:, -m:] * (1 - t) + a[:, :m] * t, a[:, m:-m]], 1)

def capa(n, sale, m, corte, dy=None, fuerza=1., espejo=False, foco=0, q=80, aq=86):
    a = carga(n)
    if foco: a = np.asarray(Image.fromarray((a * 255).astype('u1')).filter(ImageFilter.GaussianBlur(foco))).astype('f4') / 255
    if espejo: a = a[:, ::-1]
    dy = mejor(a) if dy is None else dy
    a = cose(inclina(a, dy), m)
    a = a[int(corte[0] * a.shape[0]): int(corte[1] * a.shape[0])]
    # Arriba y abajo se apaga: la capa no puede acabar en una raya.
    h = a.shape[0]; b = int(h * .06); v = np.ones(h, 'f4'); v[:b] = np.linspace(0, 1, b); v[-b:] = np.linspace(1, 0, b)
    a = a * v[:, None, None]
    # El negro pasa a transparente: lo que brilla se queda y lo oscuro deja ver el fondo.
    al = a.max(2); c = a / np.maximum(al, 1e-3)[..., None]; al = np.clip(al * fuerza, 0, 1)
    im = Image.fromarray((np.dstack([c, al]) * 255).round().astype('u1'), 'RGBA')
    w = round(im.width * ALTO / im.height); im = im.resize((w, ALTO), Image.LANCZOS) if im.height > ALTO else im
    im.save(f'{OUT}/{sale}.webp', quality=q, alpha_quality=aq, method=6)
    print(sale, im.size, 'dy', dy, os.path.getsize(f'{OUT}/{sale}.webp') // 1024, 'KB')

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    capa('inicio-a', 'inicio-1', 300, (.18, .86), dy=0, fuerza=.8, q=60, aq=92)
    capa('inicio-b', 'inicio-2', 180, (.14, .86), q=60, aq=92)
    capa('patrimonio-a', 'patrimonio-1', 160, (.2, 1.), fuerza=.95, q=60, aq=95)
    capa('patrimonio-b', 'patrimonio-2', 160, (.2, 1.), q=60, aq=95)
    capa('base-a', 'base-1', 200, (.17, .83), dy=0, q=35, aq=70)
    # Las nubes van abajo y las rutas por encima. Los dos artes ya casan por los lados.
    capa('viaje-a', 'viaje-1', 60, (.1, .84), dy=0, fuerza=.9, q=60, aq=95)
    capa('viaje-b', 'viaje-2', 6, (.24, .8), dy=0, q=70, aq=95)
    # La de atrás es el mismo grabado al revés y fuera de foco: da fondo sin sumar rayas.
    capa('base-a', 'base-2', 200, (.17, .83), dy=0, fuerza=.62, espejo=True, foco=3.2, q=35, aq=88)
