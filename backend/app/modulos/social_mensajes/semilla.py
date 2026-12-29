"""Datos de ejemplo de ensayo (los llama `scripts.sembrar` después de la semilla del núcleo). Idempotente y aditivo.

Cuenta la historia de las pantallas con las personas que ya siembra el núcleo:
- Laura (laura.r) ↔ Motos del Valle S.A.S. sobre la Moto (RF-00142), con un teléfono y un enlace de pago ocultos.
- Laura ↔ andres.m; el grupo «Moteros de Medellín» (de andres.m) con Laura y diana.s y la Moto compartida.
- El canal de RF-00142 con dos novedades del rifador.
- juanca88 le ofrece boletos por fuera a Laura: un caso por revisar en A14 (reportado por Laura).
- A15: pao.v suspendida 30 días con su apelación por resolver.
Si falta alguien del núcleo, no siembra esa parte y lo dice.
"""

from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import reloj
from app.modulos.acceso.modelos import Usuario
from app.modulos.rifas.modelos import Rifa
from app.modulos.social_mensajes import canal, decisiones, filtro, servicio
from app.modulos.social_mensajes.modelos import (
    Apelacion,
    Caso,
    Conversacion,
    EntradaGrupo,
    EstadoApelacion,
    EstadoConversacion,
    EstadoParticipante,
    EstadoSancion,
    Participante,
    Reporte,
    Riesgo,
    RolParticipante,
    Sancion,
    TipoConversacion,
    TipoMensaje,
)


def _u(db: Session, correo: str) -> Usuario | None:
    return db.scalar(select(Usuario).where(Usuario.correo == correo))


def _par(
    db: Session, tipo: str, a: Usuario, b: Usuario, rifa: Rifa | None, rol_b: str = RolParticipante.MIEMBRO
) -> Conversacion:
    clave = servicio.clave_par(a.id, b.id)
    conv = db.scalar(select(Conversacion).where(Conversacion.clave_par == clave))
    if conv is None:
        conv = Conversacion(
            tipo=tipo,
            clave_par=clave,
            rifa_id=rifa.id if rifa else None,
            creado_por=a.id,
            estado=EstadoConversacion.ACTIVA,
        )
        db.add(conv)
        db.flush()
        ahora = reloj.ahora()
        db.add(
            Participante(
                conversacion_id=conv.id,
                usuario_id=a.id,
                rol=RolParticipante.MIEMBRO,
                estado=EstadoParticipante.ACTIVO,
                unido_en=ahora,
            )
        )
        db.add(
            Participante(
                conversacion_id=conv.id, usuario_id=b.id, rol=rol_b, estado=EstadoParticipante.ACTIVO, unido_en=ahora
            )
        )
        db.flush()
    return conv


def _decir(
    db: Session, conv: Conversacion, autor: Usuario | None, texto: str, tipo: str = TipoMensaje.TEXTO, **k: object
):  # type: ignore[no-untyped-def]
    res = filtro.filtrar(texto)
    return servicio.insertar_mensaje(
        db,
        conv,
        autor.id if autor else None,
        tipo,
        res.texto,
        fragmentos=[{"tipo": f.tipo, "inicio": f.inicio, "fin": f.fin, "etiqueta": f.etiqueta} for f in res.fragmentos],
        original=texto if res.hubo_filtro else None,
        **k,  # type: ignore[arg-type]
    )


