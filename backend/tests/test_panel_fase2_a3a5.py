"""Panel fase 2 · A3 Perfiles, A4 Revisión de rifas y A5 Autorizaciones (segunda ronda).

Permisos por ruta con la matriz de A11, motivos estructurados en el servidor, reapertura con doble
aprobación, listas sin N+1 y el trámite completo ante el operador (radicar, respuesta, desistir).

«Hoy» es el martes 10/11/2026 a las 10:00 (rifa/COMUN.md).
"""

import uuid
from datetime import date, timedelta

import pytest
from sqlalchemy import event, select

from app.core import reloj
from app.modulos.acceso.modelos import Rol
from app.modulos.archivos.modelos import Archivo
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.catalogo import servicio as catalogo
from app.modulos.operador.modelos import TramiteOperador
from app.modulos.pagos.modelos import EstadoPago, Pago, TipoPago
from app.modulos.rifadores.modelos import (
    EstadoVerificacion,
    PerfilRifador,
    ResultadoProveedor,
    VerificacionIdentidad,
)
from app.modulos.rifas import servicio as rifas_servicio
from app.modulos.rifas.modelos import EvidenciaRifa, Rifa
from tests.fabricas import (
    cabeceras,
    crear_fiscalizador,
    crear_rifa,
    crear_rifador,
    crear_usuario,
    en_bogota,
    fotos_identidad,
    ir_a,
)

HOY = en_bogota(date(2026, 11, 10), "10:00")  # martes


@pytest.fixture(autouse=True)
def _hoy(cliente) -> None:
    ir_a(HOY)


def _crear(db, rifador, estado: str = "en_revision", **k) -> Rifa:
    """`crear_rifa` con su pago previo aprobado (la regla de los derechos lo pide para aprobar)."""
    rifa = crear_rifa(db, rifador, estado=estado, **k)
    pago = Pago(
        referencia=f"PG-{uuid.uuid4().hex[:10].upper()}",
        tipo=TipoPago.PAGO_PREVIO_RIFA,
        estado=EstadoPago.APROBADO,
        monto=(rifa.derechos_pagados or 0) + (rifa.comision_pagada or 0) + (rifa.poliza_pagada or 0) or 1,
        medio="pse",
        pagador_id=rifador.id,
        rifa_id=rifa.id,
        pasarela="simulada",
        resuelto_en=reloj.ahora(),
    )
    db.add(pago)
    rifa.pago_previo_referencia = pago.referencia
    db.commit()
    return rifa


def _persona(db, rol: str, nombres: str = "Andrea", apellidos: str = "Gómez") -> dict:
    _, token = crear_usuario(db, (rol,), nombres, apellidos)
    return cabeceras(token)


def _error(r) -> str:
    return r.json()["error"]["codigo"]


def _verificacion_en_revision(
    db, resultado: str = ResultadoProveedor.REVISION_MANUAL, fotos: bool = True
) -> tuple[VerificacionIdentidad, str]:
    """Rifador sin verificar con una verificación en revisión manual (directo en la base)."""
    rifador, token = crear_rifador(db, verificado=False)
    perfil = db.get(PerfilRifador, rifador.id)
    perfil.estado_verificacion = EstadoVerificacion.EN_REVISION_MANUAL
    v = VerificacionIdentidad(
        rifador_id=rifador.id,
        proveedor="simulado",
        referencia_proveedor=f"REF-{uuid.uuid4().hex[:8]}",
        biometria_autorizada=True,
        resultado=resultado,
        estado=EstadoVerificacion.EN_REVISION_MANUAL,
        enviada_en=reloj.ahora(),
        respuesta_estimada_en=reloj.ahora() + timedelta(days=1),
        **(fotos_identidad(db, rifador.id) if fotos else {}),
    )
    db.add(v)
    db.commit()
    return v, token


def _decidir_perfil(cliente, h, v_id, **cuerpo):
    return cliente.post(f"/admin/verificaciones/{v_id}/decision", headers=h, json=cuerpo)


def _decidir_rifa(cliente, h, codigo, **cuerpo):
    return cliente.post(f"/admin/rifas/{codigo}/decision", headers=h, json=cuerpo)


NOTA_APROBAR = "Revisé la cédula y la selfie: es la misma persona."
DETALLE_A3 = "En la cédula se ven bordes recortados y otra tipografía."


# ---- 1. Permisos por ruta (matriz de A11) -------------------------------------------------------------


def test_moderacion_no_decide_perfiles_ni_rifas(cliente, db):
    v, _ = _verificacion_en_revision(db)
    rifador, _ = crear_rifador(db)
    rifa = _crear(db, rifador, estado="en_revision")
    aprobada = _crear(db, rifador, estado="aprobada", nombre="Moto Honda XR190L 2027")
    h = _persona(db, Rol.MODERACION, "Santiago", "Mejía")
    for r in (
        _decidir_perfil(cliente, h, v.id, decision="aprobar", confirma_revision=True, nota=NOTA_APROBAR),
        _decidir_rifa(cliente, h, rifa.codigo, decision="aprobar"),
        cliente.post(f"/admin/rifas/{aprobada.codigo}/radicacion", headers=h),
        cliente.get("/admin/verificaciones", headers=h),
        cliente.get("/admin/rifas", headers=h),
        cliente.get("/admin/tramites", headers=h),
    ):
        assert r.status_code == 403, r.text
        assert _error(r) == "SIN_PERMISO"
    assert _decidir_perfil(cliente, h, v.id, decision="aprobar").json()["error"]["detalles"]["permiso"] == (
        "perfiles.decidir"
    )


