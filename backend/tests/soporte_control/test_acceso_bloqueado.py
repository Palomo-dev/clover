"""A-07 de docs/coljuegos/PLAN.md (RQ-215): cuando el núcleo bloquea un ingreso publica «acceso.bloqueado» y el
equipo se entera por una alerta en A9. Mientras el núcleo no lo publique, estas pruebas lo publican ellas mismas
(sustituto). La alerta no guarda el correo ni el celular y no bloquea nada más."""

from sqlalchemy import func, select

from app.core import eventos
from app.modulos.soporte_control import alertas, reglas
from app.modulos.soporte_control.modelos import SopAlerta, SopBloqueo
from tests.soporte_control.ayudas import comprador, equipo, eventos_bitacora


def _suscrito() -> None:
    if reglas.al_acceso_bloqueado not in eventos.suscriptores("acceso.bloqueado"):
        eventos.suscribir("acceso.bloqueado", reglas.al_acceso_bloqueado)


def _bloquear(db, usuario_id, canal="correo", motivo="codigos_fallidos") -> None:  # type: ignore[no-untyped-def]
    eventos.publicar(
        db,
        "acceso.bloqueado",
        {"usuario_id": str(usuario_id) if usuario_id else None, "canal": canal, "motivo": motivo},
    )
    db.commit()


def test_un_ingreso_bloqueado_abre_una_alerta_en_a9_sin_datos_de_mas(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _suscrito()
    u, _ = comprador(db, correo="laura@ejemplo.com", documento="1020304050")
    _bloquear(db, u.id)
    _, hop = equipo(db, "operaciones")
    cola = cliente.get("/admin/casos", params={"pestana": "alertas"}, headers=hop).json()
    assert cola["total"] == 1
    item = cola["items"][0]
    assert item["asunto"] == "Ingreso bloqueado por intentos fallidos" and item["nivel"] == "medio"
    detalle = cliente.get(f"/admin/casos/{item['codigo']}", headers=hop)
    cuerpo = detalle.json()
    assert cuerpo["regla"] == "acceso_bloqueado" and cuerpo["origen_texto"] == "Regla automática"
    assert cuerpo["evidencia"] == {
        "usuario": u.codigo,
        "cuenta_del_equipo": False,
        "canal": "correo",
        "motivo": "codigos_fallidos",
        "bloqueado_hasta": None,
        "bloqueos_hoy": 1,
    }
    assert "escribió mal el código de acceso" in cuerpo["explicacion"]
    # Sin datos de más: ni el correo ni el documento completo en la alerta.
    assert "laura@ejemplo.com" not in detalle.text and "1020304050" not in detalle.text
    alerta = db.scalar(select(SopAlerta))
    assert "laura@ejemplo.com" not in str(alerta.evidencia) + alerta.explicacion
    # Señala, no condena: la alerta no bloquea la cuenta en Clover.
    assert alertas.cuenta_bloqueada(db, u.id) is False
    assert db.scalar(select(func.count()).select_from(SopBloqueo)) == 0
    ev = eventos_bitacora(db, "alerta.abierta")
    assert ev and ev[-1].datos["regla"] == "acceso_bloqueado" and ev[-1].actor_rol == "regla_automatica"


def test_varios_bloqueos_del_mismo_dia_suman_a_la_misma_alerta(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _suscrito()
    u, _ = comprador(db)
    for _ in range(3):
        _bloquear(db, u.id)
    db.expire_all()
    filas = list(db.scalars(select(SopAlerta)))
    assert len(filas) == 1
    assert filas[0].conteo == 3 and filas[0].evidencia["bloqueos_hoy"] == 3
    assert filas[0].nivel == "alto"  # al tercer bloqueo del día sube a riesgo alto


def test_un_bloqueo_despues_de_descartar_vuelve_a_avisar(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _suscrito()
    u, _ = comprador(db)
    _bloquear(db, u.id)
    _, hop = equipo(db, "operaciones")
    codigo = db.scalar(select(SopAlerta.codigo))
    r = cliente.post(
        f"/admin/casos/{codigo}/decision",
        json={
            "decision": "descartar",
            "motivo_codigo": "falso_positivo_compra",
            "motivo_detalle": "La usuaria confirmó que olvidó el código",
        },
        headers=hop,
    )
    assert r.status_code == 200 and r.json()["estado"] == "descartada"
    _bloquear(db, u.id)
    db.expire_all()
    estados = sorted(a.estado for a in db.scalars(select(SopAlerta)))
    assert estados == ["abierta", "descartada"]


def test_bloqueo_de_una_cuenta_del_equipo_es_riesgo_alto(cliente, db) -> None:  # type: ignore[no-untyped-def]
    _suscrito()
    yo, _ = equipo(db, "finanzas", "Camila", "Ríos")
    _bloquear(db, yo.id, canal="panel", motivo="contrasenas_fallidas")
    a = db.scalar(select(SopAlerta))
    assert a.nivel == "alto" and a.evidencia["cuenta_del_equipo"] is True
    assert "Camila Ríos" in a.explicacion and "contraseña del panel" in a.explicacion
    assert a.titulo.endswith("(equipo del panel)")


def test_sin_cuenta_o_con_datos_invalidos_no_abre_nada_ni_rompe_al_nucleo(db) -> None:  # type: ignore[no-untyped-def]
    _suscrito()
    import uuid

    _bloquear(db, None)  # registro nuevo: el núcleo no tiene cuenta que nombrar
    _bloquear(db, uuid.uuid4())  # cuenta que no existe
    eventos.publicar(db, "acceso.bloqueado", {"usuario_id": "no-es-un-uuid", "canal": "correo"})
    db.commit()
    assert db.scalar(select(func.count()).select_from(SopAlerta)) == 0
