# ruff: noqa: E501
r"""Prueba en vivo del módulo dinero_entrega por HTTP contra la API del puerto 8011 (base clover_dinero_entrega).

Sigue donde termina `scripts/recorrido_ensayo.py` (que deja una rifa sorteada y liquidada, con Laura ganadora).
Uso, desde backend\ y con la API del 8011 arriba:
    python -m scripts.recorrido_ensayo --api http://127.0.0.1:8011 > recorrido.txt
    python -m tests.dinero_entrega.recorrido_vivo recorrido.txt --api http://127.0.0.1:8011
"""

import re
import sys
from datetime import datetime, timedelta

sys.path.insert(0, r"C:\Users\USUARIO\clover\backend")
from scripts.recorrido_ensayo import Cliente, ingresar, ingresar_panel, mover_reloj

salida = open(sys.argv[1], encoding="utf-8").read()  # noqa: SIM115
base = sys.argv[sys.argv.index("--api") + 1] if "--api" in sys.argv else "http://127.0.0.1:8011"
rifa = re.search(r"borrador: (RF-\d+)", salida).group(1)
rifador_correo = re.search(r"(rifador\d+@ejemplo\.com)", salida).group(1)
compradora_correo = re.search(r"(compradora\d+@ejemplo\.com)", salida).group(1)
c = Cliente(base)


def paso(t: str) -> None:
    print(f"\n[{t}]")


def dato(k: str, v) -> None:
    print(f"      · {k}: {v}")


def error(r) -> str:
    return f"{r['error']['codigo']}: {r['error']['mensaje']}"


paso("Ingreso")
agomez = ingresar_panel(c, "andrea.gomez@clover.example")
crios = ingresar_panel(c, "camila.rios@clover.example")
dcardenas = ingresar_panel(c, "daniel.cardenas@clover.example")
mover_reloj(c, dcardenas, None)
det = c.llamar("GET", f"/admin/entregas/{rifa}", agomez)
confirmado = datetime.fromisoformat(det["resultado"]["confirmado"])
mover_reloj(c, dcardenas, confirmado + timedelta(hours=10))
agomez = ingresar_panel(c, "andrea.gomez@clover.example")
crios = ingresar_panel(c, "camila.rios@clover.example")
dcardenas = ingresar_panel(c, "daniel.cardenas@clover.example")
laura = ingresar(c, compradora_correo, "compradores")["token"]
rifador = ingresar(c, rifador_correo, "rifadores")["token"]

paso("C12 · La ganadora ve su premio")
premios = c.llamar("GET", "/premios", laura)
p = premios[0]
boleto = p["boleto_id"]
dato("premio", f"{p['premio']['nombre']} · boleto N.º {p['numero']} · rifa {p['rifa_codigo']}")
dato("pasos", p["pasos"])
dato("plazo", f"{p['plazo']} (quedan {p['dias_restantes']} días)")
dato("aviso", p["aviso"])
dato("estado del premio (A-17)", f"{p['estado_premio']['texto']} · reporte «{p['estado_premio']['reporte']}»")
dato("código (A-18)", f"vence {p['codigo_verificacion']['vence']} · el código en claro solo va al correo")

paso("R16 · El rifador intenta coordinar antes de la verificación")
fecha = (confirmado + timedelta(days=2)).date().isoformat()
propuesta = {
    "fecha": fecha,
    "franja": "09:00-12:00",
    "lugar": "Calle 10 # 5-20, Cali",
    "quien_entrega": "Andrés Gómez",
    "telefono": "3001234567",
}
r = c.llamar("POST", f"/rifador/rifas/{rifa}/entrega/propuesta", rifador, esperado=409, json=propuesta)
dato("respuesta", error(r))

paso("C13 · Verificación: primero rechazada, luego aprobada (proveedor simulado)")
ver = {
    "cedula_frente_ref": "frente.jpg",
    "cedula_reverso_ref": "reverso.jpg",
    "selfie_ref": "selfie.jpg",
    "biometria_autorizada": True,
}
r = c.llamar(
    "POST",
    f"/premios/{boleto}/verificacion",
    laura,
    json={**ver, "escenario": "rechazada", "motivo_codigo": "respaldo_borroso"},
)
dato(
    "salida",
    f"{r['pasos']['identidad']} · {r['verificacion']['rechazo']['motivo']} · repetir: {r['verificacion']['rechazo']['foto_a_repetir']}",
)
r = c.llamar("POST", f"/premios/{boleto}/verificacion", laura, json={**ver, "escenario": "aprobada"})
dato("salida", f"identidad {r['pasos']['identidad']} · variante {r['variante']}")

paso("R16 → C14 · Propuesta, contrapropuesta y aceptación")
r = c.llamar("POST", f"/rifador/rifas/{rifa}/entrega/propuesta", rifador, json=propuesta)
dato(
    "rifador",
    f"{r['subestado']} · ganador {r['ganador']['nombre_completo']} · C.C. terminada en {r['ganador']['documento_ultimos4']}",
)
contra = {
    "fecha": (confirmado + timedelta(days=3)).date().isoformat(),
    "franja": "12:00-15:00",
    "comentario": "Mejor en la tarde",
}
r = c.llamar("POST", f"/premios/{boleto}/entrega/contrapropuesta", laura, json=contra)
dato("ganadora", r["mensaje"])
r = c.llamar("POST", f"/rifador/rifas/{rifa}/entrega/aceptacion", rifador)
dato("rifador acepta", f"{r['subestado']} · {r['coordinacion']['fecha']} {r['coordinacion']['franja']}")

paso("C14 · Declaración jurada de la ganadora")
r = c.llamar("PUT", f"/premios/{boleto}/declaracion", laura, json={"archivo_ref": "declaracion-firmada.pdf"})
dato("pasos", r["pasos"])

