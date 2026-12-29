"""La sesión de las dos webs en una cookie que ningún programa de la página puede leer.

La web manda `X-Clover-App` («compradores» o «rifadores»). Al ingresar, el token sale en la cookie y no en la respuesta;
después el navegador la manda solo. Las apps del celular y el panel siguen con `Authorization`.

La cookie sola no vale: hace falta también la cabecera. Otra página no puede ponerla sin que el navegador pregunte,
y esa pregunta (CORS) solo se le contesta a las webs de Clover.
"""

from http.cookies import CookieError, SimpleCookie

from starlette.requests import Request
from starlette.responses import Response

from app.core.config import Entorno, obtener_settings
from app.core.seguridad_http import App, Receive, Scope, Send

CABECERA = "X-Clover-App"
COOKIES = {"compradores": "clover_comprador", "rifadores": "clover_rifador"}


def app_de(peticion: Request) -> str | None:
    """Cuál de las webs pide, si guarda la sesión en la cookie."""
    app = peticion.headers.get(CABECERA, "")
    return app if app in COOKIES else None


def _segura(peticion: Request) -> bool:
    """En internet siempre. En el computador o en la red de la casa la página abre con http y no habría sesión."""
    return obtener_settings().entorno == Entorno.PRODUCCION or not peticion.headers.get("origin", "").startswith(
        "http://"
    )


def _nombre(app: str, segura: bool) -> str:
    # `__Host-`: el navegador exige https y que sea solo de este dominio; un subdominio no la puede reemplazar.
    return ("__Host-" if segura else "") + COOKIES[app]


def poner(respuesta: Response, peticion: Request, app: str, token: str) -> None:
    segura = _segura(peticion)
    respuesta.set_cookie(
        _nombre(app, segura),
        token,
        max_age=obtener_settings().sesion_horas * 3600,
        path="/",
        secure=segura,
        httponly=True,
        samesite="lax",
    )


def quitar(respuesta: Response, app: str) -> None:
    for segura in (True, False):
        respuesta.delete_cookie(_nombre(app, segura), path="/", secure=segura, httponly=True, samesite="lax")


class SesionEnCookie:
    """Pasa la cookie a `Authorization`: de ahí en adelante todo es igual que con las apps."""

    def __init__(self, app: App) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "http" and (token := _token(scope)):
            scope = {**scope, "headers": [*scope["headers"], (b"authorization", b"Bearer " + token.encode("latin-1"))]}
        await self.app(scope, receive, send)


def _token(scope: Scope) -> str | None:
    peticion = Request(scope)
    app = app_de(peticion)
    if app is None or "authorization" in peticion.headers:
        return None
    try:
        cookies = SimpleCookie(peticion.headers.get("cookie", ""))
    except CookieError:
        return None
    produccion = obtener_settings().entorno == Entorno.PRODUCCION
    for segura in (True,) if produccion else (True, False):
        if (c := cookies.get(_nombre(app, segura))) and c.value:
            return c.value
    return None
