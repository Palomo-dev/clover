"""Captura rutas de la app (puerto 3102) con Edge sin interfaz y las pone junto a su mesa de diseño.

Uso (desde cualquier carpeta):
  python apps/rifadores-web/herramientas/captura.py R6-1440=inicio R6-390=/inicio "R14-1440-compartir=/rifas/RF-00142?estado=compartir"

Cada argumento es MESA=RUTA. El ancho y el alto salen de la foto de la mesa en
diseno/rweb/fotos/MESA.png. Deja en apps/rifadores-web/capturas/:
  MESA.png        la captura de la app
  MESA-par.png    diseño a la izquierda, app a la derecha (para mirarlas con Read)
Imprime el porcentaje de verde de la captura (máximo 10 %).
"""
import pathlib, shutil, subprocess, sys, tempfile, time

from PIL import Image

APP = pathlib.Path(__file__).resolve().parent.parent
CLOVER = APP.parent.parent
FOTOS = CLOVER / "diseno" / "rweb" / "fotos"
SALIDA = APP / "capturas"
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
BASE = "http://localhost:3102"


def capturar(mesa: str, ruta: str) -> None:
    ref = FOTOS / f"{mesa}.png"
    w, h = Image.open(ref).size if ref.exists() else ((390, 844) if "-390" in mesa else (1440, 900))
    SALIDA.mkdir(exist_ok=True)
    png = SALIDA / f"{mesa}.png"
    # Edge por CDP al tamaño exacto de la mesa; espera a que no quede ningún «.r-cargando».
    subprocess.run(["node", str(pathlib.Path(__file__).parent / "cdp.mjs"), str(png), str(w), str(h), BASE + ruta],
                   capture_output=True, timeout=180)
    app = Image.open(png).convert("RGB").crop((0, 0, w, h))
    app.save(png)
    px = list(app.get_flattened_data()) if hasattr(app, 'get_flattened_data') else list(app.getdata())
    verde = 100 * sum(1 for r, g, b in px if r < 60 and 150 < g < 215 and 70 < b < 140) / (app.width * app.height)
    if ref.exists():
        dis = Image.open(ref).convert("RGB")
        par = Image.new("RGB", (dis.width + app.width + 24, max(dis.height, app.height)), "white")
        par.paste(dis, (0, 0))
        par.paste(app, (dis.width + 24, 0))
        par.save(SALIDA / f"{mesa}-par.png")
    print(f"{mesa:32s} {w}x{h}  {ruta}  verde {verde:.1f} %{'  <-- PASA DEL 10 %' if verde > 10 else ''}{'' if ref.exists() else '  (sin mesa de referencia)'}")


if __name__ == "__main__":
    for arg in sys.argv[1:]:
        mesa, _, ruta = arg.partition("=")
        # Git Bash convierte "/inicio" en "C:/Program Files/Git/inicio": se deshace aquí.
        if ":/" in ruta and "/Git/" in ruta:
            ruta = ruta.split("/Git", 1)[1]
        capturar(mesa, "/" + ruta.lstrip("/"))
