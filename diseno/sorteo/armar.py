"""Clover · Transparencia del sorteo · armador de mesas.

Cada mesa es un fragmento en sorteo/p/<ID>.html. Primera línea:
    <!-- TC1a · Boleto con sello · Sellado | 390x1480 -->
El resto es el contenido de la mesa (una <section class="cl-mesa-movil ..."> o <section class="cl-mesa-panel">).

Marcadores que el armador reemplaza:
    <!--MENU TA1 agomez-->        menú lateral del panel (pantalla activa y persona)
    <!--MENU FISCAL Sorteos-->     menú del rol de la autoridad, con la entrada activa
    <!--INSIGNIA 16-->             insignia de rifador verificado (16, 20 o 24)
    <!--ESTADO-->                  barra de estado del celular
    <!--TABS Boletos-->            barra de pestañas de compradores (C) con la activa
    <!--TABSR Mis rifas-->         barra de pestañas de rifadores con la activa

Uso (desde la raíz del repositorio):
    python diseno/sorteo/armar.py ver [ID ...]     vista previa en sorteo/ver/ + captura + % de verde
    python diseno/sorteo/armar.py lienzo <raiz>    escribe <raiz>/project/*.dc.html y canvas.json
"""
import io, os, re, sys, glob, json, shutil, subprocess, datetime, html as H

AQUI = os.path.dirname(os.path.abspath(__file__))
DISENO = os.path.dirname(AQUI)
P = os.path.join(AQUI, 'p')
VER = os.path.join(AQUI, 'ver')
CLOVER = os.path.join(DISENO, 'clover')
LOGOS = os.path.join(DISENO, 'marca', 'logo')
CHROME = r'C:\Program Files\Google\Chrome\Application\chrome.exe'

MOVIL_CSS = [os.path.join(DISENO, 'comp', n) for n in ('extra.css', 'x1.css', 'x2.css', 'x3.css')]
RIFA_CSS = [os.path.join(DISENO, 'rifa', n) for n in ('extra.css', 'e4.css', 'e5.css', 'e6.css', 'e7.css')]
PANEL_CSS = [os.path.join(DISENO, 'panel', 'estilos', n) for n in ('comun.css', 'g1.css', 'g2.css', 'g3.css')]
MIO_CSS = os.path.join(AQUI, 's.css')

GRUPOS = [
    ('TC', 'Compradores · el boleto sellado, el verificador y el sorteo en vivo'),
    ('TR', 'Rifadores · elegir el sorteo, el día del sorteo y el sellado de su rifa'),
    ('TA', 'Panel · conducir el sorteo, la transmisión, la cola de sellado y la autoridad'),
]


def leer(f):
    return io.open(f, encoding='utf-8').read()


def escribir(f, s):
    os.makedirs(os.path.dirname(f), exist_ok=True)
    io.open(f, 'w', encoding='utf-8', newline='\n').write(s)


# ------------------------------------------------------------------ íconos
def simbolos():
    s = {}
    for f in (os.path.join(CLOVER, 'iconos.svg'), os.path.join(AQUI, 's-iconos.svg')):
        for m in re.finditer(r'<symbol id="((?:cl|s)-i-[a-z0-9-]+)" viewBox="([^"]+)">(.*?)</symbol>', leer(f), re.S):
            s[m.group(1)] = (m.group(2), m.group(3).strip())
    return s


SIM = simbolos()


def incrustar_iconos(cuerpo, nombre):
    def svg(m):
        attrs, ref = m.group(1), m.group(2)
        if ref not in SIM:
            raise SystemExit('%s: ícono desconocido %s' % (nombre, ref))
        vb, inner = SIM[ref]
        if 'viewBox' not in attrs:
            attrs += ' viewBox="%s"' % vb
        return '<svg%s>%s</svg>' % (attrs, inner)
    return re.sub(r'<svg([^>]*)>\s*<use\s+href="#((?:cl|s)-i-[a-z0-9-]+)"\s*(?:/>|></use>)\s*</svg>', svg, cuerpo)


