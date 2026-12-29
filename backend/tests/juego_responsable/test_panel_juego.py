"""El panel: reserva de la persona, pedidos a soporte, cobros tarde, otras cuentas e informe."""

from sqlalchemy import select

from app.modulos.jugadores.modelos import DatosJugador
from app.modulos.pagos import servicio as pagos
from tests import fabricas as f
from tests.dinero_entrega.ayudas import Persona
from tests.juego_responsable.ayudas import CONTROL, activar, bien, control, error, mundo, reservar

J = "/admin/juego"
MOTIVO = {"motivo_codigo": "responder_persona", "motivo_detalle": "Me pidió la constancia por correo."}


def _cumplimiento(db) -> Persona:
    return Persona(*f.crear_usuario(db, ("cumplimiento",), "Valentina", "Ortiz"))


def test_solo_cumplimiento_lo_ve(cliente, db):
    for rol in ("finanzas", "operaciones", "moderacion"):
        otra = Persona(*f.crear_usuario(db, (rol,), "Otra", "Persona"))
        assert cliente.get(f"{J}/resumen", headers=otra.h).status_code == 403, rol
    assert bien(cliente.get(f"{J}/resumen", headers=_cumplimiento(db).h))["autoexclusiones"] == 0


def test_la_lista_no_lleva_nombres_y_los_datos_piden_motivo(cliente, db):
    m, v = mundo(db), _cumplimiento(db)
    codigo = activar(cliente, m.laura)["autoexclusion"]["codigo"]
    for q in ("", f"?q={m.laura.u.codigo}", f"?q={m.laura.u.numero_documento}", f"?q={codigo}"):
        texto = cliente.get(f"{J}/autoexclusiones{q}", headers=v.h).text
        assert codigo in texto and "Restrepo" not in texto and m.laura.u.numero_documento not in texto
    d = cliente.get(f"{J}/autoexclusiones/{codigo}", headers=v.h)
    assert "Restrepo" not in d.text and m.laura.u.correo not in d.text
    assert bien(d)["historia"][0]["que"] == "activó la autoexclusión (6 meses)"
    corto = {**MOTIVO, "motivo_detalle": "corto"}
    assert cliente.post(f"{J}/autoexclusiones/{codigo}/datos", headers=v.h, json=corto).status_code == 422
    datos = bien(cliente.post(f"{J}/autoexclusiones/{codigo}/datos", headers=v.h, json=MOTIVO))
    assert datos["nombre"] == "Laura Restrepo" and datos["hasta"]
    assert len(bien(cliente.get(f"{J}/autoexclusiones/{codigo}", headers=v.h))["consultas"]) == 1


def test_un_pedido_por_correo_se_comprueba_con_el_codigo(cliente, db):
    m, v = mundo(db), _cumplimiento(db)
    nuevo = {"usuario": m.laura.u.codigo, "canal": "correo", "mensaje": "Ciérrenme la compra.", "desde_la_cuenta": True}
    p = bien(cliente.post(f"{J}/pedidos", headers=v.h, json=nuevo), 201)
    assert p["pausa_hasta"] and control(cliente, m.laura)["estado"] == "pausa"
    error(cliente.post(f"{J}/pedidos", headers=v.h, json=nuevo), 409, "PEDIDO_YA_ABIERTO")
    assert bien(cliente.get(f"{J}/resumen", headers=v.h))["pendientes"][0]["tipo"] == "pedido"
    bien(cliente.post(f"{J}/pedidos/{p['id']}/codigo", headers=v.h, json={"plazo": "1_ano"}))
    cuerpo = {
        "plazo": "1_ano",
        "codigo": f.ultimo_codigo(cliente, m.laura.u.correo),
        "explicacion": "Lo pidió por correo y me dictó el código.",
        "es_la_persona": False,
    }
    url = f"{J}/pedidos/{p['id']}/aplicacion"
    error(cliente.post(url, headers=v.h, json=cuerpo), 422, "FALTA_COMPROBAR")
    r = bien(cliente.post(url, headers=v.h, json={**cuerpo, "es_la_persona": True}))
    assert r["estado"] == "aplicado" and r["autoexclusion"].startswith("CLV-AE-")
    assert control(cliente, m.laura)["estado"] == "autoexclusion"
    error(cliente.post(url, headers=v.h, json={**cuerpo, "es_la_persona": True}), 409, "PEDIDO_CERRADO")
    fila = bien(cliente.get(f"{J}/autoexclusiones", headers=v.h))["items"][0]
    assert fila["origen_texto"] == "La aplicó soporte, a pedido"


def test_lo_que_pide_otra_persona_no_frena_a_nadie(cliente, db):
    m, v = mundo(db), _cumplimiento(db)
    nuevo = {
        "usuario": m.laura.u.correo,
        "canal": "telefono",
        "mensaje": "Es mi hermana, ciérrenle.",
        "desde_la_cuenta": False,
    }
    p = bien(cliente.post(f"{J}/pedidos", headers=v.h, json=nuevo), 201)
    assert p["pausa_hasta"] is None and control(cliente, m.laura)["estado"] == "libre"
    nota = {"nota": "Lo pidió un familiar: se le mandó la página de ayuda."}
    assert bien(cliente.post(f"{J}/pedidos/{p['id']}/descarte", headers=v.h, json=nota))["estado"] == "descartado"


