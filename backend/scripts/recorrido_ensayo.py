"""Recorrido completo de ensayo contra la API levantada, solo por HTTP.

1. Rifador: registro con código, verificación, cuenta bancaria, rifa por pasos, simulador, pago previo.
2. Panel: revisión y aprobación. Según el nivel de garantías de la rifa nueva:
   - «Verificada por Clover»: se envía sin pagar, el equipo dice qué comprobó y el rifador firma el respaldo.
   - Cinco garantías: póliza, pago previo y radicación ante el operador simulado → autorizada.
   Después el rifador publica.
3. Comprador: catálogo, ficha, garantías, números, reserva sin sesión, registro, pago aprobado, boleto,
   mis boletos y verificador público. También los dos finales de C8: pago rechazado y reserva vencida.
4. Sorteo y cuentas: cierre de ventas, resultado en dos fuentes, confirmación, ganador, identidad, entrega con
   acta, liquidación, desembolso con dos personas y aviso del banco.

Uso (con la API corriendo y la semilla cargada):
    .venv\\Scripts\\python scripts\\recorrido_ensayo.py [--api http://127.0.0.1:8000]

El guion adelanta el reloj de ensayo para llegar al cierre y al sorteo, y al final lo devuelve a la hora
real. Las rifas sembradas cuyo cierre quede atrás mientras el reloj está adelantado pueden cerrarse solas
si corre el trabajo en segundo plano; para volver a la historia inicial: `python -m scripts.sembrar --reiniciar`.
"""

import argparse
import hashlib
import hmac
import io
import json
import os
import random
import re
import sys
import tempfile
import time
from datetime import datetime, timedelta
from typing import Any

import cv2
import httpx
import numpy as np
from PIL import Image, ImageDraw
from reportlab.pdfgen.canvas import Canvas

# Los certificados inventados de las pruebas: el servidor los lee de verdad.
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from tests.identidad import papeles

sys.stdout.reconfigure(encoding="utf-8", errors="replace")  # type: ignore[attr-defined]

# Roles finos del panel (matriz de A11): Andrea (operaciones) aprueba y radica; Julián (operaciones) cierra las
# ventas y captura la fuente 1; Valentina (cumplimiento) captura la fuente 2; Daniel (superadministrador) confirma;
# Camila (finanzas) calcula la liquidación.
ADMINS = {
    "aprueba": "andrea.gomez@clover.example",
    "fuente1": "julian.torres@clover.example",
    "fuente2": "valentina.ortiz@clover.example",
    "confirma": "daniel.cardenas@clover.example",
    "finanzas": "camila.rios@clover.example",
}


class Fallo(Exception):
    pass


# Los archivos que el guion nombra se arman aquí (inventados) y se suben de verdad con este propósito.
PROPOSITOS = {
    "certificado-camara": "certificado_camara",
    "certificacion-bancaria": "certificacion_bancaria",
    "cedula": "identidad",
    "selfie": "identidad",
    "frente": "identidad",
    "reverso": "identidad",
    "moto": "foto_premio",
    "video-premio": "video_premio",
    "declaracion": "declaracion_jurada",
    "tarjeta": "acta_entrega",
    "foto-premio": "foto_entrega",
    "firma": "foto_entrega",
    "resultado": "evidencia_resultado",
    "captura": "evidencia_resultado",
    "boletin": "evidencia_resultado",
}
NOMBRE_DE_ARCHIVO = re.compile(r"[a-z0-9-]+\.(jpg|png|pdf|mp4)")


def archivo_de_prueba(nombre: str) -> bytes:
    """Una imagen, un PDF o un video inventado y distinto cada vez."""
    azar = random.Random(f"{nombre}{time.time_ns()}")
    fondo = tuple(azar.randrange(60, 220) for _ in range(3))
    if nombre.endswith(".pdf"):
        salida = io.BytesIO()
        hoja = Canvas(salida)
        hoja.drawString(72, 700, f"Documento de muestra · {nombre} · {azar.randrange(10**9)}")
        hoja.save()
        return salida.getvalue()
    imagen = Image.new("RGB", (960, 720), fondo)
    lapiz = ImageDraw.Draw(imagen)
    for _ in range(40):
        x, y = azar.randrange(900), azar.randrange(660)
        color = tuple(azar.randrange(256) for _ in range(3))
        lapiz.ellipse((x, y, x + azar.randrange(20, 200), y + azar.randrange(20, 200)), fill=color)
    lapiz.text((40, 40), nombre, fill="white")
    if nombre.endswith(".mp4"):
        with tempfile.TemporaryDirectory() as carpeta:
            ruta = os.path.join(carpeta, "video.mp4")
            video = cv2.VideoWriter(ruta, cv2.VideoWriter.fourcc(*"mp4v"), 24, (480, 854))
            base = cv2.resize(np.asarray(imagen), (480, 854))
            for i in range(24 * 16):  # el mínimo de un video de Descubrir son 15 segundos
                video.write(np.roll(base, i * 4, axis=1))
            video.release()
            with open(ruta, "rb") as f:
                return f.read()
    salida = io.BytesIO()
    imagen.save(salida, "PNG" if nombre.endswith(".png") else "JPEG")
    return salida.getvalue()


