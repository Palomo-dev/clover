"""Recorrido en vivo de soporte_control contra SU API (puerto 8012, base clover_soporte_control). No es una prueba
de pytest (no empieza por test_): se corre a mano con la API levantada por `scripts.modulo soporte_control api`.

    .venv\\Scripts\\python -m tests.soporte_control.recorrido_vivo [--api http://127.0.0.1:8012]

Usa las cuentas ficticias de ensayo (credenciales-ensayo.example.env). Nunca toca el 8000 ni la base principal.
"""

import argparse
import os
import re
import sys
from pathlib import Path

import httpx

BACKEND = Path(__file__).resolve().parents[2]
PROHIBIDAS = (":8000", "/clover?", "/clover_test")


def _credenciales() -> dict[str, str]:
    salida = {}
    for linea in (BACKEND / "credenciales-ensayo.example.env").read_text(encoding="utf-8").splitlines():
        if linea.startswith("CLOVER_ENSAYO_") and "=" in linea:
            clave, valor = linea.split("=", 1)
            salida[clave.removeprefix("CLOVER_ENSAYO_").lower().replace("_", ".")] = valor.strip()
    return salida


def _codigo(c: httpx.Client, destino: str) -> str:
    mensajes = c.get("/ensayo/buzon", params={"destino": destino}).json()
    return re.search(r"\b(\d{6})\b", mensajes[0]["cuerpo"]).group(1)


def ingresar_panel(c: httpx.Client, usuario: str, contrasena: str, correo: str) -> dict[str, str]:
    r = c.post("/acceso/panel/ingreso", json={"usuario": usuario, "contrasena": contrasena})
    r.raise_for_status()
    intento = r.json()["intento"]
    r = c.post("/acceso/panel/segundo-factor", json={"intento": intento, "codigo": _codigo(c, correo)})
    r.raise_for_status()
    return {"Authorization": f"Bearer {r.json()['token']}"}


def ingresar_app(c: httpx.Client, correo: str, app: str = "compradores") -> dict[str, str]:
    c.post("/acceso/codigos", json={"canal": "correo", "destino": correo}).raise_for_status()
    r = c.post(
        "/acceso/sesiones", json={"canal": "correo", "destino": correo, "codigo": _codigo(c, correo), "app": app}
    )
    r.raise_for_status()
    return {"Authorization": f"Bearer {r.json()['token']}"}


def paso(nombre: str, r: httpx.Response, esperado: int) -> dict:
    ok = r.status_code == esperado
    cuerpo = r.json() if r.headers.get("content-type", "").startswith("application/json") else {}
    extra = cuerpo.get("error", {}).get("codigo", "") if isinstance(cuerpo, dict) else ""
    print(f"{'OK ' if ok else 'MAL'} {r.status_code} {nombre} {extra}")
    if not ok:
        print("    ", r.text[:400])
    return cuerpo


