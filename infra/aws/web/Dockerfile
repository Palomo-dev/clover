# Imagen de una de las tres webs. Se construye desde la raíz del repositorio:
#
#   docker build -f infra/aws/web/Dockerfile --build-arg APP=compradores-web --build-arg DOMINIO=midominio.co -t clover-compradores-web .
#
# APP: compradores-web | rifadores-web | panel. Sin secretos: las NEXT_PUBLIC_* quedan en el navegador de todos.
FROM node:22-bookworm-slim AS construir
ARG APP
ARG DOMINIO
# A qué API le habla por dentro la web. La copia de ensayo pone la suya (.github/workflows/ensayo.yml).
ARG API_INTERNA=http://api.clover.interno:8000
WORKDIR /repo
COPY . .
RUN test -n "$APP" && test -n "$DOMINIO" \
 && npm ci --workspace="apps/$APP" --include-workspace-root --no-audit --no-fund
# Estas direcciones se leen al compilar: cambiar de dominio exige volver a construir.
ENV CLOVER_IMAGEN=1 \
    NEXT_TELEMETRY_DISABLED=1 \
    NEXT_PUBLIC_CLOVER_DATOS=api \
    CLOVER_API_INTERNA=$API_INTERNA \
    CLOVER_DATOS=api
# El navegador habla directo con la API: los archivos no pasan por dos servidores.
RUN export NEXT_PUBLIC_CLOVER_API_URL="https://api.$DOMINIO" NEXT_PUBLIC_CLOVER_API="https://api.$DOMINIO" NEXT_PUBLIC_CLOVER_COMPRADORES="https://$DOMINIO" \
 && npm run build --workspace="apps/$APP" \
 && mkdir -p "apps/$APP/public" \
 && mkdir /salida \
 && cp -r "apps/$APP/.next/standalone/." /salida/ \
 && cp -r "apps/$APP/.next/static" "/salida/apps/$APP/.next/static" \
 && cp -r "apps/$APP/public" "/salida/apps/$APP/public" \
 && ln -s "apps/$APP/server.js" /salida/servidor.js

FROM node:22-bookworm-slim
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000
WORKDIR /app
# De root y solo lectura para la app; lo único que escribe Next es su carpeta de copias.
COPY --from=construir /salida ./
RUN for d in apps/*/.next; do mkdir -p "$d/cache" && chown node:node "$d/cache"; done
USER node
EXPOSE 3000
# node es el proceso principal: recibe la orden de apagado de ECS y termina lo que está atendiendo.
CMD ["node", "servidor.js"]