# ------------------------------------------------------------------ marcadores
INS = {
    16: ('M9.19 5.21A2.9 2.9 0 1 1 14.81 5.21A2.9 2.9 0 1 1 18.79 9.19A2.9 2.9 0 1 1 18.79 14.81A2.9 2.9 0 1 1 14.81 18.79A2.9 2.9 0 1 1 9.19 18.79A2.9 2.9 0 1 1 5.21 14.81A2.9 2.9 0 1 1 5.21 9.19A2.9 2.9 0 1 1 9.19 5.21Z',
         'M7.4 12.5L10.4 15.5L16.6 9.3', 2.6),
    24: ('M8.81 4.31A3.2 3.2 0 0 1 15.19 4.31A3.2 3.2 0 0 1 19.69 8.81A3.2 3.2 0 0 1 19.69 15.19A3.2 3.2 0 0 1 15.19 19.69A3.2 3.2 0 0 1 8.81 19.69A3.2 3.2 0 0 1 4.31 15.19A3.2 3.2 0 0 1 4.31 8.81A3.2 3.2 0 0 1 8.81 4.31Z',
         'M7.5 12.5L10.5 15.5L16.5 9.5', 2),
}


def insignia(m):
    t = int(m.group(1))
    sil, chu, g = INS[16 if t == 16 else 24]
    return ('<svg class="s-insignia" width="%d" height="%d" viewBox="0 0 24 24" aria-hidden="true">'
            '<path d="%s" fill="#00B86B"></path><path d="%s" fill="none" stroke="#000000" stroke-width="%s" '
            'stroke-linecap="round" stroke-linejoin="round"></path></svg>') % (t, t, sil, chu, g)


ESTADO = ('<div class="cl-estado-sistema"><span>9:41</span><span class="cl-estado-sistema__iconos">'
          '<i></i><i></i><i></i></span></div>')

TABS_C = [('Descubrir', 'descubrir'), ('Rifas', 'rifas'), ('Boletos', 'boleto'), ('Mensajes', 'mensajes'), ('Perfil', 'perfil')]
TABS_R = [('Inicio', 'inicio'), ('Mis rifas', 'mis-rifas'), ('Crear', 'crear'), ('Mensajes', 'mensajes'), ('Perfil', 'perfil')]


def tabs(lista, activa):
    out = ['<nav class="cl-tabbar" aria-label="Principal">']
    for t, i in lista:
        cur = ' aria-current="page"' if t == activa else ''
        out.append('<a href="#"%s><svg class="cl-icono" aria-hidden="true"><use href="#cl-i-%s"></use></svg>%s</a>' % (cur, i, t))
    out.append('</nav>')
    return ''.join(out)


PERSONAS = {
    'agomez': ('AG', 'Andrea Gómez', 'Operaciones'),
    'jtorres': ('JT', 'Julián Torres', 'Operaciones'),
    'vortiz': ('VO', 'Valentina Ortiz', 'Cumplimiento'),
    'fiscal': ('F1', 'fiscal.01', 'Fiscalización · solo lectura'),
}
MENU = [
    ('A2', 'Tablero', 'tablero', None),
    None, 'Operación',
    ('A3', 'Perfiles', 'usuarios', 23),
    ('A4', 'Revisión de rifas', 'rifas', 14),
    ('A5', 'Autorizaciones', 'autorizacion', 9),
    ('TA1', 'Sorteos', 'sorteo', 3),
    ('TA2', 'Transmisión', 's-i-en-vivo', 1),
    ('TA3', 'Sellado de boletos', 's-i-huella', 4),
    None, 'Dinero',
    ('A7', 'Finanzas', 'finanzas', 18),
    ('A8', 'Entregas', 'entregas', 6),
    ('A9', 'Reclamos y fraude', 'alerta', 11),
    None, 'Moderación',
    ('A13', 'Videos', 'video-revisado', 37),
    ('A14', 'Reportes', 'reportar', 21),
    ('A15', 'Sanciones', 'bloquear', 5),
    ('A16', 'Calidad del asistente', 'asistente', 12),
    None, 'Control',
    ('A10', 'Bitácora', 'bitacora', None),
    ('A11', 'Configuración', 'ajustes', None),
    ('A12', 'Fiscalización', 'auditar', None),
]
FISCAL = [('Rifas', 'rifas'), ('Ventas', 'finanzas'), ('Sorteos y pruebas', 'sorteo'), ('Boletos sellados', 's-i-huella'),
          ('Transmisiones', 's-i-en-vivo'), ('Derechos', 'derechos-pagados'), ('Bitácora', 'bitacora')]


