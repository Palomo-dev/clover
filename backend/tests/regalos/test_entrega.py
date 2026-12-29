"""Del aviso a la confirmación: datos, prueba, plazos, freno, reclamos y lo que resuelve una persona."""

from datetime import timedelta

from sqlalchemy import func, select

from app.core import reloj
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.regalos import entrega
from app.modulos.regalos.lector import Lectura, simulado
from app.modulos.regalos.modelos import FrenoRegalo, Ganador, Prueba
from tests import fabricas as f
from tests.regalos import ayudas as a

EXPLICA = "Se comprobó con el comprobante completo."


def test_recorrido_completo_hasta_cumplido(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(db)
    r = a.elegido(cliente, db, esc)
    codigo = r["codigo"]
    assert [g["estado_texto"] for g in r["ganadores"]] == ["Sin datos", "Sin datos"]
    gid = r["ganadores"][0]["id"]
    datos = f"/rifador/regalos/{codigo}/ganadores/{gid}/datos"
    a.error(cliente.get(datos, headers=esc.rifador.h), 409, "REGALO_SIN_DATOS")
    a.error(a.subir(cliente, esc, codigo, gid), 409, "REGALO_PRUEBA_NO_TOCA")
    _, uno = a.con_datos(cliente, db, esc, r, 0)
    _, dos = a.con_datos(cliente, db, esc, r, 1)
    v = a.bien(cliente.get(datos, headers=esc.rifador.h))
    assert v["datos"] == {"correo": "laura@ejemplo.com"} and v["alias"]
    vistos = select(func.count()).where(EventoAuditoria.accion == "regalo.datos_vistos")
    assert db.scalar(vistos) == 1

    leida = a.bien(cliente.post(datos.replace("datos", "lectura"), headers=esc.rifador.h, json={"archivo_ref": "p1"}))
    assert leida["coincide"] is True and db.scalar(select(func.count()).select_from(Prueba)) == 0
    a.bien(a.subir(cliente, esc, codigo, gid, "p1"), 201)
    a.bien(a.subir(cliente, esc, codigo, r["ganadores"][1]["id"], "p2"), 201)
    a.error(cliente.get(datos, headers=esc.rifador.h), 409, "REGALO_SIN_DATOS")  # ya entregó: no los ve más
    confirmar = f"/regalos/{codigo}/confirmacion"
    for persona in (uno, uno, dos):  # tocar dos veces no cambia nada
        v = a.bien(cliente.post(confirmar, headers=persona.h, json={"mensaje": "Mil gracias", "mostrar": True}))
        assert v["te_salio"]["estado"] == "cumplido"
    r = a.ver(cliente, esc, codigo)
    assert r["estado"] == "cumplido" and all(g["a_tiempo"] for g in r["ganadores"])
    perfil = a.bien(cliente.get("/rifador/perfil-publico", headers=esc.rifador.h))
    assert perfil["regalos"] == {"cumplidos": 2, "total": 2, "texto": "2 de 2 a tiempo"}
    # A los 30 días no queda ningún dato de entrega.
    a.pasar(db, days=29)
    assert a.quien(db, gid).datos is not None
    a.pasar(db, days=2)
    assert a.quien(db, gid).datos is None and a.quien(db, gid).datos_borrados_en is not None


def test_lo_que_pide_mostrar_sale_en_el_canal_cuando_ya_se_recibio(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(db)
    r = a.elegido(cliente, db, esc, cantidad=3)
    codigo, canal = r["codigo"], f"/rifas/{esc.rifa.codigo}/canal"
    gente = [a.con_datos(cliente, db, esc, r, i) for i in range(3)]

    def publicados() -> list[str]:
        c = a.bien(cliente.get(canal, headers=esc.gente[0].h))["id"]
        filas = a.bien(cliente.get(f"/conversaciones/{c}/mensajes", headers=esc.gente[0].h))["items"]
        return [m["texto"] for m in filas if m["titulo"] == "Regalo entregado"]

    for i, (gid, _) in enumerate(gente):
        a.bien(a.subir(cliente, esc, codigo, gid, f"p{i}", mostrar_en_canal=i != 1), 201)
    assert publicados() == []  # enviado no es recibido
    for _, persona in gente[:2]:
        a.bien(cliente.post(f"/regalos/{codigo}/confirmacion", headers=persona.h, json={"mostrar": False}))
    alias = [g["alias"] for g in r["ganadores"]]
    [uno] = publicados()  # el segundo no pidió mostrarse
    assert alias[0] in uno and "Confirmó que lo recibió" in uno and "ejemplo.com" not in uno
    a.pasar(db, days=30)  # el tercero nunca contestó: la prueba ya estaba revisada
    [otro] = [t for t in publicados() if t != uno]
    assert alias[2] in otro and "Clover revisó la prueba" in otro and "Confirmó" not in otro


def test_sin_datos_en_siete_dias_sale_el_que_sigue_en_la_lista(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(db)
    r = a.elegido(cliente, db, esc, cantidad=1)
    gid = r["ganadores"][0]["id"]
    a.pasar(db, days=2)
    assert a.quien(db, gid).avisos_datos == 2
    a.pasar(db, days=3)
    assert a.quien(db, gid).avisos_datos == 3
    a.pasar(db, days=3)
    r = a.ver(cliente, esc, r["codigo"])
    assert [g["estado"] for g in r["ganadores"]] == ["vencido", "por_datos"] and r["ganadores"][1]["suplente"]
    p = a.bien(cliente.get(f"/regalos/{r['codigo']}/prueba"))
    assert p["comprobacion"]["da_lo_mismo"] and len(p["comprobacion"]["puestos"]) == 2
    viejo = esc.persona(a.quien(db, gid).usuario_id)
    ruta = f"/regalos/{r['codigo']}/datos"
    a.error(cliente.put(ruta, headers=viejo.h, json=a.DATOS), 409, "REGALO_DATOS_CERRADOS")
    assert entrega.freno(db, esc.rifador.u.id) is None  # no fue culpa del rifador


def test_si_no_entrega_se_frena_y_solo_una_persona_quita_el_freno(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(db)
    r = a.elegido(cliente, db, esc, cantidad=1)
    gid, persona = a.con_datos(cliente, db, esc, r)
    codigo = r["codigo"]
    a.pasar(db, days=3)
    assert a.quien(db, gid).estado == "por_entregar"  # el último día cuenta completo
    a.pasar(db, days=1)
    a.pasar(db, minutes=1)
    assert a.quien(db, gid).estado == "atrasado" and a.quien(db, gid).recordatorios == 1
    assert db.scalar(select(func.count()).select_from(FrenoRegalo)) == 1
    a.error(cliente.post("/rifador/rifas", headers=esc.rifador.h), 409, "REGALO_ATRASADO")
    a.error(a.programar(cliente, esc), 409, "REGALO_ATRASADO")
    a.pasar(db, days=1)
    a.pasar(db, days=1)
    assert a.quien(db, gid).recordatorios == 3 and a.quien(db, gid).persona_desde is None
    a.pasar(db, days=1)
    cola = a.bien(cliente.get("/admin/regalos", headers=esc.eq.andrea.h))
    assert cola["segmentos"]["por_resolver"] == 1 and cola["items"][0]["por_resolver"][0]["motivo"] == "atrasado"

    url = f"/admin/regalos/{codigo}/ganadores/{gid}"
    plazo = {"hasta": (reloj.ahora() + timedelta(days=2)).isoformat(), "que_dijo": "Dice que lo envía mañana."}
    p = a.bien(cliente.post(f"{url}/ultimo-plazo", headers=esc.eq.andrea.h, json=plazo))
    assert p["ganadores"][0]["persona"] is None
    a.bien(a.subir(cliente, esc, codigo, gid), 201)
    a.bien(cliente.post(f"/regalos/{codigo}/confirmacion", headers=persona.h, json={}))
    assert a.ver(cliente, esc, codigo)["ganadores"][0]["a_tiempo"] is False
    a.error(cliente.post("/rifador/rifas", headers=esc.rifador.h), 409, "REGALO_ATRASADO")  # cumplió, pero tarde
    motivo = {"motivo_codigo": "entrego_tarde", "motivo_detalle": "Entregó y la persona confirmó."}
    freno = f"{url}/freno/levantamiento"
    a.bien(cliente.post(freno, headers=esc.eq.andrea.h, json=motivo))
    a.error(cliente.post(freno, headers=esc.eq.andrea.h, json=motivo), 409, "SIN_FRENO")
    a.pasar(db, days=1)
    a.bien(cliente.post("/rifador/rifas", headers=esc.rifador.h))
    assert entrega.resumen(db, esc.rifador.u.id) == {"cumplidos": 0, "total": 1, "texto": "0 de 1 a tiempo"}


def test_la_prueba_que_no_coincide_la_ve_una_persona(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(db)
    r = a.elegido(cliente, db, esc)
    codigo = r["codigo"]
    gid, persona = a.con_datos(cliente, db, esc, r, 0)
    simulado.fijar("corta.jpg", Lectura(9_500, 10_000, reloj.ahora()))
    v = a.bien(a.subir(cliente, esc, codigo, gid, "corta.jpg"), 201)["ganadores"][0]
    assert v["estado"] == "en_revision"
    mal = [c["texto"] for c in v["pruebas"][0]["chequeos"] if not c["cumplido"]]
    assert mal == ["Leímos $ 10.000 y el regalo es de $ 100.000"]
    url = f"/admin/regalos/{codigo}/ganadores/{gid}/prueba"
    pedir = {"mensaje": "El comprobante dice $ 10.000: súbenos el correcto."}
    a.error(cliente.post(f"{url}/pedido", headers=esc.eq.fiscal.h, json=pedir), 403, "SOLO_LECTURA")
    v = a.bien(cliente.post(f"{url}/pedido", headers=esc.eq.andrea.h, json=pedir))["ganadores"][0]
    assert v["estado"] == "por_entregar" and v["pruebas"][0]["estado"] == "rechazada"
    # Ilegible: una persona la acepta con motivo, y quien ganó todavía confirma.
    simulado.fijar("borrosa.jpg", Lectura(8_499, 100_000, reloj.ahora()))
    a.bien(a.subir(cliente, esc, codigo, gid, "borrosa.jpg"), 201)
    motivo = {"motivo_codigo": "lectura_errada", "motivo_detalle": "Se ve el valor completo."}
    v = a.bien(cliente.post(f"{url}/aceptacion", headers=esc.eq.andrea.h, json=motivo))["ganadores"][0]
    assert v["estado"] == "enviado"
    a.bien(cliente.post(f"/regalos/{codigo}/confirmacion", headers=persona.h, json={}))
    # La misma prueba en otro regalo se frena, y una de antes de la elección tampoco pasa.
    otro, _ = a.con_datos(cliente, db, esc, r, 1)
    simulado.fijar("vieja.jpg", Lectura(9_500, 100_000, reloj.ahora() - timedelta(days=3)))
    lectura = f"/rifador/regalos/{codigo}/ganadores/{otro}/lectura"
    for ref, falla in (("borrosa.jpg", "no_repetida"), ("vieja.jpg", "fecha")):
        c = a.bien(cliente.post(lectura, headers=esc.rifador.h, json={"archivo_ref": ref}))["chequeos"]
        assert falla in [x["codigo"] for x in c if not x["cumplido"]]


def test_no_le_llego_lo_arregla_el_rifador_o_lo_resuelve_clover(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(db)
    r = a.elegido(cliente, db, esc, tipo="producto", descripcion="Casco integral", valor=250_000, cantidad=1)
    codigo = r["codigo"]
    casa = {"autoriza": True, "direccion": "Calle 00 # 00-00, apto. 000", "ciudad": "Medellín", "talla": "M"}
    gid, persona = a.con_datos(cliente, db, esc, r, 0, **casa)
    a.bien(a.subir(cliente, esc, codigo, gid, "guia.jpg"), 201)
    no_llego = f"/regalos/{codigo}/no-llego"
    a.error(cliente.post(no_llego, headers=persona.h, json={"motivo": "otra"}), 422, "MOTIVO_REQUERIDO")
    aviso = {"motivo": "no_veo", "detalle": "La guía dice entregado y no recibí nada."}
    a.bien(cliente.post(no_llego, headers=persona.h, json=aviso))
    ruta = f"/rifador/regalos/{codigo}/ganadores/{gid}"
    a.bien(cliente.post(f"{ruta}/respuesta", headers=esc.rifador.h, json={"texto": "Lo dejaron en la portería."}))
    a.bien(a.subir(cliente, esc, codigo, gid, "guia-2.jpg"), 201)  # lo arregla dentro de los 2 días
    a.bien(cliente.post(no_llego, headers=persona.h, json=aviso))  # y otra vez no: ya entra Clover
    a.error(a.subir(cliente, esc, codigo, gid, "guia-3.jpg"), 409, "REGALO_EN_CLOVER")
    p = a.bien(cliente.get(f"/admin/regalos/{codigo}", headers=esc.eq.fiscal.h))["ganadores"][0]
    assert p["persona"]["motivo"] == "no_llego" and p["datos"] == "Envío a Medellín"
    url = f"/admin/regalos/{codigo}/ganadores/{gid}/resolucion"
    otra = {"respuesta": "entregar_otra_vez", "explicacion": "La guía la firmó otra persona."}
    v = a.bien(cliente.post(url, headers=esc.eq.andrea.h, json=otra))["ganadores"][0]
    assert v["estado"] == "por_entregar" and v["reclamo"]["motivo"] == "no_veo"
    a.error(cliente.post(url, headers=esc.eq.andrea.h, json=otra), 409, "REGALO_YA_RESUELTO")
    a.bien(a.subir(cliente, esc, codigo, gid, "guia-4.jpg"), 201)
    a.bien(cliente.post(no_llego, headers=persona.h, json=aviso))
    si = {"respuesta": "si_se_entrego", "explicacion": EXPLICA}
    v = a.bien(cliente.post(url, headers=esc.eq.andrea.h, json=si))
    assert v["estado"] == "cumplido" and v["ganadores"][0]["cerrado_por"] == "persona"
    mio = a.bien(cliente.get(f"/regalos/{codigo}", headers=persona.h))["te_salio"]
    assert mio["respuesta_de_clover"] == EXPLICA


def test_si_no_lo_arregla_en_dos_dias_o_no_contesta(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(db)
    r = a.elegido(cliente, db, esc)
    codigo = r["codigo"]
    uno, persona = a.con_datos(cliente, db, esc, r, 0)
    dos, _ = a.con_datos(cliente, db, esc, r, 1)
    a.bien(a.subir(cliente, esc, codigo, uno, "x1"), 201)
    a.bien(a.subir(cliente, esc, codigo, dos, "x2"), 201)
    a.bien(cliente.post(f"/regalos/{codigo}/no-llego", headers=persona.h, json={"motivo": "llego_menos"}))
    a.pasar(db, days=1, hours=23)
    assert a.quien(db, uno).persona_desde is None
    a.pasar(db, hours=2)
    assert a.quien(db, uno).persona_motivo == "no_llego"
    a.pasar(db, days=6)  # la otra persona no contestó y su prueba coincidía
    assert (a.quien(db, dos).estado, a.quien(db, dos).cerrado_por) == ("cumplido", "sistema")
    assert a.ver(cliente, esc, codigo)["estado"] == "entregando"


def test_la_sancion_la_propone_uno_y_la_aprueba_otro(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(db)
    r = a.elegido(cliente, db, esc, cantidad=1)
    gid, _ = a.con_datos(cliente, db, esc, r)
    url = f"/admin/regalos/{r['codigo']}/ganadores/{gid}/sancion"
    cuerpo = {"tipo": "suspension", "motivo_codigo": "no_entrego", "motivo_detalle": "Van varios días y no responde."}
    a.error(cliente.post(url, headers=esc.eq.daniel.h, json=cuerpo), 409, "REGALO_NO_ATRASADO")
    a.pasar(db, days=5)
    ap = a.bien(cliente.post(url, headers=esc.eq.daniel.h, json=cuerpo), 201)["codigo"]
    aprobar = f"/admin/aprobaciones/{ap}/aprobacion"
    assert cliente.post(aprobar, headers=esc.eq.daniel.h, json={}).status_code == 409
    otra = a.Persona(*f.crear_usuario(db, ("superadministrador",), "Lucía", "Pardo"))
    a.bien(cliente.post(aprobar, headers=otra.h, json={}))
    a.error(cliente.post("/rifador/rifas", headers=esc.rifador.h), 403, "CUENTA_SUSPENDIDA")


def test_permisos_y_datos_ajenos(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(db)
    r = a.elegido(cliente, db, esc)
    codigo = r["codigo"]
    gid, persona = a.con_datos(cliente, db, esc, r)
    ajeno = a.Persona(*f.crear_rifador(db))
    ruta = f"/rifador/regalos/{codigo}/ganadores/{gid}"
    a.error(cliente.get(f"{ruta}/datos", headers=ajeno.h), 404, "REGALO_NO_ENCONTRADO")
    assert cliente.get(f"{ruta}/datos", headers=persona.h).status_code == 403
    assert cliente.get("/admin/regalos", headers=persona.h).status_code == 403
    ganaron = {str(a.quien(db, g["id"]).usuario_id) for g in r["ganadores"]}
    otro = next(p for p in esc.gente if str(p.u.id) not in ganaron)
    a.error(cliente.put(f"/regalos/{codigo}/datos", headers=otro.h, json=a.DATOS), 404, "GANADOR_NO_ENCONTRADO")
    archivo = f"/regalos/{codigo}/ganadores/{gid}/archivo"
    a.error(cliente.get(archivo, headers=otro.h), 404, "ARCHIVO_NO_ENCONTRADO")
    sin = {"correo": "laura@ejemplo.com", "autoriza": False}
    a.error(cliente.put(f"/regalos/{codigo}/datos", headers=persona.h, json=sin), 422, "REGALO_DATOS")
    motivo = {"motivo_codigo": "otro", "motivo_detalle": "Ya no se puede detener."}
    detener = f"/admin/regalos/{codigo}/detencion"
    a.error(cliente.post(detener, headers=esc.eq.andrea.h, json=motivo), 409, "REGALO_YA_ELEGIDO")
    m = a.bien(cliente.get("/admin/regalos/metricas", headers=esc.eq.fiscal.h))
    assert m["regalos"] == 1 and m["personas"] == 2
    assert db.scalar(select(func.count()).select_from(Ganador)) == 2


def test_clover_detiene_un_regalo_programado(cliente, db) -> None:  # type: ignore[no-untyped-def]
    esc = a.escenario(db)
    codigo = a.bien(a.programar(cliente, esc), 201)["codigo"]
    motivo = {"motivo_codigo": "datos_enganosos", "motivo_detalle": "El bono no existe en esa tienda."}
    v = a.bien(cliente.post(f"/admin/regalos/{codigo}/detencion", headers=esc.eq.andrea.h, json=motivo))
    assert v["estado"] == "cancelado" and "no existe" in v["cancelado"]["motivo"]
    mio = a.bien(cliente.get(f"/regalos/{codigo}", headers=esc.gente[0].h))
    assert mio["cancelado"] is True and "motivo" not in str(mio)
