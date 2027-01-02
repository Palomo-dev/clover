"""El rifador en vivo: quién puede, comentarios, señal que se va, cierres, avisos, reportes y corte."""

import json
from collections.abc import Iterator
from datetime import timedelta
from typing import Any

import pytest
from sqlalchemy import select

from app.core import reloj
from app.modulos.auditoria.modelos import EventoAuditoria
from app.modulos.avisos import difusiones
from app.modulos.avisos.modelos import Aviso
from app.modulos.en_vivo import estudio, servicio, trabajos, vistas
from app.modulos.en_vivo.modelos import EnVivo, EstadoVivo, Presencia
from app.modulos.rifas.modelos import EstadoRifa
from app.modulos.social_contenido.modelos import Seguimiento
from app.modulos.transparencia.adaptadores import ErrorAdaptador
from tests import fabricas as f
from tests.dinero_entrega.ayudas import Persona
from tests.regalos.ayudas import error


def bien(r) -> Any:  # type: ignore[no-untyped-def]
    assert r.status_code in (200, 201, 204), r.text
    return r.json() if r.content else None


class Doble(estudio.EstudioSimulado):
    """Cuenta lo que se le pide y puede fallar."""

    es_real = True

    def __init__(self) -> None:
        self.hecho: list[str] = []
        self.falla: str | None = None
        self.listo: dict[str, Any] | None = None
        self.cambio: dict[str, Any] = {}
        self.cerrado: dict[str, Any] = {}
        self.propio = {"video": "https://propio.test/c1", "llega": True}
        self.pulsos: list[dict[str, Any]] = []
        self.quedan: list[str] = []  # lo que no se deja borrar

    def _paso(self, nombre: str) -> None:
        self.hecho.append(nombre)
        if self.falla == nombre:
            raise ErrorAdaptador("no respondió")

    def abrir(self) -> dict[str, Any]:
        self._paso("abrir")
        return super().abrir()

    def salir(self, datos: dict[str, Any], minutos: int) -> dict[str, Any]:
        self._paso("salir")
        return {**datos, "senal": "s1", "ver": "v1", "transmision": "t1"}

    def cuidar(self, datos: dict[str, Any]) -> dict[str, Any]:
        self._paso("cuidar")
        return {"llega": True}

    def volver(self, datos: dict[str, Any]) -> dict[str, Any]:
        return self.cambio

    def cerrar(self, datos: dict[str, Any]) -> None:
        self._paso("cerrar")
        self.cerrado = datos

    def cortar(self, datos: dict[str, Any]) -> None:
        self._paso("cortar")
        self.cerrado = datos

    def caminos(self, datos: dict[str, Any]) -> dict[str, dict[str, Any] | None]:
        return {**super().caminos(datos), "propio": self.propio if datos.get("propio") else None}

    def pulso(self, datos: dict[str, Any], contenido: dict[str, Any]) -> bool:
        self._paso("pulso")
        self.pulsos.append(json.loads(json.dumps(contenido)))  # tiene que poder escribirse en un archivo
        return True

    def video(self, datos: dict[str, Any]) -> str | None:
        return f"https://video.test/{datos['ver']}.m3u8" if datos.get("ver") else None

    def grabacion(self, datos: dict[str, Any], ya: bool = False) -> dict[str, Any] | None:
        self.hecho.append(f"grabacion ya={ya}")
        return self.listo

    def borrar(self, archivos: list[str]) -> list[str]:
        self.hecho.append(f"borrar {archivos}")
        return self.quedan


@pytest.fixture
def video() -> Iterator[Doble]:
    d = Doble()
    estudio.usar(d)
    vistas._pulsos.clear()
    yield d
    estudio.usar(None)


@pytest.fixture
def rifador(db) -> Persona:  # type: ignore[no-untyped-def]
    return Persona(*f.crear_rifador(db))


@pytest.fixture
def rifa(db, rifador):  # type: ignore[no-untyped-def]
    return f.crear_rifa(db, rifador.u)


@pytest.fixture
def laura(db) -> Persona:  # type: ignore[no-untyped-def]
    return Persona(*f.crear_usuario(db))


def mio(rifa) -> str:  # type: ignore[no-untyped-def]
    return f"/rifador/rifas/{rifa.codigo}/en-vivo"


def pub(rifa) -> str:  # type: ignore[no-untyped-def]
    return f"/rifas/{rifa.codigo}/en-vivo"


def al_aire(cliente, rifa, r: Persona, avisar: bool = True) -> dict[str, Any]:  # type: ignore[no-untyped-def]
    bien(cliente.post(f"{mio(rifa)}/sala", headers=r.h))
    return bien(cliente.post(f"{mio(rifa)}/salir", headers=r.h, json={"avisar": avisar}))


def pulso(cliente, rifa) -> dict[str, Any]:  # type: ignore[no-untyped-def]
    vistas._pulsos.clear()
    return bien(cliente.get(f"{pub(rifa)}/pulso"))


def uno(db) -> EnVivo:  # type: ignore[no-untyped-def]
    db.expire_all()
    return db.scalars(select(EnVivo).order_by(EnVivo.creado_en.desc())).first()


def comentar(cliente, rifa, p: Persona, texto: str, **k: Any):  # type: ignore[no-untyped-def]
    return cliente.post(f"{pub(rifa)}/comentarios", headers=p.h, json={"texto": texto, **k})


