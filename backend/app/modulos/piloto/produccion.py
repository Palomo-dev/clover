"""Qué falta para salir a producción (`python -m app.modulos.piloto.cli verificar --produccion`).

Se corre donde esté la configuración que se quiere revisar, aunque con ella la API no arranque todavía. Mira las
variables, los proveedores, las direcciones y lo que quedó en la base como ejemplo o supuesto. Dice nombres, nunca
valores secretos. `impide`: sin eso no se debe salir; lo demás se puede dejar para después, sabiéndolo.
"""

import os
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import ClassVar
from urllib.parse import urlparse

from pydantic import model_validator
from sqlalchemy import func, make_url, or_, select
from sqlalchemy.orm import Session

from app.core.cifrado import leer_llavero
from app.core.config import CLAVE_BOVEDA_DE_EJEMPLO, SECRETO_DE_EJEMPLO, Entorno, ModoOperador, Settings
from app.modulos.acceso.notificador_correo import ConfigCorreo
from app.modulos.archivos.almacen_s3 import ConfigAlmacen
from app.modulos.avisos.configuracion import ConfigAvisos
from app.modulos.piloto import configuracion
from app.modulos.transparencia.adaptadores.transmision_mux import ConfigMux

VARIABLES = "Variables"
PROVEEDORES = "Proveedores"
DIRECCIONES = "Direcciones"
BASE = "Base de datos"
BANCOS = "Bancos de ejemplo"
SUPUESTOS = "Valores supuestos, por confirmar"


@dataclass(frozen=True)
class Falta:
    grupo: str
    que: str
    impide: bool = True


class SettingsSinExigir(Settings):
    """La misma configuración sin las reglas que no dejan arrancar: aquí se quieren ver todas, no la primera."""

    exigir: ClassVar[bool] = False


@dataclass(frozen=True)
class Config:
    s: Settings
    correo: ConfigCorreo
    almacen: ConfigAlmacen
    avisos: ConfigAvisos
    asistente_real: bool
    entorno: Mapping[str, str] = field(repr=False)
    mux: ConfigMux = field(default_factory=ConfigMux)


def leer() -> Config:
    from app.modulos.asistente.config import AjustesAsistente, NombreProveedor

    class AjustesSinExigir(AjustesAsistente):
        @model_validator(mode="after")
        def _coherencia(self) -> "AjustesSinExigir":
            return self

    a = AjustesSinExigir()
    con_llave = a.llave is not None and bool(a.llave.get_secret_value().strip())
    forzado = "proveedor" in a.model_fields_set and a.proveedor == NombreProveedor.SIMULADO
    return Config(
        SettingsSinExigir(), ConfigCorreo(), ConfigAlmacen(), ConfigAvisos(), con_llave and not forzado, os.environ
    )


# ---- Lo que está en las variables -----------------------------------------------------------------------------------


def de_configuracion(c: Config) -> list[Falta]:
    return [*_variables(c), *_proveedores(c)]


def _direccion_real(url: str) -> bool:
    u = urlparse(url)
    host = u.hostname or ""
    return u.scheme == "https" and host not in ("", "localhost", "127.0.0.1") and not host.endswith(".example")


def _variables(c: Config) -> list[Falta]:
    s = c.s
    faltas = []
    if s.entorno != Entorno.PRODUCCION:
        faltas.append(Falta(VARIABLES, "CLOVER_ENTORNO: debe ser «produccion»."))
    como_en_internet = configuracion.ConfigPiloto(en_internet=True)
    en_produccion = s.model_copy(update={"entorno": Entorno.PRODUCCION})
    # La clave de la bóveda se mira abajo, junto con las que ni siquiera se pueden leer.
    for p in configuracion.problemas(en_produccion, como_en_internet, c.correo, c.almacen):
        if p.startswith("CLOVER_CORS_ORIGENES") and "«" in p:
            continue  # se dicen todos juntos abajo
        if not p.startswith("CLOVER_BOVEDA_CLAVES"):
            faltas.append(Falta(DIRECCIONES if p.startswith("CLOVER_URL") else VARIABLES, p))
    if s.banco_secreto in ("", SECRETO_DE_EJEMPLO, s.pasarela_secreto, s.secreto_app) or len(s.banco_secreto) < 32:
        faltas.append(
            Falta(VARIABLES, "CLOVER_BANCO_SECRETO: falta, es corto o es igual a otro (mínimo 32 caracteres).")
        )
    try:
        claves = set(leer_llavero(s.boveda_claves.get_secret_value()).values())
        mala = "es la de ejemplo" if claves & set(leer_llavero(CLAVE_BOVEDA_DE_EJEMPLO).values()) else ""
    except ValueError:
        mala = "no sirve: son 32 bytes al azar en base64"
    if mala:
        faltas.append(Falta(VARIABLES, f"CLOVER_BOVEDA_CLAVES: {mala} (cifra las cuentas bancarias)."))
    if not s.registro_jugador_exigido:
        faltas.append(Falta(VARIABLES, "CLOVER_REGISTRO_JUGADOR_EXIGIDO: en producción es obligatorio."))
    if malos := [o for o in s.lista_cors if not _direccion_real(o)]:
        que = f"CLOVER_CORS_ORIGENES: {len(malos)} no valen (solo https y dominios propios, no locales ni de ejemplo)."
        faltas.append(Falta(DIRECCIONES, que))
    if not _direccion_real(c.avisos.url_rifadores):
        faltas.append(Falta(DIRECCIONES, "CLOVER_URL_RIFADORES: debe ser la dirección https real, no la de ejemplo."))
    if c.correo.usa_correo_real and not c.avisos.ses_tema_avisos:
        que = "CLOVER_SES_TEMA_AVISOS: sin él no se sabe qué correos rebotan, y Amazon puede frenar los envíos."
        faltas.append(Falta(VARIABLES, que, impide=False))
    if c.correo.piloto_cerrado:
        que = "CLOVER_PILOTO_CERRADO: está encendido, solo entran las personas invitadas."
        faltas.append(Falta(VARIABLES, que, impide=False))
    return faltas


