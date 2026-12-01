"""Foto de una mesa de cweb y cuenta de verde.

Uso:  python -I foto.py cweb/f1/C2-1440.html [cweb/f1/C2-390.html ...]
Sirve desde http://127.0.0.1:8791/ (raíz = carpeta compartida).
Guarda PNG en scratchpad/shots/<carpeta>-<archivo>.png, recortado a la mesa,
e imprime: tamaño, % de verde total y peor tramo de pliegue (900 o 844 px).
"""
import os, subprocess, sys, tempfile, uuid
from PIL import Image

AQUI = os.path.dirname(os.path.abspath(__file__))
SHOTS = os.path.join(AQUI, "shots")
os.makedirs(SHOTS, exist_ok=True)
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
LIENZO = (0xEB, 0xEB, 0xEB)
VERDE = (0x00, 0xB8, 0x6B)


def es_verde(p, tol=40):
    return abs(p[0] - VERDE[0]) + abs(p[1] - VERDE[1]) + abs(p[2] - VERDE[2]) < tol


def foto(rel):
    rel = rel.replace("\\", "/")
    if rel.startswith("http"):
        url = rel
        nombre = "dc-" + rel.rsplit("/", 1)[-1].replace(".dc.html", ".png")
    else:
        url = "http://127.0.0.1:8791/" + rel
        nombre = rel.replace("cweb/", "").replace("/", "-").replace(".html", ".png")
    salida = os.path.join(SHOTS, nombre)
    crudo = os.path.join(tempfile.gettempdir(), "cw-" + uuid.uuid4().hex + ".png")
    perfil = os.path.join(tempfile.gettempdir(), "cw-perfil-" + uuid.uuid4().hex)
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars",
                    "--force-device-scale-factor=1", "--window-size=1500,4200",
                    "--virtual-time-budget=4000", "--user-data-dir=" + perfil,
                    "--screenshot=" + crudo, url],
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120)
    im = Image.open(crudo).convert("RGB")
    # recorta lo que no es lienzo gris
    w, h = im.size
    px = im.load()
    der = 0
    for x in range(w - 1, -1, -1):
        if any(px[x, y] != LIENZO for y in range(0, min(h, 900), 7)):
            der = x + 1
            break
    aba = 0
    for y in range(h - 1, -1, -1):
        if any(px[x, y] != LIENZO for x in range(0, max(der, 1), 5)):
            aba = y + 1
            break
    im = im.crop((0, 0, max(der, 1), max(aba, 1)))
    im.save(salida)
    os.remove(crudo)
    W, H = im.size
    px = im.load()
    tramo = 844 if W <= 400 else 900
    filas = [sum(1 for x in range(W) if es_verde(px[x, y])) for y in range(H)]
    total = sum(filas) / (W * H) * 100
    peor = 0
    for y0 in range(0, max(1, H - tramo + 1), 50):
        v = sum(filas[y0:y0 + tramo]) / (W * min(tramo, H)) * 100
        peor = max(peor, v)
    estado = "OK" if peor <= 10 else "PASA DEL 10 %"
    print(f"{rel}: {W}x{H} · verde {total:.1f} % · peor tramo {peor:.1f} % · {estado} · {salida}")


if __name__ == "__main__":
    for a in sys.argv[1:]:
        foto(a)
