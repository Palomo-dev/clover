"""Configuración técnica del asistente (prefijo `CLOVER_ASISTENTE_`). No toca `app/core/config.py`.

Los límites del negocio (consumo, retención, espera de las respuestas automáticas) NO viven aquí: son parámetros
con fuente en la tabla `parametros` (ver `registro.py`). Aquí solo va lo técnico: qué proveedor de modelo usar y
cómo llamarlo. No hay llaves: el proveedor `claude` deja que el SDK oficial las lea del entorno de su servidor.
"""

from enum import StrEnum
from functools import lru_cache

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.core.config import Entorno, obtener_settings


class NombreProveedor(StrEnum):
    SIMULADO = "simulado"
    CLAUDE = "claude"


class AjustesAsistente(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="CLOVER_ASISTENTE_", env_file=".env", extra="ignore")

    # Apagado por omisión: en local y ensayo el asistente es simulado y determinista.
    proveedor: NombreProveedor = NombreProveedor.SIMULADO
    # Modelo de Anthropic para el proveedor `claude` (identificador tomado de la habilidad claude-api, 2026-11).
    modelo: str = "claude-opus-5-5"
    # Esfuerzo de razonamiento: «low» rinde bien en chat y cuesta menos; se mide antes de subirlo.
    esfuerzo: str = Field(default="low", pattern="^(low|medium|high|xhigh|max)$")
    max_tokens: int = Field(default=4000, ge=256, le=64000)
    tiempo_espera_segundos: float = Field(default=30.0, gt=0, le=600)
    # Vueltas máximas del ciclo de herramientas en una respuesta (corta bucles y gasto).
    max_vueltas: int = Field(default=6, ge=1, le=20)
    # Respaldo del servidor ante una negativa del modelo (`fallbacks: "default"`).
    respaldo: bool = True

    @model_validator(mode="after")
    def _coherencia(self) -> "AjustesAsistente":
        entorno = obtener_settings().entorno
        if entorno == Entorno.PRODUCCION and self.proveedor == NombreProveedor.SIMULADO:
            raise ValueError(
                "CLOVER_ASISTENTE_PROVEEDOR=simulado no se permite en producción: el asistente simulado responde "
                "con guion. Configura el proveedor real o apaga el módulo."
            )
        return self


@lru_cache
def ajustes() -> AjustesAsistente:
    return AjustesAsistente()
