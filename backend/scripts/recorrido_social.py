"""Recorrido de la parte social de Clover por HTTP, contra un servidor de ensayo con la semilla.

Un rifador y tres compradores se siguen, se escriben, mandan fotos, arman un grupo, preguntan, suben y miran videos,
reportan, abren un reclamo y cambian todos sus ajustes. No se detiene en la primera falla: las anota y las lista al
final (sale con código 1 si hubo alguna).

    PYTHONUTF8=1 .venv/Scripts/python.exe scripts/recorrido_social.py --api http://127.0.0.1:8010
"""

import argparse
import os
import sys
import time
from collections.abc import Callable
from typing import Any

sys.path.insert(0, os.path.dirname(__file__))
from recorrido_ensayo import PROPOSITOS, Cliente, Fallo, ingresar, ingresar_panel

PROPOSITOS.update(
    {"foto-mensaje": "adjunto_mensaje", "foto-grupo": "foto_grupo", "foto-perfil": "foto_perfil"}
    | {"pantallazo": "evidencia_reporte", "video-moto": "video_contenido", "portada": "portada_video"}
    | {"adjunto-reclamo": "adjunto_reclamo"}
)
RIFA = "RF-00142"
fallas: list[str] = []


def probar(nombre: str, accion: Callable[[], Any]) -> Any:
    try:
        valor = accion()
    except (Fallo, AssertionError, KeyError, StopIteration, IndexError, TypeError) as exc:
        fallas.append(f"{nombre}: {type(exc).__name__} {exc}"[:700])
        print(f"  ✗ {nombre}")
        return None
    print(f"  ✓ {nombre}")
    return valor


def igual(real: Any, esperado: Any, que: str = "") -> None:
    if real != esperado:
        raise AssertionError(f"{que}: esperaba {esperado!r} y llegó {real!r}")


