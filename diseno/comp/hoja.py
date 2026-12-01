"""Hoja de contacto: python comp/hoja.py salida.png C17 C2 C4 C7 (recorta a 844 de alto salvo --largo)."""
import sys, os
from PIL import Image
out, nombres = sys.argv[1], [a for a in sys.argv[2:] if not a.startswith('--')]
largo = '--largo' in sys.argv
ims = [Image.open(os.path.join(os.path.dirname(__file__), 'ver', n + '.png')) for n in nombres]
h = max(i.size[1] for i in ims) if largo else 844
hoja = Image.new('RGB', (len(ims) * 400 - 10, h), (200, 200, 200))
for k, i in enumerate(ims):
    hoja.paste(i.crop((0, 0, 390, min(h, i.size[1]))), (k * 400, 0))
hoja.save(out)