class Cliente:
    def __init__(self, base: str) -> None:
        self.http = httpx.Client(base_url=base, timeout=30)
        self.papeles: dict[str, bytes] = {}

    def subir(self, token: str, nombre: str) -> str:
        proposito = next((p for inicio, p in PROPOSITOS.items() if nombre.startswith(inicio)), "evidencia")
        return self.llamar(
            "POST",
            "/archivos",
            token,
            mostrar=False,
            data={"proposito": proposito},
            files={"archivo": (nombre, self.papeles.get(nombre) or archivo_de_prueba(nombre))},
        )["referencia"]

    def _con_archivos(self, token: str, valor: Any) -> Any:
        """Cambia cada nombre de archivo por la referencia del archivo ya subido."""
        if isinstance(valor, dict):
            return {k: self._con_archivos(token, v) for k, v in valor.items()}
        if isinstance(valor, list):
            return [self._con_archivos(token, v) for v in valor]
        if isinstance(valor, str) and NOMBRE_DE_ARCHIVO.fullmatch(valor):
            return self.subir(token, valor)
        return valor

    def llamar(
        self,
        metodo: str,
        ruta: str,
        token: str | None = None,
        esperado: int | tuple[int, ...] = (200, 201),
        mostrar: bool = True,
        **kw: Any,
    ) -> Any:
        cabeceras = kw.pop("headers", {})
        if token:
            cabeceras["Authorization"] = f"Bearer {token}"
            if "json" in kw:
                kw["json"] = self._con_archivos(token, kw["json"])
        esperados = (esperado,) if isinstance(esperado, int) else esperado
        r = self.http.request(metodo, ruta, headers=cabeceras, **kw)
        for _ in range(5):  # el guion va más rápido que una persona: si choca con el límite por minuto, espera
            if r.status_code != 429 or 429 in esperados:
                break
            print("    límite por minuto: espera 15 segundos")
            time.sleep(15)
            r = self.http.request(metodo, ruta, headers=cabeceras, **kw)
        if mostrar:
            print(f"    {metodo:6} {ruta}  →  {r.status_code}")
        if r.status_code not in esperados:
            raise Fallo(f"{metodo} {ruta} respondió {r.status_code}: {r.text[:600]}")
        return r.json() if r.content else None


def secreto_pasarela() -> str:
    """El secreto de la pasarela SIMULADA de ensayo (variable de entorno o backend/.env)."""
    if os.environ.get("CLOVER_PASARELA_SECRETO"):
        return os.environ["CLOVER_PASARELA_SECRETO"]
    ruta = os.path.join(os.path.dirname(__file__), "..", ".env")
    if os.path.exists(ruta):
        with open(ruta, encoding="utf-8") as archivo:
            for linea in archivo:
                if linea.startswith("CLOVER_PASARELA_SECRETO="):
                    return linea.split("=", 1)[1].strip()
    return "cambia-este-secreto-de-ensayo"


def aviso_firmado(evento_id: str, referencia: str, monto: int) -> tuple[bytes, str]:
    cuerpo = json.dumps(
        {
            "evento_id": evento_id,
            "referencia": referencia,
            "resultado": "aprobado",
            "referencia_pasarela": f"SIM-{referencia}",
            "monto": monto,
        },
        separators=(",", ":"),
    ).encode()
    return cuerpo, hmac.new(secreto_pasarela().encode(), cuerpo, hashlib.sha256).hexdigest()


def pesos(n: int) -> str:
    signo = "− " if n < 0 else ""
    return f"{signo}$ {abs(n):,}".replace(",", ".")


def paso(n: str, titulo: str) -> None:
    print(f"\n[{n}] {titulo}")


def dato(etiqueta: str, valor: Any) -> None:
    print(f"      · {etiqueta}: {valor}")


def digito_verificacion(nit9: str) -> int:
    pesos_dian = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71]
    suma = sum(int(c) * pesos_dian[i] for i, c in enumerate(reversed(nit9)))
    r = suma % 11
    return r if r in (0, 1) else 11 - r


def clave_de_ensayo(usuario_panel: str) -> str:
    """Contraseña FICTICIA de ensayo, desde backend/credenciales-ensayo.example.env (nunca se imprime)."""
    ruta = os.path.join(os.path.dirname(__file__), "..", "credenciales-ensayo.example.env")
    nombre = "CLOVER_ENSAYO_" + usuario_panel.upper().replace(".", "_")
    with open(ruta, encoding="utf-8") as archivo:
        for linea in archivo:
            if linea.startswith(nombre + "="):
                return linea.split("=", 1)[1].strip()
    raise Fallo(f"No encontré la contraseña de ensayo de {usuario_panel}")


def ingresar_panel(c: Cliente, correo: str) -> str:
    """A1: usuario y contraseña (Argon2id en el servidor) + segundo factor por código al correo."""
    usuario = correo.split("@")[0]
    usuario = {
        "andrea.gomez": "agomez",
        "julian.torres": "jtorres",
        "camila.rios": "crios",
        "valentina.ortiz": "vortiz",
        "santiago.mejia": "smejia",
        "daniel.cardenas": "dcardenas",
    }.get(usuario, usuario)
    paso1 = c.llamar(
        "POST",
        "/acceso/panel/ingreso",
        json={"usuario": usuario, "contrasena": clave_de_ensayo(usuario)},
        mostrar=False,
    )
    buzon = c.llamar("GET", "/ensayo/buzon", params={"destino": correo, "canal": "correo"}, mostrar=False)
    codigo = re.search(r"\b(\d{6})\b", buzon[0]["cuerpo"]).group(1)  # type: ignore[union-attr]
    sesion = c.llamar(
        "POST", "/acceso/panel/segundo-factor", json={"intento": paso1["intento"], "codigo": codigo}, mostrar=False
    )
    print(
        f"    A1 · {usuario}: contraseña + código a {paso1['destino']} → roles {sesion['usuario']['roles']}, "
        f"{len(sesion['usuario']['permisos'])} permisos"
    )
    return sesion["token"]


