"""Captura una ruta de la app (o una mesa del diseño) para compararla.

Uso:
  python herramientas/foto.py /rifas/moto-yamaha-mt03 1440 [alto] [salida.png]
  python herramientas/foto.py /rifas/moto-yamaha-mt03 390
  python herramientas/foto.py diseno:f1/C2-1440.html 1440      (mesa del diseño)

- La app se sirve en http://localhost:3101 (npm run dev -w @clover/compradores-web).
- El diseño se abre desde el disco (diseno/cweb/...).
- Alto por defecto: 900 a 1440 y 844 a 390 (el pliegue). Usa 3000 para la página entera;
  la captura se recorta donde termina el contenido.
- Guarda en apps/compradores-web/.capturas/ e imprime la ruta y el % de verde del primer pliegue.
"""
import os, shutil, subprocess, sys, tempfile, uuid, pathlib
from PIL import Image

RAIZ = pathlib.Path(__file__).resolve().parents[1]
DISENO = RAIZ.parents[1] / "diseno" / "cweb"
SALIDAS = RAIZ / ".capturas"
SALIDAS.mkdir(exist_ok=True)
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
VERDE = (0x00, 0xB8, 0x6B)


def main():
    ruta = sys.argv[1]
    ancho = int(sys.argv[2]) if len(sys.argv) > 2 else 1440
    alto = int(sys.argv[3]) if len(sys.argv) > 3 else (844 if ancho < 768 else 900)
    if ruta.startswith("diseno:"):
        archivo = DISENO / ruta[len("diseno:"):]
        url = archivo.as_uri()
        nombre = "diseno-" + ruta[len("diseno:"):].replace("/", "-").replace(".html", "")
    else:
        url = "http://localhost:3101" + ruta
        nombre = (ruta.strip("/").replace("/", "-").replace("?", "_").replace("=", "-").replace("&", "_") or "inicio") + f"-{ancho}"
    salida = pathlib.Path(sys.argv[4]) if len(sys.argv) > 4 else SALIDAS / f"{nombre}.png"
    crudo = os.path.join(tempfile.gettempdir(), "cw-" + uuid.uuid4().hex + ".png")
    perfil = os.path.join(tempfile.gettempdir(), "cw-perfil-" + uuid.uuid4().hex)
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
                    f"--window-size={ancho},{alto}", "--virtual-time-budget=8000", "--user-data-dir=" + perfil,
                    "--allow-file-access-from-files", "--screenshot=" + crudo, url],
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=180)
    # cada captura usa un perfil de Chrome desechable: se borra siempre (llenaban el disco)
    shutil.rmtree(perfil, ignore_errors=True)
    im = Image.open(crudo).convert("RGB")
    os.remove(crudo)
    if ruta.startswith("diseno:"):
        # las mesas viven sobre el lienzo gris #EBEBEB: recorta a la mesa
        px = im.load(); w, h = im.size
        der = max((x + 1 for x in range(w) if any(px[x, y] != (0xEB, 0xEB, 0xEB) for y in range(0, min(h, 300), 9))), default=w)
        im = im.crop((0, 0, der, h))
    im.save(salida)
    W, H = im.size
    px = im.load()
    tramo = min(H, 844 if W < 768 else 900)
    verde = sum(1 for y in range(tramo) for x in range(W) if sum(abs(a - b) for a, b in zip(px[x, y], VERDE)) < 40)
    print(f"{salida}  {W}x{H}  verde en el pliegue {verde / (W * tramo) * 100:.1f} %")


if __name__ == "__main__":
    main()
