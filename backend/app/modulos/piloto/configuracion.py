"""Configuración del piloto y comprobación de arranque «listo para internet».

Si la API va a estar en internet (correo real, almacén externo o `CLOVER_EN_INTERNET=true`), el módulo se niega a
arrancar con secretos de ejemplo, CORS abierto o variables faltantes. El error dice QUÉ variable falta, nunca su
valor. Lo que es del núcleo (cabeceras, límites de cuerpo, buzón) va como pedido en infra/PEDIDOS.md.
"""

from functools import lru_cache
from urllib.parse import urlparse

from pydantic_settings import BaseSettings, SettingsConfigDict

from app.core.config import CLAVE_BOVEDA_DE_EJEMPLO, SECRETO_APP_DE_EJEMPLO, SECRETO_DE_EJEMPLO, Entorno, Settings
from app.modulos.acceso.notificador_correo import ConfigCorreo
from app.modulos.archivos.almacen_s3 import ConfigAlmacen


class ConfigPiloto(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="CLOVER_", env_file=".env", extra="ignore")

    en_internet: bool = False
    # Espera al omitir un código (no invitado o sin consentimiento), en milisegundos «mín-máx».
    piloto_relleno_ms: str = "150-450"

    def rango_relleno(self) -> tuple[float, float]:
        try:
            a, b = (int(x) for x in self.piloto_relleno_ms.split("-", 1))
        except ValueError:
            return (0.15, 0.45)
        return (max(a, 0) / 1000, max(a, b, 0) / 1000)


@lru_cache
def config_piloto() -> ConfigPiloto:
    return ConfigPiloto()


def va_a_internet(piloto: ConfigPiloto, correo: ConfigCorreo, almacen: ConfigAlmacen) -> bool:
    return piloto.en_internet or correo.usa_correo_real or almacen.usa_s3


def problemas(s: Settings, piloto: ConfigPiloto, correo: ConfigCorreo, almacen: ConfigAlmacen) -> list[str]:
    """Lista de problemas (en español, con el NOMBRE de la variable). Vacía = se puede arrancar."""
    if not va_a_internet(piloto, correo, almacen):
        return []
    p: list[str] = []
    if s.entorno == Entorno.LOCAL:
        p.append("CLOVER_ENTORNO: en internet debe ser «ensayo» (piloto) o «produccion», nunca «local».")
    if s.secreto_app == SECRETO_APP_DE_EJEMPLO or len(s.secreto_app) < 32:
        p.append("CLOVER_SECRETO_APP: falta o es el de ejemplo (mínimo 32 caracteres aleatorios).")
    if s.pasarela_secreto == SECRETO_DE_EJEMPLO or len(s.pasarela_secreto) < 32:
        p.append("CLOVER_PASARELA_SECRETO: falta o es el de ejemplo (mínimo 32 caracteres aleatorios).")
    if s.pasarela_secreto == s.secreto_app:
        p.append("CLOVER_PASARELA_SECRETO y CLOVER_SECRETO_APP deben ser distintos.")
    if s.boveda_claves.get_secret_value() == CLAVE_BOVEDA_DE_EJEMPLO:
        p.append("CLOVER_BOVEDA_CLAVES: falta o es la de ejemplo (cifra las cuentas bancarias).")
    if not correo.usa_correo_real:
        p.append("CLOVER_NOTIFICADOR: en internet debe ser «correo»; con el simulado los códigos quedan en el buzón.")
    else:
        p += [f"{v}: falta para enviar correo real." for v in correo.faltantes()]
        if not correo.piloto_cerrado and s.entorno != Entorno.PRODUCCION:
            p.append("CLOVER_PILOTO_CERRADO: el piloto debe ser cerrado (solo invitados).")
    if almacen.usa_s3:
        p += [f"{v}: falta para el almacén externo." for v in almacen.faltantes()]
    else:
        p.append("CLOVER_ALMACEN: en internet debe ser «s3»; el disco del contenedor se borra en cada despliegue.")
    for origen in s.lista_cors:
        u = urlparse(origen)
        if origen == "*" or u.scheme != "https" or u.hostname in (None, "localhost", "127.0.0.1"):
            p.append(f"CLOVER_CORS_ORIGENES: «{origen}» no vale en internet (solo https y dominios propios).")
    if not s.lista_cors:
        p.append("CLOVER_CORS_ORIGENES: falta (los dominios https de las tres webs).")
    for nombre, url in (("CLOVER_URL_PUBLICA", s.url_publica), ("CLOVER_URL_VERIFICADOR", s.url_verificador)):
        u = urlparse(url)
        if u.scheme != "https" or (u.hostname or "").endswith(".example"):
            p.append(f"{nombre}: debe ser la dirección https real de la web, no la de ejemplo.")
    if "clover_local" in s.database_url or "127.0.0.1" in s.database_url or "localhost" in s.database_url:
        p.append("CLOVER_DATABASE_URL: es la base local; usa la del proveedor (con su contraseña propia).")
    if s.log_nivel.upper() == "DEBUG":
        p.append("CLOVER_LOG_NIVEL: DEBUG no se usa en internet.")
    return p


def verificar_arranque() -> None:
    """La llama `al_iniciar`. Lanza RuntimeError con la lista; así el proceso no queda sirviendo inseguro."""
    from app.core.config import obtener_settings
    from app.modulos.acceso.notificador_correo import config_correo
    from app.modulos.archivos.almacen_s3 import config_almacen

    lista = problemas(obtener_settings(), config_piloto(), config_correo(), config_almacen())
    if lista:
        raise RuntimeError("Configuración insegura para internet:\n- " + "\n- ".join(lista))