def _proveedores(c: Config) -> list[Falta]:
    from app.modulos.avisos import canales
    from app.modulos.dinero_entrega.proveedores import BANCOS as bancos
    from app.modulos.pagos import pasarela

    s = c.s
    faltas: list[Falta] = []

    def anotar(falta: bool, que: str, impide: bool = True) -> None:
        if falta:
            faltas.append(Falta(PROVEEDORES, que, impide))

    def es_real(nombre: str, registro: Mapping) -> bool:  # type: ignore[type-arg]
        return nombre in registro and registro[nombre]().real

    def elegido(variable: str, defecto: str = "simulado") -> str:
        return c.entorno.get(variable, defecto).strip().lower() or defecto

    elegidas = pasarela.nombres(s.pasarela)
    reales = [n for n in elegidas if es_real(n, pasarela.PROVEEDORES)]
    anotar(not reales, "CLOVER_PASARELA: no hay pasarela real; nadie puede pagar.")
    for sobra in [n for n in elegidas if reales and n not in reales]:
        anotar(True, f"CLOVER_PASARELA: «{sobra}» no existe o no es real; los pagos se reparten sin ella.")
    anotar(not es_real(s.banco, bancos), "CLOVER_BANCO: no hay banco real; no se le puede pagar a quien rifa.")
    operador = {
        ModoOperador.SIMULADO: "CLOVER_MODO_OPERADOR: es el simulado. Sin operador todavía, usa «sin_operador».",
        ModoOperador.ALIADO: "CLOVER_MODO_OPERADOR: «aliado» todavía no está conectado.",
        ModoOperador.PROPIO: "CLOVER_MODO_OPERADOR: «propio» todavía no está conectado.",
    }
    if s.modo_operador in operador:
        anotar(True, operador[s.modo_operador])
    else:
        anotar(True, "Sin operador conectado: solo salen rifas «Verificadas por Clover».", impide=False)
    anotar(s.lector_documento != "propio", "CLOVER_LECTOR_DOCUMENTO: solo «propio» lee cédulas de verdad.")
    anotar(s.identidad != "propio", "CLOVER_IDENTIDAD: solo «propio» compara el rostro de verdad.")
    anotar(s.analisis != "propio", "CLOVER_ANALISIS: solo «propio» mira los videos de verdad.")
    anotar(
        elegido("CLOVER_TRN_SELLADOR") != "opentimestamps",
        "CLOVER_TRN_SELLADOR: debe ser «opentimestamps»; los boletos no se pueden sellar de mentira.",
    )
    anotar(elegido("CLOVER_SOCIAL_VIDEO", "propio") != "propio", "CLOVER_SOCIAL_VIDEO: solo «propio» convierte videos.")
    anotar(not c.asistente_real, "ANTHROPIC_API_KEY: falta la llave del asistente; sin ella la API no arranca.")
    # Lo que se apaga solo, sin inventar nada:
    anotar(not es_real(s.push, canales.PUSH), "CLOVER_PUSH: sin proveedor, no suena el celular.", impide=False)
    anotar(not es_real(s.sms, canales.SMS), "CLOVER_SMS: sin proveedor, no salen mensajes de texto.", impide=False)
    if elegido("CLOVER_TRN_GENERADOR", "simulado") == "propio":
        anotar(
            True,
            "CLOVER_TRN_GENERADOR: el número al azar propio está prendido. La norma de Coljuegos nombra otro servicio: "
            "ten su visto bueno por escrito.",
            impide=False,
        )
    else:
        anotar(
            True, "CLOVER_TRN_GENERADOR: el sorteo con número aleatorio queda apagado; se usa la lotería.", impide=False
        )
    if elegido("CLOVER_TRN_TRANSMISION", "simulada") != "mux":
        anotar(True, "CLOVER_TRN_TRANSMISION: no hay transmisión en vivo.", impide=False)
    else:
        for variable in c.mux.faltan:
            anotar(True, f"{variable}: falta para transmitir los sorteos en vivo con Mux.")
        anotar(bool(c.mux.mux_gratis), "CLOVER_MUX_GRATIS: la señal gratis se corta a los 5 minutos.")
        for red in ("youtube", "facebook"):
            anotar(red not in c.mux.redes, f"CLOVER_{red.upper()}_CLAVE: el sorteo no sale en esa red.", impide=False)
    return faltas