def main() -> int:
    p = argparse.ArgumentParser()
    p.add_argument("--api", default="http://127.0.0.1:8012")
    args = p.parse_args()
    if any(x in args.api for x in PROHIBIDAS):
        print("Este recorrido solo corre contra la API del módulo (8012).")
        return 2
    cred = _credenciales()
    correos = {
        "agomez": os.environ.get("CORREO_AGOMEZ", "andrea.gomez@clover.example"),
        "crios": os.environ.get("CORREO_CRIOS", "camila.rios@clover.example"),
        "dcardenas": os.environ.get("CORREO_DCARDENAS", "daniel.cardenas@clover.example"),
        "fiscal.01": os.environ.get("CORREO_FISCAL", "fiscal.01@clover.example"),
    }
    with httpx.Client(base_url=args.api, timeout=60) as c:
        print("Entorno:", c.get("/entorno").json().get("banda", {}).get("texto"))
        h = {u: ingresar_panel(c, u, cred[u], correos[u]) for u in correos}
        laura = ingresar_app(c, "laura@ejemplo.com")

        print("\n— C16: Laura abre un reclamo —")
        rec = paso(
            "POST /cuenta/reclamos",
            c.post(
                "/cuenta/reclamos",
                headers=laura,
                json={
                    "tipo": "pago",
                    "descripcion": "Pagué $ 150.000 y la app dice que la reserva se venció. ¿Me ayudan?",
                },
            ),
            201,
        )
        print("    número", rec.get("numero"), "· respuesta antes de", rec.get("respuesta_antes_de"))
        paso("GET /cuenta/reclamos", c.get("/cuenta/reclamos", headers=laura), 200)

        print("\n— A9: Andrea (Operaciones) atiende —")
        resumen = paso("GET /admin/casos/resumen", c.get("/admin/casos/resumen", headers=h["agomez"]), 200)
        print("    ", resumen.get("texto"))
        cola = paso("GET /admin/casos", c.get("/admin/casos", params={"pestana": "soporte"}, headers=h["agomez"]), 200)
        codigo = next(i["codigo"] for i in cola["items"] if i["numero_publico"] == rec["numero"])
        paso("POST asignacion", c.post(f"/admin/casos/{codigo}/asignacion", json={}, headers=h["agomez"]), 200)
        paso(
            "POST resolucion",
            c.post(
                f"/admin/casos/{codigo}/resolucion",
                headers=h["agomez"],
                json={
                    "resultado": "accion_tomada",
                    "accion": "emitir_boleto",
                    "respuesta": "Hola, Laura. Revisamos tu pago y ya quedó tu boleto a tu nombre. Gracias.",
                },
            ),
            200,
        )
        visto = paso("GET /cuenta/reclamos/{n}", c.get(f"/cuenta/reclamos/{rec['numero']}", headers=laura), 200)
        print("     estado para Laura:", visto.get("estado_texto"))

        print("\n— A9: reglas de fraude (no bloquean) —")
        ev = paso("POST /admin/fraude/evaluaciones", c.post("/admin/fraude/evaluaciones", headers=h["agomez"]), 200)
        print("    ", ev)
        alertas = paso("GET alertas", c.get("/admin/casos", params={"pestana": "alertas"}, headers=h["agomez"]), 200)
        chats = paso("GET chats", c.get("/admin/casos", params={"pestana": "chats"}, headers=h["agomez"]), 200)
        print(f"     {alertas['total']} alertas de fraude · {chats['total']} bloqueos en chats")
        if alertas["items"]:
            a = alertas["items"][0]
            paso("GET detalle alerta", c.get(f"/admin/casos/{a['codigo']}", headers=h["agomez"]), 200)
            paso(
                "POST decision sin motivo → 422",
                c.post(f"/admin/casos/{a['codigo']}/decision", headers=h["agomez"], json={"decision": "descartar"}),
                422,
            )
        bloq = paso("GET /admin/bloqueos", c.get("/admin/bloqueos", headers=h["agomez"]), 200)
        print("     cuentas bloqueadas:", bloq["total"])

        print("\n— A11: Camila (Finanzas) propone, Daniel (Superadministrador) aprueba —")
        antes = next(p["valor"] for p in c.get("/parametros").json()["parametros"] if p["clave"] == "pasarela_pb")
        nuevo = 300 if antes != 300 else 290
        ap = paso(
            "POST /admin/configuracion/cambios",
            c.post(
                "/admin/configuracion/cambios",
                headers=h["crios"],
                json={
                    "seccion": "parametro",
                    "objeto": "pasarela_pb",
                    "cambio": {"valor": nuevo},
                    "motivo_codigo": "tarifa_proveedor",
                    "motivo_detalle": "Recorrido en vivo del módulo soporte_control.",
                },
            ),
            201,
        )
        sigue = next(p["valor"] for p in c.get("/parametros").json()["parametros"] if p["clave"] == "pasarela_pb")
        print(f"     pedido {ap.get('codigo')}: antes {antes}, sigue {sigue} (no rige sin la segunda aprobación)")
        paso(
            "Camila aprueba su propio pedido → MISMA_PERSONA",
            c.post(f"/admin/aprobaciones/{ap['id']}/aprobacion", json={}, headers=h["crios"]),
            409,
        )
        paso(
            "Daniel aprueba", c.post(f"/admin/aprobaciones/{ap['id']}/aprobacion", json={}, headers=h["dcardenas"]), 200
        )
        ahora = next(p["valor"] for p in c.get("/parametros").json()["parametros"] if p["clave"] == "pasarela_pb")
        print(f"     ahora rige {ahora}")
        paso("GET historial", c.get("/admin/configuracion/historial", headers=h["dcardenas"]), 200)

        print("\n— A12: la autoridad consulta y exporta —")
        paso("GET /fiscalizacion/resumen", c.get("/fiscalizacion/resumen", headers=h["fiscal.01"]), 200)
        rifas = paso("GET /fiscalizacion/rifas", c.get("/fiscalizacion/rifas", headers=h["fiscal.01"]), 200)
        print("     rifas visibles:", rifas.get("total"))
        r = c.post("/fiscalizacion/exportaciones", headers=h["fiscal.01"], json={"reporte": "rifas", "formato": "pdf"})
        print(
            f"{'OK ' if r.status_code == 200 else 'MAL'} {r.status_code} exportar PDF · {len(r.content)} bytes · "
            f"huella {r.headers.get('x-huella', '')[:16]}…"
        )
        r = c.post(
            "/fiscalizacion/exportaciones", headers=h["fiscal.01"], json={"reporte": "bitacora", "formato": "pdf"}
        )
        print(
            f"{'OK ' if r.status_code == 200 else 'MAL'} {r.status_code} bitácora en PDF · "
            f"{r.headers.get('x-filas')} filas"
        )
        paso(
            "fiscal escribe en A11 → SOLO_LECTURA",
            c.post(
                "/admin/configuracion/cambios",
                headers=h["fiscal.01"],
                json={
                    "seccion": "parametro",
                    "objeto": "pasarela_pb",
                    "cambio": {"valor": 1},
                    "motivo_codigo": "otro",
                    "motivo_detalle": "x" * 30,
                },
            ),
            403,
        )
        paso(
            "fiscal bloquea → SOLO_LECTURA",
            c.post(
                "/admin/usuarios/US-1/bloqueo",
                headers=h["fiscal.01"],
                json={"motivo_codigo": "otro", "motivo_detalle": "x" * 30},
            ),
            403,
        )
        paso("fiscal ve A9 → SIN_PERMISO", c.get("/admin/casos", headers=h["fiscal.01"]), 403)
    return 0


if __name__ == "__main__":
    sys.exit(main())
