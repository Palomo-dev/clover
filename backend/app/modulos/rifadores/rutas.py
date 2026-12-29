"""Rutas de rifadores: alta (R2), verificación (R3, R4), cuenta bancaria (R5), inicio (R6), ventas de una
rifa (R14), historial y documentos (R18), perfil público (R19) y la cola mínima de verificaciones del
panel (A3)."""

import uuid
from typing import Any, Literal

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.core.db import obtener_db
from app.core.errores import NoEncontrado
from app.core.idiomas import mensaje
from app.core.limites import limitar
from app.core.paginacion import Pagina, Paginacion, paginacion
from app.modulos.acceso.dependencias import idioma_pedido, requiere_permiso, solo_rifador, usuario_actual
from app.modulos.acceso.esquemas import CasoAsignado, PasarCaso
from app.modulos.acceso.modelos import Usuario
from app.modulos.rifadores import (
    certificados,
    cuentas_panel,
    historial,
    lecturas,
    perfil_publico,
    previa,
    recordatorio_banco,
    registrados,
    servicio,
    ventas,
    videollamadas,
)
from app.modulos.rifadores.esquemas import (
    AgendaVideollamada,
    CertificadoPanel,
    CiudadSugerida,
    CodigoCuentaEnviado,
    CuentaBancariaPanel,
    CuentaBancariaRespuesta,
    CuentaRegistrada,
    DecisionCertificado,
    DecisionCertificadoRespuesta,
    DecisionCuenta,
    DecisionCuentaRespuesta,
    DecisionRespuesta,
    DecisionVerificacion,
    DocumentoCompleto,
    DocumentosRespuesta,
    EstadoVerificacionRespuesta,
    HistorialFila,
    InicioRespuesta,
    LecturaCertificacion,
    NumeroVendido,
    PerfilPublicoRespuesta,
    PerfilRifadorRespuesta,
    RecordatorioBanco,
    ResultadoVideollamada,
    SolicitudCertificado,
    SolicitudCodigoCuenta,
    SolicitudCuentaBancaria,
    SolicitudLectura,
    SolicitudPerfilPublico,
    SolicitudRegistro,
    SolicitudValidacion,
    SolicitudVerificacion,
    ValidacionRegistro,
    VentaReciente,
    VentasDeUnaRifa,
    VentasRifaRespuesta,
    VerDocumento,
    VerificacionDetalle,
    VerificacionPanel,
    VideollamadaPanel,
)
from app.modulos.rifas import servicio as rifas

router = APIRouter(tags=["Rifadores"])
panel = APIRouter(tags=["Panel · Perfiles"])


@router.post(
    "/rifador/registro",
    response_model=PerfilRifadorRespuesta,
    status_code=201,
    summary="Crear la cuenta de rifador: persona natural o jurídica y declaraciones (R2)",
)
def registrar(
    cuerpo: SolicitudRegistro,
    usuario: Usuario = Depends(usuario_actual),
    idioma: str = Depends(idioma_pedido),
    db: Session = Depends(obtener_db),
) -> PerfilRifadorRespuesta:
    perfil = servicio.registrar(db, usuario, cuerpo.model_dump(), idioma)
    return PerfilRifadorRespuesta(**servicio.perfil_publico(db, perfil))


