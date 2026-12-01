"""Arma las mesas de la web de rifadores.

Fuente:  rweb/src/<nombre>.html   (solo el contenido de la mesa)
Salida:  rweb/project/<nombre>.dc.html  (artboard del tipo Design)
Foto:    rweb/fotos/<nombre>.png  (captura con Edge sin interfaz) + % de verde

Primera línea obligatoria de cada fuente:
<!-- mesa: R14 · Panel de la rifa · En vivo · 1440 | 1440x1520 | x6 -->
  título | ancho x alto | hoja de estilos del flujo (x4, x5, x6 o x7)

Uso:
  python rweb/armar.py                 arma todas
  python rweb/armar.py R14-1440 R15-a  arma solo esas (sin .html)
  python rweb/armar.py --foto R14-1440 arma y fotografía
"""
import re, sys, subprocess, pathlib, tempfile, shutil

RAIZ = pathlib.Path(__file__).resolve().parent
SRC, OUT, FOTOS = RAIZ / "src", RAIZ / "project", RAIZ / "fotos"
SPRITE = (RAIZ.parent / "clover" / "iconos.svg").read_text(encoding="utf-8")
SIMBOLOS = {i: (vb, cuerpo) for i, vb, cuerpo in
            re.findall(r'<symbol id="(cl-i-[^"]+)" viewBox="([^"]+)"[^>]*>(.*?)</symbol>', SPRITE, re.S)}
USO = re.compile(r'<svg([^>]*)>\s*<use href="#(cl-i-[a-z0-9-]+)"\s*(?:/>|></use>)\s*</svg>')


def en_linea(m):
    """Pone el dibujo del ícono dentro de su <svg>, sin <use> ni sprite."""
    attrs, nombre = m.group(1), m.group(2)
    if nombre not in SIMBOLOS:
        return m.group(0)
    vb, cuerpo = SIMBOLOS[nombre]
    if "viewBox" not in attrs:
        attrs += f' viewBox="{vb}"'
    return f"<svg{attrs}>{cuerpo}</svg>"
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
CAB = re.compile(r"<!--\s*mesa:\s*(.+?)\s*\|\s*(\d+)\s*x\s*(\d+)\s*(?:\|\s*(x\d))?\s*-->")


def armar(ruta):
    texto = ruta.read_text(encoding="utf-8")
    m = CAB.search(texto.splitlines()[0])
    if not m:
        raise SystemExit(f"{ruta.name}: falta la cabecera <!-- mesa: título | WxH | xN -->")
    titulo, w, h, hoja = m.group(1), int(m.group(2)), int(m.group(3)), m.group(4)
    cuerpo = texto.split("\n", 1)[1] if "\n" in texto else ""
    usados = sorted(set(re.findall(r'href="#(cl-i-[a-z0-9-]+)"', cuerpo)))
    faltan = [u for u in usados if u not in SIMBOLOS]
    if faltan:
        print(f"  ! {ruta.stem}: íconos que no existen: {', '.join(faltan)}")
    cuerpo = USO.sub(en_linea, cuerpo)
    sueltos = re.findall(r'<use href="#(cl-i-[a-z0-9-]+)"', cuerpo)
    if sueltos:
        print(f"  ! {ruta.stem}: <use> fuera del patrón <svg ...><use href=...></use></svg>: {', '.join(sorted(set(sueltos)))}")
    hojas = '<link rel="stylesheet" href="clover.css">\n<link rel="stylesheet" href="clover-fuentes.css">\n<link rel="stylesheet" href="extra.css">\n'
    if hoja:
        hojas += f'<link rel="stylesheet" href="{hoja}.css">\n'
    html = f"""<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>{titulo}</title>
<script src="./support.js"></script>
{hojas}</head>
<body>
<x-dc>
<helmet>
<style>
body{{margin:0}}
</style>
</helmet>
<div class="cl-app w-lienzo" style="width: {w}px; height: {h}px; overflow: hidden; position: relative">
{cuerpo.strip()}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
  renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
"""
    destino = OUT / f"{ruta.stem}.dc.html"
    destino.write_text(html, encoding="utf-8")
    return destino, w, h


def foto(destino, w, h):
    FOTOS.mkdir(exist_ok=True)
    png = FOTOS / (destino.name.replace(".dc.html", ".png"))
    perfil = tempfile.mkdtemp(prefix="rweb-edge-")
    subprocess.run([EDGE, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
                    f"--user-data-dir={perfil}",
                    "--force-device-scale-factor=1", f"--window-size={w},{h}",
                    "--virtual-time-budget=3000", f"--screenshot={png}", destino.as_uri()],
                   capture_output=True, timeout=120)
    shutil.rmtree(perfil, ignore_errors=True)
    try:
        from PIL import Image
        im = Image.open(png).convert("RGB")
        px = list(im.get_flattened_data()) if hasattr(im, 'get_flattened_data') else list(im.getdata())
        verde = sum(1 for r, g, b in px if r < 60 and 150 < g < 215 and 70 < b < 140)
        return png, 100 * verde / (im.width * im.height)
    except Exception as e:  # noqa
        return png, -1


def main(args):
    hacer_foto = "--foto" in args
    nombres = [a for a in args if not a.startswith("--")]
    fuentes = [SRC / f"{n}.html" for n in nombres] if nombres else sorted(SRC.glob("*.html"))
    for f in fuentes:
        destino, w, h = armar(f)
        linea = f"{destino.name}  {w}x{h}"
        if hacer_foto:
            png, verde = foto(destino, w, h)
            linea += f"  foto: fotos/{png.name}  verde: {verde:.1f} %"
            if verde > 10:
                linea += "  <-- PASA DEL 10 %"
        print(linea)


if __name__ == "__main__":
    main(sys.argv[1:])