def ic(nombre, tam=20):
    ref = nombre if nombre.startswith('s-i-') else 'cl-i-' + nombre
    return '<svg class="cl-icono cl-icono--%d" aria-hidden="true"><use href="#%s"></use></svg>' % (tam, ref)


def menu(m):
    args = m.group(1).split()
    activa, clave = args[0], args[1] if len(args) > 1 else 'agomez'
    out = ['<nav class="cl-menu-lateral px-menu-denso s-menu" aria-label="Panel">',
           '<img class="cl-menu-lateral__logo" src="clover_horizontal_positivo_sinfondo.svg" alt="Clover">']
    if activa == 'FISCAL':
        sub = ' '.join(args[1:]) or 'Rifas'
        clave = 'fiscal'
        out.append('<span class="cl-solo-lectura" style="margin:0 12px 8px">' + ic('ojo', 16) + 'Solo lectura</span>')
        out.append('<span class="cl-menu-lateral__grupo cl-rotulo">Fiscalización</span>')
        for t, i in FISCAL:
            cur = ' aria-current="page"' if t == sub else ''
            out.append('<a href="#"%s>%s%s</a>' % (cur, ic(i), t))
    else:
        i = 0
        while i < len(MENU):
            e = MENU[i]
            if e is None:
                out.append('<span class="cl-menu-lateral__grupo cl-rotulo">%s</span>' % MENU[i + 1])
                i += 2
                continue
            cod, t, icono, n = e
            cur = ' aria-current="page"' if cod == activa else ''
            cuenta = '<span class="cl-menu-lateral__cuenta">%d</span>' % n if n else ''
            out.append('<a href="#"%s>%s%s%s</a>' % (cur, ic(icono), t, cuenta))
            i += 1
    ini, nom, rol = PERSONAS[clave]
    out.append('<div class="cl-menu-lateral__usuario"><span class="cl-avatar cl-avatar--s">%s</span>'
               '<div style="min-width:0"><p class="cl-cuerpo-fuerte">%s</p><p class="cl-pie cl-texto-2">%s</p></div></div>' % (ini, nom, rol))
    out.append('</nav>')
    return ''.join(out)


def marcadores(c):
    c = re.sub(r'<!--\s*MENU\s+([^>]*?)\s*-->', menu, c)
    c = re.sub(r'<!--\s*INSIGNIA\s+(\d+)\s*-->', insignia, c)
    c = c.replace('<!--ESTADO-->', ESTADO)
    c = re.sub(r'<!--\s*TABS\s+([^>]*?)\s*-->', lambda m: tabs(TABS_C, m.group(1)), c)
    c = re.sub(r'<!--\s*TABSR\s+([^>]*?)\s*-->', lambda m: tabs(TABS_R, m.group(1)), c)
    c = re.sub(r'<!--(?!\[).*?-->', '', c, flags=re.S)
    return c


# ------------------------------------------------------------------ fragmentos
def meta(f):
    t = leer(f)
    m = re.match(r'\s*<!--\s*(.*?)\s*\|\s*(\d+)x(\d+)\s*-->', t)
    if not m:
        raise SystemExit(os.path.basename(f) + ': falta la primera línea <!-- ID · Nombre · Estado | 390x844 -->')
    titulo, w, h = m.group(1), int(m.group(2)), int(m.group(3))
    return titulo, w, h, t[m.end():].strip()


def orden(f):
    ident = os.path.basename(f)[:-5]
    if ident == 'Main':
        return (0, 0, '')
    g = re.match(r'T([CRA])(\d+)([a-z]*)', ident)
    return ('CRA'.index(g.group(1)) + 1, int(g.group(2)), g.group(3))


def fragmentos(sel=None):
    todos = sorted(glob.glob(os.path.join(P, '*.html')), key=orden)
    if not sel:
        return todos
    return [f for f in todos if any(os.path.basename(f)[:-5].startswith(s) for s in sel)]


def es_panel(cuerpo):
    return 'cl-mesa-panel' in cuerpo


def hojas(cuerpo):
    app = 'panel.css' if es_panel(cuerpo) else ('rifa.css' if 'data-app="rifa"' in cuerpo else 'movil.css')
    return ['clover.css', 'clover-fuentes.css', app, 's.css']