def test_de_la_prueba_a_terminar(cliente, db, video, rifador, rifa, laura):
    antes = bien(cliente.get(mio(rifa), headers=rifador.h))
    assert antes["puede"] and antes["estado"] == "nada"
    bien(cliente.post(f"{mio(rifa)}/sala", headers=rifador.h))
    # En la prueba nadie más lo ve.
    assert not bien(cliente.get(pub(rifa)))["ahora"]["en_vivo"] and bien(cliente.get("/en-vivos"))["ahora"] == []
    bien(cliente.post(f"{mio(rifa)}/sala", headers=rifador.h))
    assert video.hecho == ["abrir"]  # volver a entrar usa la misma sala
    assert bien(cliente.post(f"{mio(rifa)}/salir", headers=rifador.h, json={}))["estado"] == "en_vivo"
    p = bien(cliente.get(pub(rifa), headers=laura.h))
    assert p["ahora"]["en_vivo"] and p["ahora"]["video"] == "https://video.test/v1.m3u8"
    assert p["mio"] == {
        "sigue": False,
        "me_gusta": False,
        "recordar": False,
        "puede_comentar": True,
        "es_mio": False,
    }
    assert bien(cliente.get("/en-vivos"))["ahora"][0]["rifa"]["codigo"] == rifa.codigo
    bien(cliente.post(f"{pub(rifa)}/presencia", json={"sesion": "5f0c7f2e-9c39-4c1e-8d53-0f3a51a2b111"}))
    bien(comentar(cliente, rifa, laura, "¿La moto se entrega con papeles?"))
    assert bien(cliente.put(f"{pub(rifa)}/me-gusta", headers=laura.h)) == {"me_gusta": 1}
    assert bien(cliente.put(f"{pub(rifa)}/me-gusta", headers=laura.h)) == {"me_gusta": 1}
    f.vender(db, rifa, [7, 8], laura.u)
    db.add(Seguimiento(seguidor_id=laura.u.id, seguido_id=rifador.u.id, creado_en=reloj.ahora()))
    db.commit()
    ahora = pulso(cliente, rifa)
    assert (ahora["conectados"], ahora["me_gusta"], ahora["vendidos"]) == (1, 1, 2)
    fin = bien(cliente.post(f"{mio(rifa)}/terminar", headers=rifador.h))["ultimo"]
    cifras = fin["cifras"]
    assert (cifras["boletos"], cifras["seguidores_nuevos"], cifras["personas"]) == (2, 1, 1)
    assert cifras["preguntas_sin_responder"] == 1 and fin["fin_motivo"] == "rifador"
    assert video.hecho[-1] == "cerrar" and db.scalars(select(Presencia)).all() == []
    assert pulso(cliente, rifa) == {"en_vivo": False, "estado": "terminado", "comentarios": []}
    error(comentar(cliente, rifa, laura, "hola"), 409, "EN_VIVO_CERRADO")
    f.ir_a(reloj.ahora() + timedelta(hours=25))
    assert pulso(cliente, rifa)["estado"] == "nada"  # al otro día ya no es noticia


def test_quien_no_puede_salir(cliente, db, video, rifa, rifador, laura):
    otro = Persona(*f.crear_rifador(db, "Hogar Bogotá", verificado=False))
    suya = f.crear_rifa(db, otro.u)
    error(cliente.post(f"{mio(suya)}/sala", headers=otro.h), 409, "IDENTIDAD_SIN_VERIFICAR")
    error(cliente.post(f"{mio(rifa)}/sala", headers=otro.h), 404, "RIFA_NO_ENCONTRADA")
    assert cliente.post(f"{mio(rifa)}/sala", headers=laura.h).status_code == 403
    rifa.estado = EstadoRifa.VENTAS_CERRADAS
    db.commit()
    error(cliente.post(f"{mio(rifa)}/sala", headers=rifador.h), 409, "RIFA_NO_EN_VENTA")
    assert video.hecho == []


def test_uno_solo_a_la_vez(cliente, db, video, rifador, rifa):
    al_aire(cliente, rifa, rifador)
    otra = f.crear_rifa(db, rifador.u, nombre="Nevera")
    error(cliente.post(f"{mio(otra)}/sala", headers=rifador.h), 409, "YA_ESTAS_EN_VIVO")
    error(cliente.post(f"{mio(rifa)}/salir", headers=rifador.h, json={}), 409, "EN_VIVO_CERRADO")


def test_si_el_video_no_responde_se_puede_volver_a_intentar(cliente, db, video, rifador, rifa):
    video.falla = "abrir"
    error(cliente.post(f"{mio(rifa)}/sala", headers=rifador.h), 503, "VIDEO_NO_DISPONIBLE")
    video.falla = "salir"
    bien(cliente.post(f"{mio(rifa)}/sala", headers=rifador.h))
    error(cliente.post(f"{mio(rifa)}/salir", headers=rifador.h, json={}), 503, "VIDEO_NO_DISPONIBLE")
    assert uno(db).estado == EstadoVivo.EN_PRUEBA
    video.falla = None
    assert bien(cliente.post(f"{mio(rifa)}/salir", headers=rifador.h, json={}))["estado"] == "en_vivo"
    # Al terminar tampoco se queda prendido si justo falla: el trabajo lo apaga.
    video.falla = "cerrar"
    bien(cliente.post(f"{mio(rifa)}/terminar", headers=rifador.h))
    video.falla = None
    antes = video.hecho.count("cerrar")
    assert trabajos.vigilar(db) == 1 and trabajos.vigilar(db) == 0 and video.hecho.count("cerrar") == antes + 1


