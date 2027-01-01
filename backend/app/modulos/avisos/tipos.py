"""Catálogo de avisos: a qué app van, con qué ícono, qué preferencia los apaga y por dónde salen.

- `preferencia` None: obligatorio (pagos, premios, seguridad). Si la persona apaga la preferencia, el aviso queda en la
  app, pero no sale ni al celular ni al correo.
- `correo`: «si», «no» u «opcional» (solo a quien activó «Recibirlas también por correo»).
- `urgente`: suena en el celular aunque sea de noche. Lo demás espera a la mañana (`avisos_silencio_*`).
- `pasajero`: a la mañana ya no sirve. Si no puede sonar ahora, no suena; el aviso queda en la app.
"""

from dataclasses import dataclass

from app.modulos.avisos.modelos import AppAviso

C, R, AMBAS = AppAviso.COMPRADORES, AppAviso.RIFADORES, AppAviso.AMBAS


@dataclass(frozen=True)
class Tipo:
    app: str
    icono: str
    preferencia: str | None = None
    correo: str = "si"
    celular: bool = True
    urgente: bool = False
    pasajero: bool = False
    boton: str = "Ver en Clover"


TIPOS: dict[str, Tipo] = {
    # ---- quien compra
    "compra_aprobada": Tipo(C, "boleto", urgente=True, boton="Ver mis boletos"),
    "compra_rechazada": Tipo(C, "alerta", urgente=True, boton="Intentar de nuevo"),
    "reserva_por_vencer": Tipo(C, "reloj", correo="no", urgente=True),
    "sorteo_cercano": Tipo(C, "campana", preferencia="sorteos", correo="no"),
    "sorteo_nueva_fecha": Tipo(C, "campana", preferencia="resultados", boton="Ver la rifa"),
    "resultado": Tipo(C, "reloj", preferencia="resultados", boton="Ver el resultado"),
    "ganaste": Tipo(C, "corona", preferencia="premios", urgente=True, boton="Reclamar mi premio"),
    "entrega": Tipo(C, "regalo", preferencia="premios", boton="Ver mi premio"),
    "devolucion": Tipo(C, "plata", boton="Ver mis boletos"),
    "boleto_sellado": Tipo(C, "cadena", correo="no", celular=False),
    "rifa_de_quien_sigo": Tipo(C, "regalo", preferencia="seguidos", correo="opcional", boton="Ver la rifa"),
    "rifa_de_interes": Tipo(C, "regalo", preferencia="novedades_rifas", correo="opcional", boton="Ver la rifa"),
    "en_vivo": Tipo(C, "video", preferencia="seguidos", correo="no", pasajero=True, boton="Ver en vivo"),
    # Lo pidió con «Recordarme»: por eso suena aunque sea de noche.
    "en_vivo_recordado": Tipo(C, "video", correo="no", urgente=True, boton="Ver en vivo"),
    "novedad_canal": Tipo(C, "campana", preferencia="mensajes", correo="no"),
    "respuesta_pregunta": Tipo(C, "chat", preferencia="mensajes", correo="no"),
    "regalo_ganado": Tipo(C, "regalo", preferencia="premios", boton="Dejar mis datos"),
    "regalo_plazo": Tipo(C, "reloj", preferencia="premios", boton="Ver mi regalo"),  # si se vence, pierde algo
    "regalo": Tipo(C, "regalo", preferencia="premios", correo="no"),
    "pais_abierto": Tipo(C, "campana", correo="no"),  # lo pidió con «Avísame cuando abran»
    # Tu control: los pidió la persona, por eso no se apagan. Nunca llevan rifas.
    "control": Tipo(C, "reloj", boton="Ver tu control"),
    "confirmar_identidad": Tipo(C, "cuenta", boton="Confirmar mis datos"),
    "control_app": Tipo(C, "reloj", correo="no", celular=False),
    # ---- quien rifa
    "venta": Tipo(R, "boleto", correo="no"),
    "pregunta": Tipo(R, "chat", preferencia="preguntas", correo="no"),
    "revision_rifa": Tipo(R, "alerta", preferencia="revisiones", boton="Ver mi rifa"),
    "revision_video": Tipo(R, "video", preferencia="revisiones", correo="no"),
    "identidad": Tipo(R, "persona", preferencia="revisiones", boton="Ver mi identidad"),
    "sorteo_rifador": Tipo(R, "campana", preferencia="sorteo_entrega", boton="Ver mi rifa"),
    "entrega_rifador": Tipo(R, "regalo", preferencia="sorteo_entrega", boton="Ver la entrega"),
    "regalo_rifador": Tipo(R, "regalo", preferencia="sorteo_entrega", correo="no"),
    "regalo_plazo_rifador": Tipo(R, "reloj", preferencia="sorteo_entrega", boton="Ver el regalo"),
    "dinero_rifador": Tipo(R, "plata", boton="Ver la liquidación"),
    "resumen_ventas": Tipo(R, "plata", preferencia="resumen_ventas", boton="Ver mis rifas"),
    "sorteo_aleatorio_listo": Tipo(R, "campana", correo="no"),  # lo pidió con «Avisarme cuando esté»
    # ---- entre personas y grupos (quien rifa los ve en las dos apps si son de sus grupos)
    "amistad": Tipo(C, "persona", preferencia="mensajes", correo="no"),
    "solicitud_mensaje": Tipo(C, "chat", preferencia="mensajes", correo="no"),
    "grupo": Tipo(C, "chat", preferencia="mensajes", correo="no"),
    "foto_revisada": Tipo(C, "alerta", preferencia="mensajes", correo="no"),  # la app la dice quien avisa
    # ---- las dos apps
    "mensaje": Tipo(C, "chat", preferencia="mensajes", correo="no"),  # quien rifa lo recibe en su app
    "seguridad": Tipo(AMBAS, "escudo", urgente=True, boton="Revisar mi cuenta"),
    "ingreso_nuevo": Tipo(AMBAS, "escudo", correo="no", urgente=True),
    "cuenta": Tipo(AMBAS, "escudo", boton="Ver mi cuenta"),
    "soporte": Tipo(AMBAS, "chat", boton="Ver la respuesta"),
}
