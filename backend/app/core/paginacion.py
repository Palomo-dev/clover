"""Paginación uniforme para TODOS los listados de la API.

Petición: `?pagina=1&por_pagina=20` (por_pagina entre 1 y 100).
Respuesta: `{"items": [...], "total": 57, "pagina": 1, "por_pagina": 20, "paginas": 3}`.
"""

from dataclasses import dataclass

from fastapi import Query
from pydantic import BaseModel


class Pagina[T](BaseModel):
    items: list[T]
    total: int
    pagina: int
    por_pagina: int
    paginas: int


@dataclass(frozen=True)
class Paginacion:
    pagina: int
    por_pagina: int

    @property
    def desde(self) -> int:
        return (self.pagina - 1) * self.por_pagina

    def armar[T](self, items: list[T], total: int) -> Pagina[T]:
        return Pagina[T](
            items=items,
            total=total,
            pagina=self.pagina,
            por_pagina=self.por_pagina,
            paginas=(total + self.por_pagina - 1) // self.por_pagina if total else 0,
        )

    def cortar[T](self, todos: list[T]) -> Pagina[T]:
        """Para listados que se arman en memoria (pocos elementos)."""
        return self.armar(todos[self.desde : self.desde + self.por_pagina], len(todos))


def paginacion(
    pagina: int = Query(1, ge=1, description="Página, desde 1"),
    por_pagina: int = Query(20, ge=1, le=100, description="Elementos por página (máximo 100)"),
) -> Paginacion:
    """Dependencia: `pag: Paginacion = Depends(paginacion)`; en SQL usa `.offset(pag.desde).limit(pag.por_pagina)`."""
    return Paginacion(pagina, por_pagina)
