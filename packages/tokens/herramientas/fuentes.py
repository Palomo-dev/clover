"""Recorta Plus Jakarta Sans e Inter a latín y saca los archivos de web y de móvil.

Uso (con fonttools y brotli instalados en una carpeta propia, nada global):
    python -m pip install --target <libs> fonttools brotli
    python -I herramientas/fuentes.py <libs> <PlusJakartaSans[wght].ttf> <Inter[opsz,wght].ttf> <carpeta fuentes>

Los originales son los de github.com/google/fonts (ofl/plusjakartasans y ofl/inter), licencia OFL 1.1 sin
nombre reservado. Se conservan todas las funciones OpenType, incluida `tnum` (cifras tabulares), que
`src/tokens.test.ts` comprueba dentro de cada archivo.
"""
import io, os, sys
from concurrent.futures import ProcessPoolExecutor
libs, J, I, out = sys.argv[1:5]
sys.path.insert(0, libs)
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont, OverlapMode
from fontTools import subset
U = "U+0020-007E,U+00A0-017F,U+0192,U+01A0-01B0,U+0218-021B,U+02C6-02DD,U+0300-0304,U+0306-030C,U+0323,U+0327,U+0328,U+1E00-1EFF,U+2000-206F,U+2070-2079,U+2080-2089,U+20A0-20BF,U+2100-214F,U+2190-2199,U+2200-22FF,U+25A0-25CF,U+2713,U+2717,U+FEFF,U+FFFD"
def recorta(f):
    o = subset.Options(); o.layout_features = ["*"]; o.name_IDs = ["*"]; o.notdef_outline = True; o.hinting = False
    s = subset.Subsetter(o); s.populate(unicodes=subset.parse_unicodes(U)); s.subset(f); return f
def nombra(f, fam, estilo, ps):
    n = f["name"]
    for r in list(n.names):
        if r.nameID in (1, 2, 3, 4, 6, 16, 17, 21, 22, 25): n.removeNames(nameID=r.nameID)
    for i, t in ((1, ps), (2, "Regular"), (3, ps + ";2026"), (4, fam + " " + estilo), (6, ps), (16, fam), (17, estilo)):
        n.setName(t, i, 3, 1, 0x409); n.setName(t, i, 1, 0, 0)

def base_recortada(ruta):
    b = io.BytesIO(); recorta(TTFont(ruta)).save(b); return b.getvalue()
def abre(datos): return TTFont(io.BytesIO(datos))
def web(datos, limites, nombre):
    f = instantiateVariableFont(abre(datos), limites); f.flavor = "woff2"; f.save(os.path.join(out, "web", nombre))
def movil(datos, fam, pref, est, w):
    loc = {"wght": w}
    if pref == "Inter": loc["opsz"] = 14
    f = instantiateVariableFont(abre(datos), loc, overlap=OverlapMode.KEEP_AND_SET_FLAGS)
    nombra(f, fam, est, pref + "-" + est); f["OS/2"].usWeightClass = w
    f.save(os.path.join(out, "movil", pref + "-" + est + ".ttf"))
if __name__ == "__main__":
    with ProcessPoolExecutor(4) as ex:
        j, i = ex.map(base_recortada, (J, I))
        t = [ex.submit(web, j, {"wght": (400, 800)}, "PlusJakartaSans-wght.woff2"), ex.submit(web, i, {"opsz": 14, "wght": (400, 700)}, "Inter-wght.woff2")]
        t += [ex.submit(movil, j, "Plus Jakarta Sans", "PlusJakartaSans", e, w) for e, w in (("SemiBold", 600), ("Bold", 700), ("ExtraBold", 800))]
        t += [ex.submit(movil, i, "Inter", "Inter", e, w) for e, w in (("Regular", 400), ("Medium", 500), ("SemiBold", 600))]
        for x in t: x.result()
