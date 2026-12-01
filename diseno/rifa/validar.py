"""Revisa que cada mesa .dc.html tenga el marcado que exige el lienzo: elementos cerrados, sin {{ ni scripts dentro.
Uso: python validar.py <raiz_lienzo>"""
import sys, os, glob, re
from html.parser import HTMLParser

VACIOS = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'}

class P(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.pila, self.err = [], []
    def handle_starttag(self, tag, attrs):
        if tag not in VACIOS:
            self.pila.append((tag, self.getpos()))
    def handle_startendtag(self, tag, attrs):
        pass
    def handle_endtag(self, tag):
        if tag in VACIOS:
            return
        if self.pila and self.pila[-1][0] == tag:
            self.pila.pop()
        else:
            self.err.append(f'cierre </{tag}> en {self.getpos()} no coincide con {self.pila[-1] if self.pila else "nada"}')
            for i in range(len(self.pila) - 1, -1, -1):
                if self.pila[i][0] == tag:
                    del self.pila[i:]
                    break

malos = 0
for f in sorted(glob.glob(os.path.join(sys.argv[1], 'project', '*.dc.html'))):
    t = open(f, encoding='utf-8').read()
    cuerpo = t[t.index('<x-dc>'):t.index('</x-dc>') + 7]
    p = P(); p.feed(cuerpo)
    problemas = p.err[:3] + [f'sin cerrar: {x}' for x in p.pila[:3]]
    interior = cuerpo[cuerpo.index('</helmet>'):]
    if '{{' in interior: problemas.append('tiene {{')
    if re.search(r'<(script|iframe|template|style)\b', interior): problemas.append('script/iframe/template/style dentro')
    if 'xlink:href' in interior: problemas.append('xlink:href')
    if re.search(r'style="[^"]*--(?!valor)', interior): problemas.append('variable CSS en línea')
    if problemas:
        malos += 1
        print(os.path.basename(f), problemas)
print('revisadas', len(glob.glob(os.path.join(sys.argv[1], 'project', '*.dc.html'))), 'con problemas', malos)
