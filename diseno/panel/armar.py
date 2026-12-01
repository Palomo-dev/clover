"""Clover · Panel · armador de mesas de trabajo.

Uso (desde la carpeta raíz del proyecto, la que tiene panel/, clover/ y marca/):
    python panel/armar.py                 arma todas las mesas y el índice del lienzo
    python panel/armar.py A04             arma solo las de A04 (A04.html, A04-1-…, …)
    python panel/armar.py A04 --foto      además toma la captura en panel/vista/ y mide el verde

Cada mesa se escribe como fragmento en panel/fuente/<nombre>.html:
    línea 1:  <!-- titulo: A4 · Revisión de rifas · Rifa con riesgo alto -->
    resto:    el contenido de la mesa de 1440 × 900 (normalmente <section class="cl-mesa-panel">…</section>)
Marcador de menú (se reemplaza por el menú lateral común):
    <!--MENU A4 agomez-->   pantalla activa (A2…A16) y usuario de COMUN §5 / §11.4
    <!--MENU A12 fiscal-->  menú del rol de la autoridad
Nombres: A04.html es la mesa principal; los estados van como A04-1-devolver.html, A04-2-vacio.html …
"""
import json, re, subprocess, sys, datetime, pathlib

RAIZ = pathlib.Path(__file__).resolve().parent.parent
PANEL = RAIZ / "panel"
FUENTE = PANEL / "fuente"
PROYECTO = PANEL / "project"
VISTA = PANEL / "vista"
SPRITE = (RAIZ / "clover" / "iconos.svg").read_text(encoding="utf-8").strip()
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

PERSONAS = {
    "agomez": ("AG", "Andrea Gómez", "Operaciones"),
    "jtorres": ("JT", "Julián Torres", "Operaciones"),
    "crios": ("CR", "Camila Ríos", "Finanzas"),
    "smejia": ("SM", "Santiago Mejía", "Moderación"),
    "vortiz": ("VO", "Valentina Ortiz", "Cumplimiento"),
    "dcardenas": ("DC", "Daniel Cárdenas", "Superadministrador"),
    "fiscal": ("F1", "fiscal.01", "Fiscalización · solo lectura"),
}

# (pantalla, texto, ícono, pendientes) ; None = rótulo de grupo
MENU = [
    ("A2", "Tablero", "tablero", None),
    None, "Operación",
    ("A3", "Perfiles", "usuarios", 23),
    ("A4", "Revisión de rifas", "rifas", 14),
    ("A5", "Autorizaciones", "autorizacion", 9),
    ("A6", "Sorteos", "sorteo", 3),
    None, "Dinero",
    ("A7", "Finanzas", "finanzas", 18),
    ("A8", "Entregas", "entregas", 6),
    ("A9", "Reclamos y fraude", "alerta", 11),
    None, "Moderación",
    ("A13", "Videos", "video-revisado", 37),
    ("A14", "Reportes", "reportar", 21),
    ("A15", "Sanciones", "bloquear", 5),
    ("A16", "Calidad del asistente", "asistente", 12),
    None, "Control",
    ("A10", "Bitácora", "bitacora", None),
    ("A11", "Configuración", "ajustes", None),
    ("A12", "Fiscalización", "auditar", None),
]

FISCAL = [("Rifas", "rifas"), ("Ventas", "finanzas"), ("Resultados", "sorteo"), ("Derechos", "derechos-pagados"), ("Bitácora", "bitacora")]


def icono(nombre, tam=20):
    return f'<svg class="cl-icono cl-icono--{tam}" aria-hidden="true"><use href="#cl-i-{nombre}"></use></svg>'


def usuario(clave):
    ini, nombre, rol = PERSONAS[clave]
    return (f'<div class="cl-menu-lateral__usuario"><span class="cl-avatar cl-avatar--s">{ini}</span>'
            f'<div style="min-width:0"><p class="cl-cuerpo-fuerte">{nombre}</p><p class="cl-pie cl-texto-2">{rol}</p></div></div>')


