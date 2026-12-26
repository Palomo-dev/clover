"""Lámina con varias capturas para compararlas de un vistazo.

  python rediseno/lamina.py <salida.jpg> <columnas> <escala> <ancho>/<id> …
  python rediseno/lamina.py C:/ruta/inicio.jpg 3 0.4 1440/R6 768/R6 390/R6

Busca en rediseno/despues; con «antes:» delante, en rediseno/antes (antes:1440/R6); una ruta completa a una imagen también vale
(por ejemplo, el tablero aprobado). Guarda la lámina fuera del repositorio.
"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw

AQUI = Path(__file__).parent
salida, columnas, escala, *nombres = sys.argv[1:]
columnas, escala = int(columnas), float(escala)
fotos = []
for n in nombres:
    fase, resto = ('antes', n[6:]) if n.startswith('antes:') else ('despues', n)
    if Path(resto).suffix:
        archivo = Path(resto)
    elif fase == 'antes':
        ancho_n, id_n = resto.split('/', 1)
        archivo = AQUI / 'antes' / f'{id_n}-{ancho_n}.png'
    else:
        archivo = AQUI / 'despues' / f'{resto}.jpg'
    a = Image.open(archivo).convert('RGB')
    fotos.append((n if not Path(resto).suffix else Path(resto).stem, a.resize((int(a.width * escala), int(a.height * escala)), Image.LANCZOS)))
filas = [fotos[i:i + columnas] for i in range(0, len(fotos), columnas)]
ancho = max(sum(a.width + 16 for _, a in f) for f in filas) + 16
alto = sum(max(a.height for _, a in f) + 36 for f in filas) + 10
lamina = Image.new('RGB', (ancho, alto), '#aab5af')
lapiz = ImageDraw.Draw(lamina)
y = 10
for f in filas:
    x = 16
    for texto, a in f:
        lapiz.text((x, y), texto, fill='black')
        lamina.paste(a, (x, y + 16))
        x += a.width + 16
    y += max(a.height for _, a in f) + 36
lamina.save(salida, quality=88)
print(lamina.size)