def test_se_va_la_senal_y_vuelve_o_se_cierra(cliente, db, video, rifador, rifa):
    al_aire(cliente, rifa, rifador)
    f.ir_a(reloj.ahora() + timedelta(seconds=40))
    assert pulso(cliente, rifa)["estado"] == "reconectando"
    trabajos.vigilar(db)
    assert "cuidar" not in video.hecho  # sin cámara no se vuelve a prender nada
    bien(cliente.post(f"{mio(rifa)}/sala", headers=rifador.h))  # vuelve a la misma sala
    assert bien(cliente.post(f"{mio(rifa)}/latido", headers=rifador.h))["segundos_restantes"] in range(3540, 3561)
    assert pulso(cliente, rifa)["estado"] == "en_vivo"
    trabajos.vigilar(db)
    assert pulso(cliente, rifa)["llega_video"]
    f.ir_a(reloj.ahora() + timedelta(seconds=121))
    trabajos.vigilar(db)
    assert (uno(db).estado, uno(db).fin_motivo) == ("terminado", "sin_senal")
    assert bien(cliente.post(f"{mio(rifa)}/latido", headers=rifador.h))["fin_motivo"] == "sin_senal"


def test_si_la_sala_se_pierde_vuelve_por_la_otra_sin_perder_la_senal(cliente, db, video, rifador, rifa):
    al_aire(cliente, rifa, rifador)
    f.ir_a(reloj.ahora() + timedelta(seconds=40))
    video.cambio = {"sala": "v-otra", "donde": "repuesto", "transmision": ""}
    bien(cliente.post(f"{mio(rifa)}/sala", headers=rifador.h))
    datos = uno(db).estudio
    assert (datos["sala"], datos["donde"], datos["senal"], datos["ver"]) == ("v-otra", "repuesto", "s1", "v1")
    # La mezcla empieza en la sala nueva de una vez, sin esperar al trabajo.
    assert video.hecho[-1] == "cuidar" and datos["llega"] and "saliendo" not in datos
    bien(cliente.post(f"{mio(rifa)}/latido", headers=rifador.h))
    assert pulso(cliente, rifa)["estado"] == "en_vivo"
    # Si justo falla, el permiso sale igual y el trabajo la empieza después.
    video.falla = "cuidar"
    assert cliente.post(f"{mio(rifa)}/sala", headers=rifador.h).status_code == 200
    video.falla = None
    trabajos.vigilar(db)
    assert video.hecho[-1] == "cuidar" and uno(db).estudio["llega"]


def test_mientras_no_llega_el_video_lo_mira_cada_latido(cliente, db, video, rifador, rifa):
    """Así la gente lo ve apenas llega, sin esperar los 30 segundos del trabajo."""
    al_aire(cliente, rifa, rifador)
    assert not pulso(cliente, rifa)["llega_video"]
    bien(cliente.post(f"{mio(rifa)}/latido", headers=rifador.h))
    assert pulso(cliente, rifa)["llega_video"] and "saliendo" not in uno(db).estudio
    bien(cliente.post(f"{mio(rifa)}/latido", headers=rifador.h))
    assert video.hecho.count("cuidar") == 1  # ya llegó: de ahí en adelante, solo el trabajo


def test_el_trabajo_no_pisa_la_sala_nueva(cliente, db, video, rifador, rifa, monkeypatch):
    """El trabajo se demoró mirando la sala vieja, y el rifador ya pasó a otra."""
    al_aire(cliente, rifa, rifador)
    antes = uno(db).estudio["sala"]

    def cuidar(datos: dict[str, Any]) -> dict[str, Any]:
        monkeypatch.setattr(video, "cuidar", lambda _d: {"llega": True})
        video.cambio = {"sala": "v-otra", "transmision": ""}
        bien(cliente.post(f"{mio(rifa)}/sala", headers=rifador.h))
        assert uno(db).estudio["sala"] == antes  # mientras uno mira, nadie más la cambia
        f.ir_a(reloj.ahora() + timedelta(seconds=41))
        bien(cliente.post(f"{mio(rifa)}/sala", headers=rifador.h))
        return {"sala": "v-tarde", "donde": "repuesto", "transmision": "t-tarde"}

    monkeypatch.setattr(video, "cuidar", cuidar)
    trabajos.vigilar(db)
    assert uno(db).estudio["sala"] == "v-otra" and uno(db).estudio["transmision"] == ""
    assert video.cerrado == {"sala": "v-tarde", "donde": "repuesto", "transmision": "t-tarde"}  # sin la señal


