"""Declaración del módulo «breb»: pagar con la llave Bre-B, confirmado por el correo del banco."""

from app.core.modulos import Modulo
from app.modulos.breb import ajustes, cobros, comun, correos, extracto, rutas, transferencias


class _Transferencias:
    se_ofrece = staticmethod(cobros.se_ofrece)
    abrir = staticmethod(cobros.abrir)
    en_curso = staticmethod(cobros.en_curso)
    dejar = staticmethod(cobros.dejar)
    bloque = staticmethod(cobros.bloque)
    devuelta = staticmethod(transferencias.devuelta)


def _al_iniciar() -> None:
    from app.core import proveedores
    from app.modulos.aprobaciones import servicio as aprobaciones
    from app.modulos.pagos import pasarela

    proveedores.registrar("transferencias", _Transferencias())
    pasarela.DIRECTAS[cobros.MEDIO] = cobros.Directa
    aprobaciones.registrar_accion(
        transferencias.ACCION_UNIR,
        "breb_transferencia",
        comun.PEDIR,
        comun.APROBAR,
        transferencias.al_aprobar_unir,
        transferencias.validar_unir,
        lista_motivos="breb_unir",
        lista_rechazo="breb_rechazo",
        titulo="Unir una transferencia a un pago",
    )
    aprobaciones.registrar_accion(
        transferencias.ACCION_DEVOLVER,
        "breb_transferencia",
        comun.PEDIR,
        comun.DEVOLVER,
        transferencias.al_aprobar_devolver,
        transferencias.validar_devolver,
        lista_motivos="breb_devolver",
        lista_rechazo="breb_rechazo",
        titulo="Devolver una transferencia",
    )
    aprobaciones.registrar_accion(
        correos.ACCION,
        "breb_correo",
        comun.PEDIR,
        comun.APROBAR,
        correos.al_aprobar,
        correos.validar_pedido,
        correos.separacion,
        lista_motivos="breb_correo",
        lista_rechazo="breb_rechazo",
        titulo="Conectar un correo del banco",
    )
    aprobaciones.registrar_accion(
        ajustes.ACCION_LLAVE,
        "breb_llave",
        comun.PEDIR,
        comun.APROBAR,
        ajustes.al_aprobar_llave,
        ajustes.validar_llave,
        lista_motivos="breb_llave",
        lista_rechazo="breb_rechazo",
        titulo="Cambiar la llave de Clover",
    )


def _plan() -> list[tuple[str, str, str, str]]:
    plan = []
    for pantalla, router in (("C5", rutas.comprador), ("Finanzas", rutas.panel)):
        for r in router.routes:
            for metodo in sorted(getattr(r, "methods", None) or []):
                plan.append((pantalla, metodo, r.path, getattr(r, "summary", "") or ""))  # type: ignore[attr-defined]
    return plan


MODULO = Modulo(
    nombre="breb",
    descripcion="Llave Bre-B: cobros con valor único, correos del banco, lo que llegó y comparación con el extracto",
    routers=[rutas.comprador, rutas.panel],
    motivos=comun.MOTIVOS,
    parametros=comun.PARAMETROS,
    trabajos={
        "leer_correos": transferencias.leer_correos,
        "vencer": cobros.vencer,
        "comparar_noche": extracto.cada_noche,
        "purgar": transferencias.purgar,
    },
    al_iniciar=_al_iniciar,
    plan_contrato=_plan(),
)
