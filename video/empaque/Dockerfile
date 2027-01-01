# Empaque del en vivo: MediaMTX (con su ffmpeg) y Python, sin más dependencias.
FROM bluenviron/mediamtx:1.23.0-ffmpeg
RUN apk add --no-cache python3=~3.14 && adduser -D -u 10001 empaque && mkdir /datos && chown empaque /datos
COPY --chown=root:root . /app/empaque
WORKDIR /app
USER empaque
VOLUME /datos
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
EXPOSE 1935 8090 8091
ENTRYPOINT ["python3", "-m"]
CMD ["empaque"]
