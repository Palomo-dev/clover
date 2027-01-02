"""Deja lista la base de la copia de ensayo de Clover en Amazon (`infra/aws/plantillas/70-ensayo.yaml`).

En una tarea suelta de ECS (infra/aws/LEEME.md, «La copia de ensayo»):

    python -m scripts.preparar_ensayo               # crea la base si no existe, la migra y pone lo mínimo
    python -m scripts.preparar_ensayo --reiniciar   # BORRA TODO lo de la base de ensayo y la deja como nueva
    python -m scripts.preparar_ensayo --sesiones    # sesiones de prueba para `video/pruebas/medir_internet.py`
    python -m scripts.preparar_ensayo --vaciar      # BORRA TODO y la deja vacía: antes de quitar la copia

En tu computador, desde `backend/`, con una carpeta fuera del repositorio:

    python -m scripts.preparar_ensayo llave CARPETA   # hace la llave que abre lo que entrega la tarea
    python -m scripts.preparar_ensayo abrir CARPETA   # recibe el registro de la tarea y guarda lo que venía cerrado

Solo trabaja en una base que se llame `…_ensayo`. Contra el servidor da una única orden: crear esa base.

Qué deja: un rifador verificado con su cuenta bancaria, su rifa en venta con fotos y video, una compradora con su
registro completo y tres boletos, y dos personas del panel (una corta un en vivo y la otra lo levanta). El rifador
también es comprador, pero nadie compra en su propia rifa: por eso la compradora es otra cuenta.

Variables de ambiente:

- `CLOVER_PREPARA_LLAVE`: la llave pública (`publica.txt`). Las contraseñas y las sesiones salen cerradas con ella en
  una línea `SOBRE:…`, que solo abre la llave privada de tu computador: en los registros no queda nada que sirva.
- `CLOVER_PREPARA_CORREO_RIFADOR`: un correo de verdad. Ahí llegan los códigos.
- `CLOVER_PREPARA_CORREO_COMPRADOR`, `…_PANEL1` y `…_PANEL2`: si faltan, el mismo buzón con un alias
  (`nombre+comprador@…`). Si tu correo no recibe alias, ponlos.
"""

import argparse
import base64
import json
import os
import re
import sys
import tempfile
from collections.abc import Mapping
from datetime import date, timedelta
from pathlib import Path
from typing import Any

from Cryptodome.Cipher import AES, PKCS1_OAEP
from Cryptodome.Hash import SHA256
from Cryptodome.PublicKey import RSA
from Cryptodome.Random import get_random_bytes

RIFA = "RF-00101"  # las que se creen después empiezan en RF-00200
CONEXIONES = 24  # tope de toda la copia en el servidor, que es el mismo de la base de verdad
HORAS_SESION = 12
PANEL = {"panel1": ("ensayo.uno", "Uno"), "panel2": ("ensayo.dos", "Dos")}
SESION_DE = {"rifador": "rifador", "panel": "panel1", "revisor": "panel2"}  # archivo del medidor: de quién es
MARCA = "SOBRE:"


# ---- lo que se entrega cerrado -----------------------------------------------------------------------------------


def leer_llave(texto: str) -> RSA.RsaKey:
    try:
        llave = RSA.import_key(base64.b64decode(texto.strip(), validate=True))
    except (ValueError, IndexError, TypeError):
        raise SystemExit("CLOVER_PREPARA_LLAVE no es una llave. Va lo que dice publica.txt.") from None
    if llave.has_private():
        raise SystemExit("CLOVER_PREPARA_LLAVE es la llave privada: esa no sale de tu computador. Va publica.txt.")
    return llave


def cerrar(llave: RSA.RsaKey, datos: dict[str, Any]) -> str:
    clave, nonce = get_random_bytes(32), get_random_bytes(12)
    cifrado, sello = AES.new(clave, AES.MODE_GCM, nonce=nonce).encrypt_and_digest(json.dumps(datos).encode())
    sobre = PKCS1_OAEP.new(llave, SHA256).encrypt(clave) + nonce + sello + cifrado
    return MARCA + base64.b64encode(sobre).decode()


