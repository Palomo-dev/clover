"""Reglas y cuentas de una rifa. Funciones puras (sin base de datos): las usan el simulador (R8), el
resumen y pago previo (R12) y la liquidación (R17).

Ejemplo que cuadra (rifa/COMUN.md): premio $ 32.000.000, 1.000 boletos a $ 80.000
  pago previo = 11.200.000 (14 %) + 6.400.000 (8 %) + 640.000 (2 % del premio) = 18.240.000
  vende todo  → desembolso 77.680.000, te quedan 59.440.000
  vende 60 %  → desembolso 53.648.000, te quedan 35.408.000
  cierra con 900 → desembolso 71.672.000
"""

from dataclasses import asdict, dataclass
from typing import Any

from app.core.dinero import PB_TOTAL, porcentaje
from app.modulos.catalogo.servicio import Parametros


@dataclass(frozen=True)
class Regla40:
    total_emitido: int
    premio_minimo: int
    valor_premio: int
    cumple: bool
    precio_maximo: int  # precio más alto que cumple con esta cantidad y este premio

    def mensaje(self) -> str | None:
        if self.cumple:
            return None
        return (
            f"Con este precio, el premio debe valer al menos {_pesos(self.premio_minimo)}. "
            f"El tuyo vale {_pesos(self.valor_premio)}. Baja el precio o la cantidad de boletos."
        )


@dataclass(frozen=True)
class PagoPrevio:
    derechos: int
    comision: int
    poliza: int
    total: int


@dataclass(frozen=True)
class Escenario:
    nombre: str
    boletos_vendidos: int
    ventas: int
    costo_pasarela: int
    derechos_causados: int
    devolucion_derechos: int
    comision_causada: int
    devolucion_comision: int
    desembolso: int
    pagado_por_adelantado: int
    te_quedan: int
    valor_premio: int
    ganancia_estimada: int


def _pesos(monto: int) -> str:
    return f"$ {monto:,}".replace(",", ".")


def regla_40(params: Parametros, cantidad: int, precio: int, valor_premio: int) -> Regla40:
    total = cantidad * precio
    minimo = porcentaje(total, params.premio_minimo_pb)
    precio_maximo = (valor_premio * PB_TOTAL) // (params.premio_minimo_pb * cantidad)
    return Regla40(total, minimo, valor_premio, valor_premio >= minimo, precio_maximo)


def pago_previo(
    params: Parametros, cantidad: int, precio: int, valor_premio: int, poliza_aliada: bool = True
) -> PagoPrevio:
    total = cantidad * precio
    derechos = porcentaje(total, params.derechos_explotacion_pb)
    comision = porcentaje(total, params.comision_plataforma_pb)
    poliza = porcentaje(valor_premio, params.poliza_prima_pb) if poliza_aliada else 0
    return PagoPrevio(derechos, comision, poliza, derechos + comision + poliza)


def liquidar(
    params: Parametros,
    precio: int,
    boletos_vendidos: int,
    valor_premio: int,
    derechos_pagados: int,
    comision_pagada: int,
    poliza_pagada: int,
    nombre: str = "real",
) -> Escenario:
    """Cuentas al cerrar con `boletos_vendidos`. Las devoluciones nunca son negativas."""
    ventas = boletos_vendidos * precio
    pasarela = porcentaje(ventas, params.pasarela_pb)
    if params.derechos_se_ajustan_a_lo_vendido:
        derechos_causados = porcentaje(ventas, params.derechos_explotacion_pb)
    else:
        derechos_causados = derechos_pagados
    if params.comision_se_ajusta_a_lo_vendido:
        comision_causada = porcentaje(ventas, params.comision_plataforma_pb)
    else:
        comision_causada = comision_pagada
    devolucion_derechos = max(derechos_pagados - derechos_causados, 0)
    devolucion_comision = max(comision_pagada - comision_causada, 0)
    desembolso = ventas - pasarela + devolucion_derechos + devolucion_comision
    adelanto = derechos_pagados + comision_pagada + poliza_pagada
    te_quedan = desembolso - adelanto
    return Escenario(
        nombre=nombre,
        boletos_vendidos=boletos_vendidos,
        ventas=ventas,
        costo_pasarela=pasarela,
        derechos_causados=derechos_causados,
        devolucion_derechos=devolucion_derechos,
        comision_causada=comision_causada,
        devolucion_comision=devolucion_comision,
        desembolso=desembolso,
        pagado_por_adelantado=adelanto,
        te_quedan=te_quedan,
        valor_premio=valor_premio,
        ganancia_estimada=te_quedan - valor_premio,
    )


def simular(
    params: Parametros, cantidad: int, precio: int, valor_premio: int, poliza_aliada: bool = True
) -> dict[str, Any]:
    """Lo que muestra R8: regla del 40 %, pago previo y lo que te queda si vendes todo o el 60 %."""
    r40 = regla_40(params, cantidad, precio, valor_premio)
    previo = pago_previo(params, cantidad, precio, valor_premio, poliza_aliada)
    parcial = (cantidad * params.simulador_escenario_parcial_pb) // PB_TOTAL
    escenarios = [
        liquidar(params, precio, cantidad, valor_premio, previo.derechos, previo.comision, previo.poliza, "todo"),
        liquidar(params, precio, parcial, valor_premio, previo.derechos, previo.comision, previo.poliza, "parcial"),
    ]
    return {
        "regla_40": {**asdict(r40), "mensaje": r40.mensaje()},
        "pago_previo": asdict(previo),
        # Si no cumple el 40 %, R8 oculta las cuentas: no se muestran cifras de una rifa que no se puede crear.
        "escenarios": [asdict(e) for e in escenarios] if r40.cumple else [],
    }
