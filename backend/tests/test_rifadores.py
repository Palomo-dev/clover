"""Rifadores: alta (R2), verificación de identidad (R3, R4), cuenta bancaria (R5), inicio (R6) y la
cola de verificaciones del panel (A3)."""

import re
from datetime import date
from types import SimpleNamespace

import pytest
from sqlalchemy import select

from app.core.errores import ErrorClover
from app.modulos.acceso.modelos import MensajeSimulado
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.operador.modelos import TramiteOperador
from app.modulos.rifadores import proveedor as proveedores
from app.modulos.rifadores.modelos import CuentaBancaria, PerfilRifador, VerificacionIdentidad
from app.modulos.rifas.modelos import EstadoRifa
from tests.fabricas import (
    cabeceras,
    crear_admin,
    crear_fiscalizador,
    crear_rifa,
    crear_rifador,
    crear_usuario,
    en_bogota,
    ir_a,
    poner_fotos_a_la_verificacion,
    registrar_cuenta,
    vender,
)

NIT_VALIDO = "900.000.000-5"  # 900.000.000-0 (el marcador del diseño) no pasa el dígito de la DIAN
CEDULA_REPRESENTANTE = "1144556677"
NUMERO_CUENTA = "000000004321"


# ---- Ayudas --------------------------------------------------------------------------------------


def _codigo(cliente, destino: str) -> str:
    r = cliente.get("/ensayo/buzon", params={"destino": destino, "canal": "correo"})
    assert r.status_code == 200, r.text
    return re.search(r"\b(\d{6})\b", r.json()[0]["cuerpo"]).group(1)


def ingresar_rifadores(cliente, correo: str) -> dict:
    assert cliente.post("/acceso/codigos", json={"canal": "correo", "destino": correo}).status_code == 201
    r = cliente.post(
        "/acceso/sesiones",
        json={"canal": "correo", "destino": correo, "codigo": _codigo(cliente, correo), "app": "rifadores"},
    )
    assert r.status_code == 201, r.text
    return cabeceras(r.json()["token"])


def datos_juridica(**cambios) -> dict:
    d = {
        "tipo_persona": "juridica",
        "razon_social": "Motos del Valle S.A.S.",
        "nit": NIT_VALIDO,
        "representante_nombre": "Andrés Gómez",
        "representante_cedula": "1.144.556.677",
        "certificado_camara_ref": "certificado-camara.pdf",
        "ciudad": "Cali",
        "mayor_de_edad": True,
        "acepta_terminos": True,
        "autoriza_datos": True,
    }
    d.update(cambios)
    return d


def datos_natural(**cambios) -> dict:
    d = {
        "tipo_persona": "natural",
        "nombre_completo": "Andrés Gómez",
        "numero_cedula": "1.020.304.050",
        "mayor_de_edad": True,
        "acepta_terminos": True,
        "autoriza_datos": True,
    }
    d.update(cambios)
    return d


def registrar_juridica(cliente, correo: str = "andres.gomez@ejemplo.com", **cambios) -> dict:
    h = ingresar_rifadores(cliente, correo)
    r = cliente.post("/rifador/registro", headers=h, json=datos_juridica(**cambios))
    assert r.status_code == 201, r.text
    return h


def verificar(cliente, h, escenario: str | None = None, biometria: bool = True, motivo: str | None = None):
    cuerpo = {
        "cedula_frente_ref": "cedula-frente.jpg",
        "cedula_reverso_ref": "cedula-reverso.jpg",
        "selfie_ref": "selfie.jpg" if biometria else None,
        "biometria_autorizada": biometria,
    }
    if escenario:
        cuerpo["escenario"] = escenario
    if motivo:
        cuerpo["motivo_codigo"] = motivo
    return cliente.post("/rifador/verificacion", headers=h, json=cuerpo)


def cuenta(**cambios) -> dict:
    d = {
        "banco": "Banco Ejemplo",
        "tipo": "corriente",
        "numero": "0000 0000 4321",
        "numero_confirmacion": NUMERO_CUENTA,
        "certificacion_ref": "certificacion-bancaria.pdf",
    }
    d.update(cambios)
    return d


# ---- R2 · Registro -------------------------------------------------------------------------------