def logos(cuerpo):
    return sorted(set(re.findall(r'(clover_[a-z0-9_]+\.svg)', cuerpo)))


def css_paquete(destino):
    escribir(os.path.join(destino, 'movil.css'), '\n'.join('/* %s */\n%s' % (os.path.basename(f), leer(f)) for f in MOVIL_CSS))
    escribir(os.path.join(destino, 'rifa.css'), '\n'.join('/* %s */\n%s' % (os.path.basename(f), leer(f)) for f in RIFA_CSS))
    escribir(os.path.join(destino, 'panel.css'), '\n'.join('/* %s */\n%s' % (os.path.basename(f), leer(f)) for f in PANEL_CSS))
    shutil.copy(MIO_CSS, os.path.join(destino, 's.css'))
    shutil.copy(os.path.join(CLOVER, 'clover.css'), destino)
    shutil.copy(os.path.join(CLOVER, 'clover-fuentes.css'), destino)
    shutil.copy(os.path.join(CLOVER, 'qr-marcador.svg'), destino)


def verde(png):
    from PIL import Image
    im = Image.open(png).convert('RGB')
    px = im.get_flattened_data() if hasattr(im, 'get_flattened_data') else im.getdata()
    n = sum(1 for (r, g, b) in px if r < 60 and 150 < g < 215 and 70 < b < 140)
    return 100.0 * n / (im.width * im.height)


def cmd_ver(sel):
    os.makedirs(VER, exist_ok=True)
    css_paquete(VER)
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(6) as ex:
        for linea in ex.map(ver_uno, fragmentos(sel)):
            print(linea)


def hoja(sel, escala=0.6, salida='hoja.png'):
    from PIL import Image
    ims = [Image.open(os.path.join(VER, os.path.basename(f)[:-5] + '.png')) for f in fragmentos(sel)]
    ims = [im.resize((int(im.width * escala), int(im.height * escala))) for im in ims]
    w = sum(im.width for im in ims) + 16 * (len(ims) - 1)
    h = max(im.height for im in ims)
    out = Image.new('RGB', (w, h), (200, 200, 200))
    x = 0
    for im in ims:
        out.paste(im, (x, 0))
        x += im.width + 16
    out.save(os.path.join(VER, salida))
    print(os.path.join(VER, salida), out.size)


def ver_uno(f):
    if True:
        ident = os.path.basename(f)[:-5]
        titulo, w, h, cuerpo = meta(f)
        cuerpo = incrustar_iconos(marcadores(cuerpo), ident)
        for lg in logos(cuerpo):
            shutil.copy(os.path.join(LOGOS, lg), VER)
        cab = ''.join('<link rel="stylesheet" href="%s">' % x for x in hojas(cuerpo))
        doc = ('<!doctype html><html lang="es-CO"><head><meta charset="utf-8"><title>%s</title>%s'
               '<style>html,body{margin:0;background:#fff}</style></head><body><div class="cl-app" style="width:%dpx;height:%dpx;overflow:hidden;position:relative">%s</div></body></html>'
               % (H.escape(titulo), cab, w, h, cuerpo))
        hf = os.path.join(VER, ident + '.html')
        escribir(hf, doc)
        png = os.path.join(VER, ident + '.png')
        if os.path.exists(png):
            os.remove(png)
        subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
                        '--virtual-time-budget=4000', '--window-size=%d,%d' % (w, h), '--screenshot=' + png,
                        'file:///' + hf.replace('\\', '/')], capture_output=True, timeout=120)
        v = verde(png) if os.path.exists(png) else -1
        return '%-8s %4dx%-5d verde %5.2f %%%s' % (ident, w, h, v, '  <-- PASA DEL 10 %' if v > 10 else '')


