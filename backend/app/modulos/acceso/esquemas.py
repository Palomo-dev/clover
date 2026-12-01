from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field
from sqlalchemy.orm import object_session

from app.modulos.acceso import permisos as permisos_panel
from app.modulos.acceso.modelos import Usuario


class SolicitudCodigo(BaseModel):
    canal: Literal["correo", "celular"]
    destino: str = Field(min_length=3, max_length=254, examples=["laura@ejemplo.com"])


class CodigoEnviado(BaseModel):
    canal: str
    destino: str
    expira_en: datetime
    reenviar_desde: datetime


class SolicitudIngreso(BaseModel):
    canal: Literal["correo", "celular"]
    destino: str = Field(min_length=3, max_length=254)
    codigo: str = Field(min_length=6, max_length=6, pattern=r"^\d{6}$")
    app: Literal["compradores", "rifadores", "panel"] = "compradores"


class UsuarioPublico(BaseModel):
    """Lo que el propio usuario ve de sí mismo. El documento sale enmascarado, nunca completo."""

    id: str
    codigo: str
    correo: str | None
    celular: str | None
    alias: str | None
    nombres: str | None
    apellidos: str | None
    nombre_publico: str
    tipo_documento: str | None
    documento: str | None
    roles: list[str]
    datos_completos: bool
    # Segunda ronda (A11): permisos del panel según la matriz y si el rol es de solo lectura.
    permisos: list[str] = []
    solo_lectura: bool = False
    usuario_panel: str | None = None

    @classmethod
    def de(cls, u: Usuario) -> "UsuarioPublico":
        db = object_session(u)
        lista = sorted(permisos_panel.permisos_de(db, u)) if db is not None else []
        return cls(
            id=str(u.id),
            codigo=u.codigo,
            correo=u.correo,
            celular=u.celular,
            alias=u.alias,
            nombres=u.nombres,
            apellidos=u.apellidos,
            nombre_publico=u.nombre_publico,
            tipo_documento=u.tipo_documento,
            documento=u.documento_enmascarado,
            roles=u.lista_roles,
            datos_completos=u.datos_completos,
            permisos=lista,
            solo_lectura=permisos_panel.es_solo_lectura(u),
            usuario_panel=u.usuario_panel,
        )


class SesionAbierta(BaseModel):
    token: str
    tipo: str = "bearer"
    es_nuevo: bool
    usuario: UsuarioPublico


class DatosComprador(BaseModel):
    """C5 paso 3 · Tus datos."""

    nombres: str = Field(min_length=1, max_length=80)
    apellidos: str = Field(min_length=1, max_length=80)
    tipo_documento: Literal["cc", "ce", "ppt", "pasaporte"]
    numero_documento: str = Field(min_length=4, max_length=20)
    alias: str | None = Field(default=None, max_length=40)
    mayor_de_edad: bool
    acepta_terminos: bool
    autoriza_datos: bool


# ---- A1 · ingreso del panel con contraseña y segundo factor --------------------------------------------


class IngresoPanel(BaseModel):
    usuario: str = Field(min_length=1, max_length=254, description="Usuario del panel («agomez») o correo")
    contrasena: str = Field(min_length=1, max_length=200)


class SegundoFactorEnviado(BaseModel):
    intento: str
    canal: str
    destino: str = Field(description="Enmascarado: «a•••@clover.example»")
    expira_en: datetime
    intentos_restantes: int = Field(description="Intentos para escribir el código")


class SegundoFactor(BaseModel):
    intento: str = Field(min_length=1, max_length=64)
    codigo: str = Field(min_length=6, max_length=6, pattern=r"^\d{6}$")


class SesionPanel(BaseModel):
    token: str
    tipo: str = "bearer"
    expira_inactividad: datetime
    usuario: UsuarioPublico


# ---- A11 · matriz de permisos y equipo -----------------------------------------------------------------


class MatrizPermisos(BaseModel):
    roles: list[str]
    permisos: list[str]
    matriz: dict[str, list[str]]
    solo_lectura: list[str]


class PersonaEquipo(BaseModel):
    id: str
    codigo: str
    usuario_panel: str | None
    clave: str | None = Field(description="Igual a usuario_panel (nombre que usa el panel)")
    nombre: str
    correo: str | None
    roles: list[str]
    rol: str | None = Field(description="Rol principal (el de más permisos)")
    activo: bool
    ultimo_ingreso: datetime | None
    segundo_factor: Literal["activo", "inactivo"]
    bloqueado_hasta: datetime | None


# ---- A2 · pendientes de las colas --------------------------------------------------------------------


class ResumenCola(BaseModel):
    pendientes: int
    vencen_hoy: int | None = Field(description="null si la cola no tiene plazo definido en los parámetros")
    vencidos: int | None = None
    mas_antiguo: datetime | None


class Pendientes(BaseModel):
    A3: ResumenCola
    A4: ResumenCola
    A5: ResumenCola
    A6: ResumenCola
    aprobaciones: ResumenCola
    calculado_en: datetime