@router.get("/rifador/perfil", response_model=PerfilRifadorRespuesta, summary="Mi perfil de rifador (R2, R6)")
def mi_perfil(usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> PerfilRifadorRespuesta:
    return PerfilRifadorRespuesta(**servicio.perfil_publico(db, servicio.perfil_de(db, usuario.id)))


@router.post(
    "/rifador/verificacion",
    response_model=EstadoVerificacionRespuesta,
    status_code=201,
    summary="Enviar la verificación de identidad: cédula, autorización biométrica y selfie (R3 → R4)",
)
def enviar_verificacion(
    cuerpo: SolicitudVerificacion, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> EstadoVerificacionRespuesta:
    return EstadoVerificacionRespuesta(**servicio.enviar_verificacion(db, usuario, cuerpo.model_dump()))


@router.get(
    "/rifador/verificacion",
    response_model=EstadoVerificacionRespuesta,
    summary="Estado de la verificación: Aprobada, En revisión manual o Rechazada (R4)",
)
def estado_verificacion(
    usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> EstadoVerificacionRespuesta:
    return EstadoVerificacionRespuesta(**servicio.estado_verificacion(db, usuario))


@router.post(
    "/rifador/registro/validacion",
    response_model=ValidacionRegistro,
    summary="Revisar NIT, cédula, correo y celular antes de pedir el código de registro (R2, sin sesión)",
    dependencies=[Depends(limitar("registro_validacion", 10))],
)
def validar_registro(
    cuerpo: SolicitudValidacion, idioma: str = Depends(idioma_pedido), db: Session = Depends(obtener_db)
) -> ValidacionRegistro:
    r = previa.validar(db, cuerpo.model_dump())
    return ValidacionRegistro(
        puede_seguir=r["puede_seguir"],
        campos=[{**c, "mensaje": mensaje(c["mensaje"], idioma)[0]} for c in r["campos"]],
        aviso=mensaje(r["aviso"], idioma)[0],
    )


@router.post(
    "/rifador/verificacion/videollamada",
    response_model=EstadoVerificacionRespuesta,
    status_code=201,
    summary="Pedir la verificación por videollamada, sin fotos ni selfie (R3 → R4)",
)
def pedir_videollamada(
    usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> EstadoVerificacionRespuesta:
    datos = {"biometria_autorizada": False}
    return EstadoVerificacionRespuesta(**servicio.enviar_verificacion(db, usuario, datos, por_videollamada=True))


@router.post(
    "/rifador/cuenta-bancaria/codigo",
    response_model=CodigoCuentaEnviado,
    status_code=201,
    summary="Revisar la cuenta bancaria y enviar el código que la autoriza (R5)",
    dependencies=[Depends(limitar("codigos"))],
)
def pedir_codigo_cuenta(
    cuerpo: SolicitudCodigoCuenta, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> CodigoCuentaEnviado:
    return CodigoCuentaEnviado(**servicio.pedir_codigo_cuenta(db, usuario, cuerpo.model_dump()))


@router.post(
    "/rifador/cuenta-bancaria/certificacion",
    response_model=LecturaCertificacion,
    summary="Leer la certificación recién subida: si no sirve, dice por qué; si sirve, qué cuenta es (R5)",
    dependencies=[Depends(limitar("certificacion", 20))],
)
def leer_certificacion(
    cuerpo: SolicitudLectura, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> LecturaCertificacion:
    perfil = servicio.perfil_de(db, usuario.id)
    return LecturaCertificacion(**lecturas.leer_certificacion(db, usuario, perfil, cuerpo.certificacion_ref))


@router.post(
    "/rifador/cuenta-bancaria/recordatorio",
    response_model=RecordatorioBanco,
    summary="«Lo hago después»: enviar el enlace para registrar la cuenta y recordarlo (R5)",
)
def recordar_cuenta(usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> RecordatorioBanco:
    return RecordatorioBanco(**recordatorio_banco.pedir(db, usuario))


@router.get(
    "/rifador/cuenta-bancaria/bancos",
    response_model=list[str],
    summary="Los bancos que se pueden elegir para recibir los pagos (R5)",
)
def bancos(_: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> list[str]:
    return servicio.bancos(db)


@router.put(
    "/rifador/cuenta-bancaria",
    response_model=CuentaBancariaRespuesta,
    summary="Registrar o cambiar la cuenta bancaria donde se desembolsa, con el código que la autoriza (R5)",
)
def guardar_cuenta(
    cuerpo: SolicitudCuentaBancaria, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> CuentaBancariaRespuesta:
    cuenta = servicio.guardar_cuenta(db, usuario, cuerpo.model_dump())
    perfil = servicio.perfil_de(db, usuario.id)
    mensaje = servicio.mensaje_cuenta_guardada(cuenta)
    return CuentaBancariaRespuesta(**servicio.cuenta_publica(db, cuenta, perfil, mensaje))


@router.get(
    "/rifador/cuenta-bancaria",
    response_model=CuentaBancariaRespuesta,
    summary="Mi cuenta bancaria activa, con el número enmascarado (R5)",
)
def ver_cuenta(usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> CuentaBancariaRespuesta:
    perfil = servicio.perfil_de(db, usuario.id)
    cuenta = servicio.cuenta_activa(db, perfil.usuario_id)
    if cuenta is None:
        raise NoEncontrado("Aún no registras tu cuenta bancaria.", "SIN_CUENTA_BANCARIA")
    return CuentaBancariaRespuesta(**servicio.cuenta_publica(db, cuenta, perfil))


@router.get(
    "/rifador/inicio",
    response_model=InicioRespuesta,
    summary="Inicio del rifador: ventas de hoy, cupo del mes, rifas activas y pendientes (R6)",
)
def inicio(usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> InicioRespuesta:
    return InicioRespuesta(**servicio.inicio(db, usuario))


# ---- R14 · Panel de la rifa -----------------------------------------------------------------------


@router.get(
    "/rifador/ventas",
    response_model=list[VentasDeUnaRifa],
    summary="Las ventas de todas mis rifas en venta, con sus tres últimas compras (R6)",
)
def ventas_de_todas(
    usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> list[VentasDeUnaRifa]:
    return [VentasDeUnaRifa(**v) for v in ventas.de_todas(db, usuario)]


@router.get(
    "/rifador/rifas/{codigo}/ventas",
    response_model=VentasRifaRespuesta,
    summary="Ventas en vivo de mi rifa: hoy, total, compradores, últimos 7 días y reservas (R14)",
)
def ventas_rifa(
    codigo: str, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> VentasRifaRespuesta:
    return VentasRifaRespuesta(**ventas.ventas(db, rifas.rifa_del_rifador(db, codigo, usuario)))


@router.get(
    "/rifador/rifas/{codigo}/ventas/recientes",
    response_model=Pagina[VentaReciente],
    summary="Compras recientes de mi rifa, sin documento ni contacto (R14, paginado)",
)
def ventas_recientes(
    codigo: str,
    pag: Paginacion = Depends(paginacion),
    usuario: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> Pagina[VentaReciente]:
    pagina = ventas.ventas_recientes(db, rifas.rifa_del_rifador(db, codigo, usuario), pag)
    return pag.armar([VentaReciente(**v) for v in pagina.items], pagina.total)


@router.get(
    "/rifador/rifas/{codigo}/numeros/{numero}",
    response_model=NumeroVendido,
    summary="Un número de mi rifa: su estado y, si se vendió, el alias de quien lo compró (R14)",
)
def numero_de_mi_rifa(
    codigo: str, numero: int, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> NumeroVendido:
    return NumeroVendido(**ventas.numero(db, rifas.rifa_del_rifador(db, codigo, usuario), numero))


# ---- R18 · Historial y documentos ------------------------------------------------------------------


@router.get(
    "/rifador/historial",
    response_model=Pagina[HistorialFila],
    summary="Rifas anteriores: sorteadas, con premio entregado o liquidadas (R18, paginado)",
)
def ver_historial(
    pag: Paginacion = Depends(paginacion),
    usuario: Usuario = Depends(solo_rifador),
    db: Session = Depends(obtener_db),
) -> Pagina[HistorialFila]:
    pagina = historial.historial(db, usuario, pag)
    return pag.armar([HistorialFila(**f) for f in pagina.items], pagina.total)


@router.get(
    "/rifador/documentos",
    response_model=DocumentosRespuesta,
    summary="Documentos: certificado de Cámara, identidad, certificación bancaria y pólizas (R18)",
)
def ver_documentos(usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> DocumentosRespuesta:
    return DocumentosRespuesta(**historial.documentos(db, usuario))


@router.post(
    "/rifador/documentos/certificado",
    response_model=DocumentosRespuesta,
    status_code=201,
    summary="Mandar un certificado de Cámara de Comercio nuevo. El vigente sigue sirviendo mientras se revisa (R18)",
)
def enviar_certificado(
    cuerpo: SolicitudCertificado, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> DocumentosRespuesta:
    certificados.enviar(db, usuario, cuerpo.archivo_ref)
    return DocumentosRespuesta(**historial.documentos(db, usuario))


# ---- R19 · Perfil público -----------------------------------------------------------------------------


@router.get(
    "/rifador/perfil-publico",
    response_model=PerfilPublicoRespuesta,
    summary="Mi perfil público: descripción, foto, ciudad, insignia y cifras (R19)",
)
def ver_perfil_publico(
    usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> PerfilPublicoRespuesta:
    return PerfilPublicoRespuesta(**perfil_publico.ver(db, usuario))


@router.get(
    "/rifador/perfil-publico/ciudad-sugerida",
    response_model=CiudadSugerida,
    summary="La ciudad que dice mi cédula, para proponerla en el perfil público. No se guarda sola",
    dependencies=[Depends(limitar("ciudad_sugerida", 20))],
)
def ver_ciudad_sugerida(usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)) -> CiudadSugerida:
    return CiudadSugerida(ciudad=perfil_publico.ciudad_de_cedula(db, usuario))


@router.patch(
    "/rifador/perfil-publico",
    response_model=PerfilPublicoRespuesta,
    summary="Editar descripción, foto y ciudad del perfil público (R19). Lo demás lo pone Clover",
)
def editar_perfil_publico(
    cuerpo: SolicitudPerfilPublico, usuario: Usuario = Depends(solo_rifador), db: Session = Depends(obtener_db)
) -> PerfilPublicoRespuesta:
    return PerfilPublicoRespuesta(**perfil_publico.actualizar(db, usuario, cuerpo.model_dump(exclude_unset=True)))


# ---- Panel A3 ------------------------------------------------------------------------------------


@panel.get(
    "/admin/cuentas",
    response_model=Pagina[CuentaRegistrada],
    summary="Todas las cuentas registradas, la más nueva primero, también sin terminar (A3)",
)
def listar_registrados(
    tipo: Literal["todos", "rifadores", "compradores", "sin_terminar"] = Query(default="todos"),
    q: str | None = Query(default=None, max_length=80, description="Nombre, alias, código o correo"),
    pag: Paginacion = Depends(paginacion),
    actor: Usuario = Depends(requiere_permiso("perfiles.ver", lectura=True)),
    db: Session = Depends(obtener_db),
) -> Pagina[CuentaRegistrada]:
    filas, total = registrados.listar(db, actor, pag, tipo, q)
    return pag.armar([CuentaRegistrada(**f) for f in filas], total)


@panel.get(
    "/admin/verificaciones",
    response_model=Pagina[VerificacionPanel],
    summary="Cola de verificaciones de identidad por revisar (A3)",
)
def cola_verificaciones(
    estado: Literal["en_revision_manual", "aprobada", "rechazada", "todas"] = Query(default="en_revision_manual"),
    pag: Paginacion = Depends(paginacion),
    actor: Usuario = Depends(requiere_permiso("perfiles.ver", lectura=True)),
    db: Session = Depends(obtener_db),
) -> Pagina[VerificacionPanel]:
    pagina = servicio.cola_verificaciones(db, actor, pag, None if estado == "todas" else estado)
    return pag.armar([VerificacionPanel(**f) for f in pagina.items], pagina.total)


@panel.get(
    "/admin/verificaciones/{verificacion_id}",
    response_model=VerificacionDetalle,
    summary="Una verificación con lo que ayuda a decidir: nacimiento, intentos, compras y reportes (A3)",
)
def detalle_verificacion(
    verificacion_id: uuid.UUID,
    lector: Usuario = Depends(requiere_permiso("perfiles.ver", lectura=True)),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return servicio.detalle_verificacion(db, lector, verificacion_id)


@panel.post(
    "/admin/verificaciones/{verificacion_id}/documento",
    response_model=DocumentoCompleto,
    summary="Ver el documento completo, con motivo; cada consulta queda en la bitácora (A3)",
)
def ver_documento(
    verificacion_id: uuid.UUID,
    cuerpo: VerDocumento,
    respuesta: Response,
    actor: Usuario = Depends(requiere_permiso("perfiles.ver_documento")),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    respuesta.headers["Cache-Control"] = "no-store"
    return servicio.ver_documento(db, actor, verificacion_id, cuerpo.motivo_codigo, cuerpo.motivo_detalle)


@panel.post(
    "/admin/verificaciones/{verificacion_id}/asignacion",
    response_model=CasoAsignado,
    summary="Pasarle la verificación a otra persona del equipo, con motivo (A3)",
)
def pasar_verificacion(
    verificacion_id: uuid.UUID,
    cuerpo: PasarCaso,
    actor: Usuario = Depends(requiere_permiso("perfiles.decidir")),
    db: Session = Depends(obtener_db),
) -> dict[str, Any]:
    return servicio.pasar_verificacion(
        db, actor, verificacion_id, cuerpo.responsable, cuerpo.motivo_codigo, cuerpo.motivo_detalle
    )


@panel.post(
    "/admin/verificaciones/{verificacion_id}/decision",
    response_model=DecisionRespuesta,
    summary="Aprobar o rechazar una verificación en revisión manual, con motivo de la lista (A3)",
)
def decidir(
    verificacion_id: uuid.UUID,
    cuerpo: DecisionVerificacion,
    admin: Usuario = Depends(requiere_permiso("perfiles.decidir")),
    db: Session = Depends(obtener_db),
) -> DecisionRespuesta:
    resultado = servicio.decidir_verificacion(
        db,
        admin,
        verificacion_id,
        cuerpo.decision,
        cuerpo.motivo_codigo,
        cuerpo.motivo,
        motivo_detalle=cuerpo.motivo_detalle,
        permitir_nuevo_intento=cuerpo.permitir_nuevo_intento,
        nota=cuerpo.nota,
        confirma_revision=cuerpo.confirma_revision,
        personas_distintas=cuerpo.personas_distintas,
    )
    return DecisionRespuesta(**resultado)


@panel.get(
    "/admin/certificados",
    response_model=Pagina[CertificadoPanel],
    summary="Certificados de Cámara de Comercio nuevos por revisar, el más antiguo primero (A3)",
)
def listar_certificados(
    estado: Literal["en_revision", "aprobada", "devuelta", "todas"] = Query(default="en_revision"),
    pag: Paginacion = Depends(paginacion),
    _: Usuario = Depends(requiere_permiso("perfiles.ver", lectura=True)),
    db: Session = Depends(obtener_db),
) -> Pagina[CertificadoPanel]:
    filas, total = certificados.listar(db, pag, estado)
    return pag.armar([CertificadoPanel(**f) for f in filas], total)


@panel.post(
    "/admin/certificados/{renovacion_id}/decision",
    response_model=DecisionCertificadoRespuesta,
    summary="Aprobar el certificado nuevo de una empresa o devolverlo con motivo (A3)",
)
def decidir_certificado(
    renovacion_id: uuid.UUID,
    cuerpo: DecisionCertificado,
    actor: Usuario = Depends(requiere_permiso("perfiles.decidir")),
    db: Session = Depends(obtener_db),
) -> DecisionCertificadoRespuesta:
    return DecisionCertificadoRespuesta(
        **certificados.decidir(db, actor, renovacion_id, cuerpo.decision, cuerpo.motivo_codigo, cuerpo.motivo_detalle)
    )


_VER_CUENTAS = requiere_permiso("cuentas.confirmar", "finanzas.ver", lectura=True)


@panel.get(
    "/admin/cuentas-bancarias",
    response_model=Pagina[CuentaBancariaPanel],
    summary="Cuentas bancarias de rifadores por confirmar, la más antigua primero",
)
def listar_cuentas(
    estado: Literal["por_confirmar", "devuelta", "confirmada", "todas"] = Query(default="por_confirmar"),
    pag: Paginacion = Depends(paginacion),
    _: Usuario = Depends(_VER_CUENTAS),
    db: Session = Depends(obtener_db),
) -> Pagina[CuentaBancariaPanel]:
    filas, total = cuentas_panel.listar(db, pag, estado)
    return pag.armar([CuentaBancariaPanel(**f) for f in filas], total)


@panel.get(
    "/admin/cuentas-bancarias/{cuenta_id}",
    response_model=CuentaBancariaPanel,
    summary="Una cuenta bancaria con su certificación",
)
def ver_cuenta_panel(
    cuenta_id: uuid.UUID, _: Usuario = Depends(_VER_CUENTAS), db: Session = Depends(obtener_db)
) -> CuentaBancariaPanel:
    return CuentaBancariaPanel(**cuentas_panel.detalle(db, cuenta_id))


@panel.post(
    "/admin/cuentas-bancarias/{cuenta_id}/decision",
    response_model=DecisionCuentaRespuesta,
    summary="Confirmar la cuenta bancaria de un rifador o devolverla con motivo",
)
def decidir_cuenta(
    cuenta_id: uuid.UUID,
    cuerpo: DecisionCuenta,
    actor: Usuario = Depends(requiere_permiso("cuentas.confirmar")),
    db: Session = Depends(obtener_db),
) -> DecisionCuentaRespuesta:
    return DecisionCuentaRespuesta(
        **cuentas_panel.decidir(db, actor, cuenta_id, cuerpo.decision, cuerpo.motivo_codigo, cuerpo.motivo_detalle)
    )


@panel.get(
    "/admin/videollamadas",
    response_model=Pagina[VideollamadaPanel],
    summary="Videollamadas de verificación por agendar y agendadas, la más urgente primero (A3)",
)
def ver_videollamadas(
    estado: Literal["pedida", "agendada", "resuelta", "abiertas", "todas"] = Query(default="abiertas"),
    pag: Paginacion = Depends(paginacion),
    _: Usuario = Depends(requiere_permiso("perfiles.ver", lectura=True)),
    db: Session = Depends(obtener_db),
) -> Pagina[VideollamadaPanel]:
    filas, total = videollamadas.listar(db, pag, estado)
    return pag.armar([VideollamadaPanel(**f) for f in filas], total)


@panel.put(
    "/admin/videollamadas/{videollamada_id}/agenda",
    response_model=VideollamadaPanel,
    summary="Agendar la videollamada o cambiarle la hora; se le avisa al rifador (A3)",
)
def agendar_videollamada(
    videollamada_id: uuid.UUID,
    cuerpo: AgendaVideollamada,
    admin: Usuario = Depends(requiere_permiso("perfiles.decidir")),
    db: Session = Depends(obtener_db),
) -> VideollamadaPanel:
    return VideollamadaPanel(**videollamadas.agendar(db, admin, videollamada_id, cuerpo.cuando, cuerpo.enlace))


@panel.post(
    "/admin/videollamadas/{videollamada_id}/resultado",
    response_model=VideollamadaPanel,
    summary="Registrar cómo terminó: aprobada, rechazada o no asistió (A3)",
)
def resolver_videollamada(
    videollamada_id: uuid.UUID,
    cuerpo: ResultadoVideollamada,
    admin: Usuario = Depends(requiere_permiso("perfiles.decidir")),
    db: Session = Depends(obtener_db),
) -> VideollamadaPanel:
    v = videollamadas.para_resolver(db, admin, videollamada_id)
    if cuerpo.resultado == "no_asistio":
        return VideollamadaPanel(**videollamadas.no_asistio(db, admin, v))
    servicio.decidir_verificacion(
        db,
        admin,
        v.verificacion_id,
        "aprobar" if cuerpo.resultado == "aprobada" else "rechazar",
        cuerpo.motivo_codigo,
        motivo_detalle=cuerpo.motivo_detalle,
        permitir_nuevo_intento=cuerpo.permitir_nuevo_intento,
        nota=cuerpo.nota,
        confirma_revision=cuerpo.confirma_revision,
        personas_distintas=cuerpo.personas_distintas,
    )
    return VideollamadaPanel(**videollamadas.fila(db, v))


router.include_router(panel)