# ---- Lo que quedó en la base ----------------------------------------------------------------------------------------


def de_la_base(db: Session) -> list[Falta]:
    from app.modulos.acceso.modelos import Usuario
    from app.modulos.catalogo.modelos import CategoriaPremio, Parametro, TamanoRifa
    from app.modulos.rifadores import boveda

    faltas = []
    de_supuesto = select(Parametro.clave).where(Parametro.fuente == "supuesto").order_by(Parametro.clave)
    supuestos = list(db.scalars(de_supuesto))
    if db.get(Parametro, "cuenta_bancos") is None:
        faltas.append(Falta(BANCOS, "Falta el parámetro «cuenta_bancos»: nadie puede registrar su cuenta."))
    elif "cuenta_bancos" in supuestos:
        supuestos.remove("cuenta_bancos")
        que = "El parámetro «cuenta_bancos» es la lista de ejemplo: cámbiala por la del banco que se contrate."
        faltas.append(Falta(BANCOS, que))
    sin_numero = boveda.cuantas_sin_numero(db)
    if sin_numero:
        que = f"{sin_numero} cuenta(s) sin número guardado: no se les puede pagar hasta que la registren otra vez."
        faltas.append(Falta(BASE, que, impide=False))
    de_ejemplo = or_(Usuario.correo.ilike("%@ejemplo.com"), Usuario.correo.ilike("%.example"))
    if cuantas := db.scalar(select(func.count()).select_from(Usuario).where(de_ejemplo)):
        faltas.append(Falta(BASE, f"{cuantas} cuenta(s) de ejemplo: a producción se sale con una base limpia."))
    otros = []
    for tabla, nombre in ((TamanoRifa, "tamaños de rifa"), (CategoriaPremio, "categorías de premio")):
        if cuantos := db.scalar(select(func.count()).select_from(tabla).where(tabla.fuente == "supuesto")):
            otros.append(f"{cuantos} {nombre}")
    if supuestos or otros:
        partes = [f"{len(supuestos)} parámetros ({', '.join(supuestos)})"] if supuestos else []
        faltas.append(Falta(SUPUESTOS, "; ".join([*partes, *otros]) + ".", impide=False))
    return faltas


def revisar() -> list[Falta]:
    from app.core.db import configurar_motor, nueva_sesion

    c = leer()
    faltas = de_configuracion(c)
    try:
        url = make_url(c.s.database_url).update_query_dict({"connect_timeout": "10"})
        configurar_motor(url.render_as_string(hide_password=False))
        with nueva_sesion() as db:
            faltas += de_la_base(db)
    except Exception as e:  # el mensaje puede traer la dirección con su clave: solo se dice qué clase de falla fue
        faltas.append(Falta(BASE, f"No se pudo leer la base de datos ({type(e).__name__}). ¿Falta migrarla?"))
    return faltas


def imprimir(faltas: list[Falta]) -> int:
    impiden = [f for f in faltas if f.impide]
    for titulo, lista in (
        (f"FALTA para producción ({len(impiden)}):", impiden),
        ("Se puede salir sin esto, sabiéndolo:", [f for f in faltas if not f.impide]),
    ):
        if not lista:
            continue
        print(titulo)
        for grupo in dict.fromkeys(f.grupo for f in lista):
            print(f"\n  {grupo}")
            for f in lista:
                if f.grupo == grupo:
                    print("   -", f.que)
        print()
    if not impiden:
        print("Nada impide salir a producción.")
    return 1 if impiden else 0
