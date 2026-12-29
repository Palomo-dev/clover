"""Almacén compatible con S3: firma V4 con los vectores de AWS, mismas validaciones que el local, enlaces cortos."""

import hashlib
import io
import json
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from pydantic import SecretStr

from app.core.errores import ErrorClover
from app.modulos.archivos.almacen import AlmacenLocal, RutaAlmacenInvalida
from app.modulos.archivos.almacen_s3 import AlmacenS3, ConfigAlmacen, FirmadorV4, RespuestaS3
from app.modulos.archivos.credenciales_aws import VARIABLE_ECS, Credencial, CredencialesDeTarea

ID_AWS = "AKIAIOSFODNN7EXAMPLE"
SECRETO_AWS = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"  # llave pública de la documentación de AWS
SECRETO = "SECRETO-de-prueba-que-no-debe-salir-9876"
INSTANTE = datetime(2013, 5, 24, tzinfo=UTC)


def test_url_prefirmada_coincide_con_el_ejemplo_de_aws() -> None:
    f = FirmadorV4(ID_AWS, SECRETO_AWS, "us-east-1")
    url = f.url_prefirmada("GET", "https://examplebucket.s3.amazonaws.com/test.txt", 86400, INSTANTE)
    assert "X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404" in url
    assert "X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20130524%2Fus-east-1%2Fs3%2Faws4_request" in url


def test_firma_de_cabeceras_coincide_con_el_ejemplo_de_aws() -> None:
    f = FirmadorV4(ID_AWS, SECRETO_AWS, "us-east-1")
    cab = f.firmar_cabeceras(
        "GET",
        "https://examplebucket.s3.amazonaws.com/test.txt",
        {"Range": "bytes=0-9"},
        hashlib.sha256(b"").hexdigest(),
        INSTANTE,
    )
    assert cab["Authorization"].endswith(
        "SignedHeaders=host;range;x-amz-content-sha256;x-amz-date,"
        " Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41"
    )


class FalsoS3:
    def __init__(self, respuestas: list[RespuestaS3] | None = None) -> None:
        self.respuestas = respuestas or []
        self.llamadas: list[dict] = []  # type: ignore[type-arg]

    def __call__(self, metodo, url, cabeceras, cuerpo, timeout):  # type: ignore[no-untyped-def]
        datos = cuerpo.read() if hasattr(cuerpo, "read") else cuerpo
        self.llamadas.append({"metodo": metodo, "url": url, "cabeceras": cabeceras, "cuerpo": datos})
        if self.respuestas:
            return self.respuestas.pop(0)
        return RespuestaS3(200, io.BytesIO(b"contenido"))


def _config(**k) -> ConfigAlmacen:  # type: ignore[no-untyped-def]
    base = dict(
        almacen="s3",
        s3_endpoint="https://cuenta.r2.cloudflarestorage.com",
        s3_region="auto",
        s3_bucket="clover-piloto",
        s3_access_key_id="IDPRUEBA",
        s3_secret_access_key=SecretStr(SECRETO),
        s3_prefijo="piloto/",
    )
    return ConfigAlmacen(**{**base, **k})


def _almacen(falso: FalsoS3, **k) -> AlmacenS3:  # type: ignore[no-untyped-def]
    return AlmacenS3(_config(**k), transporte=falso)


RUTAS_MALAS = [
    "../secreto.pdf",
    "/etc/passwd",
    "2026/12/01/../../x.pdf",
    "2026/12/01/abc.pdf",
    "2026/12/01/" + "a" * 32 + ".exe",
    "2026/12/01/" + "A" * 32 + ".pdf",
    "otra-carpeta/" + "a" * 32 + ".pdf",
    "2026\\12\\01\\" + "a" * 32 + ".pdf",
    "",
    None,
]
EXTENSIONES_MALAS = ["exe", "html", "svg", "js", "", "pdf.exe", "../pdf"]


@pytest.mark.parametrize("ruta", RUTAS_MALAS)
def test_rechaza_las_mismas_rutas_que_el_almacen_local(ruta, tmp_path: Path) -> None:  # type: ignore[no-untyped-def]
    local = AlmacenLocal(tmp_path)
    falso = FalsoS3()
    s3 = _almacen(falso)
    for operacion in ("abrir", "borrar"):
        with pytest.raises(RutaAlmacenInvalida):
            getattr(local, operacion)(ruta)
        with pytest.raises(RutaAlmacenInvalida):
            getattr(s3, operacion)(ruta)
    with pytest.raises(RutaAlmacenInvalida):
        s3.url_firmada(ruta)
    assert falso.llamadas == []  # nunca llegó al balde