def test_registro_persona_juridica(cliente, db):
    h = ingresar_rifadores(cliente, "andres.gomez@ejemplo.com")
    assert cliente.get("/usuarios/yo", headers=h).json()["roles"] == []
    r = cliente.post("/rifador/registro", headers=h, json=datos_juridica())
    assert r.status_code == 201, r.text
    p = r.json()
    assert p["tipo_persona"] == "juridica"
    assert p["nombre_titular"] == "Motos del Valle S.A.S."
    assert p["nit"] == "900000000-5" and p["nit_visible"] == "900.000.000-5"
    assert p["representante_nombre"] == "Andrés Gómez"
    assert p["documento"] == "terminada en 6677"
    assert p["estado_verificacion"] == "sin_enviar" and p["verificado"] is False
    assert CEDULA_REPRESENTANTE not in r.text
    assert "rifador" in cliente.get("/usuarios/yo", headers=h).json()["roles"]

    perfil = cliente.get("/rifador/perfil", headers=h)
    assert perfil.status_code == 200
    assert perfil.json()["documento"] == "terminada en 6677"
    assert CEDULA_REPRESENTANTE not in perfil.text

    ev = db.scalar(select(EventoAuditoria).where(EventoAuditoria.accion == "rifador.registrado"))
    assert ev is not None and ev.datos["tipo_persona"] == "juridica"
    assert CEDULA_REPRESENTANTE not in str(ev.datos)

    otra = cliente.post("/rifador/registro", headers=h, json=datos_juridica(nit="890.903.938-8"))
    assert otra.status_code == 409
    assert otra.json()["error"]["codigo"] == "RIFADOR_YA_REGISTRADO"


def test_registro_persona_natural(cliente):
    h = ingresar_rifadores(cliente, "natural@ejemplo.com")
    r = cliente.post("/rifador/registro", headers=h, json=datos_natural(nit="no se usa"))
    assert r.status_code == 201, r.text
    p = r.json()
    assert p["tipo_persona_visible"] == "Persona natural"
    assert p["nit"] is None and p["representante_nombre"] is None
    assert p["documento"] == "terminada en 4050"
    assert "1020304050" not in r.text


@pytest.mark.parametrize(
    ("cambios", "codigo", "mensaje"),
    [
        ({"tipo_persona": None}, "TIPO_PERSONA_REQUERIDO", "Elige si rifas como persona natural o jurídica."),
        ({"razon_social": "  "}, "CAMPO_REQUERIDO", "Escribe la razón social."),
        ({"nit": ""}, "CAMPO_REQUERIDO", "Escribe el NIT."),
        (
            {"nit": "90000000-5"},
            "NIT_INVALIDO",
            "Revisa el NIT: son 9 dígitos y el dígito de verificación, así: 900.000.000-0.",
        ),
        (
            {"nit": "900.000.000-0"},
            "NIT_DIGITO_INVALIDO",
            "El dígito de verificación no corresponde a este NIT. Revísalo.",
        ),
        ({"representante_cedula": None}, "CAMPO_REQUERIDO", "Escribe la cédula del representante legal."),
        ({"certificado_camara_ref": None}, "CERTIFICADO_REQUERIDO", "Sube el certificado de Cámara de Comercio."),
        ({"mayor_de_edad": False}, "MAYORIA_DE_EDAD_REQUERIDA", "Confirma que eres mayor de 18 años para seguir."),
        ({"acepta_terminos": False}, "TERMINOS_REQUERIDOS", "Acepta los términos para seguir."),
        ({"autoriza_datos": False}, "AUTORIZACION_DATOS_REQUERIDA", "Autoriza el tratamiento de datos para seguir."),
    ],
)
def test_registro_valida_con_los_textos_de_r2(cliente, cambios, codigo, mensaje):
    h = ingresar_rifadores(cliente, "errores@ejemplo.com")
    r = cliente.post("/rifador/registro", headers=h, json=datos_juridica(**cambios))
    assert r.status_code == 422, r.text
    assert r.json()["error"]["codigo"] == codigo
    assert r.json()["error"]["mensaje"] == mensaje
    assert cliente.get("/rifador/perfil", headers=h).status_code == 403  # sigue sin rol rifador


