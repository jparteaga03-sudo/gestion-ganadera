"""Genera los íconos de la app (src-tauri/icons) con Pillow. Uso: python3 herramientas/generar_iconos.py"""
import os
from PIL import Image, ImageDraw

AQUI = os.path.dirname(os.path.abspath(__file__))
DEST = os.path.join(AQUI, '..', 'src-tauri', 'icons')
os.makedirs(DEST, exist_ok=True)
VERDE = (31, 107, 74, 255)
N = 1024
K = N / 64


def bezier(p0, p1, p2, p3, pasos=40):
    for i in range(1, pasos + 1):
        t = i / pasos
        a = (1 - t) ** 3
        b = 3 * (1 - t) ** 2 * t
        c = 3 * (1 - t) * t ** 2
        d = t ** 3
        yield (a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1])


# cabeza con cuernos (mismo dibujo que el logo de la cabecera, en unidades de 64)
pts = [(12, 18)]
pts += bezier((12, 18), (16, 24), (21, 26), (26, 26))
pts += [(38, 26)]
pts += bezier((38, 26), (43, 26), (48, 24), (52, 18))
pts += bezier((52, 18), (51, 26), (46, 31), (41, 32))
pts += [(41, 44)]
pts += bezier((41, 44), (41, 50), (37, 54), (32, 54))
pts += bezier((32, 54), (27, 54), (23, 50), (23, 44))
pts += [(23, 32)]
pts += bezier((23, 32), (18, 31), (13, 26), (12, 18))

img = Image.new('RGBA', (N, N), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
d.rounded_rectangle([0, 0, N - 1, N - 1], radius=int(14 * K), fill=VERDE)
d.polygon([(x * K, y * K) for x, y in pts], fill=(255, 255, 255, 255))
for cx in (27, 37):
    r = 2.4 * K
    d.ellipse([cx * K - r, 38 * K - r, cx * K + r, 38 * K + r], fill=VERDE)

for nombre, tam in [('32x32.png', 32), ('128x128.png', 128), ('128x128@2x.png', 256), ('icon.png', 512)]:
    img.resize((tam, tam), Image.LANCZOS).save(os.path.join(DEST, nombre))
img.resize((256, 256), Image.LANCZOS).save(os.path.join(DEST, 'icon.ico'), sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
print('íconos listos en', os.path.normpath(DEST))