def test_fiscalizador_lee_y_recibe_solo_lectura_al_escribir(cliente, db):
    v, _ = _verificacion_en_revision(db)
    rifador, _ = crear_rifador(db)
    rifa = _crear(db, rifador, estado="en_revision")
    rechazada = _crear(db, rifador, estado="rechazada", nombre="Moto Honda XR190L 2027")
    radicada = _crear(db, rifador, estado="radicada", nombre="Moto Suzuki Gixxer 2027")
    for h in (cabeceras(crear_fiscalizador(db)[1]), _persona(db, Rol.FISCALIZACION, "Fiscal", "Dos")):
        for ruta in ("/admin/verificaciones", "/admin/rifas", f"/admin/rifas/{rifa.codigo}", "/admin/tramites"):
            assert cliente.get(ruta, headers=h).status_code == 200, ruta
        escrituras = [
            _decidir_perfil(cliente, h, v.id, decision="aprobar"),
            _decidir_rifa(cliente, h, rifa.codigo, decision="aprobar"),
            cliente.post(
                f"/admin/rifas/{rechazada.codigo}/reapertura",
                headers=h,
                json={"motivo_codigo": "rechazo_por_error", "motivo_detalle": "Se rechazó por error de lectura."},
            ),
            cliente.post(f"/admin/rifas/{rifa.codigo}/radicacion", headers=h),
            cliente.post(
                f"/admin/rifas/{radicada.codigo}/respuesta-operador",
                headers=h,
                json={"tipo": "autorizada", "numero": "Res. 0000 de 2026"},
            ),
            cliente.post(
                f"/admin/rifas/{radicada.codigo}/desistimiento",
                headers=h,
                json={"motivo_codigo": "rifador_retiro", "motivo_detalle": "El rifador retiró la rifa."},
            ),
        ]
        for r in escrituras:
            assert r.status_code == 403, r.text
            assert _error(r) == "SOLO_LECTURA"


def test_operaciones_y_cumplimiento_si_deciden(cliente, db):
    rifador, _ = crear_rifador(db)
    for rol in (Rol.OPERACIONES, Rol.CUMPLIMIENTO):
        h = _persona(db, rol)
        v, _ = _verificacion_en_revision(db)
        r = _decidir_perfil(cliente, h, v.id, decision="aprobar", confirma_revision=True, nota=NOTA_APROBAR)
        assert r.status_code == 200, r.text
        rifa = _crear(db, rifador, estado="en_revision", nombre=f"Moto de {rol}")
        assert _decidir_rifa(cliente, h, rifa.codigo, decision="aprobar").status_code == 200
        r = cliente.post(f"/admin/rifas/{rifa.codigo}/radicacion", headers=h)
        assert r.status_code == 200 and r.json()["estado"] == "autorizada", r.text
        assert cliente.get("/admin/tramites", params={"paso": "autorizada"}, headers=h).status_code == 200


DECIDIDO = "ya decidió este caso. Actualiza la página para verlo."


def test_si_otra_persona_ya_decidio_el_error_lo_dice(cliente, db):
    """Dos personas con la misma ficha abierta: la segunda lee qué pasó, no los nombres internos de los estados."""
    andrea, laura = _persona(db, Rol.OPERACIONES), _persona(db, Rol.CUMPLIMIENTO, "Laura", "Ruiz")
    rifador, _ = crear_rifador(db)
    rifa = _crear(db, rifador, estado="en_revision")
    assert _decidir_rifa(cliente, andrea, rifa.codigo, decision="aprobar").status_code == 200
    r = _decidir_rifa(cliente, laura, rifa.codigo, decision="aprobar")
    assert r.status_code == 409 and _error(r) == "TRANSICION_NO_PERMITIDA"
    assert r.json()["error"]["mensaje"] == f"Otra persona {DECIDIDO}"

    v, _ = _verificacion_en_revision(db)
    aprobar = {"decision": "aprobar", "confirma_revision": True, "nota": NOTA_APROBAR}
    assert _decidir_perfil(cliente, andrea, v.id, **aprobar).status_code == 200
    r = _decidir_perfil(cliente, laura, v.id, **aprobar)
    assert r.status_code == 409 and _error(r) == "TRANSICION_NO_PERMITIDA"
    assert r.json()["error"]["mensaje"] == f"Andrea G. {DECIDIDO}"