def test_el_cobro_tarde_muestra_su_devolucion(cliente, db):
    m, v = mundo(db), _cumplimiento(db)
    r = bien(reservar(cliente, m.rifa, m.laura, [9]))
    ref = bien(cliente.post(f"/reservas/{r['id']}/pagos", json={"medio": "nequi"}, headers=m.laura.h))["referencia"]
    codigo = activar(cliente, m.laura)["autoexclusion"]["codigo"]
    cuerpo, firma = pagos.aviso_simulado(pagos.obtener_pago(db, ref), "aprobado")
    cliente.post("/pasarela/notificaciones", content=cuerpo, headers={"X-Firma-Pasarela": firma})
    x = bien(cliente.get(f"{J}/devoluciones", headers=v.h))["items"][0]
    assert (x["valor"], x["estado"], x["autoexclusion"]) == (80_000, "por_devolver", codigo)
    assert x["devolucion"]["codigo"] and x["pagado_en"] <= x["autoexclusion_en"] <= x["confirmado_en"]
    assert bien(cliente.get(f"{J}/resumen", headers=v.h))["conteos"]["devoluciones"] == 1
    assert bien(cliente.get(f"{J}/autoexclusiones/{codigo}", headers=v.h))["cobro_tarde"]["referencia"] == ref


def _comparten_celular(cliente, db, m) -> Persona:
    otra = Persona(*f.crear_usuario(db, nombres="Luis", apellidos="Restrepo"))
    aparato = {"token": "ExponentPushToken[abc123]", "plataforma": "android"}
    bien(cliente.post("/usuarios/yo/dispositivos", headers=m.laura.h, json=aparato))
    activar(cliente, m.laura)
    bien(cliente.post("/usuarios/yo/dispositivos", headers=otra.h, json=aparato))
    return otra


def test_compartir_celular_no_bloquea_hasta_que_alguien_lo_revise(cliente, db):
    m, v = mundo(db), _cumplimiento(db)
    otra = _comparten_celular(cliente, db, m)
    bien(reservar(cliente, m.rifa, otra, [1]))
    i = bien(cliente.get(f"{J}/intentos", headers=v.h))["items"][0]
    assert (i["coincide"], i["estado"]) == ("celular", "por_revisar")
    nota = {"nota": "Es la misma cédula escrita distinto.", "decision": "misma_persona"}
    error(cliente.post(f"{J}/intentos/{i['id']}/decision", headers=v.h, json=nota), 409, "FALTA_VERIFICAR")
    d = bien(cliente.post(f"{J}/intentos/{i['id']}/verificacion", headers=v.h))
    assert d["otra_cuenta"]["usuario"] == otra.u.codigo and d["documento_leido_en"] is None
    e = error(reservar(cliente, m.rifa, otra, [2]), 403, "VERIFICACION_PEDIDA")
    assert "xclus" not in e["mensaje"]
    aviso = bien(cliente.get("/avisos", headers=otra.h))["items"][0]
    assert aviso["titulo"] == "Confirma tu identidad" and aviso["enlace"]["ruta"] == "/perfil/registro"
    jugador = db.get(DatosJugador, otra.u.id)
    assert jugador is not None
    otra_persona = {"nota": "Su documento es de otra persona.", "decision": "otra_persona"}
    bien(cliente.post(f"{J}/intentos/{i['id']}/decision", headers=v.h, json=otra_persona))
    bien(reservar(cliente, m.rifa, otra, [2]))


def test_si_es_la_misma_persona_la_cubre_en_las_dos_cuentas(cliente, db):
    m, v = mundo(db), _cumplimiento(db)
    otra = _comparten_celular(cliente, db, m)
    i = bien(cliente.get(f"{J}/intentos", headers=v.h))["items"][0]["id"]
    bien(cliente.post(f"{J}/intentos/{i}/verificacion", headers=v.h))
    nota = {"nota": "La foto del documento es de la misma persona.", "decision": "misma_persona"}
    bien(cliente.post(f"{J}/intentos/{i}/decision", headers=v.h, json=nota))
    error(reservar(cliente, m.rifa, otra, [2]), 403, "CUENTA_AUTOEXCLUIDA")
    c = control(cliente, otra)
    assert c["estado"] == "autoexclusion"
    error(cliente.post(f"{CONTROL}/regreso/codigo", headers=otra.h), 409, "AUTOEXCLUSION_DE_OTRA_CUENTA")


def test_las_reglas_se_cambian_en_configuracion_con_rango(cliente, db):
    from app.modulos.aprobaciones.configuracion import validar_valor
    from app.modulos.catalogo.modelos import Parametro

    p = db.scalar(select(Parametro).where(Parametro.clave == "juego_espera_subir_dias"))
    assert validar_valor(p, 10) == 10
    try:
        validar_valor(p, 1)
    except Exception as e:
        assert "de 3 a 30" in str(getattr(e, "mensaje", e))
    else:
        raise AssertionError("Debió rechazar un día de espera")


def test_la_configuracion_dice_que_valores_se_pueden_poner(cliente, db):
    admin = Persona(*f.crear_admin(db))
    parametros = {p["clave"]: p for p in bien(cliente.get("/admin/configuracion", headers=admin.h))["parametros"]}
    assert parametros["juego_espera_subir_dias"]["rango"] == {"cuantos": 1, "desde": 3, "hasta": 30}
    assert parametros["juego_botones_dia_mx"]["rango"]["cuantos"] == 4
    assert parametros["juego_linea_ayuda"]["rango"] is None
    assert parametros["comision_plataforma_pb"]["rango"] is None


def test_los_casos_de_ejemplo_no_se_repiten(db):
    from app.modulos.juego_responsable import semilla
    from app.modulos.juego_responsable.modelos import Autoexclusion

    u, _ = f.crear_usuario(db, ("cumplimiento",), "Valentina", "Ortiz")
    u.usuario_panel = "vortiz"
    db.commit()
    assert "3 autoexclusiones" in semilla.ensayo(db)[0]  # sin rifas en venta no hay cobro tarde
    assert "ya existen" in semilla.ensayo(db)[0]
    assert len(db.scalars(select(Autoexclusion)).all()) == 3