def test_nit_sin_puntos_se_normaliza(cliente):
    h = ingresar_rifadores(cliente, "sinpuntos@ejemplo.com")
    r = cliente.post("/rifador/registro", headers=h, json=datos_juridica(nit="8909039388"))
    assert r.status_code == 201, r.text
    assert r.json()["nit"] == "890903938-8"


def test_nit_duplicado(cliente):
    registrar_juridica(cliente, "primero@ejemplo.com")
    h = ingresar_rifadores(cliente, "segundo@ejemplo.com")
    r = cliente.post("/rifador/registro", headers=h, json=datos_juridica(nit="9000000005"))
    assert r.status_code == 409
    assert r.json()["error"] == {
        "codigo": "NIT_YA_REGISTRADO",
        "mensaje": "Este NIT ya tiene una cuenta de rifador. Si es tu empresa, escríbenos.",
        "detalles": {},
    }


# ---- R3 / R4 · Verificación ----------------------------------------------------------------------


def test_sin_verificacion_enviada(cliente):
    h = registrar_juridica(cliente)
    r = cliente.get("/rifador/verificacion", headers=h)
    assert r.status_code == 200
    assert r.json()["estado"] == "sin_enviar"
    assert r.json()["titulo"] == "Verifica al representante legal"


def test_verificacion_aprobada(cliente, db):
    ir_a(en_bogota(date(2025, 3, 3), "10:15"))
    h = registrar_juridica(cliente)
    r = verificar(cliente, h)  # escenario por defecto: aprobada
    assert r.status_code == 201, r.text
    e = r.json()
    assert e["estado"] == "aprobada" and e["estado_visible"] == "Aprobada"
    assert e["titulo"] == "Identidad verificada"
    assert e["cuerpo"] == "Andrés Gómez quedó verificado como representante legal de Motos del Valle S.A.S."
    assert [(h_["hito"], h_["texto"]) for h_ in e["linea_tiempo"]] == [
        ("Enviada", "03/03/2025 · 10:15"),
        ("Revisada", "03/03/2025 · 10:15"),
        ("Aprobada", "03/03/2025 · 10:15"),
    ]
    assert e["bloque_titulo"] == "Qué sigue" and e["boton"] == "Continuar"
    assert e["modalidad"] == "automatica"

    perfil = cliente.get("/rifador/perfil", headers=h).json()
    assert perfil["verificado"] is True and perfil["insignia"] == "Rifador verificado"

    v = db.scalar(select(VerificacionIdentidad))
    assert v.referencia_proveedor.startswith("IDV-SIM-")
    assert v.referencia_proveedor not in r.text  # la referencia del proveedor es sensible
    tramite = db.scalar(select(TramiteOperador).where(TramiteOperador.tipo == "registrar_rifador"))
    assert tramite is not None and tramite.rifador_id == v.rifador_id
    assert CEDULA_REPRESENTANTE not in str(tramite.solicitud)

    again = verificar(cliente, h)
    assert again.status_code == 409
    assert again.json()["error"]["codigo"] == "VERIFICACION_YA_APROBADA"


def _rechazar_como_persona(cliente, t_admin, motivo_codigo):
    [fila] = cliente.get("/admin/verificaciones", headers=cabeceras(t_admin)).json()["items"]
    r = cliente.post(
        f"/admin/verificaciones/{fila['id']}/decision",
        headers=cabeceras(t_admin),
        json={"decision": "rechazar", "motivo_codigo": motivo_codigo, "motivo": "Se miró la foto y no se lee."},
    )
    assert r.status_code == 200, r.text
    return fila


