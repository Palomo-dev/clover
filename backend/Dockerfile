# Imagen del backend de Clover (FastAPI). Estándar y portable: sirve igual en Railway, AWS ECS/App Runner o
# cualquier servicio de contenedores. Guía: infra/LEEME.md y docs/PILOTO.md.
#
#   docker build -t clover-backend backend/
#   docker run --env-file infra/env/backend.env -p 8000:8000 clover-backend
#
# Arranque: espera la base, migra con candado (seguro con varias réplicas) y sirve con uvicorn detrás del proxy.
# Sin secretos en la imagen: todo llega por variables de entorno.

# ---- Etapa 1: dependencias (con herramientas de compilación) -------------------------------------------------
FROM python:3.12-slim-bookworm AS dependencias

ENV PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PYTHONDONTWRITEBYTECODE=1

WORKDIR /build
COPY requirements.txt .
RUN python -m venv /opt/venv \
 && /opt/venv/bin/pip install --upgrade pip \
 && /opt/venv/bin/pip install -r requirements.txt

# ---- Etapa 2: ejecución (mínima, sin compiladores, usuario sin privilegios) -----------------------------------
FROM python:3.12-slim-bookworm AS ejecucion

LABEL org.opencontainers.image.title="clover-backend" \
      org.opencontainers.image.description="API de Clover: rifas legales en Colombia" \
      org.opencontainers.image.source="https://github.com/"

ENV PATH="/opt/venv/bin:$PATH" \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    TZ=UTC \
    PORT=8000 \
    CLOVER_LOG_JSON=true \
    CLOVER_MIGRAR_AL_ARRANCAR=true \
    CLOVER_MODULOS=piloto \
    CLOVER_ALMACEN_CARPETA=/tmp/clover-almacen

RUN apt-get update \
 && apt-get upgrade -y --no-install-recommends \
 && rm -rf /var/lib/apt/lists/* \
 && groupadd --system --gid 10001 clover \
 && useradd --system --uid 10001 --gid clover --home-dir /app --shell /usr/sbin/nologin clover

COPY --from=dependencias /opt/venv /opt/venv

WORKDIR /app
COPY --chown=root:root alembic.ini ./
COPY --chown=root:root alembic ./alembic
COPY --chown=root:root app ./app
COPY --chown=root:root scripts ./scripts

# El código es de root y solo lectura para la app. La única carpeta escribible es /tmp (archivos temporales de
# subidas grandes). Los archivos de usuarios van al almacén S3 (CLOVER_ALMACEN=s3), nunca al disco del contenedor.
RUN python -m compileall -q app scripts alembic \
 && chmod -R a-w /app

USER clover:clover

EXPOSE 8000

# Comprobación de vida contra /salud (sin curl: python de la imagen).
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD python -c "import os,urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:%s/salud' % os.environ.get('PORT','8000'), timeout=4).status==200 else 1)"

# `servir` migra (si CLOVER_MIGRAR_AL_ARRANCAR=true) y reemplaza el proceso por uvicorn (exec: recibe SIGTERM).
CMD ["python", "-m", "app.modulos.piloto.arranque", "servir"]
