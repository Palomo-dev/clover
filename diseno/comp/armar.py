"""Compradores · armado de mesas de trabajo.

Cada pantalla (o estado) es un fragmento en comp/p/<nombre>.html con UNA raíz
<section class="cl-mesa-movil ..."> y una primera línea de metadatos:

    <!-- C17 · Descubrir · Normal -->
    <!-- C2 · Ficha de la rifa · Completa | alto: 1880 -->

Nombres de archivo: C17.html (estado principal), C17-a-cargando.html,
C17-b-ensayo.html... (la letra ordena los estados de la misma pantalla).

Uso (desde la carpeta raíz compartida, la que contiene comp/ y clover/):
    python comp/armar.py ver C17 C4          # vista previa + captura + % de verde
    python comp/armar.py ver f1               # todas las de un flujo
    python comp/armar.py ver todo
    python comp/armar.py artefacto <carpeta>  # solo la sesión de compradores

Vista previa: comp/ver/<nombre>.html y comp/ver/<nombre>.png (390 px de ancho).
Necesita un servidor local en la raíz: python -m http.server 8731 (lo arranca solo si falta).
"""
import io, os, re, sys, glob, json, shutil, subprocess, time, urllib.request, datetime

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COMP = os.path.join(RAIZ, 'comp')
P = os.path.join(COMP, 'p')
VER = os.path.join(COMP, 'ver')
CLOVER = os.path.join(RAIZ, 'clover')
LOGOS = os.path.join(RAIZ, 'marca', 'logo')
PUERTO = 8731
CHROME = r'C:\Program Files\Google\Chrome\Application\chrome.exe'

FLUJOS = {
    'f1': ('Flujo 1 · Descubrir y comprar', [17, 18, 1, 2, 3, 4, 5, 6, 7, 8]),
    'f2': ('Flujo 2 · Seguir y ganar', [9, 10, 11, 12, 13, 14, 15, 16]),
    'f3': ('Flujo 3 · Perfiles, mensajes y asistente', list(range(19, 32))),
}

def leer(fn):
    return io.open(fn, encoding='utf-8').read()

def escribir(fn, s):
    os.makedirs(os.path.dirname(fn), exist_ok=True)
    io.open(fn, 'w', encoding='utf-8', newline='\n').write(s)

def meta(frag):
    m = re.match(r'\s*<!--\s*(.*?)\s*-->', frag)
    titulo, alto = (m.group(1) if m else ''), 844
    if '| alto:' in titulo:
        titulo, a = titulo.split('| alto:')
        titulo, alto = titulo.strip(), int(a.strip())
    cuerpo = frag[m.end():].strip() if m else frag.strip()
    return titulo, alto, cuerpo

def codigo(nombre):
    return int(re.match(r'C(\d+)', nombre).group(1))

def fragmentos(sel):
    todos = sorted(os.path.basename(f)[:-5] for f in glob.glob(os.path.join(P, 'C*.html')))
    if sel in (['todo'], []):
        nums = [n for k in ('f1', 'f2', 'f3') for n in FLUJOS[k][1]]
    elif sel[0] in FLUJOS:
        nums = FLUJOS[sel[0]][1]
    else:
        pedidos = set(sel)
        return [n for n in todos if n in pedidos or n.split('-')[0] in pedidos]
    orden = []
    for n in nums:
        grupo = [x for x in todos if codigo(x) == n]
        grupo.sort(key=lambda x: (x != 'C%d' % n, x))
        orden += grupo
    return orden

def sprite():
    return leer(os.path.join(CLOVER, 'iconos.svg'))

def logos_usados(html):
    return sorted(set(re.findall(r'(clover_[a-z0-9_]+\.svg)', html)))