def test_verificacion_rechazada_y_reintento(cliente, db):
    """Aunque el proveedor la rechace, decir que no siempre lo hace una persona."""
    _, t_admin = crear_admin(db)
    h = registrar_juridica(cliente)
    r = verificar(cliente, h, escenario="rechazada", motivo="frente_borroso")
    assert r.status_code == 201, r.text
    assert r.json()["estado"] == "en_revision_manual" and r.json()["motivo"] is None
    fila = _rechazar_como_persona(cliente, t_admin, "frente_borroso")
    assert fila["resultado_proveedor"] == "rechazada" and fila["revision_automatica"]["color"] == "rojo"
    e = cliente.get("/rifador/verificacion", headers=h).json()
    assert e["estado"] == "rechazada" and e["estado_visible"] == "Rechazada"
    assert e["titulo"] == "Falta corregir una foto"
    assert e["motivo"]["texto"] == "La foto del frente está borrosa y no se leen tus datos."
    assert e["motivo"]["como_corregir"] == ["Toma de nuevo el frente con buena luz y el celular quieto."]
    assert e["boton"] == "Corregir la foto del frente"
    assert e["puede_reintentar"] is True
    assert [x["hito"] for x in e["linea_tiempo"]] == ["Enviada", "Revisada", "Rechazada"]

    # Motivo por defecto: el reverso cortado, con su lista de tres pasos.
    assert cliente.get("/rifador/verificacion", headers=h).json()["estado"] == "rechazada"
    assert verificar(cliente, h, escenario="rechazada").json()["estado"] == "en_revision_manual"
    _rechazar_como_persona(cliente, t_admin, "reverso_cortado")
    r2 = cliente.get("/rifador/verificacion", headers=h)
    assert r2.json()["boton"] == "Corregir la foto del reverso"
    assert len(r2.json()["bloque"]) == 3

    ok = verificar(cliente, h, escenario="aprobada")
    assert ok.status_code == 201
    assert ok.json()["estado"] == "aprobada"
    assert ok.json()["intento"] == 3

    malo = verificar(
        cliente,
        registrar_juridica(cliente, "otro@ejemplo.com", nit="890.903.938-8"),
        escenario="rechazada",
        motivo="no_existe",
    )
    assert malo.status_code == 422
    assert malo.json()["error"]["codigo"] == "MOTIVO_DESCONOCIDO"


def test_verificacion_incompleta(cliente):
    h = registrar_juridica(cliente)
    r = cliente.post(
        "/rifador/verificacion",
        headers=h,
        json={"cedula_frente_ref": "f.jpg", "cedula_reverso_ref": "r.jpg", "biometria_autorizada": True},
    )
    assert r.status_code == 422
    assert r.json()["error"]["mensaje"] == "Completa los cuatro pasos para enviar."


