"""Variables de entorno de los avisos (prefijo CLOVER_). Lo del negocio (horas, intentos) son parámetros."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class ConfigAvisos(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="CLOVER_", env_file=".env", extra="ignore")

    # Web de quien rifa, para los botones de sus correos. La de quien compra es CLOVER_URL_PUBLICA.
    url_rifadores: str = "https://rifadores.clover.example"
    # ARN del tema de SNS por donde SES cuenta los rebotes y las quejas. Vacío: el webhook responde 503.
    ses_tema_avisos: str = ""


@lru_cache
def config_avisos() -> ConfigAvisos:
    return ConfigAvisos()