def ingresar(c: Cliente, correo: str, app: str) -> dict[str, Any]:
    c.llamar("POST", "/acceso/codigos", json={"canal": "correo", "destino": correo}, mostrar=False)
    buzon = c.llamar("GET", "/ensayo/buzon", params={"destino": correo, "canal": "correo"}, mostrar=False)
    codigo = re.search(r"\b(\d{6})\b", buzon[0]["cuerpo"]).group(1)  # type: ignore[union-attr]
    sesion = c.llamar(
        "POST",
        "/acceso/sesiones",
        json={"canal": "correo", "destino": correo, "codigo": codigo, "app": app},
        mostrar=False,
    )
    print(f"    ingreso con código de un solo uso (buzón simulado): {correo} → roles {sesion['usuario']['roles']}")
    return sesion


def leer_codigo(c: Cliente, destino: str, cifras: int) -> str:
    """El último código de esas cifras que llegó al correo de ensayo."""
    buzon = c.llamar("GET", "/ensayo/buzon", params={"destino": destino, "canal": "correo"}, mostrar=False)
    for x in buzon:
        if m := re.search(rf" es (\d{{{cifras}}})\.", x["cuerpo"]):
            return m.group(1)
    raise Fallo(f"No llegó un código de {cifras} cifras a {destino}")


def mover_reloj(c: Cliente, token: str, hasta: datetime | None) -> None:
    cuerpo = {"reiniciar": True} if hasta is None else {"adelantar_hasta": hasta.isoformat()}
    r = c.llamar("PUT", "/ensayo/reloj", token, json=cuerpo, mostrar=False)
    hora = r["hora_sistema"][:16].replace("T", " ")
    print(f"    reloj de ensayo → {hora} (desplazamiento {r['desplazamiento_segundos']} s)")


