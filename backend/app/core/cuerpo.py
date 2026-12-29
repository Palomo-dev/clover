"""El cuerpo de la petición tal como llegó, para comprobar la firma sobre esos mismos bytes.

    def aviso(cuerpo: bytes = Depends(cuerpo_crudo), db: Session = Depends(obtener_db)): ...

Leerlo es lo único asíncrono. La ruta se declara con `def`, y así FastAPI corre lo suyo (la base, sobre todo) en un
hilo: con `async def`, un aviso lento detiene a toda la API."""

from fastapi import Request


async def cuerpo_crudo(peticion: Request) -> bytes:
    return await peticion.body()