# ------------------------------------------------------------------ lienzo
def dc(titulo, w, h, cuerpo):
    cuerpo = re.sub(r'<(use|path|circle|rect|line|polyline|polygon|ellipse)\b([^<>]*?)\s*/>', r'<\1\2></\1>', cuerpo)
    cuerpo = re.sub(r'<[a-zA-Z][^<>]*>', lambda m: re.sub(r'(\s)(disabled|checked|selected|readonly|required|hidden|open|multiple)(?=[\s/>])', r'\1\2="\2"', m.group(0)), cuerpo)
    if '{{' in cuerpo:
        raise SystemExit(titulo + ': «{{» no se permite en el lienzo')
    cab = ''.join('<link rel="stylesheet" href="%s">\n' % x for x in hojas(cuerpo))
    return ('<!doctype html>\n<html lang="es-CO">\n<head>\n<meta charset="utf-8">\n<title>%s</title>\n'
            '<script src="./support.js"></script>\n%s</head>\n<body>\n<x-dc>\n<helmet>\n<style>\nbody{margin:0}\n'
            'a{color:#000000}a:hover{color:#1F1F1F}\n</style>\n</helmet>\n'
            '<div class="cl-app" style="width: %dpx; height: %dpx; overflow: hidden; position: relative; background: #FFFFFF">\n%s\n</div>\n'
            '</x-dc>\n<script type="text/x-dc" data-dc-script data-props=\'{"$preview":{"width":%d,"height":%d}}\'>\n'
            'class Component extends DCLogic {\n  renderVals() { return {}; }\n}\n</script>\n</body>\n</html>\n'
            ) % (H.escape(titulo), cab, w, h, cuerpo, w, h)


def cmd_lienzo(raiz):
    proj = os.path.join(raiz, 'project')
    os.makedirs(proj, exist_ok=True)
    css_paquete(proj)
    boards, order, notes, usados = {}, [], {}, set()
    filas = {}
    for f in fragmentos():
        ident = os.path.basename(f)[:-5]
        titulo, w, h, cuerpo = meta(f)
        cuerpo = incrustar_iconos(marcadores(cuerpo), ident)
        if '#cl-i-' in cuerpo or '#s-i-' in cuerpo:
            raise SystemExit(ident + ': queda un ícono sin incrustar')
        usados.update(logos(cuerpo))
        archivo = ident + '.dc.html'
        escribir(os.path.join(proj, archivo), dc(titulo, w, h, cuerpo))
        if ident == 'Main':
            boards[archivo] = {'x': 0, 'y': 0, 'w': w, 'h': h, 'title': titulo}
            order.append(archivo)
            continue
        g = re.match(r'(T[CRA])(\d+)', ident)
        filas.setdefault(g.group(1), {}).setdefault(int(g.group(2)), []).append((ident, titulo, w, h, archivo))
    for lg in usados:
        shutil.copy(os.path.join(LOGOS, lg), proj)
    y = boards['Main.dc.html']['h'] + 400
    for clave, nombre in GRUPOS:
        if clave not in filas:
            continue
        notes['t_' + clave.lower()] = {'x': 0, 'y': y, 'text': nombre, 'kind': 'title1', 'maxW': 4000}
        y += 300
        for n in sorted(filas[clave]):
            x, alto = 0, 0
            for ident, titulo, w, h, archivo in filas[clave][n]:
                boards[archivo] = {'x': x, 'y': y, 'w': w, 'h': h, 'title': titulo}
                order.append(archivo)
                x += w + 80
                alto = max(alto, h)
            y += alto + 160
        y += 300
    ruta = os.path.join(proj, 'canvas.json')
    previo = json.load(io.open(ruta, encoding='utf-8')) if os.path.exists(ruta) else {}
    indice = {
        'v': 3,
        'createdOnFiles': previo.get('createdOnFiles', {'v': 1, 'at': datetime.datetime.now().astimezone().isoformat(timespec='seconds')}),
        'title': 'Clover · Transparencia del sorteo',
        'launch': {'view': 'canvas'},
        'pages': [],
        'boards': boards,
        'order': order,
        'notes': notes,
        'designSystems': previo.get('designSystems', []),
    }
    escribir(ruta, json.dumps(indice, ensure_ascii=False))
    print(len(boards), 'mesas · alto total', max(b['y'] + b['h'] for b in boards.values()))


if __name__ == '__main__':
    if len(sys.argv) < 2:
        print(__doc__)
    elif sys.argv[1] == 'ver':
        cmd_ver(sys.argv[2:])
    elif sys.argv[1] == 'hoja':
        hoja(sys.argv[3:], float(sys.argv[2]))
    elif sys.argv[1] == 'lienzo':
        cmd_lienzo(sys.argv[2])
