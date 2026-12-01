"""Ensambla el lienzo «Clover · Rifadores · Web».

1. Funde extra-base.css + x4..x7.css en project/extra.css (y copia en rweb/extra.css).
2. Rearma todas las fuentes con armar.py sin enlazar las hojas xN.
3. Escribe project/canvas.json: portada arriba; una fila por flujo en el orden
   del listado; cada pantalla es una columna (1440 principal arriba, sus
   estados debajo, la versión 390 a la derecha).
Uso: python rweb/ensamblar.py
"""
import json, re, pathlib, datetime, shutil
import armar

RAIZ = armar.RAIZ
PROJ = RAIZ / "project"
FLUJOS = [("f4", "Flujo 4 · Alta", range(1, 7)),
          ("f5", "Flujo 5 · Crear rifa", range(7, 14)),
          ("f6", "Flujo 6 · Vender y cerrar", range(14, 19)),
          ("f7", "Flujo 7 · Videos, mensajes y asistente", range(19, 29))]
GAP, COL_GAP, FILA_GAP = 80, 200, 640


def fundir_css():
    partes = [(RAIZ / "extra-base.css").read_text(encoding="utf-8")]
    for n in "4567":
        x = PROJ / f"x{n}.css"
        if x.exists():
            partes.append(f"\n/* ===== Flujo {n} (antes x{n}.css) ===== */\n" + x.read_text(encoding="utf-8"))
    texto = "\n".join(partes)
    (PROJ / "extra.css").write_text(texto, encoding="utf-8")
    shutil.copyfile(PROJ / "extra.css", RAIZ / "extra.css")


def cabecera(f):
    m = armar.CAB.search(f.read_text(encoding="utf-8").splitlines()[0])
    return m.group(1), int(m.group(2)), int(m.group(3))


ORDEN = {
    2: ["-errores", "-codigo", "-codigo-incorrecto"],
    3: ["-frente-lista", "-reverso-error", "-autorizacion", "-permiso", "-camara-web",
        "-camara-bloqueada", "-celular", "-todo-listo"],
    4: ["-revision", "-rechazada"],
    5: ["-titular", "-despues", "-menu"],
    6: ["-nuevo", "-sin-cupo"],
    8: ["-incumple", "-calculo-todo", "-calculo-60"],
    10: ["-error-tamano", "-correccion"],
    14: ["-comprador", "-compartir", "-bloque"],
    16: ["-pendiente", "-validada"],
    17: ["-revision", "-comprobante"],
    20: ["-eligiendo", "-permiso", "-subiendo", "-texto", "-enviado"],
    21: ["-rechazado", "-retirar", "-vacio"],
    23: ["-sugerencia", "-enlace", "-reportar", "-bloqueada"],
    24: ["-revision", "-confirmar", "-error"],
    27: ["-descripcion", "-factura", "-videos", "-panel-r10"],
}


def clave(stem):
    m = re.match(r"R(\d+)-(1440|390)(.*)", stem)
    if not m:
        return None
    n, suf = int(m.group(1)), m.group(3)
    lista = ORDEN.get(n, [])
    pos = lista.index(suf) if suf in lista else (len(lista) if suf else -1)
    return (n, 0 if m.group(2) == "1440" else 1, pos, suf)


def main():
    fundir_css()
    fuentes = sorted(armar.SRC.glob("R*.html"), key=lambda f: clave(f.stem) or (999,))
    # Rearmar sin hoja de flujo (ya va dentro de extra.css)
    for f in [armar.SRC / "Main.html"] + fuentes:
        destino, w, h = armar.armar(f)
        t = destino.read_text(encoding="utf-8")
        t = re.sub(r'<link rel="stylesheet" href="x\d\.css">\n', "", t)
        destino.write_text(t, encoding="utf-8")

    boards, order, notes = {}, [], {}
    boards["Main.dc.html"] = {"x": 0, "y": 0, "w": 1440, "h": 900, "title": "Portada · Clover · Rifadores · Web"}
    order.append("Main.dc.html")
    y = 900 + FILA_GAP
    for fid, nombre, rango in FLUJOS:
        x0 = x = 0
        alto_fila = 0
        for n in rango:
            mias = [f for f in fuentes if clave(f.stem) and clave(f.stem)[0] == n]
            if not mias:
                continue
            anchas = [f for f in mias if clave(f.stem)[1] == 0]
            moviles = [f for f in mias if clave(f.stem)[1] == 1]
            cy = y
            for f in anchas:
                t, w, h = cabecera(f)
                boards[f"{f.stem}.dc.html"] = {"x": x, "y": cy, "w": w, "h": h, "title": t}
                order.append(f"{f.stem}.dc.html")
                cy += h + 120
            ancho = 1440
            my = y
            for f in moviles:
                t, w, h = cabecera(f)
                boards[f"{f.stem}.dc.html"] = {"x": x + 1440 + GAP, "y": my, "w": w, "h": h, "title": t}
                order.append(f"{f.stem}.dc.html")
                my += h + 120
                ancho = 1440 + GAP + 390
            alto_fila = max(alto_fila, cy - y, my - y)
            x += ancho + COL_GAP
        notes[fid] = {"x": x0, "y": y - 320, "text": nombre, "kind": "title1", "maxW": max(1440, x - COL_GAP)}
        y += alto_fila + FILA_GAP

    canvas = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-11-30T19:40:00-05:00"},
              "title": "Clover · Rifadores · Web", "launch": {"view": "canvas"}, "pages": [],
              "boards": boards, "order": order, "notes": notes, "designSystems": []}
    (PROJ / "canvas.json").write_text(json.dumps(canvas, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{len(order)} mesas en el lienzo")
    for o in order:
        print("  ", boards[o]["title"])


if __name__ == "__main__":
    main()
