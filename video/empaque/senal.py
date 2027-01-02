"""Una transmisión: lo que llega, los trozos que van quedando, sus listas y la grabación.

El orden al publicar es siempre el mismo: los trozos, la anotación de que existen y, de último, las listas. Así, si esto
se apaga en cualquier punto, al volver se sigue desde lo anotado y nadie vio una lista con un trozo que no está.
"""

import hashlib
import hmac
import logging
import secrets
import threading
import time
from collections import deque
from typing import Any

from . import listas
from .almacen import FALLAS, Almacen, escribir_pulso, varias
from .codificador import Codificador, Fila
from .listas import CALIDADES, OBJETIVO, Trozo
from .mp4 import Inicio

log = logging.getLogger("empaque")
RATO = 60  # segundos en los que se cuenta cuánto video faltó
BLOQUE = 30  # trozos por anotación: se reescribe la última, no toda la lista. Cambiarlo daña las que ya están anotadas
SIN_LLEGAR = 900  # segundos que se guarda el cupo a una señal que nunca llegó
VUELVE = 15  # segundos: después de un apagón del empaque, la mezcla se vuelve a conectar sola
ARMA = 30  # segundos que puede tardar el primer trozo desde que empieza a llegar


def huella(clave: str) -> str:
    return hashlib.sha256(clave.encode()).hexdigest()


