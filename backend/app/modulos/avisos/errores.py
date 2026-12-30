class ErrorCanal(Exception):
    """No salió. `destino_invalido`: el teléfono ya no existe para el proveedor (se borra). Sin datos personales."""

    def __init__(self, motivo: str, reintentable: bool = True, destino_invalido: bool = False) -> None:
        super().__init__(motivo)
        self.motivo = motivo
        self.reintentable = reintentable and not destino_invalido
        self.destino_invalido = destino_invalido
