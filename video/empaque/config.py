"""Lo que se ajusta desde el ambiente. Las llaves nunca salen en registros ni en respuestas."""

import os
from dataclasses import dataclass, field


def _e(nombre: str, por_defecto: str = "") -> str:
    return os.environ.get(f"CLOVER_VIDEO_{nombre}", "").strip() or por_defecto


@dataclass(frozen=True)
class Config:
    llave: str = field(default_factory=lambda: _e("LLAVE"), repr=False)
    cupo: int = field(default_factory=lambda: int(_e("CUPO", "1")))
    entrada: str = field(default_factory=lambda: _e("ENTRADA", "rtmp://empaque:1935").rstrip("/"))  # solo red interna
    publica: str = field(default_factory=lambda: _e("PUBLICA", "http://127.0.0.1:8091").rstrip("/"))  # lo que se ve
    puerto: int = field(default_factory=lambda: int(_e("PUERTO", "8090")))
    espera: int = field(default_factory=lambda: int(_e("ESPERA", "120")))  # segundos que se espera una señal que se fue
    espacio_mb: int = field(default_factory=lambda: int(_e("ESPACIO_MB", "4000")))  # sin eso libre no empieza otra
    almacen: str = field(default_factory=lambda: _e("ALMACEN", "disco"))  # disco | s3
    carpeta: str = field(default_factory=lambda: _e("CARPETA", "/datos"))
    s3_url: str = field(default_factory=lambda: _e("S3_URL").rstrip("/"))
    s3_region: str = field(default_factory=lambda: _e("S3_REGION", "auto"))
    s3_balde: str = field(default_factory=lambda: _e("S3_BALDE"))  # público, a través de la red
    s3_balde_estado: str = field(default_factory=lambda: _e("S3_BALDE_ESTADO"))  # privado
    s3_llave: str = field(default_factory=lambda: _e("S3_LLAVE"), repr=False)
    s3_secreto: str = field(default_factory=lambda: _e("S3_SECRETO"), repr=False)
    cf_zona: str = field(default_factory=lambda: _e("CF_ZONA"))  # para purgar la red al cortar
    cf_llave: str = field(default_factory=lambda: _e("CF_LLAVE"), repr=False)

    @property
    def faltan(self) -> list[str]:
        pide = {"LLAVE": self.llave}
        if self.almacen == "s3":
            pide |= {
                "S3_URL": self.s3_url,
                "S3_BALDE": self.s3_balde,
                "S3_BALDE_ESTADO": self.s3_balde_estado,
                "S3_LLAVE": self.s3_llave,
                "S3_SECRETO": self.s3_secreto,
            }
        return [f"CLOVER_VIDEO_{k}" for k, v in pide.items() if not v]