def test_un_borrador_no_lo_decidio_nadie(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = _crear(db, rifador, estado="borrador")
    r = _decidir_rifa(cliente, _persona(db, Rol.OPERACIONES), rifa.codigo, decision="aprobar")
    assert r.status_code == 409 and "ya decidió" not in r.json()["error"]["mensaje"]


# ---- 2. A3 · Motivos estructurados, nuevo intento y aprobación con casilla -----------------------------


def test_rechazo_de_perfil_con_motivo_que_bloquea_el_nuevo_intento(cliente, db):
    v, token = _verificacion_en_revision(db)
    h = _persona(db, Rol.OPERACIONES)
    corto = _decidir_perfil(
        cliente, h, v.id, decision="rechazar", motivo_codigo="cedula_alterada", motivo_detalle="Se ve rara."
    )
    assert corto.status_code == 422 and _error(corto) == "MOTIVO_REQUERIDO"
    assert corto.json()["error"]["detalles"]["minimo"] == 20
    desconocido = _decidir_perfil(
        cliente, h, v.id, decision="rechazar", motivo_codigo="no_existe", motivo_detalle=DETALLE_A3
    )
    assert desconocido.status_code == 422 and _error(desconocido) == "MOTIVO_DESCONOCIDO"
    forzado = _decidir_perfil(
        cliente,
        h,
        v.id,
        decision="rechazar",
        motivo_codigo="cedula_alterada",
        motivo_detalle=DETALLE_A3,
        permitir_nuevo_intento=True,
    )
    assert forzado.status_code == 422 and _error(forzado) == "NUEVO_INTENTO_NO_PERMITIDO"

    ok = _decidir_perfil(
        cliente, h, v.id, decision="rechazar", motivo_codigo="cedula_alterada", motivo_detalle=DETALLE_A3
    )
    assert ok.status_code == 200, ok.text
    fila = ok.json()["verificacion"]
    assert fila["motivo_codigo"] == "cedula_alterada" and fila["permitir_nuevo_intento"] is False
    assert fila["motivo"] == "La cédula parece alterada."

    r4 = cliente.get("/rifador/verificacion", headers=cabeceras(token)).json()
    assert r4["estado"] == "rechazada" and r4["puede_reintentar"] is False
    assert r4["motivo"]["texto"] == "La cédula parece alterada." and r4["boton"] == "Hablar con soporte"
    assert r4["titulo"] == "No pudimos verificar tu identidad"
    otra = cliente.post(
        "/rifador/verificacion",
        headers=cabeceras(token),
        json={
            "cedula_frente_ref": "f.jpg",
            "cedula_reverso_ref": "r.jpg",
            "selfie_ref": "s.jpg",
            "biometria_autorizada": True,
        },
    )
    assert otra.status_code == 409 and _error(otra) == "VERIFICACION_SIN_NUEVO_INTENTO"
    cola = cliente.get("/admin/verificaciones", params={"estado": "rechazada"}, headers=h).json()
    assert cola["items"][0]["permitir_nuevo_intento"] is False
    ev = db.scalar(select(EventoAuditoria).where(EventoAuditoria.accion == "verificacion.rechazada"))
    assert ev.datos["permitir_nuevo_intento"] is False and ev.datos["nota"] == DETALLE_A3


def test_motivos_del_panel_llegan_con_el_texto_de_r4(cliente, db):
    h = _persona(db, Rol.CUMPLIMIENTO)
    # Código con texto en R4: se usa el de R4. Por omisión permite un nuevo intento.
    v, token = _verificacion_en_revision(db)
    r = _decidir_perfil(
        cliente, h, v.id, decision="rechazar", motivo_codigo="cedula_borrosa", motivo_detalle=DETALLE_A3
    )
    assert r.status_code == 200, r.text
    r4 = cliente.get("/rifador/verificacion", headers=cabeceras(token)).json()
    assert r4["motivo"]["codigo"] == "cedula_borrosa"
    assert r4["motivo"]["texto"] == "La foto del frente está borrosa y no se leen tus datos."
    assert r4["boton"] == "Corregir la foto del frente" and r4["puede_reintentar"] is True
    # Sin texto en R4: el de la lista. Y la persona puede desmarcar el nuevo intento.
    v, token = _verificacion_en_revision(db)
    r = _decidir_perfil(
        cliente,
        h,
        v.id,
        decision="rechazar",
        motivo_codigo="selfie_no_en_vivo",
        motivo_detalle="En la selfie se ve el borde de un celular.",
        permitir_nuevo_intento=False,
    )
    assert r.status_code == 200, r.text
    r4 = cliente.get("/rifador/verificacion", headers=cabeceras(token)).json()
    assert r4["motivo"]["texto"] == "La selfie no se tomó en vivo." and r4["boton"] == "Repetir la selfie"
    assert r4["puede_reintentar"] is False
    # Código de la primera ronda con la nota en «motivo»: se acepta como antes.
    v, _ = _verificacion_en_revision(db)
    r = _decidir_perfil(cliente, h, v.id, decision="rechazar", motivo_codigo="frente_borroso", motivo="No se lee.")
    assert r.status_code == 200, r.text
    # Las 9 opciones del panel existen en la lista.
    codigos = {m["codigo"] for m in cliente.get("/admin/motivos", params={"lista": "rechazo_perfil"}, headers=h).json()}
    assert {"cedula_alterada", "menor_de_edad", "cedula_registrada", "otro", "datos_no_coinciden"} <= codigos


def test_aprobar_sin_que_el_proveedor_aprobara_pide_casilla_y_nota(cliente, db):
    v, _ = _verificacion_en_revision(db)
    h = _persona(db, Rol.OPERACIONES)
    r = _decidir_perfil(cliente, h, v.id, decision="aprobar", confirma_revision=False, nota=NOTA_APROBAR)
    assert r.status_code == 422 and _error(r) == "CONFIRMACION_REQUERIDA"
    # Sin mandar la casilla tampoco pasa, aunque la nota esté completa.
    r = _decidir_perfil(cliente, h, v.id, decision="aprobar", nota=NOTA_APROBAR)
    assert r.status_code == 422 and _error(r) == "CONFIRMACION_REQUERIDA"
    r = _decidir_perfil(cliente, h, v.id, decision="aprobar", confirma_revision=True, nota="Se ve bien.")
    assert r.status_code == 422 and _error(r) == "MOTIVO_REQUERIDO"
    assert r.json()["error"]["detalles"] == {"campo": "nota", "minimo": 20}
    r = _decidir_perfil(cliente, h, v.id, decision="aprobar", confirma_revision=True, motivo=NOTA_APROBAR)
    assert r.status_code == 200, r.text
    assert r.json()["verificacion"]["riesgo"] == "medio" and r.json()["verificacion"]["estado"] == "aprobada"


def test_la_casilla_es_obligatoria_aunque_el_proveedor_la_aprobara(cliente, db):
    v, _ = _verificacion_en_revision(db, ResultadoProveedor.APROBADA)
    h = _persona(db, Rol.OPERACIONES)
    r = _decidir_perfil(cliente, h, v.id, decision="aprobar")
    assert r.status_code == 422 and _error(r) == "CONFIRMACION_REQUERIDA"
    assert _decidir_perfil(cliente, h, v.id, decision="aprobar", confirma_revision=True).status_code == 200


@pytest.mark.parametrize("resultado", [ResultadoProveedor.REVISION_MANUAL, ResultadoProveedor.APROBADA])
def test_sin_fotos_no_se_aprueba_y_si_se_puede_rechazar(cliente, db, resultado):
    v, token = _verificacion_en_revision(db, resultado, fotos=False)
    h = _persona(db, Rol.OPERACIONES)
    r = _decidir_perfil(cliente, h, v.id, decision="aprobar", confirma_revision=True, nota=NOTA_APROBAR)
    assert r.status_code == 422 and _error(r) == "VERIFICACION_SIN_FOTOS", r.text
    assert r.json()["error"]["detalles"]["faltan"] == ["cedula_frente", "cedula_reverso", "selfie"]
    assert cliente.get("/rifador/verificacion", headers=cabeceras(token)).json()["estado"] == "en_revision_manual"
    r = _decidir_perfil(
        cliente, h, v.id, decision="rechazar", motivo_codigo="cedula_borrosa", motivo_detalle=DETALLE_A3
    )
    assert r.status_code == 200, r.text


def test_con_una_foto_borrada_no_se_aprueba(cliente, db):
    v, _ = _verificacion_en_revision(db)
    db.scalar(select(Archivo).where(Archivo.referencia == v.selfie_ref)).eliminado_en = reloj.ahora()
    db.commit()
    r = _decidir_perfil(
        cliente,
        _persona(db, Rol.OPERACIONES),
        v.id,
        decision="aprobar",
        confirma_revision=True,
        nota=NOTA_APROBAR,
    )
    assert _error(r) == "VERIFICACION_SIN_FOTOS"
    assert r.json()["error"]["detalles"]["faltan"] == ["selfie"]


# ---- 3. A4 · Lista, filtros, motivos y reapertura ------------------------------------------------------


def _rifa_con_fallas(db, rifador, nombre: str, quitar: tuple[str, ...] = ()) -> Rifa:
    rifa = _crear(db, rifador, estado="en_revision", nombre=nombre)
    if "factura" in quitar:
        db.query(EvidenciaRifa).filter(EvidenciaRifa.rifa_id == rifa.id, EvidenciaRifa.tipo == "factura").delete()
    if "poliza" in quitar:
        rifa.poliza_valor_asegurado = 1_000_000
    db.commit()
    return rifa


def test_lista_de_a4_con_reglas_riesgo_plazo_y_filtros(cliente, db):
    rifador, _ = crear_rifador(db)
    otro, _ = crear_rifador(db, nombre_titular="Hogar Bogotá S.A.S.")
    baja = _rifa_con_fallas(db, rifador, "Moto Yamaha MT-03 2027")
    media = _rifa_con_fallas(db, rifador, "Moto Honda XR190L 2027", ("factura",))
    alta = _rifa_con_fallas(db, otro, "Lavadora Whirlpool 20 kg", ("factura", "poliza"))
    h = _persona(db, Rol.OPERACIONES)

    r = cliente.get("/admin/rifas", params={"estado": "en_revision"}, headers=h)
    assert r.status_code == 200, r.text
    filas = {f["codigo"]: f for f in r.json()["items"]}
    assert filas[baja.codigo]["riesgo"] == "bajo" and filas[baja.codigo]["reglas_que_fallan"] == []
    assert filas[media.codigo]["riesgo"] == "medio" and filas[media.codigo]["reglas_que_fallan"] == ["factura"]
    assert filas[alta.codigo]["riesgo"] == "alto"
    assert set(filas[alta.codigo]["reglas_que_fallan"]) == {"poliza", "factura"}
    assert filas[alta.codigo]["reglas"] == "4 de 6 cumplen"
    assert filas[baja.codigo]["rifador_codigo"] == rifador.codigo
    assert filas[baja.codigo]["vendidos"] == 0 and filas[baja.codigo]["responsable"] is None
    # Plazo de A4: llegada a revisión + 72 h (la fábrica no deja historial: cuenta el envío).
    vence = filas[baja.codigo]["vence"]
    assert vence.startswith("2026-11-13T10:00") and vence.endswith("-05:00")

    orden = cliente.get(
        "/admin/rifas", params={"estado": "en_revision", "orden": "riesgo_y_vencimiento"}, headers=h
    ).json()
    assert [f["codigo"] for f in orden["items"]] == [alta.codigo, media.codigo, baja.codigo]
    solo_alta = cliente.get("/admin/rifas", params={"riesgo": "alto"}, headers=h).json()
    assert solo_alta["total"] == 1 and solo_alta["items"][0]["codigo"] == alta.codigo
    por_texto = cliente.get("/admin/rifas", params={"q": "hogar"}, headers=h).json()
    assert [f["codigo"] for f in por_texto["items"]] == [alta.codigo]
    assert cliente.get("/admin/rifas", params={"q": media.codigo.lower()}, headers=h).json()["total"] == 1
    assert cliente.get("/admin/rifas", params={"loteria": "Lotería de Medellín"}, headers=h).json()["total"] == 3
    assert cliente.get("/admin/rifas", params={"loteria": "bogota"}, headers=h).json()["total"] == 0
    pagina = cliente.get(
        "/admin/rifas", params={"orden": "riesgo_y_vencimiento", "por_pagina": 2, "pagina": 2}, headers=h
    ).json()
    assert pagina["total"] == 3 and [f["codigo"] for f in pagina["items"]] == [baja.codigo]


def test_lista_de_a4_sin_n_mas_1(cliente, db):
    h = _persona(db, Rol.OPERACIONES)
    rifador, _ = crear_rifador(db)
    _crear(db, rifador, estado="en_revision")

    def contar() -> int:
        sentencias: list[str] = []

        def _cuenta(conn, cursor, statement, *a) -> None:  # type: ignore[no-untyped-def]
            sentencias.append(statement)

        motor = db.get_bind()
        event.listen(motor, "before_cursor_execute", _cuenta)
        try:
            assert cliente.get("/admin/rifas", headers=h).status_code == 200
        finally:
            event.remove(motor, "before_cursor_execute", _cuenta)
        return len(sentencias)

    con_una = contar()
    for i in range(5):
        otro, _ = crear_rifador(db, nombre_titular=f"Empresa {i} S.A.S.")
        _crear(db, otro, estado="en_revision", nombre=f"Premio {i}")
    assert contar() == con_una


def test_chequeo_en_lote_igual_al_de_una_rifa(cliente, db):
    rifador, _ = crear_rifador(db)
    rifas = [
        _rifa_con_fallas(db, rifador, "Moto Yamaha MT-03 2027"),
        _rifa_con_fallas(db, rifador, "Moto Honda XR190L 2027", ("factura", "poliza")),
        _crear(db, rifador, estado="borrador", nombre="Moto Suzuki Gixxer 2027"),
    ]
    lote = rifas_servicio.chequeos_lote(db, rifas)
    for r in rifas:
        assert lote[r.id] == rifas_servicio.chequeo_reglas(db, r)


def test_devolver_y_rechazar_con_motivos_de_la_lista(cliente, db):
    rifador, token = crear_rifador(db)
    rifa = _rifa_con_fallas(db, rifador, "Moto Honda XR190L 2027", ("factura",))
    h = _persona(db, Rol.OPERACIONES)
    mensaje = "Sube la factura del premio a nombre de Motos del Valle S.A.S."
    malo = _decidir_rifa(
        cliente, h, rifa.codigo, decision="devolver", motivos=["falta_factura", "x"], motivo_detalle=mensaje
    )
    assert malo.status_code == 422 and _error(malo) == "MOTIVO_DESCONOCIDO"
    corto = _decidir_rifa(
        cliente, h, rifa.codigo, decision="devolver", motivos=["falta_factura"], motivo_detalle="Falta."
    )
    assert corto.status_code == 422 and _error(corto) == "MOTIVO_REQUERIDO"
    r = _decidir_rifa(
        cliente,
        h,
        rifa.codigo,
        decision="devolver",
        motivos=["falta_factura", "fotos_insuficientes"],
        motivo_detalle=mensaje,
    )
    assert r.status_code == 200, r.text
    assert r.json()["motivo_codigos"] == ["falta_factura", "fotos_insuficientes"]
    d = cliente.get(f"/rifador/rifas/{rifa.codigo}", headers=cabeceras(token)).json()
    assert d["estado"] == "devuelta" and d["observaciones"] == mensaje
    ev = db.scalar(select(EventoAuditoria).where(EventoAuditoria.accion == "rifa.devuelta"))
    assert ev.datos["motivo_codigos"] == ["falta_factura", "fotos_insuficientes"]
    assert ev.datos["motivo"] == "Falta la factura o no se lee; Las fotos o la descripción del premio no alcanzan"

    otra = _crear(db, rifador, estado="en_revision", nombre="Moto Suzuki Gixxer 2027")
    sin_codigo = _decidir_rifa(cliente, h, otra.codigo, decision="rechazar", motivo_detalle="El premio es usado.")
    assert sin_codigo.status_code == 422 and _error(sin_codigo) == "MOTIVO_REQUERIDO"
    r = _decidir_rifa(
        cliente,
        h,
        otra.codigo,
        decision="rechazar",
        motivo_codigo="premio_dinero_o_usado",
        motivo_detalle="El premio tiene señales de uso en las fotos.",
    )
    assert r.status_code == 200 and r.json()["estado"] == "rechazada", r.text
    assert r.json()["devolucion"] == 17_600_000  # derechos + comisión; la póliza no se devuelve
    # El motivo de texto libre de la primera ronda sigue valiendo (queda con el código «otro»).
    tercera = _crear(db, rifador, estado="en_revision", nombre="Moto KTM Duke 2027")
    r = _decidir_rifa(cliente, h, tercera.codigo, decision="devolver", motivo="Falta la factura")
    assert r.status_code == 200 and r.json()["motivo_codigos"] == ["otro"]


REABRIR = {"motivo_codigo": "rechazo_por_error", "motivo_detalle": "La factura sí estaba a nombre del rifador."}


def test_reapertura_con_doble_aprobacion_y_separacion(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = _crear(db, rifador, estado="en_revision")
    ha = _persona(db, Rol.OPERACIONES, "Andrea", "Gómez")
    hb = _persona(db, Rol.CUMPLIMIENTO, "Julián", "Torres")
    hc = _persona(db, Rol.SUPERADMINISTRADOR, "Daniel", "Cárdenas")
    ya = cliente.post(f"/admin/rifas/{rifa.codigo}/reapertura", headers=hb, json=REABRIR)
    assert ya.status_code == 409 and _error(ya) == "RIFA_NO_RECHAZADA"
    r = _decidir_rifa(
        cliente,
        ha,
        rifa.codigo,
        decision="rechazar",
        motivo_codigo="premio_ajeno",
        motivo_detalle="La factura está a nombre de otra empresa.",
    )
    assert r.status_code == 200, r.text

    # Quien rechazó no pide la reapertura.
    r = cliente.post(f"/admin/rifas/{rifa.codigo}/reapertura", headers=ha, json=REABRIR)
    assert r.status_code == 409 and _error(r) == "SEPARACION_DE_FUNCIONES"
    r = cliente.post(f"/admin/rifas/{rifa.codigo}/reapertura", headers=hb, json={"motivo_codigo": "rechazo_por_error"})
    assert r.status_code == 422 and _error(r) == "MOTIVO_REQUERIDO"
    pedido = cliente.post(f"/admin/rifas/{rifa.codigo}/reapertura", headers=hb, json=REABRIR)
    assert pedido.status_code == 201, pedido.text
    p = pedido.json()
    assert p["accion"] == "rifa.reabrir" and p["rifa_codigo"] == rifa.codigo and p["estado"] == "pendiente"
    assert p["motivo"]["texto"] == "Se rechazó por error"
    # El mismo pedido se ve en la cola genérica.
    genericas = cliente.get("/admin/aprobaciones", params={"accion": "rifa.reabrir"}, headers=hc).json()
    assert genericas["total"] == 1 and genericas["items"][0]["puedes_aprobar"] is True
    vista_a = cliente.get(f"/admin/aprobaciones/{p['id']}", headers=ha).json()
    assert vista_a["puedes_aprobar"] is False and "rechazaste" in vista_a["razon"]

    # Quien rechazó no aprueba; quien pidió tampoco.
    r = cliente.post(f"/admin/rifas/{rifa.codigo}/reapertura/aprobacion", headers=ha, json={})
    assert r.status_code == 409 and _error(r) == "SEPARACION_DE_FUNCIONES"
    r = cliente.post(f"/admin/aprobaciones/{p['id']}/aprobacion", headers=hb, json={})
    assert r.status_code == 409 and _error(r) == "MISMA_PERSONA"
    r = cliente.post(
        f"/admin/rifas/{rifa.codigo}/reapertura/aprobacion", headers=hc, json={"nota": "Revisé la factura."}
    )
    assert r.status_code == 200, r.text
    assert r.json()["estado"] == "aprobada" and r.json()["resultado"]["estado"] == "en_revision"
    db.expire_all()
    assert db.scalar(select(Rifa).where(Rifa.id == rifa.id)).estado == "en_revision"

    # La revisión reabierta no la decide quien rechazó.
    r = _decidir_rifa(cliente, ha, rifa.codigo, decision="aprobar")
    assert r.status_code == 409 and _error(r) == "SEPARACION_DE_FUNCIONES"
    # Otra persona sí: al reabrir se anuló la devolución del pago previo, así que la regla de los derechos se
    # cumple de nuevo y la rifa se puede aprobar.
    r = _decidir_rifa(cliente, hc, rifa.codigo, decision="aprobar")
    assert r.status_code == 200 and r.json()["estado"] == "aprobada", r.text
    from app.modulos.pagos import servicio as pagos_servicio

    assert all(v == 0 for c, v in pagos_servicio.saldos(db, rifa.id).items() if c == "devoluciones_por_pagar")


def test_rechazo_de_la_reapertura(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = _crear(db, rifador, estado="rechazada")
    hb = _persona(db, Rol.CUMPLIMIENTO, "Julián", "Torres")
    hc = _persona(db, Rol.OPERACIONES, "Daniel", "Cárdenas")
    assert cliente.post(f"/admin/rifas/{rifa.codigo}/reapertura", headers=hb, json=REABRIR).status_code == 201
    otra_vez = cliente.post(f"/admin/rifas/{rifa.codigo}/reapertura", headers=hc, json=REABRIR)
    assert otra_vez.status_code == 409 and _error(otra_vez) == "APROBACION_PENDIENTE"
    r = cliente.post(
        f"/admin/rifas/{rifa.codigo}/reapertura/rechazo",
        headers=hc,
        json={"motivo_codigo": "rechazo_correcto", "motivo_detalle": "La factura sí es de otra empresa."},
    )
    assert r.status_code == 200 and r.json()["estado"] == "rechazada", r.text
    assert r.json()["rechazo"]["motivo_texto"] is not None
    db.expire_all()
    assert db.scalar(select(Rifa).where(Rifa.id == rifa.id)).estado == "rechazada"
    sin = cliente.post(f"/admin/rifas/{rifa.codigo}/reapertura/aprobacion", headers=hc, json={})
    assert sin.status_code == 404 and _error(sin) == "APROBACION_NO_ENCONTRADA"


# ---- 4. A5 · Radicar, esperar, registrar la respuesta y desistir ---------------------------------------


def _tramite(cliente, h, codigo: str, paso: str | None = None) -> dict | None:
    params = {"paso": paso} if paso else {}
    filas = cliente.get("/admin/tramites", params={**params, "por_pagina": 100}, headers=h).json()["items"]
    return next((f for f in filas if f["rifa_codigo"] == codigo), None)


def test_por_radicar_con_plazo_de_dos_dias_habiles(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = _crear(db, rifador, estado="en_revision")
    h = _persona(db, Rol.OPERACIONES)
    assert _decidir_rifa(cliente, h, rifa.codigo, decision="aprobar").status_code == 200
    fila = _tramite(cliente, h, rifa.codigo)
    assert fila["paso"] == "por_radicar" and fila["modo"] == "simulado"
    assert fila["recibido"].startswith("2026-11-10T10:00")
    assert fila["vence"].startswith("2026-11-12T18:00")  # martes + 2 días hábiles, 18:00
    esperado = catalogo.sumar_dias_habiles(db, HOY, rifas_servicio.PLAZO_RADICAR_DIAS_HABILES, "18:00")
    assert fila["vence"] == esperado.isoformat()
    assert fila["dias_habiles"] == {"transcurridos": 0, "total": 2} and fila["vencido"] is False
    a4 = cliente.get("/admin/rifas", params={"estado": "aprobada"}, headers=h).json()["items"][0]
    assert a4["vence"] == fila["vence"]
    ir_a(en_bogota(date(2026, 11, 13), "09:00"))
    fila = _tramite(cliente, h, rifa.codigo)
    assert fila["dias_habiles"]["transcurridos"] == 3 and fila["vencido"] is True


def test_radicada_esperando_respuesta_simulada_y_autorizada(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = _crear(db, rifador, estado="aprobada")
    h = _persona(db, Rol.OPERACIONES)
    r = cliente.post(f"/admin/rifas/{rifa.codigo}/radicacion", headers=h, json={"esperar_respuesta": True})
    assert r.status_code == 200, r.text
    assert r.json()["estado"] == "radicada" and r.json()["radicado"].startswith("RAD-SIM-")
    fila = _tramite(cliente, h, rifa.codigo, "esperando")
    assert fila is not None and fila["dias_habiles"] == {"transcurridos": 0, "total": 15}
    assert fila["radicado"] == r.json()["radicado"] and fila["respuesta"] is None
    assert _tramite(cliente, h, rifa.codigo, "por_registrar") is None
    tramite = db.scalar(select(TramiteOperador).where(TramiteOperador.rifa_id == rifa.id))
    assert tramite.estado == "enviado" and tramite.respondido_en is None

    sim = cliente.post(
        f"/ensayo/operador/{rifa.codigo}/respuesta", headers=h, json={"tipo": "autorizada", "demora_dias": 5}
    )
    assert sim.status_code == 200, sim.text
    fila = sim.json()["tramite"]
    assert fila["paso"] == "por_registrar" and fila["respuesta"]["numero"] == "Res. 0000 de 2026"
    # 5 días hábiles después del radicado (el lunes 16/11/2026 es festivo).
    assert fila["recibido"].startswith("2026-11-18T10:00")
    assert fila["dias_habiles"] == {"transcurridos": 5, "total": 15}
    assert fila["vence"].startswith("2026-11-18T18:00")

    sin_numero = cliente.post(f"/admin/rifas/{rifa.codigo}/respuesta-operador", headers=h, json={"tipo": "autorizada"})
    assert sin_numero.status_code == 422 and _error(sin_numero) == "NUMERO_REQUERIDO"
    r = cliente.post(
        f"/admin/rifas/{rifa.codigo}/respuesta-operador",
        headers=h,
        json={
            "tipo": "autorizada",
            "numero": "Res. 0000 de 2026",
            "fecha_resolucion": "2026-11-17",
            "vigente_hasta": "2027-01-15",
            "documento_ref": "respuesta.pdf",
        },
    )
    assert r.status_code == 200, r.text
    assert r.json()["estado"] == "autorizada" and r.json()["numero_autorizacion"] == "Res. 0000 de 2026"
    assert r.json()["tramite"]["paso"] == "autorizada"
    assert _tramite(cliente, h, rifa.codigo, "autorizada") is not None
    db.expire_all()
    tipos = {t.tipo: t.estado for t in db.scalars(select(TramiteOperador).where(TramiteOperador.rifa_id == rifa.id))}
    assert tipos == {"radicar_rifa": "aprobado", "liquidar_derechos": "aprobado"}
    otra = cliente.post(f"/ensayo/operador/{rifa.codigo}/respuesta", headers=h, json={"tipo": "negada"})
    assert otra.status_code == 409 and _error(otra) == "SIN_TRAMITE_PENDIENTE"


def test_solo_se_ofrece_abrir_lo_que_esta_guardado(cliente, db):
    """El certificado y la respuesta llevan su referencia si se subieron; un nombre suelto no se puede abrir."""
    rifador, _ = crear_rifador(db)
    rifa = _crear(db, rifador, estado="aprobada")
    db.get(PerfilRifador, rifador.id).certificado_camara_ref = "ARC-CERTIFICADO1"
    tramite = TramiteOperador(
        rifa_id=rifa.id, rifador_id=rifador.id, tipo="radicar_rifa", modo="simulado", estado="aprobado"
    )
    tramite.respuesta = {"tipo": "autorizada", "documento_ref": "ARC-RESPUESTA01"}
    db.add(tramite)
    db.commit()
    h = _persona(db, Rol.CUMPLIMIENTO)
    d = cliente.get(f"/admin/rifas/{rifa.codigo}", headers=h).json()
    assert d["rifador"]["certificado_ref"] == "ARC-CERTIFICADO1"
    assert [t["documento_ref"] for t in d["tramites"]] == ["ARC-RESPUESTA01"]

    db.get(PerfilRifador, rifador.id).certificado_camara_ref = "certificado.pdf"
    tramite.respuesta = {"tipo": "autorizada", "documento_ref": "respuesta.pdf"}
    db.commit()
    d = cliente.get(f"/admin/rifas/{rifa.codigo}", headers=h).json()
    assert d["rifador"]["certificado_ref"] is None
    assert [t["documento_ref"] for t in d["tramites"]] == [None]


def test_radicacion_propia_escrita_a_mano_y_observaciones(cliente, db):
    rifador, token = crear_rifador(db)
    rifa = _crear(db, rifador, estado="aprobada")
    rifa.modo_operador = "propio"
    db.commit()
    h = _persona(db, Rol.CUMPLIMIENTO)
    futura = cliente.post(
        f"/admin/rifas/{rifa.codigo}/radicacion",
        headers=h,
        json={"radicado": "RAD-2026-00418", "fecha": "2026-11-20T09:30:00-05:00"},
    )
    assert futura.status_code == 422 and _error(futura) == "FECHA_FUTURA"
    r = cliente.post(
        f"/admin/rifas/{rifa.codigo}/radicacion",
        headers=h,
        json={"radicado": "RAD-2026-00418", "fecha": "2026-11-10T09:30:00-05:00", "comprobante_ref": "radicado.pdf"},
    )
    assert r.status_code == 200, r.text
    assert r.json()["estado"] == "radicada" and r.json()["radicado"] == "RAD-2026-00418"
    tramite = db.scalar(select(TramiteOperador).where(TramiteOperador.rifa_id == rifa.id))
    assert tramite.estado == "enviado" and tramite.modo == "propio"
    assert tramite.solicitud["comprobante_ref"] == "radicado.pdf"
    fila = _tramite(cliente, h, rifa.codigo)
    assert fila["paso"] == "esperando" and fila["radicado_en"].startswith("2026-11-10T09:30")
    # El modo propio no se simula.
    sim = cliente.post(f"/ensayo/operador/{rifa.codigo}/respuesta", headers=h, json={"tipo": "autorizada"})
    assert sim.status_code == 409 and _error(sim) == "MODO_NO_SIMULADO"

    observacion = "La póliza debe cubrir hasta 30 días después del sorteo."
    sin_obs = cliente.post(
        f"/admin/rifas/{rifa.codigo}/respuesta-operador",
        headers=h,
        json={"tipo": "con_observaciones", "motivo_codigo": "poliza_plazo"},
    )
    assert sin_obs.status_code == 422 and _error(sin_obs) == "OBSERVACION_REQUERIDA"
    r = cliente.post(
        f"/admin/rifas/{rifa.codigo}/respuesta-operador",
        headers=h,
        json={"tipo": "con_observaciones", "motivo_codigo": "poliza_plazo", "observacion": observacion},
    )
    assert r.status_code == 200, r.text
    assert r.json()["estado"] == "devuelta"
    d = cliente.get(f"/rifador/rifas/{rifa.codigo}", headers=cabeceras(token)).json()
    assert d["observaciones"] == observacion
    db.expire_all()
    tramite = db.get(TramiteOperador, tramite.id)
    assert tramite.estado == "rechazado" and tramite.respuesta["tipo"] == "con_observaciones"


def test_negada_por_el_operador_devuelve_derechos_y_comision(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = _crear(db, rifador, estado="aprobada")
    h = _persona(db, Rol.OPERACIONES)
    assert (
        cliente.post(f"/admin/rifas/{rifa.codigo}/radicacion", headers=h, json={"esperar_respuesta": True}).status_code
        == 200
    )
    sin_motivo = cliente.post(f"/admin/rifas/{rifa.codigo}/respuesta-operador", headers=h, json={"tipo": "negada"})
    assert sin_motivo.status_code == 422 and _error(sin_motivo) == "MOTIVO_REQUERIDO"
    r = cliente.post(
        f"/admin/rifas/{rifa.codigo}/respuesta-operador",
        headers=h,
        json={
            "tipo": "negada",
            "motivo_codigo": "premio_no_permitido",
            "motivo_detalle": "La autoridad no permite este tipo de premio.",
        },
    )
    assert r.status_code == 200, r.text
    assert r.json()["estado"] == "rechazada" and r.json()["devolucion"] == 17_600_000
    assert r.json()["mensaje"] == "Negación registrada. Queda en la bitácora."
    fila = _tramite(cliente, h, rifa.codigo, "negada")
    assert fila is not None and fila["paso"] == "negada"


def test_respuesta_simulada_que_se_registra_de_una_vez(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = _crear(db, rifador, estado="aprobada")
    h = _persona(db, Rol.OPERACIONES)
    cliente.post(f"/admin/rifas/{rifa.codigo}/radicacion", headers=h, json={"esperar_respuesta": True})
    r = cliente.post(
        f"/ensayo/operador/{rifa.codigo}/respuesta", headers=h, json={"tipo": "sin_respuesta", "demora_dias": 16}
    )
    assert r.status_code == 200 and r.json()["tramite"]["paso"] == "esperando", r.text
    r = cliente.post(
        f"/ensayo/operador/{rifa.codigo}/respuesta",
        headers=h,
        json={"tipo": "con_observaciones", "demora_dias": 0, "registrar": True},
    )
    assert r.status_code == 200, r.text
    assert r.json()["estado"] == "devuelta"


def test_desistir_del_tramite(cliente, db):
    rifador, _ = crear_rifador(db)
    h = _persona(db, Rol.OPERACIONES)
    aprobada = _crear(db, rifador, estado="aprobada")
    radicada = _crear(db, rifador, estado="aprobada", nombre="Moto Honda XR190L 2027")
    revision = _crear(db, rifador, estado="en_revision", nombre="Moto Suzuki Gixxer 2027")
    cliente.post(f"/admin/rifas/{radicada.codigo}/radicacion", headers=h, json={"esperar_respuesta": True})
    cuerpo = {"motivo_codigo": "rifador_retiro", "motivo_detalle": "El rifador retiró la rifa por escrito."}
    r = cliente.post(f"/admin/rifas/{revision.codigo}/desistimiento", headers=h, json=cuerpo)
    assert r.status_code == 409 and _error(r) == "DESISTIMIENTO_NO_PERMITIDO"
    r = cliente.post(f"/admin/rifas/{aprobada.codigo}/desistimiento", headers=h, json={"motivo_codigo": "x"})
    assert r.status_code == 422 and _error(r) == "MOTIVO_DESCONOCIDO"
    for rifa in (aprobada, radicada):
        r = cliente.post(f"/admin/rifas/{rifa.codigo}/desistimiento", headers=h, json=cuerpo)
        assert r.status_code == 200 and r.json()["estado"] == "devuelta", r.text
    db.expire_all()
    t = db.scalar(select(TramiteOperador).where(TramiteOperador.rifa_id == radicada.id))
    assert t.estado == "rechazado" and t.respuesta["tipo"] == "desistido"
    assert db.get(Rifa, radicada.id).radicado is None
    assert _tramite(cliente, h, radicada.codigo) is None


def test_esperar_respuesta_solo_con_el_operador_simulado(cliente, db):
    rifador, _ = crear_rifador(db)
    rifa = _crear(db, rifador, estado="aprobada")
    rifa.modo_operador = "aliado"
    db.commit()
    h = _persona(db, Rol.OPERACIONES)
    r = cliente.post(f"/admin/rifas/{rifa.codigo}/radicacion", headers=h, json={"esperar_respuesta": True})
    assert r.status_code == 409 and _error(r) == "MODO_NO_SIMULADO"
    # Sin cuerpo sigue como antes (el aliado no está integrado: 503 y la rifa queda aprobada).
    r = cliente.post(f"/admin/rifas/{rifa.codigo}/radicacion", headers=h)
    assert r.status_code == 503 and _error(r) == "OPERADOR_NO_DISPONIBLE"


def test_cola_de_tramites_filtra_por_modo_loteria_y_texto(cliente, db):
    rifador, _ = crear_rifador(db)
    otro, _ = crear_rifador(db, nombre_titular="Gamer Store Bogotá S.A.S.")
    h = _persona(db, Rol.OPERACIONES)
    a = _crear(db, rifador, estado="aprobada")
    b = _crear(db, otro, estado="aprobada", nombre="Consola Xbox Series X", loteria="bogota")
    b.modo_operador = "aliado"
    db.commit()
    todas = cliente.get("/admin/tramites", headers=h).json()
    assert todas["total"] == 2
    assert [
        f["rifa_codigo"] for f in cliente.get("/admin/tramites", params={"modo": "aliado"}, headers=h).json()["items"]
    ] == [b.codigo]
    assert (
        cliente.get("/admin/tramites", params={"loteria": "medellin"}, headers=h).json()["items"][0]["rifa_codigo"]
        == a.codigo
    )
    assert cliente.get("/admin/tramites", params={"q": "gamer"}, headers=h).json()["total"] == 1
    assert cliente.get("/admin/tramites", params={"paso": "negada"}, headers=h).json()["total"] == 0