paso("R16 · El día de la entrega: acta incompleta y luego completa")
mover_reloj(c, dcardenas, confirmado + timedelta(days=3, hours=4))
agomez = ingresar_panel(c, "andrea.gomez@clover.example")
crios = ingresar_panel(c, "camila.rios@clover.example")
dcardenas = ingresar_panel(c, "daniel.cardenas@clover.example")
r = c.llamar("POST", f"/rifador/rifas/{rifa}/entrega/acta", rifador, esperado=422, json={"foto_premio_ref": "foto.jpg"})
dato("incompleta", f"{r['error']['mensaje']} {r['error']['detalles']['faltan']}")
acta = {
    "serial": "ME1RH0123",
    "foto_premio_ref": "foto.jpg",
    "tarjeta_propiedad_ref": "tarjeta.pdf",
    "firma_entrega_ref": "firma1.png",
    "firma_recibe_ref": "firma2.png",
    "declaracion_rifador_aceptada": True,
    "autoriza_fotos": True,
}
r = c.llamar(
    "POST",
    f"/rifador/rifas/{rifa}/entrega/acta",
    rifador,
    esperado=422,
    json={**acta, "codigo_verificacion": "AAAA-AAAA"},
)
dato("código equivocado (A-18)", f"{r['error']['codigo']}: {r['error']['mensaje']}")
codigo = c.llamar("POST", f"/premios/{boleto}/codigo", laura)["codigo"]
dato("la ganadora pide su código en C12", "se muestra una sola vez (no se imprime aquí)")
r = c.llamar("POST", f"/rifador/rifas/{rifa}/entrega/acta", rifador, json={**acta, "codigo_verificacion": codigo})
dato("acta", f"{r['acta']['numero']} · estado {r['estado']} · código validado {r['codigo_validado_en']}")
dato("declaración jurada (A-19)", f"vence {r['declaracion_ganador']['vence']} · {r['declaracion_ganador']['texto']}")
dato("estado del premio", r["estado_premio"]["texto"])
r = c.llamar("POST", f"/premios/{boleto}/recibido", laura, json={"confirmo": True})
dato("ganadora confirma", f"variante {r['variante']}")

paso("A8 · Panel: cola y cierre")
cola = c.llamar("GET", "/admin/entregas", agomez)
dato("cola", [(f["rifa"]["codigo"], f["estado_texto"]) for f in cola["items"]][:5])
r = c.llamar("POST", f"/admin/entregas/{rifa}/cierre", crios, esperado=403, json={"revisado": True})
dato("finanzas intenta cerrar", error(r))
r = c.llamar(
    "POST",
    f"/admin/entregas/{rifa}/cierre",
    agomez,
    json={
        "revisado": True,
        "revision": {
            "acta_nombre_boleto": True,
            "acta_firmas": True,
            "declaracion_firmada": True,
            "fecha_entrega": True,
        },
    },
)
dato("cierre", f"{r['estado_texto']} · sin marcar: {r['sin_marcar']}")
dato("mensaje", r["mensaje"])

paso("A7 · Desembolso")
d = c.llamar("GET", f"/admin/finanzas/desembolsos/{rifa}", crios)
dato(
    "desembolso",
    f"{d['movimiento']} · {d['valor_texto']} · estado {d['estado']} · aprobaciones requeridas {d['aprobaciones_requeridas']}",
)
dato("antes de aprobar", [(x["codigo"], x["cumplido"]) for x in d["chequeos"]])
c.llamar("POST", f"/admin/finanzas/desembolsos/{rifa}/solicitud", crios)
r = c.llamar("POST", f"/admin/finanzas/desembolsos/{rifa}/aprobacion", crios, esperado=409, json={"revisado": True})
dato("quien pidió intenta aprobar", error(r))
r = c.llamar("POST", f"/admin/finanzas/desembolsos/{rifa}/aprobacion", dcardenas, json={"revisado": True})
dato("aprobado", f"{r['estado']} · orden al banco {r['referencia_banco']}")

paso("Banco simulado: el aviso llega dos veces")
for ev in (f"EV-VIVO-{rifa}", f"EV-VIVO-{rifa}"):
    r = c.llamar(
        "POST", f"/ensayo/banco/{d['movimiento']}/resultado", crios, json={"resultado": "pagada", "evento_id": ev}
    )
    dato("aviso", r)

paso("R17 · El rifador ve su desembolso")
r = c.llamar("GET", f"/rifador/rifas/{rifa}/desembolso", rifador)
dato("estado", r["estado"])
dato("línea", [(x["titulo"], x["estado"]) for x in r["linea"]])
dato("comprobante", r["comprobante"])

paso("A-17 · Reporte «Premios por tiquete»")
rep = c.llamar("GET", "/admin/entregas/reporte-premios", agomez)
fila = next(f for f in rep["items"] if f["rifa_codigo"] == rifa)
dato(
    "fila", {k: fila[k] for k in ("rifa_codigo", "combinacion_ganadora", "valor_premio", "estado_premio", "fecha_pago")}
)

paso("Libro y bitácora")
libro = c.llamar("GET", f"/admin/finanzas/libro?rifa={rifa}", crios)
dato(
    "cuadra",
    f"{libro['cuadra']} · {libro['transacciones']} transacciones · débitos {libro['debitos']} = créditos {libro['creditos']}",
)
dato("saldos de la rifa", libro["saldos"])
libro_total = c.llamar("GET", "/admin/finanzas/libro", crios)
dato("libro completo cuadra", libro_total["cuadra"])
integ = c.llamar("GET", "/admin/bitacora/integridad", dcardenas)
dato("bitácora íntegra", integ)
mover_reloj(c, dcardenas, None)
print("\nRecorrido del módulo sin errores.")
