"""Silueta del sello de verificado: ocho lóbulos de radio r con centro a distancia R de (12,12),
unidos en un solo trazo de arcos entre los valles (las intersecciones de lóbulos vecinos)."""
import math, sys


def silueta(R, r, n=8, c=12.0):
    paso = 2 * math.pi / n
    medio = R * math.cos(paso / 2)            # distancia del centro al punto medio entre dos lóbulos
    semi = R * math.sin(paso / 2)             # media distancia entre centros de lóbulos vecinos
    rv = medio + math.sqrt(r * r - semi * semi)  # radio del valle
    cuerda = rv * math.cos(paso / 2)          # distancia del centro a la cuerda entre valles
    grande = 1 if cuerda < R else 0           # el arco exterior pasa de 180° si el centro del lóbulo queda fuera de la cuerda
    f = lambda v: f"{v:.2f}".rstrip("0").rstrip(".")
    pts = []
    for k in range(n):
        a = -math.pi / 2 - paso / 2 + k * paso  # valle antes del lóbulo k (el lóbulo 0 apunta arriba)
        pts.append((c + rv * math.cos(a), c + rv * math.sin(a)))
    d = f"M{f(pts[0][0])} {f(pts[0][1])}"
    for k in range(n):
        x, y = pts[(k + 1) % n]
        d += f"A{f(r)} {f(r)} 0 {grande} 1 {f(x)} {f(y)}"
    return d + "Z", rv, R + r


if __name__ == "__main__":
    for R, r in ((7.4, 3.2), (7.5, 2.9)):
        d, rv, pico = silueta(R, r)
        print(f"R={R} r={r} valle={rv:.2f} pico={pico:.2f} hondura={pico - rv:.2f}")
        print(d)
