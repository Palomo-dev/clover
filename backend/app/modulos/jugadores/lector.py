"""Lectura del documento de identidad detrás de un adaptador.

- `LectorSimulado` (local y ensayo): no lee la imagen de verdad. Devuelve datos ficticios y deterministas a partir de la
  huella del archivo, con la fuente y la confianza que tendría un lector real (código de barras PDF417 del reverso de la
  cédula amarilla, zona de lectura mecánica de la cédula digital o de extranjería, texto impreso). Para probar casos,
  si el contenido incluye `MENOR` la persona tiene 17 años; con `ILEGIBLE` no se lee nada; con `EXTRANJERIA` es una
  cédula de extranjería con vencimiento.
- `LectorNoConfigurado`: el proveedor real está declarado y sin implementar (en producción responde 503 claro).

Ningún lector guarda nada: devuelve campos; el servicio decide qué conservar y por cuánto.
"""

import hashlib
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Protocol

from app.core.config import obtener_settings
from app.core.errores import ErrorClover
from app.modulos.jugadores.modelos import FuenteLectura as F

CAMPOS_LEIBLES = (
    "tipo_documento",
    "numero_documento",
    "primer_nombre",
    "segundo_nombre",
    "primer_apellido",
    "segundo_apellido",
    "genero",
    "fecha_nacimiento",
    "nacimiento_municipio",
    "nacimiento_pais",
    "expedicion_fecha",
    "expedicion_municipio",
    "vencimiento_documento",
)


@dataclass(frozen=True)
class CampoLeido:
    campo: str
    valor: str | None
    confianza: int  # 0 a 100
    fuente: str  # FuenteLectura


class LectorDocumento(Protocol):
    nombre: str

    def leer(self, imagenes: list[bytes], hoy: date) -> list[CampoLeido]: ...


_NOMBRES = (("LAURA", "MARCELA"), ("ANDRES", "FELIPE"), ("CAMILA", None), ("JUAN", "DAVID"), ("VALENTINA", "SOFIA"))
_APELLIDOS = (("RESTREPO", "GOMEZ"), ("TORRES", "RIOS"), ("MEJIA", None), ("ORTIZ", "CARDENAS"), ("GARCIA", "LOPEZ"))
_MUNICIPIOS = ("05001", "76001", "11001", "08001", "68001")  # Medellín, Cali, Bogotá, Barranquilla, Bucaramanga


class LectorSimulado:
    nombre = "simulado"

    def leer(self, imagenes: list[bytes], hoy: date) -> list[CampoLeido]:
        todo = b"".join(imagenes)
        if b"ILEGIBLE" in todo:
            return [CampoLeido(c, None, 0, F.NO_LEIDO) for c in CAMPOS_LEIBLES]
        h = int(hashlib.sha256(todo).hexdigest(), 16)
        extranjeria = b"EXTRANJERIA" in todo
        nombre, segundo = _NOMBRES[h % len(_NOMBRES)]
        apellido, segundo_ap = _APELLIDOS[(h >> 8) % len(_APELLIDOS)]
        if b"MENOR" in todo:
            nacimiento = hoy.replace(year=hoy.year - 17)
        else:
            nacimiento = date(1975, 1, 1) + timedelta(days=(h >> 16) % 9000)
        expedicion = nacimiento.replace(year=nacimiento.year + 18) + timedelta(days=(h >> 24) % 60)
        municipio = _MUNICIPIOS[(h >> 32) % len(_MUNICIPIOS)]
        principal = F.ZONA_MECANICA if extranjeria else F.CODIGO_BARRAS
        confianza = 97 if extranjeria else 99
        campos = [
            CampoLeido("tipo_documento", "ce" if extranjeria else "cc", confianza, principal),
            CampoLeido("numero_documento", str(1_000_000_000 + h % 99_999_999), confianza, principal),
            CampoLeido("primer_nombre", nombre, confianza, principal),
            CampoLeido("segundo_nombre", segundo, confianza if segundo else 0, principal if segundo else F.NO_LEIDO),
            CampoLeido("primer_apellido", apellido, confianza, principal),
            CampoLeido(
                "segundo_apellido", segundo_ap, confianza if segundo_ap else 0, principal if segundo_ap else F.NO_LEIDO
            ),
            CampoLeido("genero", "femenino" if h % 2 else "masculino", confianza, principal),
            CampoLeido("fecha_nacimiento", nacimiento.isoformat(), confianza, principal),
            CampoLeido("expedicion_fecha", expedicion.isoformat(), 82, F.TEXTO_IMPRESO),
        ]
        if extranjeria:
            campos += [
                CampoLeido("nacimiento_municipio", None, 0, F.NO_LEIDO),
                CampoLeido("nacimiento_pais", "VENEZUELA", 95, F.ZONA_MECANICA),
                CampoLeido("expedicion_municipio", "11001", 78, F.TEXTO_IMPRESO),
                CampoLeido("vencimiento_documento", (hoy + timedelta(days=700)).isoformat(), 97, F.ZONA_MECANICA),
            ]
        else:
            campos += [
                CampoLeido("nacimiento_municipio", municipio, 76, F.TEXTO_IMPRESO),
                CampoLeido("nacimiento_pais", None, 0, F.NO_LEIDO),
                CampoLeido("expedicion_municipio", municipio, 80, F.TEXTO_IMPRESO),
                CampoLeido("vencimiento_documento", None, 0, F.NO_LEIDO),
            ]
        return campos


class LectorNoConfigurado:
    nombre = "proveedor"

    def leer(self, imagenes: list[bytes], hoy: date) -> list[CampoLeido]:
        raise ErrorClover(
            "LECTOR_NO_CONFIGURADO",
            "Todavía no podemos leer tu documento automáticamente. Escribe tus datos a mano.",
            503,
        )


def lector_actual() -> LectorDocumento:
    """`CLOVER_LECTOR_DOCUMENTO=simulado` (por omisión, fuera de producción) o `proveedor` (declarado, sin hacer)."""
    s = obtener_settings()
    if s.lector_documento == "simulado" and s.permite_herramientas_de_ensayo:
        return LectorSimulado()
    return LectorNoConfigurado()