def test_revision_manual_resuelta_por_un_administrador(cliente, db):
    ir_a(en_bogota(date(2025, 3, 3), "10:15"))  # lunes
    h = registrar_juridica(cliente)
    r = verificar(cliente, h, escenario="revision_manual")
    assert r.status_code == 201, r.text
    e = r.json()
    assert e["estado"] == "en_revision_manual" and e["estado_visible"] == "En revisión manual"
    assert e["titulo"] == "Estamos revisando tus datos"
    assert e["respuesta_estimada"]["etiqueta"] == "RESPUESTA A MÁS TARDAR"
    assert e["respuesta_estimada"]["texto"] == "05/03/2025 · 18:00"
    assert [x["estado"] for x in e["linea_tiempo"]] == ["hecho", "actual", "pendiente"]
    assert e["linea_tiempo"][1]["texto"] == "Desde 03/03/2025 · 10:15"
    assert e["bloque_titulo"] == "Mientras tanto" and e["enlace"] == "Ir al inicio"

    repetida = verificar(cliente, h)
    assert repetida.status_code == 409
    assert repetida.json()["error"]["codigo"] == "VERIFICACION_EN_REVISION"

    _, t_fiscal = crear_fiscalizador(db)
    _, t_admin = crear_admin(db)
    cola = cliente.get("/admin/verificaciones", headers=cabeceras(t_fiscal))
    assert cola.status_code == 200, cola.text
    assert cola.json()["total"] == 1 and cola.json()["pagina"] == 1
    [fila] = cola.json()["items"]
    assert fila["nombre_titular"] == "Motos del Valle S.A.S."
    assert fila["tipo_persona"] == "juridica"
    assert fila["resultado_proveedor"] == "revision_manual"
    assert fila["documento"] == "C.C. terminada en 6677"
    assert CEDULA_REPRESENTANTE not in cola.text

    url = f"/admin/verificaciones/{fila['id']}/decision"
    assert cliente.post(url, headers=cabeceras(t_fiscal), json={"decision": "aprobar"}).status_code == 403
    assert cliente.post(url, headers=h, json={"decision": "aprobar"}).status_code == 403  # el rifador tampoco

    ir_a(en_bogota(date(2025, 3, 3), "14:30"))
    # Las fotos de este envío son un texto, no archivos: así no se aprueba.
    sin_fotos = cliente.post(url, headers=cabeceras(t_admin), json={"decision": "aprobar", "confirma_revision": True})
    assert sin_fotos.json()["error"]["codigo"] == "VERIFICACION_SIN_FOTOS"
    poner_fotos_a_la_verificacion(db)
    # El proveedor no aprobó solo: el servidor pide la casilla y la nota de 20 caracteres.
    sin_nota = cliente.post(url, headers=cabeceras(t_admin), json={"decision": "aprobar", "confirma_revision": True})
    assert sin_nota.status_code == 422 and sin_nota.json()["error"]["codigo"] == "MOTIVO_REQUERIDO"
    casilla_sin_marcar = cliente.post(
        url, headers=cabeceras(t_admin), json={"decision": "aprobar", "confirma_revision": False}
    )
    assert casilla_sin_marcar.json()["error"]["codigo"] == "CONFIRMACION_REQUERIDA"
    ok = cliente.post(
        url,
        headers=cabeceras(t_admin),
        json={
            "decision": "aprobar",
            "confirma_revision": True,
            "nota": "Revisé la cédula y la selfie: es la misma persona.",
        },
    )
    assert ok.status_code == 200, ok.text
    assert ok.json()["mensaje"] == "Perfil aprobado. Queda en la bitácora."
    assert ok.json()["verificacion"]["estado"] == "aprobada"

    estado = cliente.get("/rifador/verificacion", headers=h).json()
    assert estado["estado"] == "aprobada"
    assert estado["linea_tiempo"][2]["texto"] == "03/03/2025 · 14:30"
    assert cliente.get("/admin/verificaciones", headers=cabeceras(t_admin)).json()["items"] == []

    db.expire_all()
    assert db.scalar(select(TramiteOperador).where(TramiteOperador.tipo == "registrar_rifador")) is not None
    assert db.scalar(select(EventoAuditoria).where(EventoAuditoria.accion == "verificacion.aprobada")) is not None
    aviso = db.scalar(select(MensajeSimulado).where(MensajeSimulado.asunto == "Identidad verificada"))
    assert aviso is not None and aviso.destino == "andres.gomez@ejemplo.com"

    otra_vez = cliente.post(url, headers=cabeceras(t_admin), json={"decision": "rechazar"})
    assert otra_vez.status_code == 409


def test_videollamada_sin_biometria_y_rechazo_desde_el_panel(cliente, db):
    ir_a(en_bogota(date(2025, 3, 3), "10:15"))
    h = registrar_juridica(cliente)
    r = verificar(cliente, h, escenario="aprobada", biometria=False)  # sin biometría no hay aprobación automática
    e = r.json()
    assert e["estado"] == "en_revision_manual" and e["modalidad"] == "videollamada"
    assert e["cuerpo"] == (
        "Elegiste verificarte por videollamada. Te escribimos a andres.gomez@ejemplo.com para agendarla."
    )
    assert e["respuesta_estimada"]["texto"] == "06/03/2025 · 18:00"
    assert e["respuesta_estimada"]["pie"] == "Hasta 3 días hábiles."

    _, t_admin = crear_admin(db)
    [fila] = cliente.get("/admin/verificaciones", headers=cabeceras(t_admin)).json()["items"]
    assert fila["modalidad"] == "videollamada" and fila["biometria_autorizada"] is False
    url = f"/admin/verificaciones/{fila['id']}/decision"
    sin_nota = cliente.post(
        url, headers=cabeceras(t_admin), json={"decision": "rechazar", "motivo_codigo": "selfie_no_coincide"}
    )
    assert sin_nota.status_code == 422 and sin_nota.json()["error"]["codigo"] == "MOTIVO_REQUERIDO"
    sin_codigo = cliente.post(url, headers=cabeceras(t_admin), json={"decision": "rechazar", "motivo": "x"})
    assert sin_codigo.status_code == 422

    no = cliente.post(
        url,
        headers=cabeceras(t_admin),
        json={
            "decision": "rechazar",
            "motivo_codigo": "representante_no_coincide",
            "motivo": "En la videollamada se presentó otra persona distinta al representante legal.",
        },
    )
    assert no.status_code == 200, no.text
    assert no.json()["mensaje"] == "Perfil rechazado. Queda en la bitácora."

    estado = cliente.get("/rifador/verificacion", headers=h).json()
    assert estado["estado"] == "rechazada"
    assert estado["motivo"]["texto"].startswith("El nombre de la cédula no coincide con el representante legal")
    assert estado["boton"] == "Revisar mis datos"
    assert estado["puede_reintentar"] is True
    rechazados = cliente.get("/admin/verificaciones", params={"estado": "rechazada"}, headers=cabeceras(t_admin))
    assert rechazados.json()["total"] == 1

    reintento = verificar(cliente, h)
    assert reintento.json()["estado"] == "aprobada"