def test_si_lo_cortan_mientras_arranca_otra_senal_esa_tambien_se_corta(cliente, db, video, rifador, rifa, monkeypatch):
    al_aire(cliente, rifa, rifador)
    ana = Persona(*f.crear_admin(db, "Ana"))
    corte = {"motivo_codigo": "pago_por_fuera", "motivo_detalle": "Mostró una cuenta"}
    cortados: list[dict[str, Any]] = []
    falla = [False]

    def cortar(datos: dict[str, Any]) -> None:
        cortados.append(datos)
        if falla[0]:
            raise ErrorAdaptador("no respondió")

    def cuidar(_datos: dict[str, Any]) -> dict[str, Any]:
        bien(cliente.post(f"/admin/en-vivos/{uno(db).id}/corte", headers=ana.h, json=corte))
        falla[0] = True  # y justo ahora el empaque no responde
        return {"llega": False, "propias": ["p2"], "propio": {"id": "p2", "ver": "x", "mezcla": "EG_2"}}

    monkeypatch.setattr(video, "cortar", cortar)
    monkeypatch.setattr(video, "cuidar", cuidar)
    trabajos.vigilar(db)
    assert cortados[1] == {"propias": ["p2"], "propio": {"mezcla": "EG_2"}}
    assert "cerrado" not in uno(db).estudio and uno(db).estudio["propias"] == ["p2"]  # queda pendiente
    falla[0] = False
    trabajos.vigilar(db)
    assert cortados[-1]["propias"] == ["p2"] and uno(db).estudio["cerrado"]


def test_a_quien_se_le_vencio_la_marca_no_pisa_al_otro(cliente, db, video, rifador, rifa, monkeypatch):
    """Dos procesos arreglando lo mismo: el primero se demoró más que su marca y otro la tomó."""
    al_aire(cliente, rifa, rifador)
    ev_id, turno = uno(db).id, []

    def cuidar(_datos: dict[str, Any]) -> dict[str, Any]:
        turno.append(1)
        if len(turno) == 1:
            f.ir_a(reloj.ahora() + timedelta(seconds=41))
            bien(cliente.post(f"{mio(rifa)}/latido", headers=rifador.h))  # este toma la marca
            return {"transmision": "t-tarde", "llega": False}
        ajena = uno(db).estudio["saliendo"]
        servicio.adoptar(db, ev_id, {"sala": uno(db).estudio["sala"]}, {"transmision": "t-x"}, "no es mía")
        assert uno(db).estudio["saliendo"] == ajena and uno(db).estudio["transmision"] == "t1"
        return {"transmision": "t-bueno", "llega": True}

    monkeypatch.setattr(video, "cuidar", cuidar)
    servicio.mirar_video(db, ev_id)
    datos = uno(db).estudio
    assert datos["transmision"] == "t-bueno" and "saliendo" not in datos
    assert video.cerrado == {"transmision": "t-tarde"}  # apaga solo lo suyo: la sala es la que se está usando


def test_si_no_logra_entrar_se_cuenta_hasta_el_primer_latido(cliente, db, video, rifador, rifa):
    bien(cliente.post(f"{mio(rifa)}/sala", headers=rifador.h))
    video.cambio = {"entradas": 1}
    bien(cliente.post(f"{mio(rifa)}/sala", headers=rifador.h))
    assert uno(db).estudio["entradas"] == 1 and "cuidar" not in video.hecho
    bien(cliente.post(f"{mio(rifa)}/latido", headers=rifador.h))
    assert uno(db).estudio["entradas"] == 0


def test_se_cierra_al_completar_el_tiempo_o_si_la_rifa_se_cancela(cliente, db, video, rifador, rifa):
    al_aire(cliente, rifa, rifador)
    f.ir_a(reloj.ahora() + timedelta(minutes=61))
    bien(cliente.post(f"{mio(rifa)}/latido", headers=rifador.h))
    trabajos.vigilar(db)
    assert uno(db).fin_motivo == "tiempo"
    al_aire(cliente, rifa, rifador)
    rifa.estado = EstadoRifa.CANCELADA
    db.commit()
    trabajos.vigilar(db)
    assert uno(db).fin_motivo == "rifa"


def test_la_prueba_abandonada_se_apaga_y_lo_programado_sigue(cliente, db, video, rifador, rifa):
    para = reloj.ahora() + timedelta(hours=2)
    bien(cliente.put(f"{mio(rifa)}/programado", headers=rifador.h, json={"para": para.isoformat()}))
    bien(cliente.post(f"{mio(rifa)}/sala", headers=rifador.h))
    f.ir_a(reloj.ahora() + timedelta(minutes=3))
    trabajos.vigilar(db)
    assert uno(db).estado == EstadoVivo.PROGRAMADO and uno(db).estudio == {} and video.hecho == ["abrir", "cerrar"]
    f.ir_a(para + timedelta(minutes=31))
    trabajos.vigilar(db)
    assert uno(db).estado == EstadoVivo.CANCELADO and bien(cliente.get("/en-vivos"))["proximos"] == []


