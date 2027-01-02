"""Mira un correo de un banco, guardado con «Descargar original», y dice lo que falta para que Clover lo lea.

    python -m scripts.revisar_correo_banco correo.eml

Muestra quién lo firmó, qué cubre la firma, si es válida y el texto tal como lo ven las expresiones de
`app/modulos/breb/bancos.py`. No guarda nada ni toca la base. El texto trae datos de una persona: no lo copies a ningún
lado, y en la prueba del banco cámbialos.
"""

import email
import email.policy
import sys
from pathlib import Path

from dkim.util import parse_tag_value

from app.modulos.breb import bancos, lector


def revisar(crudo: bytes) -> list[str]:
    correo, cabeceras = lector.partir(crudo)
    remitente = lector.direccion(lector.valor(cabeceras, "from")) or "no es claro"
    dominio = remitente.rpartition("@")[2]
    lineas = [f"Remitente: {remitente}", f"Destinatario: {lector.direccion(lector.valor(cabeceras, 'to'))}"]
    for firma in (v for n, v in cabeceras if n == "dkim-signature"):
        partes = parse_tag_value(firma)
        cubre = b" ".join(partes.get(b"h", b"").split()).decode()
        lineas.append(f"Firma de {partes.get(b'd', b'').decode()} ({partes.get(b'a', b'').decode()}), cubre: {cubre}")
    falla = lector.revisar_firma(correo, cabeceras, dominio)
    lineas.append(f"La firma sirve: {'sí' if falla is None else f'no. {falla}'}")
    textos = lector.leer_textos(email.message_from_bytes(correo, policy=email.policy.compat32))
    lineas += [f"Texto {i}: {t}" for i, t in enumerate(textos, start=1)]
    formato = bancos.del_dominio(dominio)
    lectura = lector.leer(crudo) if formato else None
    if lectura is None:
        lineas.append(f"Falta su Formato en bancos.py, con dominio «{dominio}».")
    else:
        lineas.append(f"Con el formato de {bancos.nombre(lectura.banco)}: {lectura.aviso or lectura.motivo}")
    return lineas


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Uso: python -m scripts.revisar_correo_banco correo.eml")
    try:
        print("\n".join(revisar(Path(sys.argv[1]).read_bytes())))
    except lector.NoSirve as e:
        sys.exit(f"No se puede leer: {e}")
