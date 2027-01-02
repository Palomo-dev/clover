"""Configuración técnica por variables de entorno (prefijo CLOVER_).

Los parámetros del negocio (porcentajes, límites legales y supuestos) NO viven aquí:
están en la tabla `parametros` (ver app/modulos/catalogo/parametros_base.py), con su fuente.
Aquí solo va lo técnico: entorno, conexiones, secretos, tiempos de sesión.
"""

from enum import StrEnum
from functools import lru_cache
from typing import ClassVar

from pydantic import Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.core.cifrado import leer_llavero


class Entorno(StrEnum):
    LOCAL = "local"
    ENSAYO = "ensayo"
    PRODUCCION = "produccion"


class ModoOperador(StrEnum):
    SIMULADO = "simulado"
    ALIADO = "aliado"
    PROPIO = "propio"
    # Todavía no hay contrato con un operador: solo rifas «Verificadas por Clover» (catalogo/niveles.py).
    SIN_OPERADOR = "sin_operador"


SECRETO_DE_EJEMPLO = "cambia-este-secreto-de-ensayo"
SECRETO_APP_DE_EJEMPLO = "cambia-este-secreto-de-la-app"
CLAVE_BOVEDA_DE_EJEMPLO = "ejemplo:Y2xhdmUtZGUtZWplbXBsby1zb2xvLXBhcmEtZW5zYXk="


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="CLOVER_", env_file=".env", extra="ignore", hide_input_in_errors=True)

    # Falso solo para revisar qué falta (`piloto.cli verificar --produccion`): nunca para atender a nadie.
    exigir: ClassVar[bool] = True

    entorno: Entorno = Entorno.LOCAL
    database_url: str = "postgresql+psycopg://clover:clover_local@127.0.0.1:55432/clover"
    database_url_pruebas: str = "postgresql+psycopg://clover:clover_local@127.0.0.1:55432/clover_test"

    modo_operador: ModoOperador = ModoOperador.SIMULADO
    operador_simulado_escenario: str = Field(default="autoriza", pattern="^(autoriza|rechaza)$")

    # Quién cobra y devuelve: nombres de `pagos/pasarela.py: PROVEEDORES`, con su peso si son varios
    # («mercadopago:3,wompi:1»). En producción «simulada» no vale (503).
    pasarela: str = "simulada"
    pasarela_secreto: str = SECRETO_DE_EJEMPLO
    # Wompi (pagos/wompi.py). En producción solo sirven las llaves de verdad; fuera de ella, solo las de pruebas.
    wompi_llave_publica: SecretStr = SecretStr("")
    wompi_llave_privada: SecretStr = SecretStr("")
    wompi_secreto_eventos: SecretStr = SecretStr("")
    wompi_secreto_integridad: SecretStr = SecretStr("")
    # Mercado Pago (pagos/mercadopago.py). Igual que Wompi: la de prueba o la de verdad, según el entorno.
    mercadopago_llave_publica: SecretStr = SecretStr("")
    mercadopago_llave_privada: SecretStr = SecretStr("")
    mercadopago_secreto_avisos: SecretStr = SecretStr("")
    # Quién les paga a los rifadores: un nombre de `dinero_entrega/proveedores.py: BANCOS`. Igual que la pasarela.
    banco: str = "simulado"
    # Firma de los avisos del banco (desembolsos de dinero_entrega). Vacío = el de la pasarela (solo local y ensayo).
    banco_secreto: str = ""
    # Secreto de la aplicación: firma las huellas de los códigos de un solo uso.
    secreto_app: str = SECRETO_APP_DE_EJEMPLO
    # Llave Bre-B (app/modulos/breb): de dónde se leen los correos del banco y a qué dirección se reenvían. El buzón es
    # «carpeta:/ruta» o «s3:balde/prefijo»; vacío, no se lee nada y ese medio no se puede prender.
    breb_buzon: str = ""
    breb_direccion: str = ""
    # Bóveda de las cuentas bancarias (rifadores/boveda.py): «base64[,base64]», 32 bytes al azar cada una. Puede llevar
    # nombre: «id:base64». La primera cifra y todas abren: así se rota. Si se pierde, los números no se recuperan.
    boveda_claves: SecretStr = SecretStr(CLAVE_BOVEDA_DE_EJEMPLO)
    url_verificador: str = "https://clover.example/verificar"
    # Dirección pública de las apps (enlaces para compartir rifas: {url_publica}/r/RF-00142)
    url_publica: str = "https://clover.example"
    # Dirección pública de esta API: a ella vuelve quien pagó en la página de una pasarela. Vacía = no vuelve sola.
    url_api: str = ""
    # Carpeta del almacén local de archivos (vacía = backend/almacen). Solo local y ensayo.
    almacen_carpeta: str = ""

    sesion_horas: int = 720
    otp_minutos: int = 10
    otp_max_intentos: int = 3
    otp_reenvio_segundos: int = 60
    otp_bloqueo_minutos: int = 10

    # Adaptadores (piloto): notificador «simulado» (buzón) o «correo» (Amazon SES); almacén «local» o «s3».
    notificador: str = Field(default="simulado", pattern="^(simulado|correo)$")
    almacen: str = Field(default="local", pattern="^(local|s3)$")
    # Avisos al teléfono: un nombre de `avisos/canales.py: PUSH` y `SMS`. Sin uno real, en producción quedan «omitido».
    push: str = "simulado"
    sms: str = "simulado"
    piloto_cerrado: bool = True  # solo invitados: la política la aplica `acceso/notificador_correo.py`
    # Marca explícita de que la API está expuesta en internet aunque use adaptadores simulados.
    en_internet: bool = False
    # Registro del jugador (Coljuegos 2025, 3.3.2.1). Lector del documento: «propio» (módulo `identidad`: lee la cédula
    # en este mismo servidor), «simulado» (inventa los datos; solo pruebas) o «proveedor» (declarado, sin implementar).
    lector_documento: str = Field(default="propio", pattern="^(propio|simulado|proveedor)$")
    # El resultado de las loterías: «propio» (Clover lee las páginas que tengan permiso) o «apagado» (lo escriben
    # personas en el panel).
    lector_resultados: str = Field(default="propio", pattern="^(propio|apagado)$")
    # Quién compara el rostro con la cédula (premios y alta de rifadores): «propio», «simulado» (solo pruebas) o
    # «proveedor» (declarado, sin implementar).
    identidad: str = Field(default="propio", pattern="^(propio|simulado|proveedor)$")
    # Quién mira los videos, fotos y papeles para el semáforo: «propio» (el reconocedor de `social_contenido/vision`; lo
    # que no mide lo mira una persona) o «simulado» (dice que todo está bien; solo pruebas). En producción, «propio».
    analisis: str = Field(default="propio", pattern="^(propio|simulado)$")
    # Exigir el registro completo antes de comprar. Falso SOLO para una API de ensayo cuyas apps aún no lo piden:
    # la compra sigue y el pago queda marcado «sin_registro_jugador».
    registro_jugador_exigido: bool = True
    # Ubicación de la compra obligatoria: vacío = sí en producción, no fuera (sin ubicación queda la marca).
    ubicacion_compra_obligatoria: bool | None = None

    # Trabajos en segundo plano (app/trabajos.py). 0 los apaga. El rápido es para lo que espera una persona.
    # Hilos de los modelos propios (videos, letras, voz). No más que procesadores: en Amazon es 1.
    hilos_modelos: int = Field(default=2, ge=1, le=8)
    trabajos_intervalo_segundos: int = 30
    trabajos_intervalo_rapido_segundos: int = Field(default=5, ge=1)
    limite_consultas_minuto: int = 30
    # Cuánto sirve la misma lista de rifas a quien mira sin cuenta. Apartar un número siempre confirma en la base.
    catalogo_segundos: float = Field(default=3, ge=0, le=60)
    cors_origenes: str = "http://localhost:3000"
    log_nivel: str = "INFO"
    log_json: bool = True

    @property
    def es_produccion(self) -> bool:
        return self.entorno == Entorno.PRODUCCION

    @property
    def es_ensayo(self) -> bool:
        return self.entorno == Entorno.ENSAYO

    @property
    def ensayo_en_internet(self) -> bool:
        """La API está (o puede estar) en internet: correo real, almacén externo o `CLOVER_EN_INTERNET=true`.

        Es el mismo criterio que usa el módulo `piloto` para su arranque seguro. Con esto en verdadero, fuera de
        producción: `/ensayo/buzon` no existe, el resto de `/ensayo/*` exige sesión con `ensayo.herramientas`, al
        panel se entra solo con contraseña y segundo factor, la pasarela simulada aprueba sola y la documentación
        interactiva se apaga. En local o ensayo con notificador simulado y disco local, todo sigue como antes.
        """
        return self.en_internet or self.notificador != "simulado" or self.almacen == "s3"

    @property
    def ubicacion_compra_exigida(self) -> bool:
        if self.ubicacion_compra_obligatoria is not None:
            return self.ubicacion_compra_obligatoria
        return self.entorno == Entorno.PRODUCCION

    @property
    def ingreso_celular(self) -> bool:
        """Con el correo real hace falta quien mande los SMS. A quién le llegan lo decide la política del piloto."""
        return self.notificador == "simulado" or self.sms != "simulado"

    @property
    def permite_herramientas_de_ensayo(self) -> bool:
        """Buzón simulado, reloj ajustable y pasarela simulada: nunca en producción."""
        return self.entorno != Entorno.PRODUCCION

    @property
    def lista_cors(self) -> list[str]:
        return [o.strip() for o in self.cors_origenes.split(",") if o.strip()]

    @model_validator(mode="after")
    def _coherencia(self) -> "Settings":
        if not self.exigir:
            return self
        try:
            claves = leer_llavero(self.boveda_claves.get_secret_value())
        except ValueError as e:
            raise ValueError(f"CLOVER_BOVEDA_CLAVES no sirve: {e}.") from None
        if self.entorno == Entorno.PRODUCCION:
            if self.modo_operador == ModoOperador.SIMULADO:
                raise ValueError("En producción el operador no puede ser simulado.")
            if self.pasarela_secreto == SECRETO_DE_EJEMPLO:
                raise ValueError("En producción CLOVER_PASARELA_SECRETO debe venir de un gestor de secretos.")
            if self.secreto_app == SECRETO_APP_DE_EJEMPLO:
                raise ValueError("En producción CLOVER_SECRETO_APP debe venir de un gestor de secretos.")
            if not self.registro_jugador_exigido:
                raise ValueError(
                    "En producción el registro del jugador es obligatorio (CLOVER_REGISTRO_JUGADOR_EXIGIDO)."
                )
            if not self.banco_secreto or self.banco_secreto in (SECRETO_DE_EJEMPLO, self.pasarela_secreto):
                raise ValueError("En producción CLOVER_BANCO_SECRETO debe venir de un gestor de secretos (propio).")
            if set(claves.values()) & set(leer_llavero(CLAVE_BOVEDA_DE_EJEMPLO).values()):
                raise ValueError("En producción CLOVER_BOVEDA_CLAVES debe venir de un gestor de secretos.")
        elif self.modo_operador not in (ModoOperador.SIMULADO, ModoOperador.SIN_OPERADOR):
            raise ValueError("En local y ensayo el operador debe ser simulado (o ninguno): ninguna rifa es real.")
        return self


@lru_cache
def obtener_settings() -> Settings:
    return Settings()
