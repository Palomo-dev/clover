"""Ayudas de las pruebas del módulo `transparencia`.

Nunca tocan la red: los adaptadores reales se cambian por dobles."""

import hashlib
from dataclasses import dataclass
from datetime import datetime, time, timedelta
from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.modulos.acceso.modelos import Rol, Usuario
from app.modulos.boletos.modelos import Boleto
from app.modulos.catalogo.niveles import NivelGarantias
from app.modulos.rifas.modelos import EstadoRifa, Rifa
from app.modulos.sorteos import servicio as sorteos_servicio
from app.modulos.transparencia import adaptadores, registro, sellado
from app.modulos.transparencia.adaptadores.azar_simulado import Respuesta, Solicitud
from tests.fabricas import cabeceras, crear_admin, crear_rifa, crear_rifador, crear_usuario, ir_a, vender

PRUEBA_OK = {
    "portada": True,
    "audio_video": True,
    "principal_dedicada": True,
    "cambio_alterna": True,
    "redes_reciben": True,
    "grafico_resultado": True,
}


@dataclass
class Escena:
    rifa: Rifa
    rifador: Usuario
    rifador_token: str
    comprador: Usuario
    comprador_token: str
    andrea: Usuario
    andrea_token: str
    valentina: Usuario
    valentina_token: str
    boletos: list[Boleto]

    def h(self, quien: str) -> dict[str, str]:
        return cabeceras(getattr(self, f"{quien}_token"))


def activar() -> None:
    registro._al_iniciar()


def escena(
    db: Session,
    tipo: str = "gna",
    cantidad: int = 1000,
    vendidos: list[int] | None = None,
    cerrar: bool = True,
    nivel: str = NivelGarantias.CINCO_GARANTIAS,
) -> Escena:
    activar()
    rifador, rt = crear_rifador(db)
    rifa = crear_rifa(db, rifador, estado=EstadoRifa.EN_VENTA, cantidad=cantidad, nivel=nivel)
    if tipo == "gna":
        rifa.tipo_sorteo = "gna"
        rifa.loteria_codigo = None
        db.commit()
    comprador, ct = crear_usuario(db, (Rol.COMPRADOR,), "Laura", "Restrepo")
    boletos = vender(db, rifa, vendidos if vendidos is not None else [7, 52, 427, 611], comprador)
    for b in boletos:
        sellado.registrar_huella_boleto(db, b)
    db.commit()
    andrea, at = crear_admin(db, "Andrea", "Gómez")
    valentina, vt = crear_admin(db, "Valentina", "Ortiz")
    if cerrar:
        cerrar_ventas(db, rifa, andrea)
    return Escena(rifa, rifador, rt, comprador, ct, andrea, at, valentina, vt, boletos)


def cerrar_ventas(db: Session, rifa: Rifa, actor: Usuario) -> None:
    db.refresh(rifa)
    ir_a(rifa.cierre_ventas_en + timedelta(minutes=1))
    sorteos_servicio.cerrar_ventas(db, rifa.codigo, actor)
    db.refresh(rifa)
    # Las ventas cierran el día hábil anterior; el sorteo se arma el mismo día (desde 12 horas antes).
    ir_a(rifa.fecha_sorteo - timedelta(hours=3))


def preparar_transmision(cliente: TestClient, e: Escena) -> None:
    r = cliente.put(
        f"/admin/transparencia/transmisiones/{e.rifa.codigo}/prueba",
        json={"items": PRUEBA_OK, "notas": "todo bien"},
        headers=e.h("andrea"),
    )
    assert r.status_code == 200, r.text


def armar(cliente: TestClient, e: Escena) -> None:
    preparar_transmision(cliente, e)
    r = cliente.post(f"/admin/transparencia/sorteos/{e.rifa.codigo}/armado", headers=e.h("andrea"))
    assert r.status_code == 200, r.text
    r = cliente.post(f"/admin/transparencia/sorteos/{e.rifa.codigo}/confirmacion", headers=e.h("valentina"))
    assert r.status_code == 200, r.text
    assert r.json()["sorteo"]["estado"] == "armado"


def hora_sorteo(e: Escena) -> datetime:
    return e.rifa.fecha_sorteo


def en_dias(dias: int, hora: time = time(20, 0)) -> datetime:
    """Una fecha dentro de la franja del sorteo, a tantos días de ahora."""
    return reloj.en_bogota(reloj.en_zona(reloj.ahora()).date() + timedelta(days=dias), hora)


class GeneradorDoble:
    """Doble del generador: devuelve el número que la PRUEBA fija (nunca una ruta) para cubrir cada caso."""

    nombre = "doble"
    servicio = "Generador doble de pruebas"
    es_real = False

    def __init__(self, numero: int, segundos: int = 60, responder: bool = True) -> None:
        self.numero = numero
        self.segundos = segundos
        self.responder = responder
        self.solicitudes: list[str] = []
        self.reenvios: list[str] = []

    def info(self, ajustes: dict[str, Any]) -> dict[str, Any]:
        return {
            "servicio": self.servicio,
            "red": "doble",
            "contrato": "0xdoble",
            "auditoria": {"firma": "doble", "valida": True, "criticas_o_altas": 0},
            "saldo_solicitudes": 5,
            "confirmaciones": 0,
        }

    def solicitar(self, semilla: str, ajustes: dict[str, Any]) -> Solicitud:
        ref = "sol-" + hashlib.sha256(semilla.encode()).hexdigest()[:12]
        self.solicitudes.append(ref)
        return Solicitud(ref=ref, enviada_en=reloj.ahora(), datos={})

    def reenviar(self, ref: str, ajustes: dict[str, Any]) -> Solicitud:
        self.reenvios.append(ref)
        self.responder = True
        return Solicitud(ref=ref, enviada_en=reloj.ahora(), datos={"reenvio": True})

    def consultar(self, ref: str, semilla: str, base: datetime, ajustes: dict[str, Any]) -> Respuesta | None:
        if not self.responder or reloj.ahora() < base + timedelta(seconds=self.segundos):
            return None
        return Respuesta(
            ref="resp-" + ref, recibida_en=reloj.ahora(), numero=self.numero, prueba={"doble": self.numero}
        )

    def verificar(self, numero: int, prueba: dict[str, Any]) -> bool:
        return prueba.get("doble") == numero

    def url_transaccion(self, ref: str | None, ajustes: dict[str, Any]) -> str | None:
        return None


def usar_generador(doble: GeneradorDoble) -> None:
    adaptadores.usar(generador=doble)


def sortear(db: Session, e: Escena, segundos: int = 120) -> None:
    """A la hora autorizada el trabajo pide el número; `segundos` después lo recibe."""
    ir_a(hora_sorteo(e))
    ejecutar(db)
    ir_a(hora_sorteo(e) + timedelta(seconds=segundos))
    ejecutar(db)


def ejecutar(db: Session) -> int:
    from app.modulos.transparencia import sorteo

    return sorteo.ejecutar(db)


def sellar_todo(db: Session) -> None:
    """Arma los lotes (aunque la ventana no haya cerrado), los envía y completa la prueba."""
    sellado.registrar_boletos_pendientes(db)
    sellado.armar_lotes(db, forzar=True)
    sellado.enviar_lotes(db)
    db.commit()
    ir_a(reloj.ahora() + timedelta(minutes=5))
    sellado.completar_sellos(db)
    db.commit()


def boleto(db: Session, rifa: Rifa, numero: int) -> Boleto:
    b = db.scalar(select(Boleto).where(Boleto.rifa_id == rifa.id, Boleto.numero == numero))
    assert b is not None
    return b