def test_programarlo_avisa_a_quien_sigue_y_a_quien_pidio_recordatorio(cliente, db, video, rifador, rifa, laura):
    sigue = Persona(*f.crear_usuario(db))
    db.add(Seguimiento(seguidor_id=sigue.u.id, seguido_id=rifador.u.id, creado_en=reloj.ahora()))
    db.commit()
    programar = lambda d: cliente.put(  # noqa: E731
        f"{mio(rifa)}/programado", headers=rifador.h, json={"para": (reloj.ahora() + d).isoformat()}
    )
    error(programar(timedelta(minutes=5)), 422, "HORA_MUY_PRONTO")
    error(programar(timedelta(days=60)), 422, "FECHA_MUY_LEJOS")
    assert bien(programar(timedelta(hours=3)))["estado"] == "programado"
    bien(cliente.put(f"{pub(rifa)}/recordatorio", headers=laura.h))
    assert bien(cliente.get(pub(rifa), headers=laura.h))["mio"]["recordar"]
    assert ["recordar" in x for x in bien(cliente.get("/en-vivos"))["proximos"]] == [False]
    assert [bien(cliente.get("/en-vivos", headers=p.h))["proximos"][0]["recordar"] for p in (laura, sigue)] == [
        True,
        False,
    ]

    def tipos(p: Persona) -> list[tuple[str, str]]:
        difusiones.repartir(db)
        return [
            (a.tipo, a.titulo.split(" sale ")[-1].split(" está ")[-1])
            for a in db.scalars(select(Aviso).where(Aviso.usuario_id == p.u.id).order_by(Aviso.creado_en))
        ]

    assert len(tipos(sigue)) == 1 and tipos(laura) == []
    f.ir_a(uno(db).programado_para - timedelta(minutes=9))
    trabajos.vigilar(db)
    trabajos.vigilar(db)
    assert tipos(laura) == [("en_vivo_recordado", "en vivo en unos minutos")] and len(tipos(sigue)) == 2
    al_aire(cliente, rifa, rifador)
    assert tipos(laura)[-1] == ("en_vivo_recordado", "en vivo") and tipos(sigue)[-1] == ("en_vivo", "en vivo")
    aviso = db.scalars(select(Aviso).where(Aviso.usuario_id == laura.u.id)).first()
    assert aviso.enlace["ruta"] == f"/rifas/{rifa.codigo}/en-vivo"
    # Termina y vuelve a salir el mismo día: no avisa otra vez.
    bien(cliente.post(f"{mio(rifa)}/terminar", headers=rifador.h))
    al_aire(cliente, rifa, rifador)
    assert len(tipos(sigue)) == 3


def test_comentarios(cliente, db, video, rifador, rifa, laura):
    al_aire(cliente, rifa, rifador)
    camilo = Persona(*f.crear_usuario(db))
    pregunta = bien(comentar(cliente, rifa, laura, "  ¿Tiene   papeles? "))["id"]
    for malo in ("llámame al 300 123 4567", "entra a bit.ly/abc", "mira www.otrarifa.co", "sorteos.com"):
        error(comentar(cliente, rifa, laura, malo), 422, "COMENTARIO_CON_CONTACTO")
    error(comentar(cliente, rifa, laura, "   "), 422, "COMENTARIO_VACIO")
    error(comentar(cliente, rifa, laura, "a" * 201), 422, "COMENTARIO_LARGO")
    assert cliente.post(f"{pub(rifa)}/comentarios", json={"texto": "hola"}).status_code == 401
    bien(comentar(cliente, rifa, rifador, "Sí, a tu nombre", responde_a=pregunta))
    filas = pulso(cliente, rifa)["comentarios"]
    assert [(c["texto"], c["autor"], c["responde_a"]) for c in filas] == [
        ("¿Tiene papeles?", "comprador", None),
        ("Sí, a tu nombre", "rifador", pregunta),
    ]
    assert laura.u.nombres not in str(filas) and laura.u.apellidos not in str(filas)
    bien(cliente.put(f"{mio(rifa)}/fijado", headers=rifador.h, json={"comentario_id": pregunta}))
    assert pulso(cliente, rifa)["fijado"] == pregunta and pulso(cliente, rifa)["en_venta"] is True
    # Nadie quita lo de otro; el rifador sí.
    assert cliente.delete(f"{pub(rifa)}/comentarios/{pregunta}", headers=camilo.h).status_code == 404
    bien(cliente.delete(f"{pub(rifa)}/comentarios/{pregunta}", headers=rifador.h))
    assert pulso(cliente, rifa)["fijado"] is None and len(pulso(cliente, rifa)["comentarios"]) == 1
    de_camilo = bien(comentar(cliente, rifa, camilo, "eso es falso"))["id"]
    bien(cliente.post(f"{mio(rifa)}/comentarios/{de_camilo}/callar", headers=rifador.h))
    assert len(pulso(cliente, rifa)["comentarios"]) == 1
    error(comentar(cliente, rifa, camilo, "otra vez"), 403, "NO_PUEDES_COMENTAR")
    assert not bien(cliente.get(pub(rifa), headers=camilo.h))["mio"]["puede_comentar"]
    bien(comentar(cliente, rifa, laura, "sigo aquí"))


