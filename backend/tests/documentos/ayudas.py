"""Ayudas de las pruebas de `documentos`: bajar, leer y recorrer los flujos que dejan algo para descargar."""

import re
import uuid
from typing import Any

from app.core import modulos
from app.modulos.documentos import rutas as documentos
from tests.dinero_entrega import ayudas as dinero

PDF, EXCEL = "application/pdf", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
FIRMA = {PDF: b"%PDF-", EXCEL: b"PK", "application/zip": b"PK"}


def con_transparencia() -> bool:
    return "transparencia" in modulos.nombres_activos()


def leer(textos: list[str]) -> str:
    t = re.sub(r"\s+", " ", " ".join(textos).replace("\u00a0", " "))
    textos.clear()
    documentos._publicos.olvidar()  # lo siguiente que se baje se vuelve a armar, para poder leerlo
    return t


def baja(cliente: Any, ruta: str, h: dict[str, str] | None = None, tipo: str = PDF) -> bytes:
    r = cliente.get(ruta, headers=h or {})
    assert r.status_code == 200, f"{ruta}: {r.text[:300]}"
    assert r.headers["content-type"].startswith(tipo)
    sin_consulta = ruta.split("?")[0]
    assert re.fullmatch(
        rf'attachment; filename="clover-[a-z0-9-]+\.{sin_consulta.rsplit(".", 1)[-1]}"',
        r.headers["content-disposition"],
    )
    assert r.content.startswith(FIRMA.get(tipo, b""))
    return r.content


def falla(cliente: Any, ruta: str, estado: int, codigo: str, h: dict[str, str] | None = None) -> None:
    r = cliente.get(ruta, headers=h or {})
    assert (r.status_code, r.json()["error"]["codigo"]) == (estado, codigo), f"{ruta}: {r.text[:300]}"


def lista(cliente: Any, ruta: str, h: dict[str, str] | None = None) -> dict[str, dict[str, Any]]:
    r = cliente.get(ruta, headers=h or {})
    assert r.status_code == 200, r.text
    return {d["clave"]: d for d in r.json()["documentos"]}


def todo_lo_disponible(cliente: Any, documentos: dict[str, dict[str, Any]], h: dict[str, str] | None = None) -> None:
    """La lista no promete nada que la descarga no cumpla, ni al revés."""
    for d in documentos.values():
        for f in d["formatos"]:
            r = cliente.get(re.sub(r"\.\w+(?=\?|$)", f".{f}", d["ruta"]), headers=h or {})
            assert (r.status_code == 200) == d["disponible"], f"{d['clave']}.{f}: {r.status_code} {r.text[:200]}"
            if not d["disponible"]:
                assert r.json()["error"]["mensaje"] == d["detalle"]


def hasta_transferir(cliente: Any, db: Any, vendidos_extra: int = 10) -> Any:
    """Una rifa de punta a punta: vendida, sorteada, entregada, liquidada y transferida (menos del umbral)."""
    esc = dinero.escenario(cliente, db, vendidos_extra=vendidos_extra)
    dinero.sortear(cliente, db, esc)
    dinero.hasta_acta(cliente, db, esc)
    dinero.cerrar_entrega(cliente, esc)
    dinero.liquidar(cliente, esc)
    base = f"/admin/finanzas/desembolsos/{esc.rifa.codigo}"
    assert cliente.post(f"{base}/solicitud", headers=esc.eq.camila.h).status_code == 200
    r = cliente.post(f"{base}/aprobacion", headers=esc.eq.sofia.h, json={"revisado": True})
    assert r.status_code == 200, r.text
    assert dinero.aviso_banco(cliente, r.json()["movimiento"], esc.eq.sofia).status_code == 200
    db.expire_all()
    return esc


OTRO_BOLETO = uuid.UUID(int=7)