# ---------------------------------------------------------------- vista previa
def servidor():
    try:
        urllib.request.urlopen('http://localhost:%d/comp/armar.py' % PUERTO, timeout=2)
    except Exception:
        subprocess.Popen([sys.executable, '-m', 'http.server', str(PUERTO), '--bind', '127.0.0.1'],
                         cwd=RAIZ, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                         creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        time.sleep(1.5)

def fuente(nombre):
    return os.path.join(COMP, 'portada.html') if nombre == 'portada' else os.path.join(P, nombre + '.html')

def vista(nombre):
    titulo, alto, cuerpo = meta(leer(fuente(nombre)))
    ancho = 1200 if nombre == 'portada' else 390
    for lg in logos_usados(cuerpo):
        src = os.path.join(LOGOS, lg)
        if os.path.exists(src):
            shutil.copy(src, os.path.join(VER, lg))
    shutil.copy(os.path.join(CLOVER, 'qr-marcador.svg'), os.path.join(VER, 'qr-marcador.svg'))
    html = ('<!doctype html><html lang="es-CO"><head><meta charset="utf-8"><title>%s</title>\n'
            '<link rel="stylesheet" href="../../clover/clover.css">\n'
            '<link rel="stylesheet" href="../../clover/clover-fuentes.css">\n'
            '<link rel="stylesheet" href="../extra.css">\n'
            '<link rel="stylesheet" href="../x1.css">\n<link rel="stylesheet" href="../x2.css">\n<link rel="stylesheet" href="../x3.css">\n'
            '<style>html,body{margin:0;background:#fff}</style></head>\n'
            '<body class="cl-app">\n%s\n%s\n</body></html>\n') % (titulo, sprite(), cuerpo)
    escribir(os.path.join(VER, nombre + '.html'), html)
    png = os.path.join(VER, nombre + '.png')
    if os.path.exists(png):
        os.remove(png)
    subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--hide-scrollbars',
                    '--force-device-scale-factor=1', '--virtual-time-budget=8000',
                    '--window-size=%d,%d' % (ancho, alto), '--screenshot=' + png,
                    'http://localhost:%d/comp/ver/%s.html' % (PUERTO, nombre)],
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=90)
    return titulo, alto, png

def verde(png):
    from PIL import Image
    im = Image.open(png).convert('RGB')
    w, h = im.size
    n = 0
    for r, g, b in (im.get_flattened_data() if hasattr(im, 'get_flattened_data') else im.getdata()):
        # Verde Trébol #00B86B (0,184,107) con tolerancia para el suavizado
        if r < 60 and 150 < g < 215 and 70 < b < 140:
            n += 1
    return 100.0 * n / (w * h)

def cmd_ver(sel):
    os.makedirs(VER, exist_ok=True)
    servidor()
    for nombre in (['portada'] if sel == ['portada'] else fragmentos(sel)):
        titulo, alto, png = vista(nombre)
        if os.path.exists(png):
            v = verde(png)
            aviso = '  <-- PASA DEL 10 %' if v > 10 else ''
            print('%-22s %-45s verde %5.2f %%%s  %s' % (nombre, titulo[:45], v, aviso, png))
        else:
            print('%-22s SIN CAPTURA (revisa Chrome)' % nombre)

# ---------------------------------------------------------------- artefacto
_SIMBOLOS = None
def simbolos():
    global _SIMBOLOS
    if _SIMBOLOS is None:
        _SIMBOLOS = {m.group(1): (m.group(2), m.group(3).strip()) for m in re.finditer(
            r'<symbol id="(cl-i-[a-z0-9-]+)" viewBox="([^"]+)">(.*?)</symbol>', sprite(), re.S)}
    return _SIMBOLOS

def incrustar_iconos(cuerpo):
    s = simbolos()
    def svg(m):
        attrs, ref = m.group(1), m.group(2)
        if ref not in s:
            raise SystemExit('ícono desconocido: ' + ref)
        vb, inner = s[ref]
        if 'viewBox' not in attrs:
            attrs += ' viewBox="%s"' % vb
        return '<svg%s>%s</svg>' % (attrs, inner)
    cuerpo = re.sub(r'<svg([^>]*)>\s*<use\s+(?:xlink:)?href="#(cl-i-[a-z0-9-]+)"\s*(?:/>|></use>)\s*</svg>', svg, cuerpo)
    def suelto(m):
        vb, inner = s[m.group(1)]
        return '<svg viewBox="%s" width="100%%" height="100%%" x="0" y="0">%s</svg>' % (vb, inner)
    return re.sub(r'<use\s+(?:xlink:)?href="#(cl-i-[a-z0-9-]+)"\s*(?:/>|></use>)', suelto, cuerpo)