def recorrido(base: str) -> None:
    c = Cliente(base)
    sello = int(time.time()) % 10**6

    paso("0", "Entorno")
    ent = c.llamar("GET", "/entorno")
    dato("entorno", ent["entorno"])
    dato("banda", ent["banda"]["texto"])
    dato("operador", ent["modo_operador"])
    tokens_admin = {rol: ingresar_panel(c, correo) for rol, correo in ADMINS.items()}
    mover_reloj(c, tokens_admin["aprueba"], None)
    catalogo_param = c.llamar("GET", "/parametros", mostrar=False)
    params = {p["clave"]: p for p in catalogo_param["parametros"]}
    for clave in ("derechos_explotacion_pb", "premio_minimo_pb", "comision_plataforma_pb", "pasarela_pb"):
        p = params[clave]
        dato(clave, f"{p['texto']} ({p['fuente']})")
    tamanos = ", ".join(f"{t['cantidad']:,} ({t['estado']})".replace(",", ".") for t in catalogo_param["tamanos_rifa"])
    dato("tamaños de rifa", tamanos)

    # ------------------------------------------------------------------------------------------------
    paso("R2", "Rifador: registro con código y datos de la empresa")
    correo_rifador = f"rifador{sello}@ejemplo.com"
    rifador = ingresar(c, correo_rifador, "rifadores")["token"]
    base_nit = f"9{sello:06d}{sello % 97:02d}"[:9]
    nit = f"{base_nit}-{digito_verificacion(base_nit)}"
    empresa, chasis = f"MOTOS DEL PACÍFICO {sello} S.A.S.", "9FKRH0710T2000123"
    hoy = datetime.now().date()
    c.papeles = {
        "certificado-camara.pdf": papeles.camara(
            razon=empresa, nit=nit, representante="ANDRES GOMEZ", cedula=f"10{sello:08d}", fecha=hoy
        ),
        "certificacion-bancaria.pdf": papeles.banco(
            titular=empresa, documento=f"NIT {nit}", tipo="Cuenta Corriente", numero="000000004321", fecha=hoy
        ),
        "factura-moto.pdf": papeles.factura(comprador=empresa, documento=f"NIT: {nit}", serial=chasis),
    }
    perfil = c.llamar(
        "POST",
        "/rifador/registro",
        rifador,
        json={
            "tipo_persona": "juridica",
            "razon_social": f"Motos del Pacífico {sello} S.A.S.",
            "nit": nit,
            "representante_nombre": "Andrés Gómez",
            "representante_cedula": f"10{sello:08d}",
            "certificado_camara_ref": "certificado-camara.pdf",
            "ciudad": "Cali",
            "mayor_de_edad": True,
            "acepta_terminos": True,
            "autoriza_datos": True,
        },
    )
    dato("titular", perfil.get("nombre_titular") or perfil.get("razon_social"))
    dato("NIT", nit)

    paso("R3–R4", "Verificación de identidad (proveedor simulado)")
    ver = c.llamar(
        "POST",
        "/rifador/verificacion",
        rifador,
        json={
            "cedula_frente_ref": "cedula-frente.jpg",
            "cedula_reverso_ref": "cedula-reverso.jpg",
            "selfie_ref": "selfie.jpg",
            "biometria_autorizada": True,
            "escenario": "aprobada",
        },
    )
    dato("estado", ver.get("estado_visible") or ver.get("estado"))
    if ver.get("estado") == "en_revision_manual":
        # Una empresa que va a rifar por primera vez siempre la ve una persona del equipo.
        cola = c.llamar("GET", "/admin/verificaciones", tokens_admin["aprueba"], params={"por_pagina": 100})
        mia = [v for v in cola["items"] if v["nombre_titular"] == perfil.get("nombre_titular")][-1]
        dato("revisión automática", (mia.get("revision_automatica") or {}).get("texto"))
        url = f"/admin/verificaciones/{mia['id']}/decision"
        c.llamar("POST", url, tokens_admin["aprueba"], json={"decision": "aprobar", "confirma_revision": True})

    paso("R5", "Cuenta bancaria a nombre del titular verificado")
    datos_cuenta = {
        "banco": "Banco Ejemplo",
        "tipo": "corriente",
        "numero": "000000004321",
        "numero_confirmacion": "000000004321",
        "certificacion_ref": "certificacion-bancaria.pdf",
    }
    enviado = c.llamar("POST", "/rifador/cuenta-bancaria/codigo", rifador, json=datos_cuenta)
    dato("código enviado a", enviado["destino"])
    buzon = c.llamar("GET", "/ensayo/buzon", params={"destino": correo_rifador, "canal": "correo"}, mostrar=False)
    codigo_cuenta = next(m for x in buzon if (m := re.search(r"\b(\d{6})\b", x["cuerpo"]))).group(1)
    cuenta = c.llamar("PUT", "/rifador/cuenta-bancaria", rifador, json={**datos_cuenta, "codigo": codigo_cuenta})
    dato("cuenta", cuenta.get("numero") or cuenta.get("numero_enmascarado") or cuenta)

    paso("R6", "Inicio del rifador")
    inicio = c.llamar("GET", "/rifador/inicio", rifador)
    dato("cupo", (inicio.get("cupo") or {}).get("texto") or inicio.get("cupo"))

    # ------------------------------------------------------------------------------------------------
    paso("R7", "Crear rifa: premio")
    rifa = c.llamar("POST", "/rifador/rifas", rifador)
    codigo = rifa["codigo"]
    dato("borrador", codigo)
    nivel = rifa["nivel_garantias"]
    verificada = nivel == "verificada"
    dato("nivel de garantías", rifa["nivel_nombre"])
    c.llamar(
        "PUT",
        f"/rifador/rifas/{codigo}/premio",
        rifador,
        json={
            "nombre": "Moto Yamaha MT-03 2027",
            "categoria": "Motos",
            "descripcion": "Moto Yamaha MT-03 modelo 2027, 0 kilómetros, color azul. Nueva, con factura a nombre "
            "del rifador y garantía de fábrica.",
            "valor": 32_000_000,
            "fotos": ["moto-1.jpg", "moto-2.jpg", "moto-3.jpg", "moto-4.jpg", "moto-5.jpg"],
            "video": "video-premio.mp4",
        },
    )

    paso("R8", "Números y precio, con el simulador")
    sim = c.llamar(
        "POST",
        "/simulaciones",
        json={
            "cantidad": 1000,
            "precio": 80_000,
            "valor_premio": 32_000_000,
            "nivel_garantias": nivel,
        },
    )
    dato("pagas por adelantado", pesos(sim["pago_previo"]["total"]))
    todo, parcial = sim["escenarios"][0], sim["escenarios"][1]
    dato("si vendes todo, te quedan", pesos(todo["te_quedan"]))
    dato("si vendes el 60 %, te quedan", pesos(parcial["te_quedan"]))
    malo = c.llamar(
        "POST",
        "/simulaciones",
        json={
            "cantidad": 1000,
            "precio": 120_000,
            "valor_premio": 32_000_000,
            "nivel_garantias": nivel,
        },
        mostrar=False,
    )
    dato("con $ 120.000", malo["regla_40"]["mensaje"])
    c.llamar(
        "PUT",
        f"/rifador/rifas/{codigo}/numeros",
        rifador,
        json={"cantidad": 1000, "precio": 80_000},
    )

    paso("R9", "Sorteo: solo fechas válidas a más de 30 días")
    fechas = c.llamar("GET", "/loterias/medellin/fechas")
    elegida = fechas[0]
    dato("primera fecha posible (Lotería de Medellín)", elegida["fecha"])
    c.llamar(
        "PUT",
        f"/rifador/rifas/{codigo}/sorteo",
        rifador,
        json={"loteria": "medellin", "fecha": elegida["fecha"]},
    )

    paso("R10", "Evidencias del premio")
    for tipo, ref, datos in (
        ("factura", "factura-moto.pdf", {"numero": "FE-1234", "valor": 32_000_000}),
        ("serial", "chasis.jpg", {"vin": chasis, "numero_motor": "H410E123456"}),
        ("propiedad", "certificado-inventario.pdf", {}),
    ):
        c.llamar(
            "POST",
            f"/rifador/rifas/{codigo}/evidencias",
            rifador,
            json={"tipo": tipo, "archivo_ref": ref, "datos": datos},
        )

    casillas = {"confirma_veracidad": True, "acepta_reglamento": True}
    if verificada:
        paso("R12", "Resumen y envío a revisión, sin pago")
        resumen = c.llamar("GET", f"/rifador/rifas/{codigo}/resumen", rifador)
        dato("se descuenta al liquidar", ", ".join(f["concepto"] for f in resumen["pago_previo"]["filas"]))
        c.llamar("POST", f"/rifador/rifas/{codigo}/envio", rifador, json=casillas)
    else:
        paso("R11", "Póliza con la aseguradora aliada")
        pol = c.llamar("PUT", f"/rifador/rifas/{codigo}/poliza", rifador, json={"modo": "aliada"})
        poliza = pol.get("poliza") or {}
        dato("póliza", f"{poliza.get('aseguradora')} · prima {pesos(poliza.get('prima') or 0)}")

        paso("R12", "Resumen y pago previo por la pasarela simulada")
        resumen = c.llamar("GET", f"/rifador/rifas/{codigo}/resumen", rifador)
        dato("total a pagar", pesos((resumen.get("pago_previo") or {}).get("total", 0)))
        pago = c.llamar(
            "POST",
            f"/rifador/rifas/{codigo}/pago-previo",
            rifador,
            json={"medio": "pse", **casillas},
        )
        dato("pago", f"{pago['referencia']} por {pesos(pago['monto'])}")
        res = c.llamar(
            "POST", f"/ensayo/pasarela/{pago['referencia']}/resultado", rifador, json={"resultado": "aprobado"}
        )
        dato("aviso firmado de la pasarela", res["efecto"])
    det = c.llamar("GET", f"/rifador/rifas/{codigo}", rifador, mostrar=False)
    dato("estado de la rifa", det.get("estado_visible") or det.get("estado"))

    # ------------------------------------------------------------------------------------------------
    paso("A4", "Panel: revisión de la rifa (Andrea Gómez aprueba)")
    cola = c.llamar("GET", "/admin/rifas", tokens_admin["aprueba"], params={"estado": "en_revision"})
    items = cola["items"]
    dato("en la cola", ", ".join(i["codigo"] for i in items))
    nego = c.llamar(
        "POST",
        f"/admin/rifas/{codigo}/decision",
        tokens_admin["finanzas"],
        esperado=403,
        mostrar=False,
        json={"decision": "aprobar"},
    )
    dato("finanzas intenta aprobar (matriz de A11)", f"{nego['error']['codigo']}: {nego['error']['mensaje']}")
    decision: dict[str, Any] = {"decision": "aprobar"}
    if verificada:
        ficha_panel = c.llamar("GET", f"/admin/rifas/{codigo}", tokens_admin["aprueba"], mostrar=False)
        decision["comprobaciones"] = [
            {
                "clave": x["clave"],
                "confirmado": True,
                "nota": "Comparado en dos tiendas en línea." if x["exige_nota"] else None,
            }
            for x in ficha_panel["comprobaciones"]
        ]
        dato("lo que se comprobó", ", ".join(x["clave"] for x in decision["comprobaciones"]))
    c.llamar("POST", f"/admin/rifas/{codigo}/decision", tokens_admin["aprueba"], json=decision)

    if verificada:
        paso("R13", "El rifador firma el respaldo de entrega y publica")
        sin = c.llamar("POST", f"/rifador/rifas/{codigo}/publicacion", rifador, esperado=409, mostrar=False)
        dato("publicar sin firmar", f"{sin['error']['codigo']}: {sin['error']['mensaje']}")
        c.llamar("POST", f"/rifador/rifas/{codigo}/respaldo/codigo", rifador)
        firma_rifador = {"codigo": leer_codigo(c, correo_rifador, 4), "acepta": True}
        c.llamar("POST", f"/rifador/rifas/{codigo}/respaldo/firma", rifador, json=firma_rifador)
    else:
        paso("A5", "Radicación ante el operador (modo simulado)")
        rad = c.llamar("POST", f"/admin/rifas/{codigo}/radicacion", tokens_admin["aprueba"])
        dato("estado", rad.get("estado"))
        dato("autorización", rad.get("numero_autorizacion"))
        dato("radicado", rad.get("radicado"))

        paso("R13", "El rifador publica la rifa autorizada")
    pub = c.llamar("POST", f"/rifador/rifas/{codigo}/publicacion", rifador)
    dato("estado", pub.get("estado_visible") or pub.get("estado"))

    # ------------------------------------------------------------------------------------------------
    paso("C1", "Comprador: catálogo")
    cat = c.llamar("GET", "/rifas", params={"categoria": "Motos"})
    tarjetas = cat["items"]
    dato("rifas de motos en venta", ", ".join(f"{t['codigo']} {t['nombre']}" for t in tarjetas))

    paso("C2–C3", "Ficha y garantías")
    ficha = c.llamar("GET", f"/rifas/{codigo}")
    dato("premio", f"{ficha.get('nombre')} · {pesos(ficha.get('valor_premio', 0))}")
    gar = c.llamar("GET", f"/rifas/{codigo}/garantias")
    filas = gar.get("filas") if isinstance(gar, dict) else gar
    dato("sello", " · ".join(f["titulo"] for f in filas))

    paso("C4", "Números y reserva sin sesión")
    nums = c.llamar("GET", f"/rifas/{codigo}/numeros")
    dato("disponibles", nums.get("conteos", nums).get("disponibles"))
    reserva = c.llamar("POST", f"/rifas/{codigo}/reservas", json={"numeros": [427, 1, 999]})
    dato(
        "reservados",
        ", ".join(reserva["numeros"])
        if isinstance(reserva["numeros"][0], str)
        else ", ".join(f"{n:04d}" for n in reserva["numeros"]),
    )
    dato("vence", reserva["expira_en"])
    choque = c.llamar("POST", f"/rifas/{codigo}/reservas", json={"numeros": [427]}, esperado=409, mostrar=False)
    dato("otra persona intenta el 0427", f"{choque['error']['codigo']}: {choque['error']['mensaje']}")

    paso("C5", "Registro del comprador y datos para el boleto nominativo")
    correo_comprador = f"compradora{sello}@ejemplo.com"
    comprador = ingresar(c, correo_comprador, "compradores")["token"]
    c.llamar(
        "POST",
        f"/reservas/{reserva['id']}/asociacion",
        comprador,
        headers={"X-Token-Reserva": reserva["token_reserva"]},
    )
    c.llamar(
        "PUT",
        "/usuarios/yo/datos",
        comprador,
        json={
            "nombres": "Laura",
            "apellidos": "Restrepo",
            "tipo_documento": "cc",
            "numero_documento": f"20{sello:08d}",
            "alias": "laura.ensayo",
            "mayor_de_edad": True,
            "acepta_terminos": True,
            "autoriza_datos": True,
        },
    )

    paso("C5", "Registro del jugador (Coljuegos 2025 §3.3.2.1): datos de identidad y municipio con código DANE")
    lugar = c.llamar("GET", "/municipios/ubicacion", params={"latitud": 6.2476, "longitud": -75.5658})
    dato("ubicación → municipio", f"{lugar['municipio']['nombre']} ({lugar['municipio']['codigo']}, {lugar['metodo']})")
    jugador = c.llamar(
        "PUT",
        "/cuenta/jugador",
        comprador,
        json={
            "tipo_documento": "cc",
            "numero_documento": f"20{sello:08d}",
            "primer_nombre": "Laura",
            "primer_apellido": "Restrepo",
            "genero": "femenino",
            "fecha_nacimiento": "1994-05-17",
            "nacimiento_municipio": "05001",
            "expedicion_fecha": "2012-06-01",
            "expedicion_municipio": "05001",
            "celular": f"300{sello % 10_000_000:07d}",
            "municipio": lugar["municipio"]["codigo"],
            "confirmados": ["municipio"],
        },
    )
    dato("registro", f"completo: {jugador['registrado']} · vence {jugador['vence_actualizacion'][:10]}")

    paso("C6", "Resumen y pago: la pasarela avisa por servidor, con firma, y el aviso llega DOS veces")
    ubicacion = {"latitud": 6.2476, "longitud": -75.5658, "precision_m": 20}
    pago_c = c.llamar(
        "POST", f"/reservas/{reserva['id']}/pagos", comprador, json={"medio": "pse", "ubicacion": ubicacion}
    )
    dato("total", pesos(pago_c["monto"]))
    cuerpo, firma = aviso_firmado(f"EV-RECORRIDO-{sello}", pago_c["referencia"], pago_c["monto"])
    for intento in (1, 2):
        ok = c.llamar(
            "POST",
            "/pasarela/notificaciones",
            content=cuerpo,
            headers={"X-Firma-Pasarela": firma, "Content-Type": "application/json"},
        )
        dato(f"aviso {intento}", f"duplicado={ok['duplicada']} · efecto={ok['efecto']}")

    paso("C7", "Boleto nominativo con QR")
    resultado = c.llamar("GET", f"/reservas/{reserva['id']}/resultado", comprador)
    boletos = resultado.get("boletos", [])
    for b in boletos:
        titular = next((d["valor"] for d in b["datos"] if d.get("rotulo") == "TITULAR"), None)
        dato("boleto", f"{b['etiqueta']} N.º {b['numero_texto']} · {b['codigo_verificacion']} · titular {titular}")
    b0427 = next(b for b in boletos if b["numero"] == 427)
    dato("contenido del QR", b0427.get("qr_contenido"))

    paso("C9–C10", "Mis boletos y detalle")
    mis = c.llamar("GET", "/boletos", comprador)
    dato("resumen", mis.get("resumen") or mis)
    detalle = c.llamar("GET", f"/boletos/{b0427['id']}", comprador)
    dato("estado", f"{detalle['estado']['texto']} · {detalle['estado'].get('cuenta_regresiva')}")

    paso("C15", "Verificador público, sin cuenta")
    v = c.llamar("GET", f"/verificador/{b0427['codigo_verificacion']}")
    dato("resultado", f"{v.get('titulo') or v.get('resultado')} · titular {v.get('titular')}")
    nv = c.llamar("GET", "/verificador/CLV-0427-ZZZZ", esperado=404)
    dato("código inventado", nv["error"]["mensaje"])

    paso("C8", "Pago rechazado: los números quedan libres")
    r2 = c.llamar("POST", f"/rifas/{codigo}/reservas", comprador, json={"numeros": [428]})
    p2 = c.llamar("POST", f"/reservas/{r2['id']}/pagos", comprador, json={"medio": "nequi"})
    c.llamar("POST", f"/ensayo/pasarela/{p2['referencia']}/resultado", comprador, json={"resultado": "rechazado"})
    f2 = c.llamar("GET", f"/reservas/{r2['id']}/resultado", comprador)
    dato("variante", f"{f2['tipo']} · {f2['titulo']}")
    dato("números", ", ".join(f"{n['texto']} {n['estado_texto']}" for n in f2["numeros"]))
    dato("cobro", f2.get("cobro_texto"))

    paso("C8", "Reserva vencida: pasan los 10 minutos sin pago")
    r3 = c.llamar("POST", f"/rifas/{codigo}/reservas", comprador, json={"numeros": [429]})
    mover_reloj(c, tokens_admin["aprueba"], datetime.fromisoformat(r3["expira_en"]) + timedelta(minutes=1))
    f3 = c.llamar("GET", f"/reservas/{r3['id']}/resultado", comprador)
    dato("variante", f"{f3['tipo']} · {f3['titulo']}")
    dato("números", ", ".join(f"{n['texto']} {n['estado_texto']}" for n in f3["numeros"]))
    dato("cobro", f3.get("cobro_texto"))

    paso("C6", "Otra persona compra dos números que no van a ganar")
    correo_perdedor = f"comprador{sello}@ejemplo.com"
    perdedor = ingresar(c, correo_perdedor, "compradores")["token"]
    cedula2 = {"tipo_documento": "cc", "numero_documento": f"30{sello:08d}"}
    acepta = {"mayor_de_edad": True, "acepta_terminos": True, "autoriza_datos": True}
    c.llamar(
        "PUT",
        "/usuarios/yo/datos",
        perdedor,
        json={"nombres": "Mateo", "apellidos": "Pardo", "alias": f"mateo.{sello}", **cedula2, **acepta},
    )
    c.llamar(
        "PUT",
        "/cuenta/jugador",
        perdedor,
        json={
            **cedula2,
            "primer_nombre": "Mateo",
            "primer_apellido": "Pardo",
            "genero": "masculino",
            "fecha_nacimiento": "1990-02-11",
            "nacimiento_municipio": "76001",
            "expedicion_fecha": "2008-03-01",
            "expedicion_municipio": "76001",
            "celular": f"310{sello % 10_000_000:07d}",
            "municipio": "76001",
            "confirmados": ["municipio"],
        },
    )
    r4 = c.llamar("POST", f"/rifas/{codigo}/reservas", perdedor, json={"numeros": [500, 501]})
    p4 = c.llamar("POST", f"/reservas/{r4['id']}/pagos", perdedor, json={"medio": "nequi", "ubicacion": ubicacion})
    c.llamar("POST", f"/ensayo/pasarela/{p4['referencia']}/resultado", perdedor, json={"resultado": "aprobado"})

    # ------------------------------------------------------------------------------------------------
    cierre = datetime.fromisoformat(elegida["cierre_ventas_en"])
    sorteo = datetime.fromisoformat(elegida["sorteo_en"])
    paso("A6", "Cierre de ventas")
    mover_reloj(c, tokens_admin["aprueba"], cierre + timedelta(minutes=1))
    print("    las sesiones duran 30 días: tras el salto del reloj todos vuelven a ingresar con código")
    tokens_admin = {rol: ingresar_panel(c, correo) for rol, correo in ADMINS.items()}
    rifador = ingresar(c, correo_rifador, "rifadores")["token"]
    comprador = ingresar(c, correo_comprador, "compradores")["token"]
    cer = c.llamar("POST", f"/admin/rifas/{codigo}/cierre-ventas", tokens_admin["fuente1"], esperado=(200, 201, 409))
    if "error" in cer:  # el trabajo en segundo plano ya las cerró a su hora
        dato("el servidor las cerró solo", cer["error"]["mensaje"])
        cola = c.llamar("GET", "/admin/sorteos", tokens_admin["fuente1"], params={"q": codigo, "por_pagina": 100})
        cer = next(s for s in cola["items"] if (s.get("rifa_codigo") or s.get("codigo")) == codigo)
        cer = {"sorteo_id": cer.get("sorteo_id") or cer["id"], **cer}
    rep = cer.get("reporte") or cer
    dato(
        "reporte previo",
        f"emitidos {rep.get('emitidos')}, vendidos {rep.get('vendidos')}, "
        f"no vendidos {rep.get('no_vendidos')}, recaudo {pesos(rep.get('recaudo', 0))}",
    )
    sorteo_id = cer.get("sorteo_id") or (cer.get("sorteo") or {}).get("id")

    paso("A6", "Resultado en dos fuentes y confirmación (tres personas distintas)")
    mover_reloj(c, tokens_admin["aprueba"], sorteo + timedelta(minutes=40))
    print("    el panel cierra la sesión tras 15 minutos sin actividad (A1): el equipo vuelve a ingresar")
    tokens_admin = {rol: ingresar_panel(c, correo) for rol, correo in ADMINS.items()}
    antes = c.llamar(
        "POST",
        f"/admin/sorteos/{sorteo_id}/capturas",
        tokens_admin["aprueba"],
        esperado=403,
        mostrar=False,
        json={
            "fuente": 1,
            "nombre_fuente": "Lotería de Medellín",
            "numero_premio_mayor": "5427",
            "serie": "117",
            "evidencia_ref": "resultado-oficial.pdf",
        },
    )
    dato("quien aprobó la rifa intenta capturar", antes["error"]["mensaje"])
    c.llamar(
        "POST",
        f"/admin/sorteos/{sorteo_id}/capturas",
        tokens_admin["fuente1"],
        json={
            "fuente": 1,
            "nombre_fuente": "Sitio oficial de la Lotería de Medellín",
            "numero_premio_mayor": "5427",
            "serie": "117",
            "evidencia_ref": "captura-sitio-oficial.png",
        },
    )
    c.llamar(
        "POST",
        f"/admin/sorteos/{sorteo_id}/capturas",
        tokens_admin["fuente2"],
        json={
            "fuente": 2,
            "nombre_fuente": "Boletín impreso de resultados",
            "numero_premio_mayor": "5427",
            "serie": "117",
            "evidencia_ref": "boletin-resultados.pdf",
        },
    )
    conf = c.llamar("POST", f"/admin/sorteos/{sorteo_id}/confirmacion", tokens_admin["confirma"])
    dato("número ganador", conf.get("numero_ganador"))
    dato("resultado", conf.get("resultado"))

    paso("C11 / R15", "Resultado consultable")
    pub_res = c.llamar("GET", f"/rifas/{codigo}/resultado", comprador)
    dato("premio mayor", f"{pub_res.get('numero_premio_mayor')} serie {pub_res.get('serie')}")
    dato(
        "ganador",
        f"N.º {pub_res.get('numero_ganador')} · {pub_res.get('ganador_nombre_publico')}",
    )
    dato("tus números", ", ".join(f"{n['numero']} {n['estado']}" for n in pub_res.get("tus_numeros", [])))
    dato("¿ganaste?", pub_res.get("ganaste"))
    perdedor = ingresar(c, correo_perdedor, "compradores")["token"]
    suyo = c.llamar("GET", f"/rifas/{codigo}/resultado", perdedor, mostrar=False)
    dato("quien no ganó", f"ganaste={suyo.get('ganaste')} · premios={len(c.llamar('GET', '/premios', perdedor))}")
    if suyo.get("ganaste"):
        raise Fallo("Quien no tiene el número ganador aparece como ganador.")
    anon = c.llamar("GET", f"/rifas/{codigo}/resultado", mostrar=False)
    dato("sin sesión (C11) el nombre del ganador se oculta", anon.get("ganador_nombre_publico"))

    paso("C13", "Identidad de quien ganó")
    premio = c.llamar("GET", "/premios", comprador)[0]["boleto_id"]
    c.llamar(
        "POST",
        f"/premios/{premio}/verificacion",
        comprador,
        json={
            "cedula_frente_ref": "frente.jpg",
            "cedula_reverso_ref": "reverso.jpg",
            "selfie_ref": "selfie.jpg",
            "biometria_autorizada": True,
            "escenario": "aprobada",
        },
    )

    paso("R16 / C14", "Entrega: propuesta, aceptación, declaración y acta con el código de quien ganó")
    dia = sorteo + timedelta(days=2)
    c.llamar(
        "POST",
        f"/rifador/rifas/{codigo}/entrega/propuesta",
        rifador,
        json={
            "fecha": dia.date().isoformat(),
            "franja": "09:00-12:00",
            "lugar": "Calle 10 # 5-20, Cali",
            "quien_entrega": "Andrés Gómez",
            "telefono": "3001234567",
        },
    )
    direccion = {"direccion": "Carrera 1 # 2-3, Medellín"}
    c.llamar("POST", f"/premios/{premio}/entrega/aceptacion", comprador, json=direccion)
    c.llamar("PUT", f"/premios/{premio}/declaracion", comprador, json={"archivo_ref": "declaracion.pdf"})
    mover_reloj(c, tokens_admin["aprueba"], dia)
    tokens_admin = {rol: ingresar_panel(c, correo) for rol, correo in ADMINS.items()}
    clave = c.llamar("POST", f"/premios/{premio}/codigo", comprador)["codigo"]
    c.llamar(
        "POST",
        f"/rifador/rifas/{codigo}/entrega/acta",
        rifador,
        json={
            "serial": chasis,
            "foto_premio_ref": "foto-premio.jpg",
            "tarjeta_propiedad_ref": "tarjeta.pdf",
            "firma_entrega_ref": "firma-entrega.png",
            "firma_recibe_ref": "firma-recibe.png",
            "declaracion_rifador_aceptada": True,
            "autoriza_fotos": True,
            "codigo_verificacion": clave,
        },
    )
    revisado = ("acta_nombre_boleto", "acta_firmas", "declaracion_firmada", "fecha_entrega", "serial_factura")
    c.llamar(
        "POST",
        f"/admin/entregas/{codigo}/cierre",
        tokens_admin["aprueba"],
        json={"revisado": True, "revision": dict.fromkeys(revisado, True)},
    )

    paso("R17", "Liquidación")
    liq = c.llamar("POST", f"/admin/rifas/{codigo}/liquidacion", tokens_admin["finanzas"])
    for clave in (
        "boletos_vendidos",
        "ventas",
        "costo_pasarela",
        "devolucion_derechos",
        "devolucion_comision",
        "desembolso",
        "pagado_por_adelantado",
        "neto_despues_de_costos",
        "estado_desembolso",
    ):
        valor = liq.get(clave)
        dato(clave, pesos(valor) if isinstance(valor, int) and clave != "boletos_vendidos" else valor)
    paso("A7", "Desembolso: lo pide finanzas, lo aprueba otra persona y el banco avisa")
    c.llamar("POST", f"/admin/finanzas/desembolsos/{codigo}/solicitud", tokens_admin["finanzas"])
    propio = c.llamar(
        "POST",
        f"/admin/finanzas/desembolsos/{codigo}/aprobacion",
        tokens_admin["finanzas"],
        esperado=(403, 409),
        mostrar=False,
        json={"revisado": True},
    )
    dato("quien lo pidió intenta aprobarlo", propio["error"]["mensaje"])
    aprobado = c.llamar(
        "POST",
        f"/admin/finanzas/desembolsos/{codigo}/aprobacion",
        tokens_admin["confirma"],
        json={"revisado": True},
    )
    dato("estado", aprobado.get("estado"))
    movimiento = c.llamar("GET", f"/admin/finanzas/desembolsos/{codigo}", tokens_admin["finanzas"])["movimiento"]
    aviso_banco = {"resultado": "pagada", "evento_id": f"EV-BANCO-{sello}"}
    for intento in (1, 2):
        ruta_banco = f"/ensayo/banco/{movimiento}/resultado"
        dato(f"aviso {intento}", c.llamar("POST", ruta_banco, tokens_admin["finanzas"], json=aviso_banco))
    final = c.llamar("GET", f"/rifador/rifas/{codigo}/liquidacion", rifador)
    dato("el rifador lo ve", final.get("estado_desembolso"))

    paso("A10", "Bitácora")
    integ = c.llamar("GET", "/admin/bitacora/integridad", tokens_admin["aprueba"])
    dato("cadena de huellas íntegra", f"{integ['integra']} ({integ['eventos']} eventos)")

    paso("fin", "Reloj de ensayo a la hora real")
    mover_reloj(c, tokens_admin["aprueba"], None)
    print("\nRecorrido completo sin errores.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Recorrido de ensayo de Clover por HTTP.")
    parser.add_argument("--api", default=os.environ.get("CLOVER_API", "http://127.0.0.1:8000"))
    args = parser.parse_args()
    try:
        recorrido(args.api)
    except Fallo as e:
        print(f"\nEl recorrido se detuvo: {e}")
        sys.exit(1)
    except httpx.ConnectError:
        print(f"\nNo hay API en {args.api}. Levántala con: .venv\\Scripts\\uvicorn app.main:app --port 8000")
        sys.exit(2)


if __name__ == "__main__":
    main()