class Senal:
    def __init__(self, almacen: Almacen, datos: dict[str, Any], trozos: list[Trozo] | None = None) -> None:
        self._a, self.d, self.trozos = almacen, datos, trozos or []
        self._candado, self._armando = threading.RLock(), threading.Lock()
        self.armada = 0.0  # cuándo se intentó terminar: armar la grabación, o borrar
        self._borrada = self._olvidada = self._falta_lista = False
        self._pulsando = threading.Lock()  # aparte: un pulso lento no frena los trozos
        self._pulso: dict[str, Any] | None = None  # el que llegó antes de tiempo
        self._ultimo_pulso = 0.0
        self._armado = 0  # cuándo se armó el más nuevo que llegó
        # El reloj, quien cierra y quien corta van en hilos distintos: `_cod` solo se cambia con `_cambio` tomado.
        self._cambio = threading.Lock()
        self._cod: Codificador | None = None
        self._cerrando = False  # desde aquí nadie prende otro
        self._espera_hasta = 0.0
        self._tramo_nuevo, self._base_hora = False, 0.0
        self._ultima_lista = 0.0
        self._ritmo: tuple[float, float] | None = None  # (lo menos que se ha demorado en llegar, lo último)
        self._llegadas: deque[tuple[float, float]] = deque()  # (cuándo quedó listo, lo que dura) del último rato
        self._fuente = ""
        self.conectada = False
        self._reintento = 0.0

    # ---- nacer y volver

    @classmethod
    def nueva(cls, almacen: Almacen, minutos: int, grabar: bool, llave: str = "") -> "Senal":
        ahora = time.time()
        datos = {
            "id": secrets.token_hex(16),
            "codigo": secrets.token_hex(16),  # público: no es el mismo `id`, para que con el enlace no se llegue a él
            "clave": "",
            "llave": llave,  # con qué la pidieron: si se pierde la respuesta, al repetir se entrega esta misma
            "creada": ahora,
            "minutos": minutos,
            "grabar": grabar,
            "desde": None,
            "cortada": None,
            "cerrada": None,
            "borrar": False,
            "tramo": -1,
            "calidades": {},
            "grabacion": None,
        }
        s = cls(almacen, datos)
        almacen.anotar(f"abiertas/{s.id}", {})
        return s

    @classmethod
    def recuperar(cls, almacen: Almacen, id_: str) -> "Senal | None":
        datos = almacen.leer(f"{id_}/senal")
        if datos is None:
            return None
        bloques = [b for b in almacen.anotadas(id_) if b.rsplit("/", 1)[-1].startswith("b")]
        # Por número: los pares y los impares van aparte, y una que venía de antes los tiene juntos.
        trozos = {t.n: t for filas in varias(almacen.leer, bloques) for t in map(Trozo.de, filas)}
        s = cls(almacen, datos, [trozos[n] for n in sorted(trozos)])
        s._espera_hasta = time.time() + VUELVE
        return s

    def guardar(self) -> None:
        if not self._olvidada:
            self._a.anotar(f"{self.id}/senal", self.d)

    @property
    def id(self) -> str:
        return str(self.d["id"])

    @property
    def codigo(self) -> str:
        return str(self.d["codigo"])

    @property
    def abierta(self) -> bool:
        return not self.d["cerrada"]

    @property
    def por_borrar(self) -> bool:
        return bool(self.d.get("borrar"))

    @property
    def terminando(self) -> bool:
        return self._armando.locked()

    # ---- la clave

    def clave_nueva(self) -> str:
        """Sirve para una sola mezcla: al pedir otra, la anterior deja de entrar. Aquí solo queda su huella."""
        clave = secrets.token_urlsafe(32)
        self.d["clave"] = huella(clave)
        self.guardar()
        return clave

    def deja_entrar(self, clave: str) -> bool:
        return self.abierta and bool(self.d["clave"]) and hmac.compare_digest(huella(clave), self.d["clave"])

    # ---- lo que llega

    def mirar(self, fuente: str, lectura: str, ahora: float) -> None:
        """Se llama varias veces por segundo. `fuente`: quién está transmitiendo, o vacío."""
        self.conectada = bool(fuente)
        if not self.abierta:
            return
        if self._falta_lista:
            with self._candado:
                self._publicar()
        if self._pulso is not None:
            self.pulso(self._pulso)
        cod = self._cod
        if cod is not None and (not cod.vivo or fuente != self._fuente) and self._quitar(cod):
            if cod.vivo:
                cod.soltar(2)
            else:
                cod.matar()
            if fuente == self._fuente:
                log.warning("codificador_se_detuvo", extra={"d": {"senal": self.id[:6], "dijo": list(cod.avisos)[-8:]}})
                self._reintento = ahora + 1
        with self._cambio:
            if fuente and self._cod is None and not self._cerrando and ahora >= self._reintento:
                if fuente != self._fuente:
                    self._llegadas.clear()
                    self._espera_hasta = ahora + ARMA
                self._fuente, self._tramo_nuevo, self._ritmo = fuente, True, None
                self._cod = Codificador(lectura, self._empezar, self._salir)
        if fuente:
            self._marcar_cortada(None)
        elif self.d["desde"] and not self.d["cortada"]:
            self._marcar_cortada(ahora)

    def _quitar(self, este: Codificador | None = None) -> Codificador | None:
        """Lo suelta y lo entrega a quien lo va a apagar: solo a uno. Con `este`, solo si sigue siendo ese."""
        with self._cambio:
            cod = self._cod
            if este is not None and cod is not este:
                return None
            self._cod = None
            return cod

    def pulso(self, datos: dict[str, Any]) -> None:
        """Máximo uno por segundo, aunque la API mande más: el más nuevo sale apenas se pueda."""
        with self._pulsando:
            if self._borrada:
                return
            armado = datos.get("armado_ms")
            if isinstance(armado, int):
                if armado < self._armado:
                    return  # lo mandó tarde otra copia de la API: puede traer un comentario que ya quitaron
                self._armado = armado
            if self.abierta and time.monotonic() - self._ultimo_pulso < 1:
                self._pulso = datos
                return
            self._ultimo_pulso, self._pulso = time.monotonic(), None
            escribir_pulso(self._a, self.codigo, datos)

    def _marcar_cortada(self, cuando: float | None) -> None:
        if self.d["cortada"] != cuando:
            self.d["cortada"] = cuando
            self.guardar()

    def vencio(self, ahora: float, espera: int) -> bool:
        d = self.d
        return self.abierta and (
            (d["cortada"] is not None and ahora - d["cortada"] > espera)
            or (d["desde"] is None and not self.conectada and ahora - d["creada"] > SIN_LLEGAR)
            or ahora - (d["desde"] or d["creada"]) > (d["minutos"] + 5) * 60 + (0 if d["desde"] else SIN_LLEGAR)
        )

    def _empezar(self, inicios: dict[str, Inicio]) -> None:
        self._inicios = inicios

    def _salir(self, fila: Fila) -> None:
        """Un trozo listo en todas las calidades."""
        with self._candado:
            if not self.abierta:
                return
            ahora = time.time()
            try:
                if self._tramo_nuevo:
                    self._abrir_tramo(ahora - fila.empieza - fila.dura)
            except FALLAS as e:
                return self._se_perdio(e)
            demora = ahora - self._base_hora - fila.empieza - fila.dura
            self._ritmo = (min(self._ritmo[0], demora) if self._ritmo else demora, demora)
            t = Trozo(
                n=self.trozos[-1].n + 1 if self.trozos else 0,
                tramo=self.d["tramo"],
                dura=round(fila.dura, 3),
                audio=round(fila.audio, 3),
                hora=round(self._base_hora + fila.empieza, 3),
                bytes=tuple(len(fila.datos[c]) for c in CALIDADES),
            )
            try:
                varias(
                    lambda c: self._a.poner(f"v/{self.codigo}/{c}/t{t.n}.m4s", fila.datos[c]),
                    [c for c in CALIDADES if fila.datos[c]],
                )
                self.trozos.append(t)
                self._anotar_trozo(t)
            except FALLAS as e:
                if self.trozos and self.trozos[-1] is t:
                    self.trozos.pop()
                return self._se_perdio(e)
            self._llegadas.append((ahora, t.dura))
            self._publicar()

    def _se_perdio(self, e: Exception) -> None:
        """Ese trozo se pierde, pero el siguiente ya no sigue pegado: va en otro tramo."""
        self._tramo_nuevo = True
        log.warning("almacen_fallo", extra={"d": {"senal": self.id[:6], "motivo": str(e)}})

    def _abrir_tramo(self, base: float) -> None:
        d, tramo = self.d, self.d["tramo"] + 1
        varias(lambda c: self._a.poner(f"v/{self.codigo}/{c}/i{tramo}.mp4", self._inicios[c].datos), CALIDADES)
        d["tramo"], d["desde"], self._base_hora, self._tramo_nuevo = tramo, d["desde"] or time.time(), base, False
        for c, i in self._inicios.items():
            video, kbps = i.de("vide"), {"alta": 2200, "media": 900, "baja": 400, "audio": 0}[c]
            kbps += {"alta": 96, "media": 96}.get(c, 64)
            d["calidades"][c] = {
                "ancho": video.ancho if video else 0,
                "alto": video.alto if video else 0,
                "codecs": ",".join(p.codec for p in i.pistas.values()),
                "bps": kbps * 1000,
                "pico": kbps * 1250,
            }
        self.guardar()
        self._a.poner(f"v/{self.codigo}/lista.m3u8", listas.principal(d["calidades"]).encode())

    def _anotar_trozo(self, t: Trozo) -> None:
        """Los pares en un archivo y los impares en otro: con un trozo por segundo, en uno solo se pasaría de lo que
        deja R2, y si no se puede anotar el trozo se pierde."""
        bloque, par = t.n // BLOQUE, t.n % 2
        filas = [x.fila() for x in self.trozos[bloque * BLOQUE :] if x.n % 2 == par]
        self._a.anotar(f"{self.id}/b{bloque:05}-{par}", filas)

    def _publicar(self, fin: bool = False) -> None:
        """Las cuatro listas. Máximo una vez por segundo cada una: es lo que deja R2. Se cuenta desde que terminó la
        anterior: si se demoró en llegar, la que sigue le caería encima."""
        if not fin and time.monotonic() - self._ultima_lista < 1:
            self._falta_lista = True  # llegaron varios trozos de golpe: `mirar` la escribe apenas se pueda
            return
        self._falta_lista = False
        try:
            varias(
                lambda c: self._a.poner(
                    f"v/{self.codigo}/{c}/lista.m3u8", listas.de_calidad(c, self.trozos, fin=fin).encode()
                ),
                CALIDADES,
            )
        except FALLAS as e:
            log.warning("almacen_fallo", extra={"d": {"senal": self.id[:6], "motivo": str(e)}})
        finally:
            self._ultima_lista = time.monotonic()

    # ---- cómo va

    def atraso_ms(self, ahora: float) -> int:
        """Qué tan mal viene la señal, aunque esté conectada. Lo peor de dos: cuánto más demorada que en su mejor rato
        viene, o cuánto video faltó en el último minuto (se detuvo, o llega dañada y no se puede armar)."""
        if not self.conectada or not self._llegadas:
            return 0
        while len(self._llegadas) > 1 and self._llegadas[1][0] < ahora - RATO:
            self._llegadas.popleft()
        desde, hay = self._llegadas[0][0], sum(d for _, d in list(self._llegadas)[1:])
        falto = max(0.0, ahora - desde - hay - max(OBJETIVO, self._llegadas[-1][1]) - 0.5)
        demorada = self._ritmo[1] - self._ritmo[0] if self._ritmo else 0.0
        return round(1000 * max(falto, demorada))

    def estado(self, ahora: float) -> dict[str, Any]:
        d = self.d
        cual = "cerrada" if d["cerrada"] else "activa" if self.conectada and self._llegadas else None
        cual = cual or ("cortada" if d["desde"] else "esperando")
        ultimo = self.trozos[-1] if self.trozos else None
        return {
            "estado": cual,
            "desde": d["desde"],
            "ultimo_trozo_en": round(ultimo.hora + ultimo.dura, 3) if ultimo else None,
            "calidades": list(d["calidades"]),
            "atraso_ms": self.atraso_ms(ahora),
            # Todavía no sale nada, pero va bien: le está llegando, o la mezcla está por volver a conectarse.
            "espera": self.abierta and not self._llegadas and ahora < self._espera_hasta,
        }

    # ---- terminar

    def cerrar(self) -> None:
        """Nadie más entra, la lista queda terminada y la grabación se arma aparte. Repetirlo no daña."""
        if not self.abierta:
            return
        self._cerrando = True
        if (cod := self._quitar()) is not None:
            cod.soltar()
        with self._candado:
            if not self.abierta:
                return
            self.d["cerrada"], self.d["clave"] = time.time(), ""
            if self.trozos:
                self._publicar(fin=True)
            self.guardar()
        threading.Thread(target=self.armar_grabacion, daemon=True).start()

    def armar_grabacion(self) -> None:
        """Si el almacén falla, sigue entre las abiertas y se intenta otra vez."""
        if not self._armando.acquire(blocking=False):
            return
        self.armada = time.time()
        try:
            if self.d["grabacion"] is None and not self._borrada:
                g = self._armar_grabacion()
                self._a.anotar(f"{self.id}/senal", {**self.d, "grabacion": g})
                self.d["grabacion"] = g  # de último: con esto se suelta de la memoria
            if not self._borrada:
                self._a.olvidar(f"abiertas/{self.id}")
        except FALLAS as e:
            log.warning("grabacion_fallo", extra={"d": {"senal": self.id[:6], "motivo": str(e)}})
        finally:
            self._armando.release()

    def _armar_grabacion(self) -> dict[str, Any]:
        if not self.trozos or not self.d["grabar"]:
            return {}
        base = f"v/{self.codigo}"
        tramos = sorted({t.tramo for t in self.trozos})
        rutas = [f"{base}/{c}/i{n}.mp4" for c in CALIDADES for n in tramos]
        rutas += [f"{base}/{c}/t{t.n}.m4s" for t in self.trozos for c, b in zip(CALIDADES, t.bytes, strict=True) if b]
        for c in CALIDADES:
            texto = listas.de_calidad(c, self.trozos, todo=True)
            self._a.poner(f"{base}/{c}/grabacion.m3u8", texto.encode(), terminado=True)
        self._a.terminar(rutas)
        texto = listas.principal(self.d["calidades"], "grabacion.m3u8")
        self._a.poner(f"{base}/grabacion.m3u8", texto.encode(), terminado=True)
        return {
            "duracion_segundos": round(sum(t.dura for t in self.trozos)),
            "bytes": sum(sum(t.bytes) for t in self.trozos),
        }

    def borrar(self) -> None:
        """Cortar: deja de servirse de una vez, sin esperar lo que venía en camino. Queda anotado antes de empezar: si
        se apaga en la mitad, al volver se termina de borrar en vez de seguir transmitiendo."""
        self.armada = time.time()
        self.d["cerrada"], self.d["clave"], self.d["borrar"] = self.d["cerrada"] or time.time(), "", True
        self._cerrando = True
        if (cod := self._quitar()) is not None:
            cod.matar()
        self._borrada = True
        try:
            self._a.anotar(f"abiertas/{self.id}", {})
            self.guardar()
        except FALLAS as e:  # igual se intenta borrar
            log.warning("almacen_fallo", extra={"d": {"senal": self.id[:6], "motivo": str(e)}})
        self._a.borrar_todo(self.codigo)
        # Lo que se estaba guardando en ese instante pudo quedar: se espera y se borra otra vez.
        with self._candado, self._armando, self._pulsando:
            self._olvidada = True
            self._a.borrar_todo(self.codigo)
            self._a.olvidar(self.id)
            self._a.olvidar(f"abiertas/{self.id}")