def menu(activa, clave, sub=None, cuentas=None):
    cuentas = cuentas or {}
    partes = ['<nav class="cl-menu-lateral px-menu-denso" aria-label="Panel">',
              '<img class="cl-menu-lateral__logo" src="clover_horizontal_positivo_sinfondo.svg" alt="Clover">']
    if activa == "A12":
        partes.append('<span class="cl-solo-lectura" style="margin:0 12px 8px">' + icono("ojo", 16) + 'Solo lectura</span>')
        partes.append('<span class="cl-menu-lateral__grupo cl-rotulo" style="margin-top:4px">Fiscalización</span>')
        for texto, ic in FISCAL:
            actual = ' aria-current="page"' if (sub or "Rifas") == texto else ''
            partes.append(f'<a href="#"{actual}>{icono(ic)}{texto}</a>')
    else:
        i = 0
        while i < len(MENU):
            e = MENU[i]
            if e is None:
                partes.append(f'<span class="cl-menu-lateral__grupo cl-rotulo">{MENU[i + 1]}</span>')
                i += 2
                continue
            cod, texto, ic, n = e
            n = cuentas.get(cod, n)
            actual = ' aria-current="page"' if cod == activa else ''
            cuenta = f'<span class="cl-menu-lateral__cuenta">{n}</span>' if n else ''
            partes.append(f'<a href="#"{actual}>{icono(ic)}{texto}{cuenta}</a>')
            i += 1
    partes.append(usuario(clave))
    partes.append('</nav>')
    return "\n".join(partes)


def reemplazar_menu(html):
    def r(m):
        args = m.group(1).split()
        activa, clave = args[0], args[1]
        cuentas = {a.split("=")[0]: int(a.split("=")[1]) for a in args[2:] if "=" in a}
        sub = " ".join(a for a in args[2:] if "=" not in a) or None
        return menu(activa, clave, sub, cuentas)
    return re.sub(r"<!--\s*MENU\s+([^>]*?)\s*-->", r, html)


ESQUELETO = """<!doctype html>
<html lang="es-CO">
<head>
<meta charset="utf-8">
<title>{titulo}</title>
<script src="./support.js"></script>
<link rel="stylesheet" href="clover.css">
<link rel="stylesheet" href="clover-fuentes.css">
<link rel="stylesheet" href="extra.css">
</head>
<body>
<x-dc>
<helmet>
<style>
body{{margin:0}}
a{{color:#000000}}a:hover{{color:#1F1F1F}}
</style>
</helmet>
<div class="cl-app" style="width: 1440px; height: 900px; overflow: hidden; position: relative; background: #FFFFFF;">
{sprite}
{cuerpo}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":1440,"height":900}}}}'>
class Component extends DCLogic {{
renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
"""


def clave_orden(p):
    m = re.match(r"A(\d+)(?:-(\d+))?", p.stem)
    return (int(m.group(1)), int(m.group(2) or 0), p.stem)


def nombre_mesa(stem):
    return "Main.dc.html" if stem == "A01" else f"{stem}.dc.html"


def armar(p):
    texto = p.read_text(encoding="utf-8")
    m = re.match(r"\s*<!--\s*titulo:\s*(.*?)\s*-->", texto)
    if not m:
        sys.exit(f"{p.name}: falta la línea <!-- titulo: … --> al inicio")
    titulo = m.group(1)
    cuerpo = reemplazar_menu(texto[m.end():].strip())
    if "{{" in cuerpo:
        sys.exit(f"{p.name}: no uses llaves dobles {{ }} en el contenido")
    salida = PROYECTO / nombre_mesa(p.stem)
    salida.write_text(ESQUELETO.format(titulo=titulo.replace("&", "&amp;"), sprite=SPRITE, cuerpo=cuerpo), encoding="utf-8")
    return titulo, salida


