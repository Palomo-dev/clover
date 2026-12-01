"""Compara cada .dc.html servido en 8792 con la foto original de su .html."""
import json, os, subprocess, tempfile, uuid
from PIL import Image, ImageChops

AQUI = os.path.dirname(os.path.abspath(__file__))
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
c = json.load(open(os.path.join(AQUI, "lienzo", "project", "canvas.json"), encoding="utf-8"))
lista = [l.strip() for l in open(os.path.join(AQUI, "lista.txt"))]
por_stem = {os.path.splitext(os.path.basename(l))[0]: l for l in lista}
por_stem["Main"] = "cweb/portada.html"
malos = []
for key, b in c["boards"].items():
    stem = key[:-len(".dc.html")]
    rel = por_stem[stem]
    orig = os.path.join(AQUI, "shots", rel.replace("cweb/", "").replace("/", "-").replace(".html", ".png"))
    crudo = os.path.join(tempfile.gettempdir(), "cmp-" + uuid.uuid4().hex + ".png")
    perfil = os.path.join(tempfile.gettempdir(), "cmp-perfil-" + uuid.uuid4().hex)
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
                    f"--window-size=1500,{b['h'] + 50}", "--virtual-time-budget=4000", "--user-data-dir=" + perfil,
                    "--screenshot=" + crudo, f"http://127.0.0.1:8792/project/{key}"],
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120)
    a = Image.open(orig).convert("RGB")
    d = Image.open(crudo).convert("RGB").crop((0, 0, b["w"], b["h"]))
    a = a.crop((0, 0, b["w"], b["h"]))
    diff = ImageChops.difference(a, d).convert("L").point(lambda v: 255 if v > 40 else 0)
    n = sum(1 for v in diff.getdata() if v) / (b["w"] * b["h"]) * 100
    os.remove(crudo)
    marca = "OK" if n < 0.5 else "DIFIERE"
    if marca != "OK":
        malos.append(key)
        d.save(os.path.join(AQUI, "shots", "dc-" + stem + ".png"))
    print(f"{key}: {n:.2f} % distinto · {marca}", flush=True)
print("DIFIEREN:", malos)