class Recorrido:
    def __init__(self, base: str) -> None:
        self.c = Cliente(base)
        self.sello = f"{int(time.time()) % 1_000_000:06d}"
        self.rifador = ingresar(self.c, "andres.gomez@ejemplo.com", "rifadores")["token"]
        self.karen = ingresar(self.c, "karen.h@ejemplo.com", "compradores")["token"]
        self.diana = ingresar(self.c, "diana.s@ejemplo.com", "compradores")["token"]
        self.laura = ingresar(self.c, "laura@ejemplo.com", "compradores")["token"]
        self.quien = {
            n: self.ll("GET", "/usuarios/yo", getattr(self, n)) for n in ("rifador", "karen", "diana", "laura")
        }

    def ll(self, metodo: str, ruta: str, token: str | None = None, cuerpo: Any = None, **kw: Any) -> Any:
        if cuerpo is not None:
            kw["json"] = cuerpo
        return self.c.llamar(metodo, ruta, token, mostrar=False, **{"esperado": (200, 201, 204), **kw})

    def codigo(self, quien: str) -> str:
        return self.quien[quien]["codigo"]

    # --------------------------------------------------------------------------------------------- mensajes
    def mensajes(self) -> None:
        print("\nSeguir y mensajes")
        ll, rif, kar, dia = self.ll, self.rifador, self.karen, self.diana
        probar("seguir al rifador", lambda: ll("PUT", f"/seguimientos/{self.codigo('rifador')}", kar))
        probar("dejar de seguir y volver a seguir", self._seguir_dos_veces)
        probar("Karen y Diana se siguen: son amigas", self._amigas)
        ch = probar(
            "Karen abre un chat con el rifador", lambda: ll("POST", "/conversaciones", kar, {"rifa_codigo": RIFA})
        )
        if ch:
            ident = ch.get("id") or ch["conversacion"]["id"]
            ruta = f"/conversaciones/{ident}/mensajes"
            probar(
                "mensaje de texto", lambda: ll("POST", ruta, kar, {"texto": f"Hola, ¿la moto es nueva? {self.sello}"})
            )
            probar(
                "mensaje con foto", lambda: ll("POST", ruta, kar, {"texto": "Mira", "adjuntos": ["foto-mensaje.jpg"]})
            )
            probar("solo una foto, sin texto", lambda: ll("POST", ruta, kar, {"adjuntos": ["foto-mensaje-2.jpg"]}))
            probar("el rifador ve los no leídos", lambda: self._no_leidos(rif, 1))
            probar("el rifador responde", lambda: ll("POST", ruta, rif, {"texto": "Sí, nueva y con factura."}))
            probar("el rifador comparte la rifa", lambda: ll("POST", ruta, rif, {"rifa_codigo": RIFA}))
            probar("quién le escribe al rifador", lambda: ll("GET", f"/conversaciones/{ident}/comprador", rif))
            probar("Karen lee todo y ve la foto", lambda: self._leer(ident, kar))
            probar("el filtro oculta un teléfono", lambda: self._filtro(ruta))
            probar("un tercero no puede leer ese chat", lambda: ll("GET", ruta, dia, esperado=(403, 404)))
            for ajuste in ("silenciada", "archivada", "no_leida"):
                for valor in (True, False):
                    probar(
                        f"ajuste del chat {ajuste}={valor}",
                        lambda a=ajuste, v=valor: ll("PATCH", f"/conversaciones/{ident}/ajustes", kar, {a: v}),
                    )
        d = probar(
            "chat entre amigas", lambda: ll("POST", "/conversaciones", kar, {"usuario_id": self.codigo("diana")})
        )
        if d:
            ident2 = d.get("id") or d["conversacion"]["id"]
            ruta2 = f"/conversaciones/{ident2}/mensajes"
            probar("Karen le escribe a Diana", lambda: ll("POST", ruta2, kar, {"texto": "¿Compramos juntas?"}))
            probar("Diana responde con foto", lambda: ll("POST", ruta2, dia, {"adjuntos": ["foto-mensaje.png"]}))
        probar("la bandeja abre", lambda: ll("GET", "/mensajes/bandeja", kar))
        probar("Diana bloquea a Laura y no recibe sus mensajes", self._bloqueo)

    def _seguir_dos_veces(self) -> None:
        ruta = f"/seguimientos/{self.codigo('rifador')}"
        self.ll("DELETE", ruta, self.karen)
        self.ll("PUT", ruta, self.karen)
        self.ll("PUT", ruta, self.karen)

    def _amigas(self) -> None:
        self.ll("PUT", f"/seguimientos/{self.codigo('diana')}", self.karen)
        self.ll("PUT", f"/seguimientos/{self.codigo('karen')}", self.diana)
        amigas = self.ll("GET", "/cuenta/amigos", self.karen)["items"]
        assert any(a.get("codigo") == self.codigo("diana") for a in amigas), f"Diana no sale en amigos: {amigas}"

    def _no_leidos(self, token: str, minimo: int) -> None:
        contador = self.ll("GET", "/mensajes/contador", token)
        total = max((v for v in contador.values() if isinstance(v, int)), default=0)
        assert total >= minimo, f"contador {contador}"

    def _leer(self, ident: str, token: str) -> None:
        mensajes = self.ll("GET", f"/conversaciones/{ident}/mensajes", token)["items"]
        textos = [m.get("texto") for m in mensajes]
        assert "Sí, nueva y con factura." in textos, f"no llegó la respuesta: {textos}"
        fotos = [a for m in mensajes for a in m.get("adjuntos") or []]
        assert fotos, "no hay fotos en el chat"
        url = fotos[0].get("url") or f"/mensajes/adjuntos/{fotos[0]['referencia']}"
        r = self.c.http.get(url, headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 200 and r.headers["content-type"].startswith("image/"), f"foto {url}: {r.status_code}"
        self.ll("POST", f"/conversaciones/{ident}/lectura", token, {})

    def _filtro(self, ruta: str) -> None:
        previo = self.ll("POST", "/mensajes/revision", self.karen, {"texto": "Mi número es 300 123 4567"})
        self.ll("POST", ruta, self.karen, {"texto": "Mi número es 300 123 4567"})
        ultimo = self.ll("GET", ruta, self.rifador)["items"]
        assert not any("300 123 4567" in (m.get("texto") or "") for m in ultimo), f"se ve el teléfono; previo={previo}"

    def _bloqueo(self) -> None:
        self.ll("PUT", f"/bloqueos/{self.codigo('laura')}", self.diana)
        self.ll(
            "POST", "/conversaciones", self.laura, {"usuario_id": self.codigo("diana")}, esperado=(403, 404, 409, 422)
        )
        bloqueados = self.ll("GET", "/cuenta/bloqueos", self.diana)["items"]
        assert bloqueados, "no sale en la lista de bloqueos"
        self.ll("DELETE", f"/bloqueos/{self.codigo('laura')}", self.diana)

    # --------------------------------------------------------------------------------------------- grupos
    def grupos(self) -> None:
        print("\nGrupos")
        ll, kar, dia, lau = self.ll, self.karen, self.diana, self.laura
        cuerpo = {
            "nombre": f"Moteras {self.sello}",
            "descripcion": "Para comprar juntas",
            "foto_ref": "foto-grupo.jpg",
            "invitar": [self.codigo("diana")],
        }
        g = probar("crear un grupo con foto", lambda: ll("POST", "/grupos", kar, cuerpo))
        if not g:
            return
        ident = g.get("id") or g["grupo"]["id"]
        base = f"/grupos/{ident}"
        probar("Diana ve la invitación", lambda: self._invitada(ident))
        probar("Diana acepta", lambda: ll("POST", f"{base}/union", dia, {}))
        probar("mensaje con foto en el grupo", lambda: self._chat_grupo(ident))
        probar("compartir una rifa", lambda: ll("POST", f"{base}/rifas", dia, {"rifa_codigo": RIFA}))
        probar("rifas compartidas", lambda: igual(bool(ll("GET", f"{base}/rifas", kar)["items"]), True, "rifas"))
        probar("cambiar el nombre", lambda: ll("PATCH", base, kar, {"nombre": f"Moteras del sur {self.sello}"}))
        probar("cambiar la foto", lambda: ll("PATCH", base, kar, {"foto_ref": "foto-grupo-2.png"}))
        enlace = probar("enlace de invitación", lambda: ll("POST", f"{base}/enlace", kar, {"dias": 7}))
        if enlace:
            probar("Laura entra por el enlace", lambda: self._por_enlace(ident, enlace))
        probar("miembros", lambda: ll("GET", f"{base}/miembros", kar))
        probar(
            "Diana queda de administradora",
            lambda: ll("PATCH", f"{base}/miembros/{self.codigo('diana')}", kar, {"rol": "administrador"}),
        )
        probar("Laura sale", lambda: ll("POST", f"{base}/salida", lau, {}))
        probar("quitar a Diana", lambda: ll("DELETE", f"{base}/miembros/{self.codigo('diana')}", kar))
        probar("Diana ya no lee el grupo", lambda: ll("GET", f"{base}/miembros", dia, esperado=(403, 404)))
        probar("cerrar el grupo", lambda: ll("POST", f"{base}/cierre", kar, {}))

    def _invitada(self, ident: str) -> None:
        inv = self.ll("GET", "/grupos/invitaciones", self.diana)
        assert ident in str(inv), f"no aparece: {inv}"

    def _chat_grupo(self, ident: str) -> None:
        grupo = self.ll("GET", f"/grupos/{ident}", self.diana)
        conv = grupo.get("conversacion_id") or ident
        self.ll(
            "POST",
            f"/conversaciones/{conv}/mensajes",
            self.diana,
            {"texto": "¡Hola!", "adjuntos": ["foto-mensaje.jpg"]},
        )
        visto = self.ll("GET", f"/conversaciones/{conv}/mensajes", self.karen)["items"]
        assert any(m.get("texto") == "¡Hola!" for m in visto), "Karen no ve el mensaje"

    def _por_enlace(self, ident: str, enlace: Any) -> None:
        codigo = enlace.get("codigo") or str(enlace.get("enlace") or enlace.get("url")).rstrip("/").split("/")[-1]
        self.ll("GET", f"/grupos/enlace/{codigo}")
        self.ll("POST", f"/grupos/{ident}/union", self.laura, {"enlace": codigo})
        pendientes = self.ll("GET", f"/grupos/{ident}/solicitudes", self.karen)
        if self.codigo("laura") in str(pendientes):
            self.ll("POST", f"/grupos/{ident}/solicitudes/{self.codigo('laura')}/aceptacion", self.karen, {})
        assert self.codigo("laura") in str(self.ll("GET", f"/grupos/{ident}/miembros", self.karen)), "no quedó"

    # --------------------------------------------------------------------------------------------- videos
    def videos(self) -> None:
        print("\nVideos, canal y preguntas")
        ll, rif, kar = self.ll, self.rifador, self.karen
        ll("PUT", f"/seguimientos/{self.codigo('rifador')}", kar)
        mod = ingresar_panel(self.c, "santiago.mejia@clover.example")
        cuerpo = {
            "rifa_codigo": RIFA,
            "titulo_video": "La moto por dentro",
            "texto": f"Así es la Yamaha MT-03 2027 que rifamos. Sorteo con la Lotería de Medellín. {self.sello}",
            "duracion_segundos": 16,
            "ancho": 480,
            "alto": 854,
            "archivo_ref": "video-moto.mp4",
            "portada_ref": "portada.jpg",
        }
        v = probar("el rifador sube un video", lambda: ll("POST", "/rifador/videos", rif, cuerpo))
        if v:
            cod = v["codigo"]
            probar("no se ve antes de aprobarse", lambda: ll("GET", f"/videos/{cod}", kar, esperado=404))
            probar("moderación lo toma", lambda: self._tomar(cod, mod))
            probar("moderación lo aprueba", lambda: self._aprobar(cod, mod))
            probar("ya es público y se reproduce", lambda: self._reproducir(cod))
            probar("sale en el perfil del rifador", lambda: self._en_perfil(cod))
            probar("sale en Siguiendo", lambda: self._siguiendo(cod))
            probar("vista", lambda: ll("POST", f"/videos/{cod}/vistas", kar, {}))
            probar("guardar", lambda: ll("PUT", f"/videos/{cod}/guardado", kar))
            probar(
                "sale en guardados",
                lambda: igual(cod in str(ll("GET", "/cuenta/guardados", kar)), True, "en guardados"),
            )
            probar("quitar de guardados", lambda: ll("DELETE", f"/videos/{cod}/guardado", kar))
            probar("compartir", lambda: ll("POST", f"/videos/{cod}/compartidos", kar, {}))
            probar("por qué lo veo", lambda: ll("GET", f"/videos/{cod}/por-que", kar))
            probar("no me interesa", lambda: ll("PUT", f"/videos/{cod}/no-me-interesa", kar))
            probar("deshacer", lambda: ll("DELETE", f"/videos/{cod}/no-me-interesa", kar))
            probar("cifras para el rifador", lambda: ll("GET", f"/rifador/videos/{cod}", rif))
        v2 = probar(
            "un segundo video", lambda: ll("POST", "/rifador/videos", rif, {**cuerpo, "titulo_video": "Otra vista"})
        )
        if v2:
            probar("moderación lo rechaza con motivo", lambda: self._rechazar(v2["codigo"], mod))
        p = probar(
            "Karen pregunta en público",
            lambda: ll("POST", f"/rifas/{RIFA}/preguntas", kar, {"texto": f"¿Trae casco? {self.sello}"}),
        )
        if p:
            cod = p.get("codigo") or p["id"]
            ruta = f"/rifador/preguntas/{cod}"
            probar("el rifador responde", lambda: ll("PUT", f"{ruta}/respuesta", rif, {"texto": "Sí, trae casco."}))
            probar(
                "la respuesta es pública",
                lambda: igual("Sí, trae casco." in str(ll("GET", f"/rifas/{RIFA}/preguntas")), True, "respuesta"),
            )
        n = probar(
            "novedad con foto en el canal",
            lambda: ll(
                "POST",
                f"/rifador/rifas/{RIFA}/canal/novedades",
                rif,
                {"titulo": "Ya casi", "texto": f"Faltan pocos boletos {self.sello}", "foto_ref": "foto-mensaje.jpg"},
            ),
        )
        if n:
            probar(
                "Laura, con boleto, la ve",
                lambda: self._novedad(),
            )
        probar("guardar una rifa", lambda: ll("PUT", f"/rifas/{RIFA}/guardada", kar))
        probar("quitarla", lambda: ll("DELETE", f"/rifas/{RIFA}/guardada", kar))

    def _tomar(self, cod: str, mod: str) -> None:
        self.ll("GET", f"/admin/videos/{cod}", mod)
        self.ll("POST", f"/admin/videos/{cod}/toma", mod, {})

    def _aprobar(self, cod: str, mod: str) -> None:
        for _ in range(45):  # el servidor primero deja el video listo para verse en cualquier celular
            r = self.ll("POST", f"/admin/videos/{cod}/aprobacion", mod, {}, esperado=(200, 409))
            if (r.get("error") or {}).get("codigo") != "VIDEO_EN_PREPARACION":
                break
            time.sleep(1)
        assert "error" not in r, r

    def _novedad(self) -> None:
        canal = self.ll("GET", f"/rifas/{RIFA}/canal", self.laura)["id"]
        mensajes = self.ll("GET", f"/conversaciones/{canal}/mensajes", self.laura)
        assert self.sello in str(mensajes), "no llegó la novedad"

    def _reproducir(self, cod: str) -> None:
        self.ll("GET", f"/videos/{cod}")
        r = self.c.http.get(f"/videos/{cod}/contenido", headers={"Range": "bytes=0-1023"})
        assert r.status_code == 206 and len(r.content) == 1024, f"contenido {r.status_code} {len(r.content)}"
        r = self.c.http.get(f"/videos/{cod}/portada")
        assert r.status_code == 200, f"portada {r.status_code}"

    def _en_perfil(self, cod: str) -> None:
        rifador = self.codigo("rifador")
        self.ll("GET", f"/rifadores/{rifador}/perfil")
        assert cod in str(self.ll("GET", f"/rifadores/{rifador}/videos")), "no sale en su perfil"

    def _siguiendo(self, cod: str) -> None:
        feed = self.ll("GET", "/descubrir", self.karen, params={"pestana": "siguiendo"})
        assert cod in str(feed), f"no sale en Siguiendo: {[x.get('codigo') for x in feed['items']]}"

    def _rechazar(self, cod: str, mod: str) -> None:
        self.ll("POST", f"/admin/videos/{cod}/toma", mod, {})
        cuerpo = {"motivos": ["premio_distinto"], "nota_rifador": "Grábalo con más luz, por favor."}
        self.ll("POST", f"/admin/videos/{cod}/rechazo", mod, cuerpo)
        visto = self.ll("GET", f"/rifador/videos/{cod}", self.rifador)
        assert "más luz" in str(visto), "el rifador no ve la nota"

    # --------------------------------------------------------------------------------------------- ajustes
    def ajustes(self) -> None:
        print("\nAjustes de cada cuenta")
        for quien in ("karen", "rifador"):
            token = getattr(self, quien)
            probar(
                f"{quien}: cada aviso se apaga y se prende",
                lambda t=token: self._interruptores("/usuarios/yo/notificaciones", t),
            )
        probar("karen: cada opción de privacidad", lambda: self._interruptores("/cuenta/privacidad", self.karen))
        probar("quién me escribe", self._quien_escribe)
        probar("alias y foto", lambda: self._perfil_social())
        probar("ver cómo te ven", lambda: self.ll("GET", "/cuenta/perfil-social/vista-publica", self.karen))
        probar("idioma y país", self._idioma)
        probar("ciudad", lambda: self._cambia("/usuarios/yo", self.karen, "ciudad", "Envigado", "/usuarios/yo/cuenta"))
        probar("intereses", self._intereses)
        probar("gustos", self._gustos)
        probar(
            "perfil público del rifador",
            lambda: self.ll(
                "PATCH",
                "/rifador/perfil-publico",
                self.rifador,
                {"descripcion": f"Rifamos motos nuevas. {self.sello}", "foto_ref": "foto-perfil.jpg", "ciudad": "Cali"},
            ),
        )
        probar("tu control: poner un límite", self._limites)
        probar("consentimientos", lambda: self.ll("GET", "/cuenta/consentimientos", self.karen))
        probar("reclamo con respuesta", self._reclamo)
        probar("reporte de un perfil", self._reporte)

    def _interruptores(self, ruta: str, token: str) -> None:
        antes = self.ll("GET", ruta, token)
        datos = antes.get("preferencias") or antes
        claves = [k for k, v in datos.items() if isinstance(v, bool) and k not in antes.get("fijas", [])]
        assert claves, f"sin interruptores: {antes}"
        malos = []
        for k in claves:
            for valor in (not datos[k], datos[k]):
                try:
                    self.ll("PUT", ruta, token, {k: valor})
                    ahora = self.ll("GET", ruta, token)
                    ahora = ahora.get("preferencias") or ahora
                    if ahora[k] != valor:
                        malos.append(f"{k}={valor} no se guardó")
                except Fallo as exc:
                    malos.append(f"{k}: {exc}"[:200])
        assert not malos, "; ".join(malos)

    def _quien_escribe(self) -> None:
        antes = self.ll("GET", "/cuenta/privacidad", self.karen)
        for valor in [o["valor"] for o in antes["opciones_quien_escribe"]]:
            self.ll("PUT", "/cuenta/privacidad", self.karen, {"quien_escribe": valor})
            igual(self.ll("GET", "/cuenta/privacidad", self.karen)["quien_escribe"], valor, "quien_escribe")
        self.ll("PUT", "/cuenta/privacidad", self.karen, {"quien_escribe": antes["quien_escribe"]})

    def _perfil_social(self) -> None:
        antes = self.ll("GET", "/cuenta/perfil-social", self.karen)
        self.ll("PATCH", "/cuenta/perfil-social", self.karen, {"foto_ref": "foto-perfil.jpg"})
        self._cambia("/cuenta/perfil-social", self.karen, "alias", f"kar.{self.sello}")
        self.ll("PATCH", "/cuenta/perfil-social", self.karen, {"alias": antes["alias"]})
        for visible, espera in ((False, 404), (True, 200)):
            self.ll("PUT", "/cuenta/privacidad", self.karen, {"mostrar_foto": visible})
            permiso = {"Authorization": f"Bearer {self.diana}"}
            r = self.c.http.get(f"/perfiles/{self.codigo('karen')}/foto", headers=permiso)
            igual(r.status_code, espera, f"foto vista por Diana con mostrar_foto={visible}")

    def _cambia(self, ruta: str, token: str, campo: str, valor: Any, leer: str | None = None) -> None:
        self.ll("PATCH", ruta, token, {campo: valor})
        igual(self.ll("GET", leer or ruta, token).get(campo), valor, campo)

    def _idioma(self) -> None:
        for idioma in ("en", "pt", "es"):
            self._cambia("/usuarios/yo", self.karen, "idioma", idioma)

    def _intereses(self) -> None:
        codigos = [o["codigo"] for o in self.ll("GET", "/descubrir/intereses", self.karen)["opciones"]][:2]
        self.ll("PATCH", "/usuarios/yo", self.karen, {"intereses": codigos})
        igual(sorted(self.ll("GET", "/usuarios/yo/cuenta", self.karen)["intereses"]), sorted(codigos), "intereses")

    def _gustos(self) -> None:
        for campo in ("aprender", "cierran_pronto", "nuevas", "distinto"):
            for valor in (False, True):
                self.ll("PATCH", "/cuenta/gustos", self.karen, {campo: valor})
        self.ll("GET", "/cuenta/gustos", self.karen)

    def _limites(self) -> None:
        self.ll("GET", "/cuenta/control", self.diana)
        self.ll("PUT", "/cuenta/control/limites/mes", self.diana, {"valor": 200_000}, esperado=(200, 422))
        self.ll("PUT", "/cuenta/control/limites/mes", self.diana, {"valor": 100_000}, esperado=(200, 422))
        assert "100000" in str(self.ll("GET", "/cuenta/control", self.diana)).replace(".", ""), "no quedó el límite"
        self.ll("GET", "/cuenta/control/actividad", self.diana)

    def _reclamo(self) -> None:
        tipos = self.ll("GET", "/cuenta/reclamos/tipos", self.laura)
        lista = tipos if isinstance(tipos, list) else tipos.get("tipos") or tipos["items"]
        cuerpo = {
            "tipo": lista[0].get("codigo") or lista[0].get("tipo"),
            "descripcion": f"No entiendo el cobro de mi boleto, ¿me ayudan? {self.sello}",
            "rifa_codigo": RIFA,
        }
        r = self.ll("POST", "/cuenta/reclamos", self.laura, cuerpo)
        numero = r.get("numero") or r["codigo"]
        self.ll("POST", f"/cuenta/reclamos/{numero}/mensajes", self.laura, {"texto": "Agrego un dato más."})
        soporte = ingresar_panel(self.c, "daniel.cardenas@clover.example")
        cola = self.ll("GET", "/admin/casos", soporte, params={"q": numero})["items"]
        assert cola, f"el reclamo {numero} no aparece en el panel"
        caso = cola[0]["codigo"]
        self.ll("POST", f"/admin/casos/{caso}/asignacion", soporte, {})
        self.ll("POST", f"/admin/casos/{caso}/mensajes", soporte, {"texto": "Ya lo revisamos, todo en orden."})
        assert "todo en orden" in str(self.ll("GET", f"/cuenta/reclamos/{numero}", self.laura)), "no llegó la respuesta"

    def _reporte(self) -> None:
        motivos = self.ll("GET", "/reportes/motivos", self.karen, params={"objeto_tipo": "perfil"})
        lista = motivos if isinstance(motivos, list) else motivos.get("motivos") or motivos["items"]
        cuerpo = {
            "objeto_tipo": "perfil",
            "objeto_id": self.codigo("laura"),
            "motivo_codigo": lista[0]["codigo"],
            "detalle": f"Prueba del recorrido {self.sello}",
            "evidencias": ["pantallazo.png"],
        }
        self.ll("POST", "/reportes", self.karen, cuerpo, esperado=(200, 201, 409))


def main() -> None:
    p = argparse.ArgumentParser(description="Recorrido social contra un servidor de ensayo")
    p.add_argument("--api", default="http://127.0.0.1:8010")
    p.add_argument("--parte", choices=("mensajes", "grupos", "videos", "ajustes"), action="append")
    a = p.parse_args()
    r = Recorrido(a.api)
    for parte in a.parte or ("mensajes", "grupos", "videos", "ajustes"):
        getattr(r, parte)()
    print(f"\n{len(fallas)} fallas" if fallas else "\nTodo pasó.")
    for f in fallas:
        print(" ·", f)
    sys.exit(1 if fallas else 0)


if __name__ == "__main__":
    main()
