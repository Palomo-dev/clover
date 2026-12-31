"""Las pruebas públicas: cómo salió el número al azar y el sello de un boleto. Solo con `transparencia` activo.

Con los simulados de desarrollo, la prueba del sorteo sale con sus datos técnicos «Sin registrar»; la del sello no sale,
porque el documento afirma que está en Bitcoin.
"""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy.orm import Session

from app.core.errores import Conflicto, NoEncontrado
from app.documentos import archivos, datos, personas
from app.documentos.archivos import nombre
from app.documentos.datos import fecha_hora
from app.documentos.piezas import plano
from app.documentos.plantilla import RESPONSABLE, web
from app.modulos.acceso.modelos import Usuario
from app.modulos.boletos.modelos import Boleto
from app.modulos.boletos.numeros import codigo_publico
from app.modulos.documentos import armar
from app.modulos.documentos.servicio import Listo, consecutivo, en_lista
from app.modulos.rifas import catalogo_publico
from app.modulos.rifas.modelos import Rifa
from app.modulos.transparencia import publico, sellado, verificador
from app.modulos.transparencia.adaptadores import azar_propio


def _limpio(v: Any, simulado: bool) -> str:
    """Con el generador simulado no hay servicio, red ni transacción que mostrar: es un dato que no hay."""
    t = str(v) if v not in (None, "") else ""
    return armar.SIN_DATO if simulado or not t or "[" in t else plano(t)


def _hora(v: str | None) -> str:
    if not v:
        return ""
    try:
        return fecha_hora(datetime.fromisoformat(v), True)
    except ValueError:  # algunas ya vienen escritas para leer
        return v


def _sorteo(db: Session, r: Rifa, intento: int | None) -> tuple[Any, dict[str, Any], bytes]:
    s = publico._sorteo_intento(db, r, intento)
    if not s.vendido or s.numero_aleatorio is None or s.numero_ganador is None:
        raise NoEncontrado("Este sorteo todavía no tiene un boleto ganador.", "SORTEO_SIN_GANADOR")
    lista, _ = publico.lista_vendidos_json(db, r.codigo)  # 404 si no está sellada
    return s, publico.prueba_sorteo(db, r.codigo, s.intento), lista


def prueba_sorteo(db: Session, codigo: str, intento: int | None = None) -> Listo:
    r = catalogo_publico.rifa_publica(db, codigo)
    s, p, _ = _sorteo(db, r, intento)
    fila = sellado.lista_de(db, r.id)
    assert fila is not None
    tecnicos = p["datos"]
    prueba = tecnicos["prueba"] or {}
    codigo_prueba = f"PS-{consecutivo(r)}" + (f"-{s.intento}" if s.intento > 1 else "")
    return Listo(
        nombre("prueba-sorteo", r.codigo, f"intento-{s.intento}" if s.intento > 1 else None, ext="pdf"),
        lambda: personas.prueba_sorteo(
            armar.rifa(db, r),
            codigo=codigo_prueba,
            azar=str(s.numero_aleatorio).rjust(s.cifras, "0"),
            ganador=armar.numero(db, r, s.numero_ganador),
            vendidos=fila[0].vendidos,
            huella_lista=s.lista_huella,
            pasos=[
                datos.Paso(
                    x["titulo"], " · ".join(t for t in (_hora(x.get("hora")), x.get("detalle")) if t), hecho=True
                )
                for x in p["pasos"]
            ],
            tecnicos=[
                ("Servicio", _limpio(tecnicos["servicio"], tecnicos["ensayo"])),
                ("Red", _limpio(tecnicos["red"], tecnicos["ensayo"])),
                *(
                    [("Contrato", _limpio(tecnicos["contrato"], tecnicos["ensayo"]))]
                    if tecnicos["contrato"]
                    else [("Semilla", str(prueba.get("semilla", "")))]
                ),
                ("Solicitud", _limpio(tecnicos["solicitud"], tecnicos["ensayo"])),
                ("Respuesta", _limpio(tecnicos["transaccion"], tecnicos["ensayo"])),
            ],
            ronda=str(prueba["ronda"]) if prueba.get("tipo") == azar_propio.TIPO else None,
        ),
    )


def paquete_sorteo(db: Session, codigo: str, intento: int | None = None) -> Listo:
    prueba = prueba_sorteo(db, codigo, intento)
    r = catalogo_publico.rifa_publica(db, codigo)
    lista, _ = publico.lista_vendidos_json(db, r.codigo)
    nombre_lista = nombre("lista-vendidos", r.codigo, ext="json")
    leeme = (
        f"Prueba del sorteo {r.codigo} · {r.nombre_premio or ''}\n\n"
        "1. Abre el PDF: explica paso a paso cómo salió el ganador.\n"
        f"2. {nombre_lista} trae los boletos que participaron, sin nombres.\n"
        "3. huellas.txt sirve para comprobar que ningún archivo cambió: sha256sum -c huellas.txt\n\n"
        f"Clover S.A.S. · {web()}\n{RESPONSABLE}\n"
    )
    return Listo(
        prueba.nombre.removesuffix(".pdf") + ".zip",
        lambda: archivos.a_zip([(prueba.nombre, prueba.hacer()), (nombre_lista, lista)], leeme),
    )


def prueba_sello(db: Session, usuario: Usuario, boleto_id: uuid.UUID) -> Listo:
    b: Boleto = verificador.boleto_del_usuario(db, boleto_id, usuario)
    h = verificador.huella_de_boleto(db, b)
    e = sellado.estado_sello(db, h)
    if e["estado"] != "sellado":
        raise NoEncontrado("El sello público de tu boleto todavía no está listo.", "SELLO_PENDIENTE")
    ancla = sellado.ancla_de(db, h.lote_id)
    if ancla is None or e["ensayo"]:
        raise Conflicto("SELLO_SIN_REGISTRO", "Este boleto no está sellado en el registro público.")
    r = db.get(Rifa, b.rifa_id)
    assert r is not None

    def hacer() -> bytes:
        d = armar.boleto(db, r, b, h.huella)
        d.sellado, d.bloque, d.transaccion = ancla.confirmado_en, ancla.altura_block, ancla.id_anchor
        return personas.prueba_sello(armar.rifa(db, r), d, e["lote"] or "—", e["sellado_junto_con"] or 0)

    corto = codigo_publico(b.codigo_verificacion)
    return Listo(nombre("prueba-sello", corto, ext="pdf"), hacer)


def lista(db: Session, r: Rifa) -> list[dict[str, Any]]:
    base = f"/rifas/{r.codigo}"
    salida = [
        {
            **en_lista(
                "lista_vendidos",
                "Lista de boletos vendidos",
                "Los números que participan, sin nombres.",
                f"{base}/lista-vendidos",
                lambda: publico.lista_vendidos_json(db, r.codigo),
                ("json",),
            )
        }
    ]
    if not armar.usa_loteria(db, r):
        salida.append(
            en_lista(
                "prueba_sorteo",
                "Prueba del sorteo",
                "Cómo salió el número al azar. En ZIP viene con la lista de boletos.",
                f"{base}/prueba-sorteo",
                lambda: prueba_sorteo(db, r.codigo),
                ("pdf", "zip"),
            )
        )
    return salida