@pytest.mark.parametrize("extension", EXTENSIONES_MALAS)
def test_rechaza_las_mismas_extensiones_que_el_almacen_local(extension, tmp_path: Path) -> None:  # type: ignore[no-untyped-def]
    falso = FalsoS3()
    with pytest.raises(RutaAlmacenInvalida):
        AlmacenLocal(tmp_path).guardar(b"x", extension)
    with pytest.raises(RutaAlmacenInvalida):
        _almacen(falso).guardar(b"x", extension)
    assert falso.llamadas == []


def test_guardar_sube_con_nombre_del_servidor_tipo_y_huella() -> None:
    falso = FalsoS3([RespuestaS3(200)])
    ruta = _almacen(falso).guardar_partes([b"%PDF-", b"1.7 ..."], ".PDF")
    assert ruta.endswith(".pdf") and len(ruta.split("/")) == 4
    ll = falso.llamadas[0]
    assert ll["metodo"] == "PUT" and ll["url"] == f"https://cuenta.r2.cloudflarestorage.com/clover-piloto/piloto/{ruta}"
    assert ll["cuerpo"] == b"%PDF-1.7 ..." and ll["cabeceras"]["content-type"] == "application/pdf"
    assert ll["cabeceras"]["x-amz-content-sha256"] == hashlib.sha256(b"%PDF-1.7 ...").hexdigest()
    assert ll["cabeceras"]["Authorization"].startswith("AWS4-HMAC-SHA256 Credential=IDPRUEBA/")
    # El mismo nombre sirve para abrir.
    assert _almacen(FalsoS3()).abrir(ruta).read() == b"contenido"


def test_estilo_de_dominio_y_ruta_base_de_supabase() -> None:
    falso = FalsoS3([RespuestaS3(204)])
    _almacen(falso, s3_endpoint="https://proy.supabase.co/storage/v1/s3", s3_prefijo="").borrar(
        "2026/12/01/" + "b" * 32 + ".png"
    )
    assert (
        falso.llamadas[0]["url"]
        == "https://proy.supabase.co/storage/v1/s3/clover-piloto/2026/12/01/" + "b" * 32 + ".png"
    )
    falso = FalsoS3([RespuestaS3(204)])
    _almacen(falso, s3_endpoint="https://s3.us-east-1.amazonaws.com", s3_estilo_ruta=False).borrar(
        "2026/12/01/" + "b" * 32 + ".png"
    )
    assert falso.llamadas[0]["url"].startswith("https://clover-piloto.s3.us-east-1.amazonaws.com/piloto/2026/")


def test_errores_del_balde_sin_secretos_y_404_como_archivo_inexistente() -> None:
    ruta = "2026/12/01/" + "c" * 32 + ".jpg"
    with pytest.raises(FileNotFoundError):
        _almacen(FalsoS3([RespuestaS3(404)])).abrir(ruta)
    _almacen(FalsoS3([RespuestaS3(404)])).borrar(ruta)  # borrar es idempotente
    for falso in (FalsoS3([RespuestaS3(500)]), FalsoS3([RespuestaS3(403)])):
        with pytest.raises(ErrorClover) as e:
            _almacen(falso).guardar(b"x", "jpg")
        assert e.value.codigo == "ALMACEN_NO_DISPONIBLE" and SECRETO not in str(e.value.mensaje)

    def red(*a):  # type: ignore[no-untyped-def]
        raise OSError(f"conexión rechazada {SECRETO}")

    almacen = AlmacenS3(_config(), transporte=red)
    with pytest.raises(ErrorClover) as e:
        almacen.abrir(ruta)
    assert SECRETO not in repr(e.value) + str(e.value.__cause__) + repr(almacen) + repr(almacen._firmador)


def test_enlace_firmado_corto_y_sin_el_secreto() -> None:
    ruta = "2026/12/01/" + "d" * 32 + ".mp4"
    url = _almacen(FalsoS3()).url_firmada(ruta, 3600)
    assert "X-Amz-Expires=900" in url and SECRETO not in url
    assert "X-Amz-Expires=30" in _almacen(FalsoS3()).url_firmada(ruta, 1)
    assert "X-Amz-Expires=300" in _almacen(FalsoS3()).url_firmada(ruta)


def test_faltantes_de_configuracion() -> None:
    assert ConfigAlmacen(almacen="s3").faltantes() == [
        "CLOVER_S3_ENDPOINT",
        "CLOVER_S3_BUCKET",
        "CLOVER_S3_ACCESS_KEY_ID",
        "CLOVER_S3_SECRET_ACCESS_KEY",
    ]
    assert _config().faltantes() == []
    assert ConfigAlmacen(almacen="s3", s3_endpoint="http://inseguro").faltantes()[0] == "CLOVER_S3_ENDPOINT"


