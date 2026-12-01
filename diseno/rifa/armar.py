"""Convierte las pantallas locales (rifa/p/*.html) en mesas .dc.html del lienzo Design.

Cada <section class="cl-mesa-movil ..." data-mesa="R08a" aria-label="R8 · Números y precio · Normal"> de rifa/p
se vuelve project/<data-mesa>.dc.html dentro de la carpeta del lienzo (argumento 1).
Rutas: ../../clover/X -> X ; ../../marca/logo/X -> X ; ../extra.css -> extra.css
Íconos: se incrusta solo el sprite de los símbolos que usa cada mesa.
Uso: python armar.py <raiz_lienzo> [archivo.html ...]
"""
import re, sys, os, json, shutil, glob, html

AQUI = os.path.dirname(os.path.abspath(__file__))
BASE = os.path.normpath(os.path.join(AQUI, '..'))
raiz = sys.argv[1]
proj = os.path.join(raiz, 'project')
os.makedirs(proj, exist_ok=True)

sprite = open(os.path.join(BASE, 'clover', 'iconos.svg'), encoding='utf-8').read()
simbolos = {m.group(1): m.group(0) for m in re.finditer(r'<symbol id="(cl-i-[\w-]+)".*?</symbol>', sprite, re.S)}
for extra in sorted(glob.glob(os.path.join(AQUI, 'i[4-7].svg'))):
    for m in re.finditer(r'<symbol id="(r[4-7]-i-[\w-]+)".*?</symbol>', open(extra, encoding='utf-8').read(), re.S):
        simbolos[m.group(1)] = m.group(0)

archivos = sys.argv[2:] or sorted(glob.glob(os.path.join(AQUI, 'p', 'R*.html')))
mesas = []

def rutas(s):
    s = s.replace('../../clover/', '').replace('../extra.css', 'extra.css')
    s = re.sub(r'\.\./\.\./marca/logo/', '', s)
    s = re.sub(r'style="--valor:\s*([\d.,]+%)"', r'style="width: \1"', s)
    s = re.sub(r'<!--.*?-->', '', s, flags=re.S)
    return s

for f in archivos:
    t = open(f, encoding='utf-8').read()
    for m in re.finditer(r'<section class="cl-mesa-movil[^"]*"[^>]*?data-mesa="([\w-]+)"[^>]*>.*?</section><!--/mesa-->', t, re.S):
        sec = m.group(0).replace('<!--/mesa-->', '')
        ident = m.group(1)
        etiqueta = html.unescape(re.search(r'aria-label="([^"]*)"', sec).group(1))
        sec = rutas(sec)
        usados = sorted(set(re.findall(r'href="#((?:cl|r[4-7])-i-[\w-]+)"', sec)))
        faltan = [u for u in usados if u not in simbolos]
        if faltan:
            print('AVISO', ident, 'íconos sin símbolo:', faltan)
        spr = ('<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden">'
               + ''.join(simbolos[u] for u in usados if u in simbolos) + '</svg>')
        alto = 844
        mh = re.search(r'data-alto="(\d+)"', sec)
        if mh:
            alto = int(mh.group(1))
        ancho = 390
        ma = re.search(r'data-ancho="(\d+)"', sec)
        if ma:
            ancho = int(ma.group(1))
        doc = f'''<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>{html.escape(etiqueta)}</title>
<script src="./support.js"></script>
<link rel="stylesheet" href="clover.css">
<link rel="stylesheet" href="clover-fuentes.css">
<link rel="stylesheet" href="extra.css">
</head>
<body>
<x-dc>
<helmet>
<style>
body{{margin:0;background:#fff}}
</style>
</helmet>
<div class="cl-app" style="width: {ancho}px; height: {alto}px; overflow: hidden">
{spr}
{sec}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{ancho},"height":{alto}}}}}'>
class Component extends DCLogic {{
renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''
        open(os.path.join(proj, ident + '.dc.html'), 'w', encoding='utf-8').write(doc)
        mesas.append({'id': ident, 'titulo': etiqueta, 'alto': alto, 'ancho': ancho})
        print('mesa', ident, '|', etiqueta, '| íconos', len(usados))

# archivos de apoyo
shutil.copy(os.path.join(BASE, 'clover', 'clover.css'), proj)
shutil.copy(os.path.join(BASE, 'clover', 'clover-fuentes.css'), proj)
partes = [os.path.join(AQUI, n) for n in ('extra.css', 'e4.css', 'e5.css', 'e6.css', 'e7.css')]
with open(os.path.join(proj, 'extra.css'), 'w', encoding='utf-8') as salida:
    for parte in partes:
        if os.path.exists(parte):
            salida.write('/* ' + os.path.basename(parte) + ' */\n' + open(parte, encoding='utf-8').read() + '\n')
for logo in set(re.findall(r'src="(clover_[\w]+\.svg)"', ''.join(open(os.path.join(proj, x['id'] + '.dc.html'), encoding='utf-8').read() for x in mesas))):
    shutil.copy(os.path.join(BASE, 'marca', 'logo', logo), proj)
json.dump(mesas, open(os.path.join(raiz, 'mesas.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(mesas), 'mesas')