def test_cola_del_panel_paginada(cliente, db):
    for i, nit in enumerate(("900.000.000-5", "890.903.938-8", "860.034.313-7")):
        h = registrar_juridica(cliente, f"rifador{i}@ejemplo.com", nit=nit, razon_social=f"Empresa {i} S.A.S.")
        assert verificar(cliente, h, escenario="revision_manual").status_code == 201
    _, t_admin = crear_admin(db)
    r = cliente.get("/admin/verificaciones", params={"por_pagina": 2, "pagina": 2}, headers=cabeceras(t_admin))
    assert r.status_code == 200, r.text
    pagina = r.json()
    assert (pagina["total"], pagina["pagina"], pagina["por_pagina"], pagina["paginas"]) == (3, 2, 2, 2)
    assert [f["nombre_titular"] for f in pagina["items"]] == ["Empresa 2 S.A.S."]
    todas = cliente.get("/admin/verificaciones", params={"estado": "todas"}, headers=cabeceras(t_admin))
    assert todas.json()["total"] == 3


def test_proveedor_en_produccion_no_esta_configurado(monkeypatch):
    monkeypatch.setattr(
        proveedores, "obtener_settings", lambda: SimpleNamespace(es_produccion=True, identidad="simulado")
    )
    prov = proveedores.proveedor_identidad()
    with pytest.raises(ErrorClover) as exc:
        prov.verificar(proveedores.SolicitudVerificacion("f", "r", "s", True))
    assert exc.value.codigo == "PROVEEDOR_IDENTIDAD_NO_CONFIGURADO"
    assert exc.value.estado_http == 503


# ---- R5 · Cuenta bancaria ------------------------------------------------------------------------


def test_cuenta_bancaria_titular_distinto_y_numeros(cliente):
    h = registrar_juridica(cliente)
    r = registrar_cuenta(cliente, h, cuenta(titular_certificacion="Andrés Gómez"))
    assert r.status_code == 422
    err = r.json()["error"]
    assert err["codigo"] == "TITULAR_NO_COINCIDE"
    assert err["detalles"]["titulo"] == "La cuenta no está a nombre de Motos del Valle S.A.S."
    assert err["detalles"]["cuerpo"].startswith("La certificación dice que el titular es Andrés Gómez.")
    assert err["detalles"]["boton"] == "Subir otra certificación"

    r = registrar_cuenta(cliente, h, cuenta(numero_confirmacion="000000004322"))
    assert r.json()["error"]["mensaje"] == "Los números de cuenta no coinciden. Revísalos."
    r = registrar_cuenta(cliente, h, cuenta(numero_certificacion_ultimos4="7788"))
    assert r.json()["error"]["mensaje"] == (
        "El número de la certificación termina en 7788 y el que escribiste termina en 4321. Revisa los dos."
    )
    for cambios, mensaje in (
        ({"banco": ""}, "Elige el banco."),
        ({"tipo": None}, "Elige si es de ahorros o corriente."),
        ({"numero": "12"}, "Escribe el número de cuenta completo."),
        ({"certificacion_ref": None}, "Sube la certificación bancaria."),
    ):
        r = registrar_cuenta(cliente, h, cuenta(**cambios))
        assert r.status_code == 422 and r.json()["error"]["mensaje"] == mensaje
    assert NUMERO_CUENTA not in r.text
    assert cliente.get("/rifador/cuenta-bancaria", headers=h).status_code == 404