def dc(nombre, titulo, alto, cuerpo, ancho=390):
    cuerpo = incrustar_iconos(cuerpo)
    if '#cl-i-' in cuerpo:
        raise SystemExit('%s: queda una referencia a #cl-i- sin incrustar' % nombre)
    cuerpo = re.sub(r'<(use|path|circle|rect|line|polyline|polygon|ellipse)\b([^<>]*?)\s*/>', r'<\1\2></\1>', cuerpo)
    cuerpo = re.sub(r'<[a-zA-Z][^<>]*>', lambda m: re.sub(r'(\s)(disabled|checked|selected|readonly|required|hidden|open|multiple)(?=[\s/>])', r'\1\2="\2"', m.group(0)), cuerpo)
    if '{{' in cuerpo:
        raise SystemExit('%s: «{{» no se permite en el lienzo' % nombre)
    cabeza = ''.join('<link rel="stylesheet" href="%s">\n' % f
                     for f in ('clover.css', 'clover-fuentes.css', 'extra.css', 'x1.css', 'x2.css', 'x3.css'))
    return ('<!doctype html>\n<html lang="es-CO">\n<head>\n<meta charset="utf-8">\n<title>' + titulo + '</title>\n'
            '<script src="./support.js"></script>\n' + cabeza +
            '</head>\n<body>\n<x-dc>\n<helmet>\n<style>\nbody{margin:0}\n</style>\n</helmet>\n'
            '<div class="cl-app" style="width: %dpx; height: %dpx; overflow: hidden">\n' % (ancho, alto) + cuerpo + '\n</div>\n'
            '</x-dc>\n<script type="text/x-dc" data-dc-script data-props=\'{"$preview":{"width":%d,"height":%d}}\'>\n' % (ancho, alto) +
            'class Component extends DCLogic {\n  renderVals() { return {}; }\n}\n</script>\n</body>\n</html>\n')

def cmd_artefacto(root):
    proj = os.path.join(root, 'project')
    os.makedirs(proj, exist_ok=True)
    boards, order, notes = {}, [], {}
    logos = set()
    t, a, c = meta(leer(fuente('portada')))
    logos.update(logos_usados(c))
    escribir(os.path.join(proj, 'Main.dc.html'), dc('Main', 'Clover · Compradores · App móvil', a, c, 1200))
    boards['Main.dc.html'] = {'x': 0, 'y': 0, 'w': 1200, 'h': a, 'title': 'Portada'}
    order.append('Main.dc.html')
    y = a + 200
    solo_portada = len(sys.argv) > 3 and sys.argv[3] == 'portada'
    for k in ('f1', 'f2', 'f3'):
        nombre_flujo, _ = FLUJOS[k]
        notes['titulo-' + k] = {'x': 0, 'y': y, 'text': nombre_flujo, 'kind': 'title1', 'maxW': 3000}
        y += 260
        x, fila_alto = 0, 0
        for nombre in ([] if solo_portada else fragmentos([k])):
            titulo, alto, cuerpo = meta(leer(os.path.join(P, nombre + '.html')))
            logos.update(logos_usados(cuerpo))
            arch = nombre + '.dc.html'
            escribir(os.path.join(proj, arch), dc(nombre, titulo, alto, cuerpo))
            boards[arch] = {'x': x, 'y': y, 'w': 390, 'h': alto, 'title': titulo}
            order.append(arch)
            x += 390 + 80
            fila_alto = max(fila_alto, alto)
        y += fila_alto + 200
    for lg in logos:
        shutil.copy(os.path.join(LOGOS, lg), os.path.join(proj, lg))
    for f in ('clover.css', 'clover-fuentes.css', 'iconos.svg', 'qr-marcador.svg'):
        shutil.copy(os.path.join(CLOVER, f), os.path.join(proj, f))
    for f in ('extra.css', 'x1.css', 'x2.css', 'x3.css'):
        shutil.copy(os.path.join(COMP, f), os.path.join(proj, f))
    principal = order[0]
    canvas = {'v': 3, 'createdOnFiles': {'v': 1, 'at': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')},
              'title': 'Clover · Compradores · App móvil', 'launch': {'view': 'canvas'}, 'pages': [],
              'boards': boards, 'order': order, 'notes': notes, 'designSystems': []}
    escribir(os.path.join(proj, 'canvas.json'), json.dumps(canvas, ensure_ascii=False, indent=1))
    print('artboards:', len(order), '· logos:', sorted(logos))
    print('primero:', principal)

if __name__ == '__main__':
    if len(sys.argv) < 2:
        print(__doc__); sys.exit()
    if sys.argv[1] == 'ver':
        cmd_ver(sys.argv[2:])
    elif sys.argv[1] == 'artefacto':
        cmd_artefacto(sys.argv[2])
