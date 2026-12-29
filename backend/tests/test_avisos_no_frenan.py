"""Los avisos de la pasarela y del banco trabajan con la base en un hilo: mientras uno se demora, la API sigue
contestando a los demás."""

import threading
from concurrent.futures import ThreadPoolExecutor

import pytest

from app.modulos.dinero_entrega import avisos
from app.modulos.pagos import servicio as pagos
from app.modulos.transparencia import senales, verificador

RUTAS = {
    "/pasarela/notificaciones": (
        pagos,
        "procesar_notificacion",
        {"evento_id": "e", "duplicada": False, "efecto": None},
    ),
    "/dinero/avisos/banco": (avisos, "procesar", {}),
    "/dinero/avisos/pasarela": (avisos, "procesar", {}),
    "/verificador/pdf": (verificador, "verificar_pdf", {}),
    "/transmisiones/avisos/mux": (senales, "recibir", "aplicado"),
}


@pytest.mark.parametrize("ruta", RUTAS)
def test_un_aviso_lento_no_frena_a_los_demas(cliente, monkeypatch, ruta):
    modulo, funcion, salida = RUTAS[ruta]
    entro, seguir, recibido = threading.Event(), threading.Event(), []

    def _lento(*a, **k):
        recibido.extend(x for x in a if isinstance(x, bytes))
        entro.set()
        seguir.wait(8)
        return salida

    monkeypatch.setattr(modulo, funcion, _lento)
    with ThreadPoolExecutor(max_workers=2) as ex:
        aviso = ex.submit(cliente.post, ruta, content=b'{"a": 1}', headers={"content-type": "application/json"})
        assert entro.wait(8)
        otra = ex.submit(cliente.get, "/salud")
        try:
            assert otra.result(timeout=4).status_code == 200  # con el aviso todavía a medias
            assert not aviso.done()
        finally:
            seguir.set()
        assert aviso.result(timeout=8).status_code == 200
    assert recibido == [b'{"a": 1}']  # el cuerpo llega tal cual: sobre esos bytes se comprueba la firma
