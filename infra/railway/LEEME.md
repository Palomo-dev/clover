# Railway · backend y PostgreSQL del piloto

Propuesta lista para aplicar; **nada está creado**. Lo crea la sesión directora con el visto bueno del usuario.

## Piezas

| Servicio | Qué es | Público |
| --- | --- | --- |
| `clover-api` | Imagen de `backend/Dockerfile` (FastAPI + uvicorn) | Sí, en `api.DOMINIO` |
| `Postgres` | PostgreSQL administrado de Railway (versión 16) | **No** (solo red privada) |

Una sola región: la más cercana a Colombia que ofrezca Railway (hoy `us-east`). Railway no tiene región en Colombia
(ver «Paso a AWS» en `docs/PILOTO.md`).

## Configuración del servicio `clover-api`

1. *New Service → GitHub Repo* → este repositorio, rama `main`.
2. *Settings → Source → Root Directory*: `/backend`.
3. *Settings → Config-as-code → Railway Config File*: `/infra/railway/railway.json` (ruta absoluta desde la raíz
   del repositorio; el archivo no sigue la carpeta raíz del servicio).
4. Con eso quedan:
   - construcción con `backend/Dockerfile`, y solo se redespliega si cambia algo en `backend/`;
   - **paso previo** `python -m app.modulos.piloto.arranque migrar`: espera la base, toma un candado de
     PostgreSQL, sube las migraciones y siembra solo el catálogo. Si falla, el despliegue se detiene y la
     versión vieja sigue atendiendo;
   - arranque `… arranque servir` (uvicorn, sin volver a migrar si `CLOVER_MIGRAR_AL_ARRANCAR=false`);
   - comprobación de vida `GET /salud`; reinicio si se cae.
5. *Variables*: las de `infra/env/backend.env.example` (secretos marcados en `infra/env/VARIABLES.md`).
   `CLOVER_DATABASE_URL` como referencia:
   `postgresql+psycopg://${{Postgres.PGUSER}}:${{Postgres.PGPASSWORD}}@${{Postgres.PGHOST}}:${{Postgres.PGPORT}}/${{Postgres.PGDATABASE}}`
   (usa la red privada: `PGHOST` es `postgres.railway.internal`).
6. *Networking → Custom Domain*: `api.DOMINIO` (Railway da el CNAME y el registro TXT de verificación).
7. Réplicas: **1** en el piloto. Con dos ya no se duplica nada: el límite por IP vive en la base y cada trabajo toma su
   candado en PostgreSQL. Una basta para el piloto; subirla cuando haga falta.

## Trabajos automáticos aparte (recomendado cuando haya videos)

Otro servicio con la misma imagen y las mismas variables, sin dominio, sin comprobación `/salud` y con una sola réplica.
Orden de arranque: `python -m app.modulos.piloto.arranque trabajos`. En `clover-api` se pone
`CLOVER_TRABAJOS_INTERVALO_SEGUNDOS=0`. Así un video que se está convirtiendo no pone lenta una compra.

## Configuración de `Postgres`

- *New → Database → PostgreSQL*. Sin *TCP Proxy* público. Copias: ver «Copias de seguridad» en `docs/PILOTO.md`.
- Nunca usar el nombre de base `clover`, `clover_test` ni `clover_recorrido` (el backend se niega con un módulo en
  construcción activo). Railway la llama `railway`: sirve.

## IP real (límite por IP)

El límite de consultas usa la IP del cliente. uvicorn solo cree en `X-Forwarded-For` si la conexión viene de
`CLOVER_PROXIES_CONFIABLES`:

- `127.0.0.1` (valor por defecto de la imagen): no cree en nadie. Detrás de Railway, todas las personas quedarían
  con la IP del proxy y compartirían el mismo cupo.
- `*`: cree en todo y toma la **primera** IP de la cabecera. Si el proxy de Railway agrega (en vez de reemplazar) la
  cabecera que manda el cliente, cualquiera la falsifica y se salta el límite. **No usar.**
- `100.64.0.0/10` (propuesto): red interna desde la que llega el proxy de Railway. uvicorn toma la última IP que no
  sea del proxy: no se puede falsificar desde afuera.

**Comprobación obligatoria tras el primer despliegue** (no se pudo hacer sin desplegar):

```powershell
1..35 | ForEach-Object { (Invoke-WebRequest -Uri https://api.DOMINIO/acceso/codigos -Method Post -ContentType 'application/json' -Body '{"canal":"correo","destino":"prueba-limite@ejemplo.com"}' -Headers @{ 'X-Forwarded-For' = "203.0.113.$_" } -SkipHttpErrorCheck).StatusCode }
```

Debe empezar a responder `429` antes de la petición 35. Si nunca llega a 429, la IP se está leyendo de la
cabecera falsificada: cambia `CLOVER_PROXIES_CONFIABLES` al rango que muestre Railway y repite. (La prueba usa un
correo no invitado: no envía nada y no gasta cupo de correo.)

Nota: la web de rifadores llama a la API por su proxy de Vercel; para la API todas esas peticiones salen de las
IP de Vercel y comparten cupo. Con pocas personas en el piloto no molesta; en producción se resuelve con un límite
por cuenta además del límite por IP (pedido N6).

## Lo que no está en Railway a propósito

- Archivos de usuarios: van a un balde S3 (R2, S3 o Supabase), nunca a un volumen de Railway.
- Correo: Amazon SES. Usa el rol de una tarea de AWS: desde Railway no sale hasta darle credenciales propias.
- Nada del código depende de Railway: es una imagen de contenedor estándar con PostgreSQL estándar.
