"""Arma project/canvas.json del lienzo a partir de mesas.json (lo escribe armar.py).
Un solo lienzo, sin páginas (con páginas el lienzo abría en una que solo tenía la portada y parecía vacío):
portada arriba y los flujos apilados hacia abajo; en cada flujo, una columna por pantalla y sus estados hacia abajo.
Uso: python lienzo.py <raiz_lienzo>
"""
import json, os, re, sys

raiz = sys.argv[1]
mesas = json.load(open(os.path.join(raiz, 'mesas.json'), encoding='utf-8'))
FLUJOS = [
    ('indice', 'Índice', None, None),
    ('f4', 'Flujo 4 · Alta', 1, 6),
    ('f5', 'Flujo 5 · Crear rifa', 7, 13),
    ('f6', 'Flujo 6 · Vender y cerrar', 14, 18),
    ('f7', 'Flujo 7 · Videos, mensajes y asistente', 19, 28),
]
ruta_index = os.path.join(raiz, 'project', 'canvas.json')
previo = json.load(open(ruta_index, encoding='utf-8')) if os.path.exists(ruta_index) else {}

boards, order, notes = {}, [], {}
por_id = {m['id']: m for m in mesas}
if 'Main' in por_id:
    m = por_id['Main']
    boards['Main.dc.html'] = {'x': 0, 'y': 0, 'w': m['ancho'], 'h': m['alto'], 'title': m['titulo']}
    order.append('Main.dc.html')

SEPARA, TITULO = 500, 300  # aire entre flujos; el título va 300 px sobre su fila
y0 = (boards['Main.dc.html']['h'] if boards else 0) + SEPARA

for pid, nombre, desde, hasta in FLUJOS[1:]:
    columnas = {}
    for m in mesas:
        g = re.match(r'R(\d\d)([a-z]*)$', m['id'])
        if not g:
            continue
        n = int(g.group(1))
        if desde <= n <= hasta:
            columnas.setdefault(n, []).append(m)
    x = 0
    fondo = y0 + TITULO
    for n in sorted(columnas):
        y = y0 + TITULO
        ancho_col = 0
        for m in sorted(columnas[n], key=lambda k: k['id']):
            archivo = m['id'] + '.dc.html'
            boards[archivo] = {'x': x, 'y': y, 'w': m['ancho'], 'h': m['alto'], 'title': m['titulo']}
            order.append(archivo)
            fondo = max(fondo, y + m['alto'])
            y += m['alto'] + 120
            ancho_col = max(ancho_col, m['ancho'])
        x += ancho_col + 80
    notes['t_' + pid] = {'x': 0, 'y': y0, 'text': nombre, 'kind': 'title1', 'maxW': max(x - 80, 1200)}
    y0 = fondo + SEPARA

indice = {
    'v': 3,
    'createdOnFiles': previo.get('createdOnFiles', {'v': 1, 'at': '2026-11-30T19:35:00-05:00'}),
    'title': 'Clover · Rifadores · App móvil',
    'launch': {'view': 'canvas'},
    'pages': [],
    'boards': boards,
    'order': order,
    'notes': notes,
    'designSystems': previo.get('designSystems', []),
}
json.dump(indice, open(ruta_index, 'w', encoding='utf-8'), ensure_ascii=False)
print(len(boards), 'mesas en el índice, en un solo lienzo; alto total', max(b['y'] + b['h'] for b in boards.values()))