# ---- rol de la tarea de ECS (sin llaves de larga vida) ----------------------------------------------------------

TOKEN = "TOKEN/temporal+de==prueba"


def _respuesta_rol(vence: datetime, llave: str = "ASIAPRUEBA") -> bytes:
    return json.dumps(
        {"AccessKeyId": llave, "SecretAccessKey": SECRETO, "Token": TOKEN, "Expiration": f"{vence:%Y-%m-%dT%H:%M:%SZ}"}
    ).encode()


def test_rol_de_tarea_firma_con_token_y_se_renueva_antes_de_vencer() -> None:
    reloj = [datetime(2026, 12, 23, 12, 0, tzinfo=UTC)]
    pedidos: list[str] = []

    def leer(url: str) -> bytes:
        pedidos.append(url)
        return _respuesta_rol(reloj[0] + timedelta(hours=6), f"ASIA{len(pedidos)}")

    cred = CredencialesDeTarea("/v2/credentials/abc", leer=leer, ahora=lambda: reloj[0])
    falso = FalsoS3()
    almacen = AlmacenS3(
        _config(s3_access_key_id="", s3_secret_access_key=SecretStr("")),
        transporte=falso,
        ahora=lambda: reloj[0],
        credenciales=cred,
    )
    ruta = almacen.guardar(b"hola", "pdf")
    almacen.abrir(ruta).close()
    assert pedidos == ["http://169.254.170.2/v2/credentials/abc"]  # una sola lectura mientras sirva
    cab = falso.llamadas[0]["cabeceras"]
    assert cab["x-amz-security-token"] == TOKEN
    assert "x-amz-security-token" in cab["Authorization"].split("SignedHeaders=")[1].split(",")[0]
    assert "X-Amz-Security-Token=TOKEN%2Ftemporal%2Bde%3D%3Dprueba" in almacen.url_firmada(ruta)

    reloj[0] += timedelta(hours=5, minutes=41)  # le quedan 19 min: un enlace de 15 no puede nacer casi vencido
    almacen.abrir(ruta).close()
    assert len(pedidos) == 2 and "Credential=ASIA2/" in falso.llamadas[-1]["cabeceras"]["Authorization"]


def test_rol_de_tarea_caido_no_filtra_y_da_error_claro() -> None:
    def leer(url: str) -> bytes:
        raise OSError(f"no se pudo {SECRETO}")

    almacen = AlmacenS3(_config(), credenciales=CredencialesDeTarea("/v2/x", leer=leer), transporte=FalsoS3())
    with pytest.raises(ErrorClover) as e:
        almacen.guardar(b"x", "pdf")
    assert e.value.codigo == "ALMACEN_NO_DISPONIBLE" and SECRETO not in repr(e.value)


def test_credencial_no_muestra_secreto_ni_token() -> None:
    texto = repr(Credencial("ASIAPRUEBA", SECRETO, TOKEN))
    assert SECRETO not in texto and TOKEN not in texto


def test_sin_llaves_solo_vale_dentro_de_ecs(monkeypatch: pytest.MonkeyPatch) -> None:
    sin = _config(s3_access_key_id="", s3_secret_access_key=SecretStr(""), s3_region="us-east-1")
    monkeypatch.delenv(VARIABLE_ECS, raising=False)
    assert sin.faltantes() == ["CLOVER_S3_ACCESS_KEY_ID", "CLOVER_S3_SECRET_ACCESS_KEY"]
    monkeypatch.setenv(VARIABLE_ECS, "/v2/credentials/abc")
    assert sin.faltantes() == []
    # A medias no se adivina: con una sola llave se avisa cuál falta.
    assert _config(s3_secret_access_key=SecretStr("")).faltantes() == ["CLOVER_S3_SECRET_ACCESS_KEY"]


def test_la_foto_reducida_va_al_lado_y_se_borra_con_la_original() -> None:
    ruta = "2026/12/01/" + "a" * 32 + ".jpg"
    falso = FalsoS3([RespuestaS3(200)])
    assert _almacen(falso).guardar_reducida(ruta, 320, b"chica") == ruta.replace(".jpg", "-320.webp")
    assert falso.llamadas[0]["url"].endswith("a-320.webp")
    assert falso.llamadas[0]["cabeceras"]["content-type"] == "image/webp"
    falso = FalsoS3([RespuestaS3(204)] * 4)
    _almacen(falso).borrar(ruta)
    colas = [ll["url"].rsplit("/", 1)[1][32:] for ll in falso.llamadas]
    assert colas == [".jpg", "-320.webp", "-800.webp", "-1600.webp"]
    with pytest.raises(RutaAlmacenInvalida):
        _almacen(FalsoS3()).guardar_reducida(ruta, 500, b"x")