def foto(salida, stem):
    VISTA.mkdir(exist_ok=True)
    png = VISTA / f"{stem}.png"
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
                    "--window-size=1440,900", "--virtual-time-budget=3000", f"--screenshot={png}", salida.as_uri()],
                   capture_output=True, timeout=120)
    try:
        from PIL import Image
        im = Image.open(png).convert("RGB")
        px = list(im.get_flattened_data()) if hasattr(im, 'get_flattened_data') else list(im.getdata())
        verde = sum(1 for (r, g, b) in px if r < 40 and 160 <= g <= 205 and 85 <= b <= 130)
        verde_texto = sum(1 for (r, g, b) in px if r < 30 and 110 <= g <= 145 and 55 <= b <= 95)
        pct = 100 * verde / (im.width * im.height)
        aviso = "  ¡PASA DEL 10 %!" if pct > 10 else ""
        print(f"  foto {png.relative_to(RAIZ)} · verde Trébol {pct:.2f} % · verde texto {100*verde_texto/(im.width*im.height):.2f} %{aviso}")
    except Exception as e:
        print("  foto tomada; no pude medir el verde:", e)


def indice():
    fuentes = sorted(FUENTE.glob("A*.html"), key=clave_orden)
    boards, order, notes = {}, [], {}
    grupos = {1: ("operacion", "Operación · A1 a A6"), 7: ("dinero", "Dinero y control · A7 a A12"), 13: ("moderacion", "Moderación e inteligencia artificial · A13 a A16")}
    y = 0
    fila_actual, x = None, 0
    for p in fuentes:
        num, sub, _ = clave_orden(p)
        if num != fila_actual:
            if fila_actual is not None:
                y += 900 + 120
            if num in grupos:
                if fila_actual is not None:
                    y += 200
                clave, texto = grupos[num]
                notes[clave] = {"x": 0, "y": y, "text": texto, "kind": "title1", "maxW": 4480}
                y += 260
            fila_actual, x = num, 0
        titulo = re.match(r"\s*<!--\s*titulo:\s*(.*?)\s*-->", p.read_text(encoding="utf-8")).group(1)
        nombre = nombre_mesa(p.stem)
        boards[nombre] = {"x": x, "y": y, "w": 1440, "h": 900, "title": titulo}
        order.append(nombre)
        x += 1440 + 80
    previo = PROYECTO / "canvas.json"
    creado = {"v": 1, "at": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")}
    if previo.exists():
        try:
            creado = json.loads(previo.read_text(encoding="utf-8")).get("createdOnFiles", creado)
        except Exception:
            pass
    data = {"v": 3, "createdOnFiles": creado, "title": "Clover · Panel", "launch": {"view": "canvas"}, "pages": [],
            "boards": boards, "order": order, "notes": notes, "designSystems": []}
    previo.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"índice: {len(boards)} mesas")


def unir_estilos():
    """panel/estilos/comun.css + g1.css + g2.css + g3.css -> panel/project/extra.css"""
    partes = []
    for n in ["comun", "g1", "g2", "g3"]:
        f = PANEL / "estilos" / f"{n}.css"
        if f.exists():
            partes.append(f.read_text(encoding="utf-8").strip())
    tmp = PROYECTO / "extra.css.tmp"
    tmp.write_text("\n\n".join(partes) + "\n", encoding="utf-8")
    tmp.replace(PROYECTO / "extra.css")


def main():
    unir_estilos()
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    con_foto = "--foto" in sys.argv
    fuentes = sorted(FUENTE.glob("A*.html"), key=clave_orden)
    if args:
        fuentes = [p for p in fuentes if any(p.stem == a or p.stem.startswith(a + "-") for a in args)]
    for p in fuentes:
        titulo, salida = armar(p)
        print(f"{p.stem}: {titulo}")
        if con_foto:
            foto(salida, p.stem)
    if not args:
        indice()


if __name__ == "__main__":
    main()
