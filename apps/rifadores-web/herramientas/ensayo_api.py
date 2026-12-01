"""Pasos del panel y del comprador que la web del rifador no tiene, para recorrerla en vivo contra la API
de ensayo (http://127.0.0.1:8000). Solo crea datos propios: no vacía ni resiembra la base.

Uso:
  python ensayo_api.py codigo CORREO               lee el último código del buzón simulado
  python ensayo_api.py aprobar RF-00000            Andrea Gómez aprueba y radica (A4, A5)
  python ensayo_api.py comprar RF-00000 427 1 2    una compradora de prueba compra esos números (pago simulado)
  python ensayo_api.py sortear RF-00000 5427 117   cierra ventas, captura en dos fuentes, confirma y liquida.
                                                   Mueve el reloj de ensayo (compartido) y lo devuelve a la hora
                                                   real al terminar, pase lo que pase.
  python ensayo_api.py simular CANTIDAD PRECIO PREMIO [propia]   POST /simulaciones
Los correos de administración son los de la semilla del backend (scripts/sembrar.py).
"""
import json
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta

API = "http://127.0.0.1:8000"
ADMINS = {
    "aprueba": "andrea.gomez@clover.example",
    "fuente1": "julian.torres@clover.example",
    "fuente2": "camila.rios@clover.example",
    "confirma": "valentina.ortiz@clover.example",
}


def llamar(metodo, ruta, token=None, cuerpo=None, esperado=(200, 201, 204)):
    datos = None if cuerpo is None else json.dumps(cuerpo).encode()
    pet = urllib.request.Request(API + ruta, data=datos, method=metodo)
    pet.add_header("Accept", "application/json")
    if datos is not None:
        pet.add_header("Content-Type", "application/json")
    if token:
        pet.add_header("Authorization", f"Bearer {token}")
    try:
        with urllib.request.urlopen(pet, timeout=120) as r:
            texto = r.read().decode()
            estado = r.status
    except urllib.error.HTTPError as e:
        texto, estado = e.read().decode(), e.code
    print(f"  {metodo:6} {ruta} → {estado}")
    if estado not in esperado:
        raise SystemExit(f"  ✗ {texto[:800]}")
    return json.loads(texto) if texto else None


def codigo_buzon(correo):
    buzon = llamar("GET", f"/ensayo/buzon?destino={urllib.request.quote(correo)}&canal=correo")
    ultimo = sorted(buzon, key=lambda m: m["creado_en"], reverse=True)[0]
    return re.search(r"\b(\d{6})\b", ultimo["cuerpo"]).group(1)


def ingresar(correo, app):
    llamar("POST", "/acceso/codigos", cuerpo={"canal": "correo", "destino": correo})
    codigo = codigo_buzon(correo)
    return llamar("POST", "/acceso/sesiones", cuerpo={"canal": "correo", "destino": correo, "codigo": codigo, "app": app})["token"]


def admins():
    return {rol: ingresar(correo, "panel") for rol, correo in ADMINS.items()}


def verificar(nombre_titular):
    """A3 · aprueba la verificación en revisión manual del rifador con ese nombre."""
    t = ingresar(ADMINS["aprueba"], "panel")
    cola = llamar("GET", "/admin/verificaciones?pagina=1&por_pagina=100", t)
    items = cola["items"] if isinstance(cola, dict) else cola
    candidatas = [v for v in items if nombre_titular.lower() in json.dumps(v, ensure_ascii=False).lower()]
    if not candidatas:
        raise SystemExit(f"  ✗ no hay verificación de «{nombre_titular}» en la cola")
    v = candidatas[0]
    llamar("POST", f"/admin/verificaciones/{v['id']}/decision", t, {"decision": "aprobar"})


def aprobar(codigo):
    t = ingresar(ADMINS["aprueba"], "panel")
    llamar("POST", f"/admin/rifas/{codigo}/decision", t, {"decision": "aprobar"})
    rad = llamar("POST", f"/admin/rifas/{codigo}/radicacion", t)
    print(f"  radicada: {rad.get('estado')} · {rad.get('numero_autorizacion')} · {rad.get('radicado')}")