def test_cuenta_bancaria_guarda_solo_los_ultimos_4_y_reemplaza(cliente, db):
    h = registrar_juridica(cliente)
    r = registrar_cuenta(
        cliente,
        h,
        cuenta(titular_certificacion="MOTOS DEL VALLE SAS", numero_certificacion_ultimos4="4321"),
    )
    assert r.status_code == 200, r.text
    c = r.json()
    assert c["numero"] == "terminada en 4321" and c["titular"] == "Motos del Valle S.A.S."
    assert c["confirmada"] is True and c["tipo_visible"] == "Corriente"
    assert c["mensaje"] == "Cuenta guardada."
    assert NUMERO_CUENTA not in r.text and "boveda" not in r.text

    otra = registrar_cuenta(
        cliente,
        h,
        cuenta(numero="123456789012", numero_confirmacion="123456789012", tipo="ahorros"),
    )
    assert otra.status_code == 200
    vista = cliente.get("/rifador/cuenta-bancaria", headers=h)
    assert vista.json()["numero"] == "terminada en 9012"
    assert "123456789012" not in vista.text

    db.expire_all()
    cuentas = list(db.scalars(select(CuentaBancaria)))
    assert len(cuentas) == 2 and sum(x.activa for x in cuentas) == 1
    for x in cuentas:  # nada en la base ni en la bitácora guarda el número completo
        assert NUMERO_CUENTA not in str(vars(x)) and "123456789012" not in str(vars(x))
    for ev in db.scalars(select(EventoAuditoria)):
        assert NUMERO_CUENTA not in str(ev.datos) and "123456789012" not in str(ev.datos)


def test_documento_y_cuenta_nunca_salen_completos(cliente, db):
    h = registrar_juridica(cliente)
    respuestas = [
        verificar(cliente, h, escenario="revision_manual"),
        registrar_cuenta(cliente, h, cuenta()),
        cliente.get("/rifador/cuenta-bancaria", headers=h),
        cliente.get("/rifador/perfil", headers=h),
        cliente.get("/rifador/verificacion", headers=h),
        cliente.get("/rifador/inicio", headers=h),
        cliente.get("/usuarios/yo", headers=h),
    ]
    _, t_admin = crear_admin(db)
    respuestas.append(cliente.get("/admin/verificaciones", headers=cabeceras(t_admin)))
    for r in respuestas:
        assert r.status_code in (200, 201), r.text
        assert NUMERO_CUENTA not in r.text
        assert CEDULA_REPRESENTANTE not in r.text and "1.144.556.677" not in r.text
    db.expire_all()
    perfil = db.scalar(select(PerfilRifador))
    assert perfil.documento_numero == CEDULA_REPRESENTANTE  # se guarda (sensible), pero no se muestra


# ---- R6 · Inicio ---------------------------------------------------------------------------------