def test_reportes_y_corte_con_motivo(cliente, db, video, rifador, rifa, laura):
    al_aire(cliente, rifa, rifador)
    reporte = {"motivo": "pago_por_fuera", "detalle": "Dio una cuenta"}
    error(cliente.post(f"{pub(rifa)}/reportes", headers=laura.h, json={"motivo": "x"}), 422, "MOTIVO_INVALIDO")
    for _ in range(2):
        bien(cliente.post(f"{pub(rifa)}/reportes", headers=laura.h, json=reporte))
    ana, beto = (Persona(*f.crear_admin(db, n)) for n in ("Ana", "Beto"))
    fila = bien(cliente.get("/admin/en-vivos", headers=ana.h))["items"][0]
    assert fila["reportes_abiertos"] == 1
    uno_ = f"/admin/en-vivos/{fila['id']}"
    detalle = bien(cliente.get(uno_, headers=ana.h))
    assert detalle["reportes"][0]["detalle"] == "Dio una cuenta" and detalle["video"] and detalle["se_puede_cortar"]
    assert cliente.get(uno_, headers=laura.h).status_code == 403
    error(cliente.post(f"{uno_}/corte", headers=ana.h, json={}), 422, "MOTIVO_REQUERIDO")
    error(cliente.post(f"{uno_}/corte", headers=ana.h, json={"motivo_codigo": "otro"}), 422, "MOTIVO_REQUERIDO")
    malo = bien(comentar(cliente, rifa, laura, "qué feo"))["id"]
    bien(cliente.post(f"{pub(rifa)}/reportes", headers=rifador.h, json={"motivo": "ofende", "comentario_id": malo}))
    r = bien(cliente.post(f"{uno_}/comentarios", headers=ana.h, json={"texto": "Solo se paga dentro de Clover."}))
    assert (r["comentarios"][-1]["autor"], r["comentarios"][-1]["alias"]) == ("clover", "Clover")
    r = bien(cliente.delete(f"{uno_}/comentarios/{malo}", headers=ana.h))
    assert r["reportes_abiertos"] == 1 and [c["autor"] for c in pulso(cliente, rifa)["comentarios"]] == ["clover"]
    corte = {"motivo_codigo": "pago_por_fuera", "motivo_detalle": "Mostró una cuenta bancaria"}
    r = bien(cliente.post(f"{uno_}/corte", headers=ana.h, json=corte))
    assert (
        r["estado"] == "cortado"
        and {x["estado"] for x in r["reportes"]} == {"con_corte"}
        and video.hecho[-1] == "cortar"
    )
    # El panel dice quién cortó, y a esa persona no le ofrece levantarlo.
    assert r["resumen"]["corte"]["por"]["codigo"] == ana.u.codigo and not r["se_puede_levantar"]
    assert bien(cliente.get(uno_, headers=beto.h))["se_puede_levantar"]
    assert {x["comentario_id"] for x in r["reportes"]} >= {malo}
    error(cliente.post(f"{uno_}/corte", headers=ana.h, json=corte), 409, "EN_VIVO_CERRADO")
    # El rifador sabe por qué, y no puede volver hasta que otra persona lo revise.
    assert bien(cliente.post(f"{mio(rifa)}/latido", headers=rifador.h))["estado"] == "cortado"
    ultimo = bien(cliente.get(mio(rifa), headers=rifador.h))
    assert ultimo["ultimo"]["corte"]["detalle"] == "Mostró una cuenta bancaria"
    assert "por" not in ultimo["ultimo"]["corte"]  # al rifador no se le dice quién fue
    assert ultimo["por_que_no"]["codigo"] == "EN_VIVO_CORTADO"
    aviso = db.scalars(select(Aviso).where(Aviso.usuario_id == rifador.u.id)).one()
    assert "Pide que le paguen por fuera" in aviso.detalle
    assert cliente.post(f"{uno_}/levantar", headers=ana.h).status_code == 403
    bien(cliente.post(f"{uno_}/levantar", headers=beto.h))
    assert bien(cliente.get(mio(rifa), headers=rifador.h))["puede"]
    acciones = set(db.scalars(select(EventoAuditoria.accion).where(EventoAuditoria.accion.like("en_vivo.%"))))
    assert {"en_vivo.al_aire", "en_vivo.cortado", "en_vivo.corte_levantado"} <= acciones


def test_si_el_corte_falla_se_insiste_y_la_grabacion_espera(cliente, db, video, rifador, rifa):
    """Mientras el enlace viejo abra, la grabación no toma ese enlace."""
    al_aire(cliente, rifa, rifador)
    ana = Persona(*f.crear_admin(db, "Ana"))
    video.falla, video.listo = "cortar", {"video": "https://video.test/g", "archivos": ["a1"]}
    corte = {"motivo_codigo": "pago_por_fuera", "motivo_detalle": "Mostró una cuenta"}
    bien(cliente.post(f"/admin/en-vivos/{uno(db).id}/corte", headers=ana.h, json=corte))
    assert trabajos.guardar_grabaciones(db) == 0 and uno(db).grabacion["estado"] == "procesando"
    video.falla = None
    assert trabajos.vigilar(db) == 1 and video.hecho.count("cortar") == 2 and "cerrar" not in video.hecho
    assert trabajos.guardar_grabaciones(db) == 1 and uno(db).grabacion["video"] == "https://video.test/g"