def comprar(codigo, numeros):
    sello = int(time.time()) % 10**6
    correo = f"compradora.rweb{sello}@ejemplo.com"
    t = ingresar(correo, "compradores")
    llamar("PUT", "/usuarios/yo/datos", t, {
        "nombres": "Compradora", "apellidos": "De Prueba", "tipo_documento": "cc",
        "numero_documento": f"30{sello:08d}", "alias": f"prueba.rweb{sello}",
        "mayor_de_edad": True, "acepta_terminos": True, "autoriza_datos": True,
    })
    for i in range(0, len(numeros), 10):
        grupo = numeros[i:i + 10]
        reserva = llamar("POST", f"/rifas/{codigo}/reservas", t, {"numeros": grupo})
        pago = llamar("POST", f"/reservas/{reserva['id']}/pagos", t, {"medio": "pse"})
        llamar("POST", f"/ensayo/pasarela/{pago['referencia']}/resultado", t, {"resultado": "aprobado"})
    print(f"  {correo} compró {len(numeros)} números")


def mover_reloj(token, hasta):
    cuerpo = {"reiniciar": True} if hasta is None else {"adelantar_hasta": hasta.isoformat()}
    r = llamar("PUT", "/ensayo/reloj", token, cuerpo)
    print(f"  reloj de ensayo → {r['hora_sistema'][:16]} (desplazamiento {r['desplazamiento_segundos']} s)")


def sortear(codigo, numero, serie):
    s = llamar("GET", f"/rifas/{codigo}")["sorteo"]
    sorteo_en = datetime.fromisoformat(s["fecha_sorteo"])
    cierre_en = datetime.fromisoformat(s.get("cierre_ventas_en") or (sorteo_en - timedelta(hours=3)).isoformat())
    t = admins()
    try:
        mover_reloj(t["aprueba"], cierre_en + timedelta(minutes=1))
        t = admins()  # las sesiones vencen con el salto del reloj
        cer = llamar("POST", f"/admin/rifas/{codigo}/cierre-ventas", t["fuente1"])
        sorteo_id = cer.get("sorteo_id") or (cer.get("sorteo") or {}).get("id")
        mover_reloj(t["aprueba"], sorteo_en + timedelta(minutes=40))
        t = admins()
        for rol, fuente, nombre in (("fuente1", 1, "Sitio oficial de la lotería"), ("fuente2", 2, "Boletín impreso de resultados")):
            llamar("POST", f"/admin/sorteos/{sorteo_id}/capturas", t[rol], {
                "fuente": fuente, "nombre_fuente": nombre, "numero_premio_mayor": numero, "serie": serie,
                "evidencia_ref": f"resultado-fuente-{fuente}.pdf",
            })
        conf = llamar("POST", f"/admin/sorteos/{sorteo_id}/confirmacion", t["confirma"])
        print(f"  ganador N.º {conf.get('numero_ganador')} · {conf.get('resultado')}")
        liq = llamar("POST", f"/admin/rifas/{codigo}/liquidacion", t["fuente2"])
        print(f"  liquidación: ventas {liq.get('ventas')} · desembolso {liq.get('desembolso')} · {liq.get('estado_desembolso')}")
    finally:
        mover_reloj(ingresar(ADMINS["aprueba"], "panel"), None)


def simular(cantidad, precio, premio, poliza="aliada"):
    s = llamar("POST", "/simulaciones", cuerpo={"cantidad": cantidad, "precio": precio, "valor_premio": premio, "poliza": poliza})
    print(json.dumps({"pago_previo": s["pago_previo"], "regla_40": s["regla_40"]["cumple"],
                      "escenarios": [{k: e[k] for k in ("nombre", "boletos_vendidos", "desembolso", "te_quedan", "ganancia_estimada")} for e in s["escenarios"]]},
                     ensure_ascii=False, indent=1))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    orden, *args = sys.argv[1:]
    if orden == "codigo":
        print(codigo_buzon(args[0]))
    elif orden == "verificar":
        verificar(" ".join(args))
    elif orden == "aprobar":
        aprobar(args[0])
    elif orden == "comprar":
        comprar(args[0], [int(x) for x in args[1:]])
    elif orden == "sortear":
        sortear(args[0], args[1], args[2])
    elif orden == "simular":
        simular(int(args[0]), int(args[1]), int(args[2]), args[3] if len(args) > 3 else "aliada")
    else:
        raise SystemExit(__doc__)