def ensayo(db: Session) -> list[str]:
    lineas: list[str] = []
    laura = _u(db, "laura@ejemplo.com")
    rifador = _u(db, "andres.gomez@ejemplo.com")
    andres = _u(db, "andres.m@ejemplo.com")
    diana = _u(db, "diana.s@ejemplo.com")
    juanca = _u(db, "juanca88@ejemplo.com")
    pao = _u(db, "pao.v@ejemplo.com")
    agomez = _u(db, "andrea.gomez@clover.example")
    moto = db.scalar(select(Rifa).where(Rifa.codigo == "RF-00142"))
    if not (laura and rifador and andres and moto):
        return ["Sin la semilla del núcleo (Laura, Motos del Valle, andres.m, RF-00142): no se siembran mensajes."]
    if db.scalar(select(Conversacion.id).where(Conversacion.clave_par == servicio.clave_par(laura.id, rifador.id))):
        return ["Mensajes de ejemplo ya sembrados."]

    # C25 / R23: Laura con Motos del Valle sobre la Moto.
    c = _par(db, TipoConversacion.RIFADOR, laura, rifador, moto, RolParticipante.RIFADOR)
    _decir(db, c, laura, "Hola. Compré el 0427. ¿La moto se entrega matriculada?")
    _decir(
        db,
        c,
        rifador,
        "Hola, Laura. Sí, se entrega con matrícula y SOAT del primer año pagados, a nombre de quien gane.",
    )
    _decir(db, c, rifador, "Si quieres más detalles, escríbeme al 315 444 7745")
    _decir(db, c, laura, "Gracias. ¿Puedo comprar otro número por aquí?")
    _decir(db, c, rifador, "Claro, te paso el enlace para pagar: https://nequi.me/p/mt03-0428")
    lineas.append(f"Chat Laura con Motos del Valle ({c.codigo}) con un teléfono y un enlace de pago ocultos")

    # C25 variante comprador: Laura ↔ andres.m
    d = _par(db, TipoConversacion.DIRECTA, andres, laura, None)
    _decir(db, d, andres, "¿Viste que ya van 640 de 1.000 en la de la MT-03?")
    _decir(db, d, laura, "Dale, nos vemos en el grupo.")

    # C26: grupo de andres.m con Laura y diana.s, y la Moto compartida.
    g = Conversacion(
        tipo=TipoConversacion.GRUPO,
        nombre="Moteros de Medellín",
        descripcion="Para hablar de motos y de las rifas en las que participamos.",
        creado_por=andres.id,
        entrada=EntradaGrupo.INVITACION,
        enlace_codigo="7KQ2M",
        enlace_activo=True,
        enlace_vence_en=reloj.ahora() + timedelta(days=30),
        estado=EstadoConversacion.ACTIVA,
    )
    if db.scalar(select(Conversacion.id).where(Conversacion.enlace_codigo == "7KQ2M")):
        g.enlace_codigo = None
        g.enlace_activo = False
        g.enlace_vence_en = None
    db.add(g)
    db.flush()
    ahora = reloj.ahora()
    for u, rol in (
        (andres, RolParticipante.CREADOR),
        (laura, RolParticipante.MIEMBRO),
        (diana, RolParticipante.MIEMBRO),
    ):
        if u is not None:
            db.add(
                Participante(
                    conversacion_id=g.id,
                    usuario_id=u.id,
                    rol=rol,
                    estado=EstadoParticipante.ACTIVO,
                    unido_en=ahora,
                    invitado_por=andres.id,
                )
            )
    db.flush()
    _decir(db, g, None, "andres.m creó el grupo y agregó a laura.r y diana.s.", TipoMensaje.SISTEMA)
    _decir(db, g, andres, "", TipoMensaje.RIFA, rifa_id=moto.id)
    _decir(db, g, andres, "¿Alguien más compró en la de la MT-03?")
    _decir(db, g, laura, "Yo sí. Le pregunté al rifador por la matrícula y viene incluida.")
    lineas.append(f"Grupo «Moteros de Medellín» ({g.codigo}) con la Moto compartida")

    # C28 / R24: canal de la Moto.
    canal_moto = canal.asegurar_canal(db, moto)
    _decir(
        db,
        canal_moto,
        rifador,
        "Empezamos la venta. Clover verificó la rifa. El sorteo es con la Lotería de Medellín.",
        TipoMensaje.NOVEDAD,
        titulo="Empezamos la venta",
    )
    _decir(
        db,
        canal_moto,
        rifador,
        "Llegó la moto a nuestra sede en Cali. Está nueva, en su caja.",
        TipoMensaje.NOVEDAD,
        titulo="Llegó la moto",
    )
    lineas.append(f"Canal de RF-00142 ({canal_moto.codigo}) con dos novedades")

    # A14: juanca88 le ofrece boletos por fuera a Laura; Laura lo reporta.
    if juanca is not None:
        j = _par(db, TipoConversacion.DIRECTA, juanca, laura, None)
        _decir(db, j, juanca, "Hola, vi que sigues la rifa de la Yamaha MT-03.")
        _decir(db, j, laura, "Hola, sí. ¿Por?")
        _decir(db, j, juanca, "Tengo 5 boletos que ya no voy a usar. Te los dejo a $ 60.000 cada uno.")
        malo = _decir(db, j, juanca, "Consígname a Nequi al 3001234512 y te paso el nombre. El sorteo está arreglado.")
        from app.modulos.social_mensajes import reportes

        copia = reportes._copia_conversacion(db, j, malo.secuencia, 11, {str(malo.id)})
        codigo = reportes._nuevo_codigo(db)
        caso = Caso(
            codigo=codigo,
            objeto_tipo="mensaje",
            objeto_id=str(malo.id),
            reportado_id=juanca.id,
            riesgo=Riesgo.ALTO,
            motivo_principal="estafa",
            vence_en=reloj.ahora() + timedelta(hours=24),
        )
        db.add(caso)
        db.flush()
        db.add(
            Reporte(
                codigo=codigo,
                caso_id=caso.id,
                reportante_id=laura.id,
                objeto_tipo="mensaje",
                objeto_id=str(malo.id),
                motivo_codigo="pago_por_fuera",
                detalle="Me ofreció boletos más baratos y me pidió consignarle a Nequi.",
                contexto=copia,
            )
        )
        lineas.append(f"A14: reporte {codigo} por revisar (juanca88, riesgo alto)")

    # A15: pao.v suspendida 30 días con apelación por resolver (decidió Andrea Gómez).
    if pao is not None and agomez is not None:
        s = Sancion(
            usuario_id=pao.id,
            tipo="suspension",
            estado=EstadoSancion.VIGENTE,
            dias=30,
            desde=reloj.ahora() - timedelta(days=5),
            hasta=reloj.ahora() + timedelta(days=25),
            motivo_codigo="datos_contacto",
            detalle_usuario=(
                "Publicaste tu número de teléfono tres veces en un grupo. En Clover no se comparten teléfonos."
            ),
            decidida_por=agomez.id,
        )
        db.add(s)
        db.flush()
        db.refresh(s)
        db.add(
            Apelacion(
                sancion_id=s.id,
                usuario_id=pao.id,
                texto=(
                    "No estaba vendiendo nada: queríamos juntar plata entre amigos para comprar boletos y puse mi "
                    "número para coordinar. Ya entendí la regla."
                ),
                estado=EstadoApelacion.POR_RESOLVER,
                vence_en=reloj.ahora() + timedelta(hours=72),
            )
        )
        lineas.append(f"A15: {s.codigo} suspensión de 30 días de pao.v con apelación por resolver")
    decisiones.registrar_acciones()
    db.commit()
    return lineas