def test_dos_videos_y_el_pulso_al_lado_del_propio(cliente, db, video, rifador, rifa):
    al_aire(cliente, rifa, rifador)
    ahora = pulso(cliente, rifa)
    assert (ahora["video"], ahora["video_respaldo"]) == ("https://video.test/v1.m3u8", None)
    assert (ahora["video_camino"], ahora["video_respaldo_camino"]) == ("mux", None)
    assert trabajos.pulsos(db) == 0 and video.pulsos == []  # sin empaque no hay dónde
    ev = uno(db)
    ev.estudio = {**ev.estudio, "propio": {"id": "p1"}, "llega": True}
    db.commit()
    assert trabajos.pulsos(db) == 1 and video.pulsos[-1]["video_respaldo"] == "https://propio.test/c1"
    assert (video.pulsos[-1]["video_camino"], video.pulsos[-1]["video_respaldo_camino"]) == ("mux", "propio")
    assert video.pulsos[-1]["armado_ms"] and "armado_ms" not in pulso(cliente, rifa)
    ana = Persona(*f.crear_admin(db, "Ana"))
    for r in (bien(cliente.get("/admin/en-vivos", headers=ana.h))["items"][0], video.pulsos[-1]):
        assert (r["video"], r["video_respaldo"]) == ("https://video.test/v1.m3u8", "https://propio.test/c1")
    video.falla = "pulso"
    assert trabajos.pulsos(db) == 0  # el empaque no contesta: no pasa nada más
    video.falla = None
    bien(cliente.post(f"{mio(rifa)}/terminar", headers=rifador.h))
    assert trabajos.pulsos(db) == 1 and video.pulsos[-1]["estado"] == "terminado" and not video.pulsos[-1]["en_vivo"]


def test_el_panel_ve_el_camino_al_que_le_llega_y_a_la_gente_no_se_le_mueve(cliente, db, video, rifador, rifa):
    al_aire(cliente, rifa, rifador)
    ana = Persona(*f.crear_admin(db, "Ana"))
    ev = uno(db)
    mux, propio = "https://video.test/v1.m3u8", "https://propio.test/c1"

    def panel(a_mux: bool, a_propio: bool) -> tuple:
        video.propio = {"video": propio, "llega": a_propio}
        ev.estudio = {**ev.estudio, "propio": {"id": "p1"}, "llega": a_mux}
        db.commit()
        vistas._pulsos.clear()
        p = pulso(cliente, rifa)
        assert (p["video"], p["video_respaldo"]) == (mux, propio)  # la gente: cada dirección en su puesto
        fila = bien(cliente.get("/admin/en-vivos", headers=ana.h))["items"][0]
        sala = bien(cliente.get(f"/admin/en-vivos/{ev.id}", headers=ana.h))
        assert (sala["video"], sala["video_respaldo"]) == (fila["video"], fila["video_respaldo"])
        return fila["video"], fila["video_respaldo"]

    assert panel(True, True) == panel(True, False) == panel(False, False) == (mux, propio)
    assert panel(False, True) == (propio, mux)
    bien(cliente.post(f"{mio(rifa)}/terminar", headers=rifador.h))
    assert bien(cliente.get(f"/admin/en-vivos/{ev.id}", headers=ana.h))["video"] is None


def test_grabacion_se_publica_y_se_borra_a_los_90_dias(cliente, db, video, rifador, rifa):
    al_aire(cliente, rifa, rifador)
    bien(cliente.post(f"{mio(rifa)}/terminar", headers=rifador.h))
    assert trabajos.guardar_grabaciones(db) == 0 and bien(cliente.get(pub(rifa)))["anterior"] is None
    video.listo = {"video": "https://video.test/g.m3u8", "duracion_segundos": 90, "archivos": ["a1"]}
    assert trabajos.guardar_grabaciones(db) == 1
    assert bien(cliente.get(pub(rifa)))["anterior"]["video"] == "https://video.test/g.m3u8"
    bien(cliente.put(f"{mio(rifa)}/grabacion", headers=rifador.h, json={"visible": False}))
    assert bien(cliente.get(pub(rifa)))["anterior"] is None
    bien(cliente.put(f"{mio(rifa)}/grabacion", headers=rifador.h, json={"visible": True}))
    assert bien(cliente.get(pub(rifa)))["anterior"]
    f.ir_a(reloj.ahora() + timedelta(days=92))
    assert trabajos.guardar_grabaciones(db) == 1 and video.hecho[-1] == "borrar ['a1']"
    assert bien(cliente.get(pub(rifa)))["anterior"] is None


def test_lo_vencido_no_se_sirve_aunque_no_se_haya_podido_borrar(cliente, db, video, rifador, rifa):
    """El empaque está apagado entre un en vivo y otro: se insiste hasta que vuelva, y mientras tanto nadie la ve."""
    al_aire(cliente, rifa, rifador)
    ev = uno(db)
    ev.estudio = {**ev.estudio, "propias": ["p1", "p2"]}
    bien(cliente.post(f"{mio(rifa)}/terminar", headers=rifador.h))
    video.listo = {"video": "https://video.test/g", "duracion_segundos": 9, "archivos": ["a1", "propia:p1"]}
    assert trabajos.guardar_grabaciones(db) == 1
    ana = Persona(*f.crear_admin(db, "Ana"))
    f.ir_a(reloj.ahora() + timedelta(days=92))
    vistas._pulsos.clear()

    def nadie_la_ve() -> None:
        suyo = bien(cliente.get(mio(rifa), headers=rifador.h))["ultimo"]["grabacion"]
        fila = bien(cliente.get(f"/admin/en-vivos/{uno(db).id}", headers=ana.h))
        assert bien(cliente.get(pub(rifa)))["anterior"] is None and suyo["video"] is None and fila["video"] is None
        assert suyo["partes"] == [] and suyo["estado"] == fila["grabacion"] == "borrada"

    nadie_la_ve()  # venció, y el trabajo todavía no pasa
    video.quedan = ["propia:p1", "propia:p2"]
    trabajos.guardar_grabaciones(db)
    assert video.hecho[-1] == "borrar ['a1', 'propia:p1', 'propia:p2']"  # también la que no se había anotado
    assert uno(db).grabacion["estado"] == "vencida" and uno(db).grabacion["archivos"] == video.quedan
    nadie_la_ve()
    veces = len(video.hecho)
    trabajos.guardar_grabaciones(db)
    assert len(video.hecho) == veces  # con calma
    f.ir_a(reloj.ahora() + timedelta(hours=2))
    video.quedan = []
    assert trabajos.guardar_grabaciones(db) == 1 and video.hecho[-1] == "borrar ['propia:p1', 'propia:p2']"
    assert uno(db).grabacion == {"estado": "borrada"}
    nadie_la_ve()
    f.ir_a(reloj.ahora() + timedelta(hours=2))
    assert trabajos.guardar_grabaciones(db) == 0


