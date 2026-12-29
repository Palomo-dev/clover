"""Importa los modelos de todos los módulos para que Alembic y las pruebas vean el esquema completo.

Los módulos de extensión (app/modulos/<nombre>/modelos.py) se importan solos si están activos: no se editan aquí.
"""

from app.core import eventos as eventos
from app.core import limites as limites
from app.core import modulos as _modulos
from app.modulos.acceso import modelos as acceso  # noqa: F401
from app.modulos.aprobaciones import modelos as aprobaciones  # noqa: F401
from app.modulos.archivos import modelos as archivos  # noqa: F401
from app.modulos.auditoria import modelos as auditoria  # noqa: F401
from app.modulos.boletos import modelos as boletos  # noqa: F401
from app.modulos.catalogo import modelos as catalogo  # noqa: F401
from app.modulos.internacional import modelos as internacional  # noqa: F401
from app.modulos.jugadores import modelos as jugadores  # noqa: F401
from app.modulos.operador import modelos as operador  # noqa: F401
from app.modulos.pagos import modelos as pagos  # noqa: F401
from app.modulos.rifadores import modelos as rifadores  # noqa: F401
from app.modulos.rifas import modelos as rifas  # noqa: F401
from app.modulos.sorteos import modelos as sorteos  # noqa: F401

_modulos.importar_modelos()
