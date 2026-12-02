"""Acceso: usuarios, roles, códigos de un solo uso, sesiones y buzón simulado."""

import uuid
from datetime import datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import ForeignKey, Index, SmallInteger, String, Text, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base
from app.core.modelos_comunes import SENSIBLE, check_enum, creado_en, id_uuid


class Rol(StrEnum):
    COMPRADOR = "comprador"
    RIFADOR = "rifador"
    # Roles del panel (matriz de A11). «administrador» y «fiscalizador» son los de la primera ronda:
    # administrador = todos los permisos de superadministrador; fiscalizador = fiscalizacion.
    OPERACIONES = "operaciones"
    FINANZAS = "finanzas"
    MODERACION = "moderacion"
    CUMPLIMIENTO = "cumplimiento"
    SUPERADMINISTRADOR = "superadministrador"
    FISCALIZACION = "fiscalizacion"  # solo lectura
    ADMINISTRADOR = "administrador"
    FISCALIZADOR = "fiscalizador"  # solo lectura (nombre de la primera ronda)


ROLES_PANEL = {
    Rol.OPERACIONES,
    Rol.FINANZAS,
    Rol.MODERACION,
    Rol.CUMPLIMIENTO,
    Rol.SUPERADMINISTRADOR,
    Rol.FISCALIZACION,
    Rol.ADMINISTRADOR,
    Rol.FISCALIZADOR,
}
ROLES_SOLO_LECTURA = {Rol.FISCALIZACION, Rol.FISCALIZADOR}


class TipoSesion(StrEnum):
    APP = "app"  # apps de compradores y rifadores (código de un solo uso)
    PANEL = "panel"  # usuario + contraseña + segundo factor
    PANEL_CODIGO = "panel_codigo"  # ingreso al panel solo con código (ensayo, mientras el panel se cambia)


class Canal(StrEnum):
    CORREO = "correo"
    CELULAR = "celular"


class PlataformaPush(StrEnum):
    IOS = "ios"
    ANDROID = "android"
    WEB = "web"


class TipoDocumento(StrEnum):
    CC = "cc"  # Cédula de ciudadanía
    CE = "ce"  # Cédula de extranjería
    PPT = "ppt"  # Permiso por Protección Temporal
    PASAPORTE = "pasaporte"


class Usuario(Base):
    __tablename__ = "usuarios"
    __table_args__ = (
        Index("uq_usuarios_correo", "correo", unique=True, postgresql_where=text("correo IS NOT NULL")),
        Index("uq_usuarios_celular", "celular", unique=True, postgresql_where=text("celular IS NOT NULL")),
        Index(
            "uq_usuarios_documento",
            "tipo_documento",
            "numero_documento",
            unique=True,
            postgresql_where=text("numero_documento IS NOT NULL"),
        ),
        check_enum("tipo_documento", TipoDocumento),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    codigo: Mapped[str] = mapped_column(
        String(16),
        unique=True,
        nullable=False,
        server_default=text("'US-' || nextval('usuario_codigo_seq')::text"),
    )  # US-100214
    correo: Mapped[str | None] = mapped_column(String(254))
    celular: Mapped[str | None] = mapped_column(String(16))  # +573000000000
    alias: Mapped[str | None] = mapped_column(String(40))
    nombres: Mapped[str | None] = mapped_column(String(80))
    apellidos: Mapped[str | None] = mapped_column(String(80))
    tipo_documento: Mapped[str | None] = mapped_column(String(16))
    # Dato personal: se guarda para el boleto nominativo y la entrega del premio; la API solo
    # muestra los últimos 4 dígitos.
    numero_documento: Mapped[str | None] = mapped_column(String(20), info=SENSIBLE)
    mayor_de_edad_declarado_en: Mapped[datetime | None]
    terminos_aceptados_en: Mapped[datetime | None]
    datos_autorizados_en: Mapped[datetime | None]
    activo: Mapped[bool] = mapped_column(nullable=False, default=True)
    creado_en: Mapped[datetime] = creado_en()
    # Segunda ronda: datos sueltos de la cuenta (C16) y del ingreso al panel (A1).
    ciudad: Mapped[str | None] = mapped_column(String(80))
    intereses: Mapped[list[str] | None] = mapped_column(JSONB)
    preferencias_notificacion: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    eliminado_en: Mapped[datetime | None]
    usuario_panel: Mapped[str | None] = mapped_column(String(40), unique=True)  # «agomez»
    contrasena_huella: Mapped[str | None] = mapped_column(String(200), info=SENSIBLE)  # Argon2id
    intentos_fallidos: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0, server_default="0")
    bloqueado_hasta: Mapped[datetime | None]
    ultimo_ingreso: Mapped[datetime | None]

    roles: Mapped[list["UsuarioRol"]] = relationship(
        back_populates="usuario", cascade="all, delete-orphan", lazy="selectin"
    )

    @property
    def lista_roles(self) -> list[str]:
        return sorted(r.rol for r in self.roles)

    def tiene_rol(self, *roles: str) -> bool:
        return any(r.rol in roles for r in self.roles)

    @property
    def datos_completos(self) -> bool:
        return bool(
            self.nombres
            and self.apellidos
            and self.tipo_documento
            and self.numero_documento
            and self.mayor_de_edad_declarado_en
            and self.terminos_aceptados_en
            and self.datos_autorizados_en
        )

    @property
    def nombre_publico(self) -> str:
        """«Laura R.»: nombre e inicial, como en el boleto y el verificador."""
        if not self.nombres:
            return self.alias or "Sin nombre"
        primer_nombre = self.nombres.split()[0]
        inicial = f" {self.apellidos.strip()[0].upper()}." if self.apellidos else ""
        return f"{primer_nombre}{inicial}"

    @property
    def documento_enmascarado(self) -> str | None:
        if not self.numero_documento:
            return None
        return f"terminada en {self.numero_documento[-4:]}"