def test_que_no_contesten_no_es_que_no_haya_grabacion(cliente, db, video, rifador, rifa):
    al_aire(cliente, rifa, rifador)
    bien(cliente.post(f"{mio(rifa)}/terminar", headers=rifador.h))
    video.listo = {"falta": True, "archivos": ["propia:p1"]}
    f.ir_a(reloj.ahora() + timedelta(minutes=16))
    assert trabajos.guardar_grabaciones(db) == 0
    assert uno(db).grabacion["estado"] == "procesando" and uno(db).grabacion["archivos"] == ["propia:p1"]
    video.listo = {"video": "https://propio.test/g", "duracion_segundos": 9, "archivos": ["propia:p1"]}
    assert trabajos.guardar_grabaciones(db) == 0  # con calma: todavía no le toca
    f.ir_a(reloj.ahora() + timedelta(days=3))
    assert trabajos.guardar_grabaciones(db) == 1 and video.hecho[-1] == "grabacion ya=True"
    assert uno(db).grabacion == {"estado": "lista", **video.listo}
    assert bien(cliente.get(pub(rifa)))["anterior"]["video"] == "https://propio.test/g"


def test_la_de_mux_sale_ya_y_la_propia_la_reemplaza_cuando_conteste(cliente, db, video, rifador, rifa):
    al_aire(cliente, rifa, rifador)
    bien(cliente.post(f"{mio(rifa)}/terminar", headers=rifador.h))
    video.listo = {"video": "https://mux.test/g", "duracion_segundos": 4, "archivos": ["a1"], "falta": True}
    assert trabajos.guardar_grabaciones(db) == 1
    assert bien(cliente.get(pub(rifa)))["anterior"]["partes"] == [
        {"video": "https://mux.test/g", "duracion_segundos": 4}
    ]
    bien(cliente.put(f"{mio(rifa)}/grabacion", headers=rifador.h, json={"visible": False}))
    f.ir_a(reloj.ahora() + timedelta(minutes=11))
    partes = [{"video": f"https://propio.test/{n}", "duracion_segundos": 900} for n in (1, 2)]
    video.listo = {**partes[0], "archivos": ["a1", "propia:p1"], "partes": partes}
    trabajos.guardar_grabaciones(db)
    assert uno(db).grabacion == {"estado": "lista", "oculta": True, **video.listo}  # lo que escogió el rifador sigue
    assert bien(cliente.get(pub(rifa)))["anterior"] is None
    bien(cliente.put(f"{mio(rifa)}/grabacion", headers=rifador.h, json={"visible": True}))
    assert bien(cliente.get(pub(rifa)))["anterior"]["partes"] == partes


def test_si_mux_deja_de_contestar_no_se_cambia_la_buena_por_una_mas_corta(cliente, db, video, rifador, rifa):
    al_aire(cliente, rifa, rifador)
    bien(cliente.post(f"{mio(rifa)}/terminar", headers=rifador.h))
    buena = {"video": "https://mux.test/g", "duracion_segundos": 1800}
    video.listo = {**buena, "archivos": ["a1", "propia:p1"], "falta": True}
    trabajos.guardar_grabaciones(db)
    f.ir_a(reloj.ahora() + timedelta(minutes=11))
    video.listo = {"video": "https://propio.test/g", "duracion_segundos": 40, "archivos": ["propia:p1"], "falta": True}
    trabajos.guardar_grabaciones(db)
    assert bien(cliente.get(pub(rifa)))["anterior"]["partes"] == [buena]
    assert uno(db).grabacion["archivos"] == ["a1", "propia:p1"]  # la de Mux sigue anotada para borrarla al vencer
    f.ir_a(reloj.ahora() + timedelta(minutes=11))
    video.listo = {
        "video": "https://propio.test/g",
        "duracion_segundos": 1900,
        "archivos": ["propia:p1"],
        "falta": True,
    }
    trabajos.guardar_grabaciones(db)
    assert bien(cliente.get(pub(rifa)))["anterior"]["video"] == "https://propio.test/g"
    assert uno(db).grabacion["archivos"] == ["a1", "propia:p1"]


def test_el_pulso_es_igual_para_todos_y_casi_no_toca_la_base(cliente, db, video, rifador, rifa, laura):
    al_aire(cliente, rifa, rifador)
    r = cliente.get(f"{pub(rifa)}/pulso", headers=laura.h)
    assert r.headers["cache-control"] == "public, max-age=2"
    assert r.json() == cliente.get(f"{pub(rifa)}/pulso").json()
    assert set(vistas._pulsos) == {uno(db).id}
