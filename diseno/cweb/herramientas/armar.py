"""Ensambla las pantallas de cweb/ en el lienzo del artefacto Design.

Uso: python armar.py [solo=C2-1440,portada]
Lee cweb/f1/indice.txt, f2, f3 (líneas «archivo.html | título») y cweb/portada.html.
Escribe en scratchpad/lienzo/project/: canvas.json, <stem>.dc.html, web.css,
clover.css, fuentes.css, logos y qr. Necesita las fotos (scratchpad/shots/) para el alto.
"""
import datetime, html.parser, json, os, re, shutil, sys
from PIL import Image

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = r"C:\Users\USUARIO\AppData\Local\Claude-Data\claude_pzs8sxrjxfjjc\scratch-workspaces\2f3beb02-b3dc-4815-bcc4-049811773ede\0f6a6612-0493-439e-9d2c-e2bff0f0867c\scratch-2026-11-30-0f2a77"
CWEB = os.path.join(RAIZ, "cweb")
OUT = os.path.join(AQUI, "lienzo", "project")
SHOTS = os.path.join(AQUI, "shots")
os.makedirs(OUT, exist_ok=True)

FLUJOS = [("f1", "Flujo 1 · Descubrir y comprar"),
          ("f2", "Flujo 2 · Seguir y ganar"),
          ("f3", "Flujo 3 · Perfiles, mensajes y asistente")]

# --- sprite --------------------------------------------------------------
SPRITE = open(os.path.join(RAIZ, "clover", "iconos.svg"), encoding="utf-8").read()
SIMBOLOS = dict(re.findall(r'<symbol id="(cl-i-[a-z0-9-]+)"[^>]*>.*?</symbol>', SPRITE, re.S) and
                [(m.group(1), m.group(0)) for m in re.finditer(r'<symbol id="(cl-i-[a-z0-9-]+)"[^>]*>.*?</symbol>', SPRITE, re.S)])


class Revisor(html.parser.HTMLParser):
    VACIOS = {"img", "input", "br", "hr", "meta", "link", "source", "use", "path", "circle", "rect", "line", "polyline", "polygon", "ellipse", "col", "wbr"}

    def __init__(self):
        super().__init__()
        self.pila, self.errores = [], []

    def handle_starttag(self, tag, attrs):
        for k, v in attrs:
            if v is None:
                self.errores.append(f"atributo sin valor: <{tag} {k}>")
        if tag not in self.VACIOS:
            self.pila.append(tag)

    def handle_startendtag(self, tag, attrs):
        for k, v in attrs:
            if v is None:
                self.errores.append(f"atributo sin valor: <{tag} {k}>")

    def handle_endtag(self, tag):
        if tag in self.VACIOS:
            return
        if self.pila and self.pila[-1] == tag:
            self.pila.pop()
        else:
            self.errores.append(f"cierre </{tag}> no corresponde (abierto: {self.pila[-1] if self.pila else 'nada'})")


def convertir(ruta, titulo, ancho, alto):
    src = open(ruta, encoding="utf-8").read()
    m = re.search(r"<main\b.*</main>", src, re.S)
    if not m:
        raise SystemExit(f"{ruta}: no tiene <main>")
    cuerpo = re.sub(r"<!--.*?-->", "", m.group(0), flags=re.S)
    if "{{" in cuerpo:
        raise SystemExit(f"{ruta}: contiene {{{{")
    usados = sorted(set(re.findall(r'iconos\.svg#(cl-i-[a-z0-9-]+)', cuerpo)))
    faltan = [u for u in usados if u not in SIMBOLOS]
    cuerpo = re.sub(r'href="[^"]*iconos\.svg#(cl-i-[a-z0-9-]+)"', r'href="#\1"', cuerpo)
    recursos = set(re.findall(r'src="[^"]*/((?:clover_[a-z0-9_]+|qr-marcador)\.svg)"', cuerpo))
    cuerpo = re.sub(r'src="[^"]*/((?:clover_[a-z0-9_]+|qr-marcador)\.svg)"', r'src="\1"', cuerpo)
    # el pliegue es solo del lienzo local: en el Design lo da el marco
    rv = Revisor()
    rv.feed(cuerpo)
    errores = rv.errores + [f"ícono inexistente: {f}" for f in faltan]
    sprite = ('<svg width="0" height="0" style="position: absolute; width: 0; height: 0; overflow: hidden" aria-hidden="true">'
              + "".join(SIMBOLOS[u] for u in usados if u in SIMBOLOS) + "</svg>")
    props = json.dumps({"$preview": {"width": ancho, "height": alto}}, ensure_ascii=False)
    dc = f"""<!doctype html>
<html lang="es-CO">
<head>
<meta charset="utf-8">
<title>{titulo}</title>
<script src="./support.js"></script>
<link rel="stylesheet" href="clover.css">
<link rel="stylesheet" href="fuentes.css">
<link rel="stylesheet" href="web.css">
</head>
<body>
<x-dc>
<helmet>
<style>
body{{margin:0;background:#FFFFFF}}
a{{color:inherit}}a:hover{{color:inherit}}
</style>
</helmet>
<div class="cl-app" style="width: {ancho}px; height: {alto}px; overflow: hidden">
{sprite}
{cuerpo}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{props}'>
class Component extends DCLogic {{
renderVals() {{
return {{}};
}}
}}
</script>
</body>
</html>
"""
    return dc, recursos, errores