def descifrar(privada: RSA.RsaKey, linea: str) -> dict[str, Any]:
    crudo, n = base64.b64decode(linea.removeprefix(MARCA)), privada.size_in_bytes()
    clave = PKCS1_OAEP.new(privada, SHA256).decrypt(crudo[:n])
    aes = AES.new(clave, AES.MODE_GCM, nonce=crudo[n : n + 12])
    return dict(json.loads(aes.decrypt_and_verify(crudo[n + 28 :], crudo[n + 12 : n + 28])))


def _carpeta(donde: str) -> Path:
    carpeta = Path(donde).resolve()
    if carpeta.is_relative_to(Path(__file__).resolve().parents[2]):
        raise SystemExit("La carpeta tiene que quedar fuera del repositorio: lleva llaves y sesiones.")
    carpeta.mkdir(parents=True, exist_ok=True)
    return carpeta


def _guardar(ruta: Path, texto: str) -> None:
    with open(os.open(ruta, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="ascii") as f:
        f.write(texto)


def hacer_llave(carpeta: Path) -> None:
    if (carpeta / "privada.pem").exists():
        raise SystemExit(f"Ya hay una llave en {carpeta}. Sirve la misma.")
    llave = RSA.generate(3072)
    _guardar(carpeta / "privada.pem", llave.export_key().decode())
    _guardar(carpeta / "publica.txt", base64.b64encode(llave.public_key().export_key("DER")).decode())
    print(f"Listo. En la tarea va lo que dice {carpeta / 'publica.txt'}.")


def abrir(carpeta: Path, registro: str) -> None:
    sobres = re.findall(rf"{MARCA}[A-Za-z0-9+/=]+", registro)
    if not sobres:
        raise SystemExit(f"Ese registro no trae ninguna línea {MARCA}… Lo último que dijo:\n{registro[-1500:]}")
    try:
        datos = descifrar(RSA.import_key((carpeta / "privada.pem").read_text("ascii")), sobres[-1])
    except FileNotFoundError:
        raise SystemExit(f"No está {carpeta / 'privada.pem'}.") from None
    except ValueError:
        raise SystemExit("Ese sobre es de otra llave o llegó incompleto.") from None
    if claves := datos.get("claves"):
        _guardar(carpeta / "panel.txt", "".join(f"{u}  {c}\n" for u, c in claves.items()))
        print(f"Usuarios y contraseñas del panel: {carpeta / 'panel.txt'}")
    for cual, token in (datos.get("sesiones") or {}).items():
        if cual in SESION_DE:
            _guardar(carpeta / f"{cual}.sesion", token)
            print(f"Sesión de {cual}: {carpeta / f'{cual}.sesion'}")


# ---- la base -----------------------------------------------------------------------------------------------------


def exigir_ensayo(url: str) -> str:
    """El nombre de la base. Si no termina en `_ensayo`, aquí se acaba."""
    from app.core.config import obtener_settings
    from app.core.modulos import nombre_base

    nombre = nombre_base(url)
    if obtener_settings().es_produccion:
        raise SystemExit("Esto no corre con CLOVER_ENTORNO=produccion.")
    if not re.fullmatch(r"[a-z][a-z0-9_]{0,55}_ensayo", nombre):
        raise SystemExit(f"La base se llama «{nombre}» y solo se trabaja en una que termine en «_ensayo».")
    return nombre


def crear_base(url: str) -> None:
    from sqlalchemy import create_engine, make_url, text

    nombre = exigir_ensayo(url)
    motor = create_engine(make_url(url).set(database="postgres"), isolation_level="AUTOCOMMIT")
    try:
        with motor.connect() as con:
            if con.scalar(text("SELECT 1 FROM pg_database WHERE datname = :n"), {"n": nombre}):
                return
            con.execute(text(f'CREATE DATABASE "{nombre}" CONNECTION LIMIT {CONEXIONES}'))
            print(f"Base {nombre} creada.", flush=True)
    finally:
        motor.dispose()


def _comprobar_adentro(url: str) -> None:
    """Ya conectados, el servidor también dice que es la de ensayo."""
    from sqlalchemy import create_engine, text
    from sqlalchemy.exc import OperationalError

    nombre = exigir_ensayo(url)
    motor = create_engine(url)
    try:
        with motor.connect() as con:
            if con.scalar(text("SELECT current_database()")) != nombre:
                raise SystemExit("La conexión llegó a otra base. No se tocó nada.")
    except OperationalError as e:
        raise SystemExit(
            f"No se pudo entrar a la base de ensayo. Si es la primera vez, va sin opciones.\n{e.orig}"
        ) from None
    finally:
        motor.dispose()


# ---- la gente y la rifa ------------------------------------------------------------------------------------------


def leer_correos(entorno: Mapping[str, str]) -> dict[str, str]:
    from app.modulos.acceso.modelos import Canal
    from app.modulos.acceso.servicio import normalizar_destino

    principal = entorno.get("CLOVER_PREPARA_CORREO_RIFADOR", "").strip()
    if "@" not in principal:
        raise SystemExit("Falta CLOVER_PREPARA_CORREO_RIFADOR: un correo de verdad, donde llegan los códigos.")
    buzon, dominio = principal.rsplit("@", 1)
    correos = {"rifador": principal}
    for quien in ("comprador", *PANEL):
        dicho = entorno.get(f"CLOVER_PREPARA_CORREO_{quien.upper()}", "").strip()
        correos[quien] = dicho or f"{buzon.split('+')[0]}+{quien}@{dominio}"
    correos = {q: normalizar_destino(Canal.CORREO, c) for q, c in correos.items()}
    if len(set(correos.values())) < len(correos):
        raise SystemExit("Cada cuenta lleva un correo distinto: en Clover un correo es de una sola persona.")
    if malos := [q for q, c in correos.items() if re.search(r"[@.](ejemplo|example)(\.|$)", c)]:
        raise SystemExit(f"Estos correos son de ejemplo y rebotarían: {', '.join(malos)}.")
    return correos


def _jugador(db: Any, u: Any, celular: str) -> None:
    """El registro completo con el que se puede comprar."""
    from app.core import reloj
    from app.modulos.jugadores.modelos import DatosJugador

    db.add(
        DatosJugador(
            usuario_id=u.id,
            tipo_documento="cc",
            numero_documento=u.numero_documento,
            primer_nombre=u.nombres.upper(),
            primer_apellido=u.apellidos.upper(),
            genero="otro",
            fecha_nacimiento=date(1994, 5, 17),
            nacimiento_municipio="76001",
            expedicion_fecha=date(2012, 6, 1),
            expedicion_municipio="76001",
            correo=u.correo,
            celular=celular,
            municipio="76001",
            expuesta_politicamente=False,
            origenes={},
            confirmado_en=reloj.ahora(),
        )
    )


def _fotos_y_video(db: Any, rifa: Any, rifador: Any) -> None:
    """La semilla solo anota nombres de archivo. Aquí van de verdad: el video de ejemplo y tres fotos sacadas de él. El
    trabajo `convertir_videos` lo prepara para la gente en el primer minuto."""
    from sqlalchemy import select

    from app.modulos.archivos import servicio as archivos
    from app.modulos.archivos.modelos import PropositoArchivo
    from app.modulos.rifas.modelos import EvidenciaRifa, TipoEvidencia
    from app.modulos.social_contenido import conversion, semilla

    evidencias = db.scalars(
        select(EvidenciaRifa)
        .where(EvidenciaRifa.rifa_id == rifa.id, EvidenciaRifa.tipo.in_((TipoEvidencia.FOTO, TipoEvidencia.VIDEO)))
        .order_by(EvidenciaRifa.orden)
    ).all()
    fotos = [e for e in evidencias if e.tipo == TipoEvidencia.FOTO]
    [video] = [e for e in evidencias if e.tipo == TipoEvidencia.VIDEO]

    def subir(proposito: PropositoArchivo, ruta: Path) -> str:
        with ruta.open("rb") as f:
            return archivos.subir(db, rifador, proposito, ruta.name, f, ruta.stat().st_size).referencia

    with tempfile.TemporaryDirectory() as carpeta:
        original = Path(carpeta, "premio.mp4")
        original.write_bytes(semilla.contenido_de(rifa))
        for n, e in enumerate(fotos[:3], start=1):
            foto = Path(carpeta, f"premio-{n}.jpg")
            orden = ["-ss", str(4 * n), *conversion.ENTRADA, "-i", str(original), "-frames:v", "1", "-q:v", "3"]
            conversion._correr([*orden, str(foto)], lambda: False)
            e.archivo_ref = subir(PropositoArchivo.FOTO_PREMIO, foto)
        for e in fotos[3:]:
            db.delete(e)
        video.archivo_ref, video.datos = subir(PropositoArchivo.VIDEO_PREMIO, original), {}
    db.flush()


def _personas(db: Any, correos: dict[str, str]) -> dict[str, Any]:
    from sqlalchemy import select

    from app.modulos.acceso.modelos import Usuario

    hay = {u.correo: u for u in db.scalars(select(Usuario).where(Usuario.correo.in_(correos.values())))}
    return {q: hay[c] for q, c in correos.items() if c in hay}


def _sembrar(db: Any, correos: dict[str, str]) -> None:
    from app.core import reloj
    from app.modulos.acceso.modelos import Rol
    from app.modulos.acceso.servicio import agregar_rol
    from app.modulos.auditoria import servicio as auditoria
    from app.modulos.catalogo import servicio as catalogo
    from app.modulos.pagos import servicio as pagos
    from app.modulos.piloto import servicio as piloto
    from scripts import sembrar

    hoy = reloj.hoy_bogota()
    hace = lambda dias: (hoy - timedelta(days=dias)).isoformat()  # noqa: E731
    equipo = {}
    for quien, (usuario, apellido) in PANEL.items():
        equipo[quien] = sembrar._usuario(db, correos[quien], "Ensayo", apellido, [Rol.OPERACIONES], desde=hace(30))
        equipo[quien].usuario_panel = usuario
    rifador = sembrar._rifador(
        db,
        correos["rifador"],
        "Motos de Ensayo S.A.S.",
        "900000000-0",
        "Andrés Gómez",
        "Cali",
        0,
        0,
        "4321",
        hace(30),
    )
    agregar_rol(db, rifador, Rol.COMPRADOR)
    compradora = sembrar._usuario(
        db, correos["comprador"], "Laura", "Restrepo", [Rol.COMPRADOR], "1000004821", "laura.r", desde=hace(20)
    )
    _jugador(db, rifador, "+573000000001")
    _jugador(db, compradora, "+573000000002")
    for u in (rifador, compradora):
        piloto.invitar(db, u.correo, None, "Ensayo")  # a los demás no les sale ningún correo

    lot = catalogo.loteria(db, "medellin")
    sorteo = hoy + timedelta(days=120)
    while sorteo.weekday() != lot.dia_semana or catalogo.festivos(db, sorteo, sorteo):
        sorteo += timedelta(days=1)
    rifa = sembrar._rifa(
        db,
        RIFA,
        rifador,
        "Moto Yamaha MT-03 2027",
        "Motos",
        "Moto Yamaha MT-03 modelo 2027, 0 kilómetros, color azul. Nueva, con factura y garantía de fábrica.",
        32_000_000,
        1000,
        80_000,
        "medellin",
        sorteo.isoformat(),
        hace(10),
        [("en_revision", hace(10), None), ("aprobada", hace(8), None), ("en_venta", hace(7), None)],
        equipo["panel1"],
    )
    _fotos_y_video(db, rifa, rifador)
    numeros = [7, 21, 427]
    total = len(numeros) * (rifa.precio_boleto or 0)
    pagos.asentar(
        db,
        f"Ventas de {RIFA} (ensayo)",
        [("pasarela_por_cobrar", total, 0), ("custodia_compradores", 0, total)],
        rifa_id=rifa.id,
    )
    auditoria.registrar(db, "ensayo.preparado", "sistema", None, None, {"rifa": RIFA})
    sembrar._vender(db, rifa, numeros, compradora, reloj.ahora())  # lo último: si están, quedó completo
    db.commit()


def _quedo_completa(db: Any, correos: dict[str, str]) -> bool:
    """Falso: la base está nueva. Si tiene otra cosa, no se adivina."""
    from sqlalchemy import func, select

    from app.modulos.acceso.modelos import Usuario
    from app.modulos.boletos.modelos import Boleto
    from app.modulos.rifas.modelos import Rifa

    if not db.scalar(select(func.count()).select_from(Usuario)):
        return False
    vendidos = db.scalar(select(func.count()).select_from(Boleto).join(Rifa).where(Rifa.codigo == RIFA))
    if not vendidos:
        raise SystemExit("La base quedó a medias. Corre otra vez con --reiniciar.")
    if len(_personas(db, correos)) < len(correos):
        raise SystemExit("La base se preparó con otros correos. Usa los mismos o corre con --reiniciar.")
    return True


def preparar(db: Any, correos: dict[str, str]) -> dict[str, str]:
    """Pone lo que falte y les cambia la contraseña a las dos personas del panel. Devuelve {usuario: contraseña}."""
    from app.core.seguridad import token_opaco
    from app.modulos.acceso.panel import fijar_contrasena

    if not _quedo_completa(db, correos):
        _sembrar(db, correos)
    gente, claves = _personas(db, correos), {}
    for quien, (usuario, _) in PANEL.items():
        claves[usuario] = token_opaco(15)
        fijar_contrasena(db, gente[quien], claves[usuario])
    return claves


def abrir_sesiones(db: Any, correos: dict[str, str]) -> dict[str, str]:
    """{rifador|panel|revisor: token}. Las del panel se cierran solas a los 15 minutos sin uso, como cualquiera."""
    from app.core import reloj
    from app.core.seguridad import huella, token_opaco
    from app.modulos.acceso.modelos import Sesion, TipoSesion

    if not _quedo_completa(db, correos):
        raise SystemExit("La base está vacía. Corre primero sin --sesiones.")
    gente, ahora, tokens = _personas(db, correos), reloj.ahora(), {}
    for cual, quien in SESION_DE.items():
        tokens[cual] = token_opaco()
        db.add(
            Sesion(
                usuario_id=gente[quien].id,
                token_huella=huella(tokens[cual]),
                creada_en=ahora,
                expira_en=ahora + timedelta(hours=HORAS_SESION),
                tipo=TipoSesion.PANEL if quien in PANEL else TipoSesion.APP,
                ultima_actividad=ahora,
            )
        )
    db.commit()
    return tokens


def en_la_tarea(que: str) -> None:
    """`que`: preparar, reiniciar, sesiones o vaciar."""
    from app.modulos.piloto.arranque import armar_url_base, migrar

    armar_url_base(os.environ)
    from app.core.config import obtener_settings

    url = obtener_settings().database_url
    exigir_ensayo(url)
    if que != "vaciar":  # antes de tocar nada
        llave, correos = leer_llave(os.environ.get("CLOVER_PREPARA_LLAVE", "")), leer_correos(os.environ)

    from app import modelos  # noqa: F401
    from app.core import migraciones, modulos
    from app.core.db import nueva_sesion
    from app.modulos.catalogo import servicio as catalogo

    if que in ("preparar", "reiniciar"):
        crear_base(url)
    _comprobar_adentro(url)
    modulos.importar_modelos()
    if que in ("reiniciar", "vaciar"):
        print("Borrando todo lo de la base de ensayo…", flush=True)
        migraciones.vaciar(url)
    if que == "vaciar":
        print("Quedó vacía.")
        return
    if que != "sesiones":
        migrar()
    with nueva_sesion() as db:
        catalogo.cargar_reloj(db)
        datos = {"sesiones": abrir_sesiones(db, correos)} if que == "sesiones" else {"claves": preparar(db, correos)}
    print(f"Listo. Rifa de ensayo: {RIFA}. Lo que sigue se abre con tu llave:")
    print(cerrar(llave, datos), flush=True)


def main() -> None:
    parser = argparse.ArgumentParser(description="Prepara la base de la copia de ensayo.")
    parser.add_argument("que", nargs="?", choices=["llave", "abrir"], help="En tu computador. Sin esto: en la tarea.")
    parser.add_argument("carpeta", nargs="?", help="Dónde quedan la llave y lo que se abra, fuera del repositorio.")
    cual = parser.add_mutually_exclusive_group()
    cual.add_argument("--reiniciar", action="store_true", help="Borra todo lo de la base de ensayo y empieza de cero.")
    cual.add_argument("--sesiones", action="store_true", help="Solo abre sesiones de prueba para el medidor.")
    cual.add_argument("--vaciar", action="store_true", help="Borra todo lo de la base de ensayo y la deja vacía.")
    args = parser.parse_args()
    if args.que is None:
        en_la_tarea(next((q for q in ("reiniciar", "sesiones", "vaciar") if getattr(args, q)), "preparar"))
        return
    if not args.carpeta:
        parser.error("falta la carpeta")
    carpeta = _carpeta(args.carpeta)
    if args.que == "llave":
        hacer_llave(carpeta)
    else:
        abrir(carpeta, sys.stdin.buffer.read().decode("ascii", "ignore"))


if __name__ == "__main__":
    main()