def test_inicio_con_cupo_ventas_de_hoy_y_tareas(cliente, db):
    ir_a(en_bogota(date(2026, 11, 30), "09:41"))  # lunes
    rifador, token = crear_rifador(db)
    h = cabeceras(token)
    comprador, _ = crear_usuario(db)
    rifa = crear_rifa(db, rifador, estado=EstadoRifa.EN_VENTA)
    vender(db, rifa, [427, 428, 429], comprador)

    r = cliente.get("/rifador/inicio", headers=h)
    assert r.status_code == 200, r.text
    i = r.json()
    assert i["saludo"] == "Hola, Motos del Valle"
    assert i["fecha_texto"] == "Lunes 30/11/2026"
    assert i["insignia"] == {"verificado": True, "texto": "Rifador verificado"}
    assert i["ventas_hoy"]["boletos"] == 3 and i["ventas_hoy"]["recaudo_texto"] == "$ 240.000"
    assert i["ventas_hoy"]["pie"] == "En todas tus rifas en venta."
    assert i["cupo"]["indicador"] == "1 de 2"
    assert i["cupo"]["texto"] == "Te queda 1 rifa en noviembre"
    assert i["cupo"]["accion"] == "Crear rifa"
    [tarjeta] = i["rifas_activas"]
    assert tarjeta["estado_visible"] == "En venta"
    assert tarjeta["vendidos"] == 3 and tarjeta["disponibles"] == 997 and tarjeta["porcentaje"] == 0
    assert tarjeta["avance_texto"] == "3 de 1.000 boletos · 0 %"
    assert tarjeta["recaudo"] == 240_000
    assert tarjeta["loteria_texto"].startswith("Lotería de Medellín · Faltan ")
    assert tarjeta["numero_autorizacion"] == "Res. 0000 de 2026"
    assert i["tareas"] == [] and i["vacio"] is None

    # Ventas de ayer no cuentan como ventas de hoy.
    ir_a(en_bogota(date(2026, 12, 1), "08:00"))
    assert cliente.get("/rifador/inicio", headers=h).json()["ventas_hoy"]["boletos"] == 0
    ir_a(en_bogota(date(2026, 11, 30), "09:41"))

    # Segunda rifa enviada a revisión este mes: sin cupo.
    crear_rifa(db, rifador, estado=EstadoRifa.EN_REVISION, nombre="Moto Honda XR190L 2027")
    crear_rifa(db, rifador, estado=EstadoRifa.BORRADOR, nombre="Moto Suzuki Gixxer 2027")
    i = cliente.get("/rifador/inicio", headers=h).json()
    assert i["cupo"]["indicador"] == "2 de 2"
    assert i["cupo"]["texto"] == "Ya creaste 2 rifas en noviembre. Podrás crear otra desde el 01/12/2026."
    assert i["cupo"]["accion"] == "Preparar un borrador"
    assert i["rifas_activas_total"] == 2
    revision = i["rifas_activas"][1]
    assert revision["estado_visible"] == "En revisión"
    assert revision["enviada_texto"] == "Enviada a revisión el 30/11/2026"
    assert revision["con_ventas"] is False
    assert [t["codigo"] for t in i["tareas"]] == ["borrador"]


def test_inicio_de_rifador_nuevo_con_pendientes(cliente):
    ir_a(en_bogota(date(2025, 3, 3), "10:15"))
    h = registrar_juridica(cliente)
    verificar(cliente, h, escenario="revision_manual")
    i = cliente.get("/rifador/inicio", headers=h).json()
    assert i["ventas_hoy"] is None
    assert i["vacio"]["titulo"] == "Aún no tienes rifas"
    assert i["cupo"]["texto"] == "Te quedan 2 rifas en marzo"
    assert i["aviso"]["texto"] == (
        "Estamos revisando tu identidad. Respuesta a más tardar el 05/03/2025. Puedes preparar tu rifa como borrador."
    )
    assert [t["texto"] for t in i["tareas"]] == ["Registra tu cuenta bancaria"]
    assert i["insignia"]["verificado"] is False


# ---- Permisos ------------------------------------------------------------------------------------


def test_comprador_sin_rol_rifador_recibe_403(cliente, db):
    _, token = crear_usuario(db)
    h = cabeceras(token)
    for metodo, ruta, cuerpo in (
        ("get", "/rifador/perfil", None),
        ("get", "/rifador/verificacion", None),
        ("post", "/rifador/verificacion", {"biometria_autorizada": True}),
        ("get", "/rifador/cuenta-bancaria", None),
        ("put", "/rifador/cuenta-bancaria", cuenta()),
        ("get", "/rifador/inicio", None),
        ("get", "/admin/verificaciones", None),
    ):
        r = cliente.request(metodo, ruta, headers=h, json=cuerpo)
        assert r.status_code == 403, (ruta, r.text)
    assert cliente.get("/rifador/perfil").status_code == 401
    # El registro sí está abierto a cualquier usuario con sesión: así obtiene el rol.
    r = cliente.post("/rifador/registro", headers=h, json=datos_natural())
    assert r.status_code == 201, r.text
    assert cliente.get("/rifador/perfil", headers=h).status_code == 200