class UsuarioRol(Base):
    __tablename__ = "usuario_roles"
    __table_args__ = (check_enum("rol", Rol),)

    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True)
    rol: Mapped[str] = mapped_column(String(24), primary_key=True)
    asignado_en: Mapped[datetime] = creado_en()

    usuario: Mapped[Usuario] = relationship(back_populates="roles")


class CodigoAcceso(Base):
    """Código de un solo uso enviado por correo o SMS. Se guarda su huella HMAC, no el código."""

    __tablename__ = "codigos_acceso"
    __table_args__ = (
        Index("ix_codigos_acceso_destino", "destino", "creado_en"),
        check_enum("canal", Canal),
    )

    id: Mapped[uuid.UUID] = id_uuid()
    canal: Mapped[str] = mapped_column(String(16), nullable=False)
    destino: Mapped[str] = mapped_column(String(254), nullable=False)
    codigo_huella: Mapped[str] = mapped_column(String(64), nullable=False)
    expira_en: Mapped[datetime] = mapped_column(nullable=False)
    intentos: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    usado_en: Mapped[datetime | None]
    creado_en: Mapped[datetime] = creado_en()


class Sesion(Base):
    __tablename__ = "sesiones"

    id: Mapped[uuid.UUID] = id_uuid()
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    token_huella: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    creada_en: Mapped[datetime] = creado_en()
    expira_en: Mapped[datetime] = mapped_column(nullable=False)
    revocada_en: Mapped[datetime | None]
    revocada_motivo: Mapped[str | None] = mapped_column(String(24))  # «reemplazada» (sesión única), «salida»…
    tipo: Mapped[str] = mapped_column(String(16), nullable=False, default=TipoSesion.APP, server_default="app")
    ultima_actividad: Mapped[datetime | None]  # para el cierre por inactividad del panel


class MensajeSimulado(Base):
    """Buzón del notificador simulado (correo y SMS). Solo existe fuera de producción.

    En ensayo el código de acceso se puede leer aquí (GET /ensayo/buzon) porque no se envía nada real.
    """

    __tablename__ = "buzon_simulado"
    id: Mapped[uuid.UUID] = id_uuid()
    canal: Mapped[str] = mapped_column(String(16), nullable=False)
    destino: Mapped[str] = mapped_column(String(254), nullable=False, index=True)
    asunto: Mapped[str] = mapped_column(String(160), nullable=False)
    cuerpo: Mapped[str] = mapped_column(Text, nullable=False)
    creado_en: Mapped[datetime] = creado_en()


class IntentoIngresoPanel(Base):
    """Paso 1 de A1 superado (usuario y contraseña): espera el segundo factor (código al correo o celular)."""

    __tablename__ = "intentos_ingreso_panel"

    id: Mapped[uuid.UUID] = id_uuid()
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    canal: Mapped[str] = mapped_column(String(16), nullable=False)
    destino: Mapped[str] = mapped_column(String(254), nullable=False)
    codigo_huella: Mapped[str] = mapped_column(String(64), nullable=False)
    intentos: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    expira_en: Mapped[datetime] = mapped_column(nullable=False)
    usado_en: Mapped[datetime | None]
    creado_en: Mapped[datetime] = creado_en()


class DispositivoPush(Base):
    """Token de notificaciones push de un teléfono o navegador (el envío real está fuera de alcance)."""

    __tablename__ = "dispositivos_push"
    __table_args__ = (check_enum("plataforma", PlataformaPush),)

    id: Mapped[uuid.UUID] = id_uuid()
    usuario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    token: Mapped[str] = mapped_column(String(400), nullable=False, unique=True)
    plataforma: Mapped[str] = mapped_column(String(16), nullable=False)
    creado_en: Mapped[datetime] = creado_en()
    ultimo_uso: Mapped[datetime | None]


class PermisoRol(Base):
    """Matriz de A11: qué permisos tiene cada rol del panel. La siembra parte de `acceso/permisos_base.py`."""

    __tablename__ = "permisos_rol"

    rol: Mapped[str] = mapped_column(String(24), primary_key=True)
    permiso: Mapped[str] = mapped_column(String(48), primary_key=True)
