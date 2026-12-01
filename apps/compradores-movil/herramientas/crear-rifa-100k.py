"""Crea, aprueba y publica en la API de ensayo una rifa propia de 100.000 boletos para probar C4.

Solo HTTP contra la API (no toca la base, no vacía ni resiembra, no mueve el reloj de ensayo).
Usa un rifador nuevo con correo propio y a Andrea Gómez (administradora de la semilla) para aprobar.

Uso:  python herramientas/crear-rifa-100k.py [--api http://127.0.0.1:8000]
Imprime el código de la rifa (RF-…).
"""
import argparse
import json
import re
import sys
import time
import urllib.error
import urllib.request

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ADMIN = "andrea.gomez@clover.example"


class Api:
    def __init__(self, base: str) -> None:
        self.base = base.rstrip("/")

    def llamar(self, metodo: str, ruta: str, token: str | None = None, cuerpo=None, params=None):
        url = self.base + ruta
        if params:
            url += "?" + "&".join(f"{k}={urllib.request.quote(str(v))}" for k, v in params.items())
        datos = json.dumps(cuerpo).encode() if cuerpo is not None else None
        req = urllib.request.Request(url, data=datos, method=metodo)
        req.add_header("Content-Type", "application/json")
        if token:
            req.add_header("Authorization", f"Bearer {token}")
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                texto = r.read().decode()
                return json.loads(texto) if texto else None
        except urllib.error.HTTPError as e:
            raise SystemExit(f"{metodo} {ruta} → {e.code}: {e.read().decode()[:600]}")


def digito_verificacion(nit9: str) -> int:
    pesos = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71]
    suma = sum(int(c) * pesos[i] for i, c in enumerate(reversed(nit9)))
    r = suma % 11
    return r if r in (0, 1) else 11 - r


def ingresar(api: Api, correo: str, app: str) -> str:
    api.llamar("POST", "/acceso/codigos", cuerpo={"canal": "correo", "destino": correo})
    buzon = api.llamar("GET", "/ensayo/buzon", params={"destino": correo, "canal": "correo"})
    codigo = re.search(r"\b(\d{6})\b", buzon[0]["cuerpo"]).group(1)
    s = api.llamar("POST", "/acceso/sesiones", cuerpo={"canal": "correo", "destino": correo, "codigo": codigo, "app": app})
    return s["token"]


def principal(base: str) -> None:
    api = Api(base)
    sello = int(time.time()) % 10**6
    correo = f"comp-movil-rifador{sello}@ejemplo.com"
    rifador = ingresar(api, correo, "rifadores")
    base_nit = f"8{sello:06d}{sello % 97:02d}"[:9]
    api.llamar("POST", "/rifador/registro", rifador, {
        "tipo_persona": "juridica", "razon_social": f"Autos de Prueba {sello} S.A.S.",
        "nit": f"{base_nit}-{digito_verificacion(base_nit)}", "representante_nombre": "Prueba Compradores Móvil",
        "representante_cedula": f"11{sello:08d}", "certificado_camara_ref": "certificado-camara.pdf",
        "ciudad": "Cali", "mayor_de_edad": True, "acepta_terminos": True, "autoriza_datos": True,
    })
    api.llamar("POST", "/rifador/verificacion", rifador, {
        "cedula_frente_ref": "cedula-frente.jpg", "cedula_reverso_ref": "cedula-reverso.jpg",
        "selfie_ref": "selfie.jpg", "biometria_autorizada": True, "escenario": "aprobada",
    })
    api.llamar("PUT", "/rifador/cuenta-bancaria", rifador, {
        "banco": "Banco Ejemplo", "tipo": "corriente", "numero": "000000009876",
        "numero_confirmacion": "000000009876", "certificacion_ref": "certificacion-bancaria.pdf",
    })
    codigo = api.llamar("POST", "/rifador/rifas", rifador)["codigo"]
    valor = 95_000_000
    api.llamar("PUT", f"/rifador/rifas/{codigo}/premio", rifador, {
        "nombre": "Carro eléctrico compacto 2027 (prueba móvil)", "categoria": "Carros",
        "descripcion": "Carro eléctrico compacto modelo 2027, 0 kilómetros. Rifa de prueba de la app móvil de compradores.",
        "valor": valor, "fotos": ["carro-1.jpg", "carro-2.jpg", "carro-3.jpg", "carro-4.jpg", "carro-5.jpg"],
        "video": "video-premio.mp4",
    })
    sim = api.llamar("POST", "/simulaciones", cuerpo={"cantidad": 100_000, "precio": 2_000, "valor_premio": valor, "poliza": "aliada"})
    print("regla del 40 %:", (sim.get("regla_40") or {}).get("mensaje"))
    api.llamar("PUT", f"/rifador/rifas/{codigo}/numeros", rifador, {"cantidad": 100_000, "precio": 2_000})
    fecha = api.llamar("GET", "/loterias/boyaca/fechas")[0]["fecha"]
    api.llamar("PUT", f"/rifador/rifas/{codigo}/sorteo", rifador, {"loteria": "boyaca", "fecha": fecha})
    for tipo, ref, datos in (
        ("factura", "factura-carro.pdf", {"numero": "000000", "valor": valor}),
        ("serial", "vin.jpg", {"vin": "00000000000000000", "numero_motor": "0000000000"}),
        ("propiedad", "certificado-inventario.pdf", {}),
    ):
        api.llamar("POST", f"/rifador/rifas/{codigo}/evidencias", rifador, {"tipo": tipo, "archivo_ref": ref, "datos": datos})
    api.llamar("PUT", f"/rifador/rifas/{codigo}/poliza", rifador, {"modo": "aliada"})
    pago = api.llamar("POST", f"/rifador/rifas/{codigo}/pago-previo", rifador, {"medio": "pse", "confirma_veracidad": True, "acepta_reglamento": True})
    api.llamar("POST", f"/ensayo/pasarela/{pago['referencia']}/resultado", rifador, {"resultado": "aprobado"})
    admin = ingresar(api, ADMIN, "panel")
    api.llamar("POST", f"/admin/rifas/{codigo}/decision", admin, {"decision": "aprobar"})
    rad = api.llamar("POST", f"/admin/rifas/{codigo}/radicacion", admin)
    print("radicación:", rad.get("estado"), rad.get("numero_autorizacion"))
    pub = api.llamar("POST", f"/rifador/rifas/{codigo}/publicacion", rifador)
    print("publicación:", pub.get("estado_visible") or pub.get("estado"))
    print("RIFA", codigo, "· rifador", correo, "· sorteo", fecha)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--api", default="http://127.0.0.1:8000")
    principal(p.parse_args().api)