def leer_indice(f):
    ruta = os.path.join(CWEB, f, "indice.txt")
    if not os.path.exists(ruta):
        return []
    filas = []
    for linea in open(ruta, encoding="utf-8"):
        linea = linea.strip()
        if not linea or linea.startswith("#"):
            continue
        archivo, titulo = [p.strip() for p in linea.split("|", 1)]
        filas.append((archivo, titulo))
    return filas


def tam_foto(rel):
    nombre = rel.replace("cweb/", "").replace("/", "-").replace(".html", ".png")
    p = os.path.join(SHOTS, nombre)
    if not os.path.exists(p):
        return None
    return Image.open(p).size


def main():
    solo = None
    for a in sys.argv[1:]:
        if a.startswith("solo="):
            solo = set(a[5:].split(","))
    boards, order, notes, recursos, informe = {}, [], {}, set(), []
    hoy = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    def agregar(rel, stem, titulo, x, y):
        tam = tam_foto(rel)
        if not tam:
            informe.append(f"SIN FOTO: {rel}")
            return None
        ancho, alto = tam
        ancho = 390 if ancho <= 400 else 1440
        dc, rec, err = convertir(os.path.join(RAIZ, rel), titulo, ancho, alto)
        for e in err:
            informe.append(f"{rel}: {e}")
        recursos.update(rec)
        if solo is None or stem in solo:
            open(os.path.join(OUT, stem + ".dc.html"), "w", encoding="utf-8").write(dc)
        key = stem + ".dc.html"
        entrada = {"x": x, "y": y, "w": ancho, "h": alto, "title": titulo}
        if ancho == 1440:
            entrada["guides"] = [{"kind": "columns", "count": 12, "gutter": 24, "margin": 120, "hidden": True}]
        boards[key] = entrada
        order.append(key)
        return ancho, alto

    # portada
    y = 0
    r = agregar("cweb/portada.html", "Main", "Clover · Compradores · Web", 0, 0)
    y = (r[1] if r else 900) + 400
    for f, nombre in FLUJOS:
        filas = leer_indice(f)
        if not filas:
            informe.append(f"{f}: sin indice.txt")
            continue
        notes[f"titulo-{f}"] = {"x": 0, "y": y - 260, "text": nombre, "kind": "title1", "maxW": 6000}
        # agrupa por código de pantalla, en el orden del índice
        grupos = []
        for archivo, titulo in filas:
            cod = titulo.split("·")[0].strip()
            if not grupos or grupos[-1][0] != cod:
                grupos.append((cod, []))
            grupos[-1][1].append((archivo, titulo))
        for cod, items in grupos:
            x, alto_fila = 0, 0
            for archivo, titulo in items:
                stem = os.path.splitext(archivo)[0]
                r = agregar(f"cweb/{f}/{archivo}", stem, titulo, x, y)
                if r:
                    x += r[0] + 80
                    alto_fila = max(alto_fila, r[1])
            y += alto_fila + 120 + 40
        y += 400
    # recursos
    for rec in sorted(recursos):
        origen = os.path.join(RAIZ, "clover", rec) if rec == "qr-marcador.svg" else os.path.join(RAIZ, "marca", "logo", rec)
        shutil.copy(origen, os.path.join(OUT, rec))
    shutil.copy(os.path.join(RAIZ, "clover", "clover.css"), os.path.join(OUT, "clover.css"))
    shutil.copy(os.path.join(RAIZ, "clover", "clover-fuentes.css"), os.path.join(OUT, "fuentes.css"))
    web = open(os.path.join(CWEB, "extra.css"), encoding="utf-8").read()
    for x in ("x1.css", "x2.css", "x3.css"):
        p = os.path.join(CWEB, x)
        if os.path.exists(p):
            web += f"\n/* --- {x} --- */\n" + open(p, encoding="utf-8").read()
    open(os.path.join(OUT, "web.css"), "w", encoding="utf-8").write(web)
    indice = {"v": 3, "createdOnFiles": {"v": 1, "at": hoy}, "title": "Clover · Compradores · Web",
              "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": order,
              "notes": notes, "designSystems": []}
    previo = os.path.join(OUT, "canvas.json")
    if os.path.exists(previo):
        viejo = json.load(open(previo, encoding="utf-8"))
        indice["createdOnFiles"] = viejo.get("createdOnFiles", indice["createdOnFiles"])
    json.dump(indice, open(previo, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"mesas: {len(order)} · recursos: {sorted(recursos)}")
    for l in informe:
        print("  ", l)


if __name__ == "__main__":
    main()
