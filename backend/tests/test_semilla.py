"""`scripts/sembrar.py`: los datos de ejemplo muestran los dos niveles y el libro cuadra."""

import re

from sqlalchemy import func, select

from app.modulos.acceso import permisos
from app.modulos.acceso.modelos import Usuario
from app.modulos.boletos.modelos import Boleto
from app.modulos.boletos.numeros import ventas
from app.modulos.boletos.servicio import conteos_de_rifas
from app.modulos.pagos.modelos import MovimientoContable
from app.modulos.respaldo.semilla import ensayo as ejemplos_del_respaldo
from app.modulos.rifas.modelos import EstadoRifa, HistorialEstadoRifa, Rifa
from app.modulos.sorteos.modelos import Sorteo
from scripts.sembrar import sembrar
from scripts.semilla_equipo import sembrar_equipo
from tests.fabricas import cabeceras, crear_fiscalizador, sesion_para

CASCO = "RF-00186"


def test_la_moto_es_verificada_y_queda_una_rifa_con_cinco_garantias(db):
    sembrar(db)
    db.commit()
    rifas = {r.codigo: r for r in db.scalars(select(Rifa))}
    assert rifas["RF-00142"].nivel_garantias == "verificada"
    en_venta = [r for r in rifas.values() if r.estado == EstadoRifa.EN_VENTA]
    assert [r.codigo for r in en_venta if r.nivel_garantias == "cinco_garantias"] == [CASCO]
    assert rifas[CASCO].poliza_numero and rifas[CASCO].numero_autorizacion
    for r in rifas.values():
        if r.nivel_garantias == "verificada":
            assert (r.modo_operador, r.poliza_numero, r.radicado, r.numero_autorizacion) == ("sin_operador",) + (
                None,
            ) * 3
            pasos = set(db.scalars(select(HistorialEstadoRifa.hacia).where(HistorialEstadoRifa.rifa_id == r.id)))
            assert not pasos & {EstadoRifa.RADICADA, EstadoRifa.AUTORIZADA}, r.codigo
            assert not re.search(r"legal|autorizad|oficial|coljuegos", r.descripcion or "", re.I), r.codigo


def test_los_vendidos_de_cada_rifa_son_sus_boletos(db):
    rifas = db.scalars(select(Rifa)).all()
    contados = conteos_de_rifas(db, list(rifas))
    con_boletos = ventas(db, [r.id for r in rifas])
    assert {r.codigo: contados[r.id].vendidos for r in rifas} == {
        r.codigo: con_boletos.get(r.id, (0, 0))[0] for r in rifas
    }


def test_las_cuentas_de_la_semilla_cuadran_en_cero(db):
    sembrar(db)
    db.commit()
    m = MovimientoContable
    diferencia = func.sum(m.debito) - func.sum(m.credito)
    assert db.scalar(select(diferencia)) == 0
    assert db.execute(select(m.transaccion_id).group_by(m.transaccion_id).having(diferencia != 0)).all() == []


def test_laura_ve_sus_premios_y_la_factura_lleva_el_nombre(cliente, db):
    sembrar(db)
    db.commit()
    sembrar_equipo(db)
    ejemplos_del_respaldo(db)
    db.commit()
    laura = db.scalar(select(Usuario).where(Usuario.correo == "laura@ejemplo.com"))
    premios = cliente.get("/premios", headers=cabeceras(sesion_para(db, laura)))
    assert premios.status_code == 200 and len(premios.json()) >= 1, premios.text
    sorteadas = db.scalars(select(Sorteo).where(Sorteo.boleto_ganador_id.is_not(None))).all()
    assert sorteadas
    for s in sorteadas:
        estados = {b.id: b.estado for b in db.scalars(select(Boleto).where(Boleto.rifa_id == s.rifa_id))}
        assert estados.pop(s.boleto_ganador_id) == "ganador" and set(estados.values()) <= {"no_ganador", "anulado"}

    garantias = cliente.get("/rifas/RF-00142/garantias").text
    assert "A nombre de" in garantias and '"titular"' not in garantias
    assert "Motos del Valle S.A.S." in garantias


def test_hay_dos_personas_que_pueden_aprobar_cambios(db):
    sembrar(db)
    sembrar_equipo(db)
    db.commit()
    aviso = permisos.segunda_aprobacion(db)
    assert aviso["falta"] is False and aviso["personas"] >= 2 and aviso["texto"] is None


def test_la_factura_y_la_resolucion_sembradas_se_abren(cliente, db):
    sembrar(db)
    db.commit()
    _, t = crear_fiscalizador(db)
    h = cabeceras(t)
    ficha = cliente.get(f"/fiscalizacion/rifas/{CASCO}", headers=h).json()
    por_tipo = {c["tipo"]: c for c in ficha["comprobantes"]}
    for tipo in ("factura", "resolucion"):
        assert por_tipo[tipo]["disponible"] is True, (tipo, por_tipo[tipo])
        r = cliente.get(por_tipo[tipo]["archivo"], headers=h)
        assert r.status_code == 200 and r.content.startswith(b"%PDF"), (tipo, r.text[:200])
