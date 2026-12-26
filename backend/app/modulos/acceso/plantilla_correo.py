"""Forma de los correos de Clover (marca 2026): Pino, Trébol y Menta, el trébol de cuatro pétalos y la esquina recta.

    componer(titulo, texto, boton=None, destacado=None, pie=None) -> HTML
    en_texto(texto, boton=None, pie=None)                          -> la versión sin formato

HTML para programas de correo: tablas, estilos en línea y nada remoto (ni imágenes, ni fuentes, ni rastreadores). El
trébol se dibuja con celdas: donde no hay esquinas redondas (Outlook de Windows) se ve como cuatro cuadros.
Todo el texto entra escapado.
"""

import html
import re

PINO, TREBOL, MENTA, MENTA_SUAVE = "#063D27", "#00B86B", "#B8F5D4", "#E6FBF0"
NEGRO, TERCIARIO, SUPERFICIE, LINEA = "#000000", "#5D6A64", "#F3F6F4", "#DDE5E1"
LETRA = "'Plus Jakarta Sans',Inter,'Segoe UI',Helvetica,Arial,sans-serif"

PIE = "Este correo es automático. Clover nunca te pide contraseñas, códigos ni pagos por correo, chat o teléfono."
PIE_PILOTO = "Clover está en piloto: por ahora ninguna compra es real."


def pie_actual() -> str:
    from app.core.config import obtener_settings

    return f"{PIE} {PIE_PILOTO}" if obtener_settings().es_ensayo else PIE


def _trebol(lado: int = 15) -> str:
    """Cuatro pétalos: círculos con la esquina recta hacia el centro; el de arriba a la derecha, en Trébol."""

    def petalo(color: str, esquinas: str) -> str:
        return (
            f'<td width="{lado}" height="{lado}" bgcolor="{color}" style="width:{lado}px;height:{lado}px;'
            f'background:{color};border-radius:{esquinas};font-size:0;line-height:0">&nbsp;</td>'
        )

    return (
        '<table role="presentation" cellpadding="0" cellspacing="2" border="0" style="transform:rotate(12deg)">'
        f"<tr>{petalo('#FFFFFF', '50% 50% 0 50%')}{petalo(TREBOL, '50% 50% 50% 0')}</tr>"
        f"<tr>{petalo('#FFFFFF', '50% 0 50% 50%')}{petalo('#FFFFFF', '0 50% 50% 50%')}</tr></table>"
    )


def _parrafos(texto: str) -> str:
    return "".join(
        f'<p style="margin:0 0 16px;font-size:16px;line-height:1.55;color:{NEGRO}">'
        f"{html.escape(p.strip()).replace(chr(10), '<br>')}</p>"
        for p in re.split(r"\n\s*\n", texto)
        if p.strip()
    )


def _boton(texto: str, url: str) -> str:
    return (
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 20px"><tr>'
        f'<td bgcolor="{TREBOL}" style="background:{TREBOL};border-radius:16px 0 16px 16px">'
        f'<a href="{html.escape(url, quote=True)}" style="display:inline-block;padding:14px 26px;font-family:{LETRA};'
        f'font-size:16px;font-weight:700;color:{NEGRO};text-decoration:none">{html.escape(texto)}</a></td></tr></table>'
    )


def _destacado(valor: str) -> str:
    grande, espacio = (32, 4) if len(valor) <= 10 else (22, 2)  # que quepa en una línea en el celular
    return (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px">'
        f'<tr><td align="center" bgcolor="{MENTA}" style="background:{MENTA};border-radius:20px 0 20px 20px;'
        f"padding:20px 16px;font-family:{LETRA};font-size:{grande}px;font-weight:800;letter-spacing:{espacio}px;"
        f'color:{PINO}">'
        f"{html.escape(valor)}</td></tr></table>"
    )


def componer(
    titulo: str,
    texto: str,
    boton: tuple[str, str] | None = None,
    destacado: str | None = None,
    pie: str | None = None,
) -> str:
    primero = re.split(r"\n\s*\n", texto.strip())[0][:140] if not destacado else ""
    cuerpo = (_destacado(destacado) if destacado else "") + _parrafos(texto) + (_boton(*boton) if boton else "")
    return (
        '<!doctype html><html lang="es"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        '<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">'
        f"<title>{html.escape(titulo)}</title></head>"
        f'<body style="margin:0;padding:0;background:{SUPERFICIE};font-family:{LETRA};color:{NEGRO}">'
        f'<div style="display:none;max-height:0;overflow:hidden;opacity:0">{html.escape(primero)}</div>'
        f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{SUPERFICIE}">'
        '<tr><td align="center" style="padding:24px 12px">'
        '<table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" '
        'style="width:100%;max-width:560px">'
        f'<tr><td bgcolor="{PINO}" style="background:{PINO};padding:24px 28px;border-radius:28px 0 0 0">'
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>'
        f'<td style="padding-right:12px">{_trebol()}</td>'
        f'<td style="font-family:{LETRA};font-size:24px;font-weight:800;letter-spacing:-0.5px;color:#FFFFFF">'
        "Clover</td>"
        "</tr></table></td></tr>"
        '<tr><td bgcolor="#FFFFFF" style="background:#FFFFFF;padding:32px 28px 12px">'
        f'<h1 style="margin:0 0 16px;font-family:{LETRA};font-size:26px;line-height:1.2;font-weight:800;'
        f'letter-spacing:-0.5px;color:{PINO}">{html.escape(titulo)}</h1>{cuerpo}</td></tr>'
        f'<tr><td bgcolor="{MENTA_SUAVE}" style="background:{MENTA_SUAVE};padding:18px 28px 22px;'
        f'border-radius:0 0 28px 28px;font-size:13px;line-height:1.5;color:{TERCIARIO}">'
        f"{html.escape(pie or pie_actual())}</td></tr>"
        "</table></td></tr></table></body></html>"
    )


def en_texto(texto: str, boton: tuple[str, str] | None = None, pie: str | None = None) -> str:
    partes = [texto.strip()]
    if boton:
        partes.append(f"{boton[0]}: {boton[1]}")
    partes.append(f"--\nClover\n{pie or pie_actual()}")
    return "\n\n".join(partes)
