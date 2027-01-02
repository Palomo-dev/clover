# Variables de entorno por servicio

> En AWS no se llenan a mano: las pone `infra/aws/plantillas/40-tarea-api.yaml` y `50-servicios.yaml`, y los secretos los
> genera `20-base.yaml`. Lo de abajo explica para qué sirve cada una; los valores son los de Railway y Vercel.

**Secreta** = va solo en el gestor de variables del proveedor (Railway o Vercel → *Variables*, marcada como
sensible), nunca en el repositorio, en un chat ni en una captura. Las demás no son secretas pero igual se
configuran allá. Plantillas sin valores: `infra/env/*.env.example`.

Generar un secreto: `python -c "import secrets; print(secrets.token_urlsafe(48))"`.
Rotar un secreto: se cambia en el proveedor y se vuelve a desplegar (ver «Rotación» al final).

## Backend (Railway, servicio `clover-api`)

| Variable | Secreta | Valor en el piloto | Para qué |
| --- | --- | --- | --- |
| `CLOVER_ENTORNO` | no | `ensayo` | Piloto sin dinero real: banda visible, pasarela, identidad y operador simulados |
| `CLOVER_MODULOS` | no | `piloto` | Carga el módulo del piloto (la imagen ya lo trae por defecto) |
| `CLOVER_EN_INTERNET` | no | `true` | Al arrancar exige la configuración segura (si falta algo, no arranca y dice qué) |
| `CLOVER_MODO_OPERADOR` | no | `simulado` | Ninguna rifa se radica de verdad |
| `CLOVER_DATABASE_URL` | **sí** | referencia al PostgreSQL de Railway con esquema `postgresql+psycopg://` | Base principal |
| `CLOVER_SECRETO_APP` | **sí** | 48+ caracteres aleatorios | Firma de las huellas de códigos de un solo uso y de los destinos en el registro de envíos |
| `CLOVER_PASARELA_SECRETO` | **sí** | 48+ caracteres, distinto | Firma de los avisos de la pasarela simulada |
| `CLOVER_BANCO_SECRETO` | **sí** | 48+ caracteres, distinto | Firma de los avisos del banco simulado (dinero_entrega) |
| `CLOVER_PASARELA` | no | `simulada` | Quién cobra y devuelve: uno o varios nombres de `pagos/pasarela.py`, separados por comas. Con varios, cada pago nuevo le toca a uno al azar; con un número del 1 al 99 le tocan más (`mercadopago:3,wompi:1`: tres de cada cuatro; sin número vale 1). Al quitar uno, termina los pagos que ya abrió (no borrar todavía sus llaves). En producción `simulada` no vale: responde 503 |
| `CLOVER_WOMPI_LLAVE_PUBLICA`, `CLOVER_WOMPI_LLAVE_PRIVADA`, `CLOVER_WOMPI_SECRETO_EVENTOS`, `CLOVER_WOMPI_SECRETO_INTEGRIDAD` | **sí** (la pública no) | vacías | Las cuatro llaves de Wompi, para `CLOVER_PASARELA=wompi`. Están en su portal: Desarrolladores → Secretos para integración técnica. Con `CLOVER_ENTORNO=produccion` solo sirven las `_prod_`; en local y ensayo, solo las `_test_`, que no cobran. El aviso (URL de eventos) de Wompi apunta a `/pasarela/notificaciones` |
| `CLOVER_MERCADOPAGO_LLAVE_PUBLICA`, `CLOVER_MERCADOPAGO_LLAVE_PRIVADA`, `CLOVER_MERCADOPAGO_SECRETO_AVISOS` | **sí** (la pública no) | vacías | Public Key, Access Token y clave secreta de los Webhooks de Mercado Pago, para `mercadopago` en `CLOVER_PASARELA`. Están en Tus integraciones → la aplicación. Las de prueba también pueden empezar por `APP_USR-`: por eso el servidor le pregunta a Mercado Pago de quién son. Con `CLOVER_ENTORNO=produccion` no sirven las de un usuario de prueba; en local y ensayo, solo esas. Si no se puede saber, no cobra (503). El aviso (Webhooks: Pagos y Contracargos) apunta a `/pasarela/notificaciones` |
| `CLOVER_BREB_BUZON`, `CLOVER_BREB_DIRECCION` | no | vacías | Pago con llave Bre-B: de dónde se leen los correos del banco (`carpeta:/ruta` en el computador, `s3:balde/prefijo` en AWS) y a qué dirección se reenvían (`pagos@avisos.DOMINIO`). En la carpeta se dejan archivos de correo dentro de `entrada/`. Vacías: no se lee nada y ese medio no se puede prender en el panel |
| `CLOVER_URL_API` | no | la dirección https de la API | A ella vuelve la persona después de pagar en la página de la pasarela. Con Wompi va un nombre, no una IP ni `localhost` (su página respondería 403). Mercado Pago, para PSE, la pide con `https`. Vacía: no vuelve sola, y sin aviso no se sabe cómo quedó el pago |
| `CLOVER_BANCO` | no | `simulado` | Quién les paga a los rifadores: un nombre de `dinero_entrega/proveedores.py`. En producción `simulado` no vale: responde 503 |
| `CLOVER_PUSH`, `CLOVER_SMS` | no | `simulado` | Quién manda las notificaciones (`expo`) y los SMS (`infobip`, `twilio`). En producción `simulado` no vale: el aviso queda solo en la app. Con SMS de verdad se entra también con el celular; mientras `CLOVER_PILOTO_CERRADO` esté encendido, el código solo sale para los invitados |
| `CLOVER_EXPO_TOKEN` | **sí** | vacío | Solo si en Expo se encendió la seguridad reforzada de notificaciones |
| `CLOVER_INFOBIP_URL`, `CLOVER_INFOBIP_REMITENTE` | no | vacío | Dirección propia de la cuenta (`xxxxx.api.infobip.com`) y remitente, si se tiene |
| `CLOVER_INFOBIP_LLAVE` | **sí** | vacío | Llave de Infobip |
| `CLOVER_TWILIO_CUENTA`, `CLOVER_TWILIO_LLAVE`, `CLOVER_TWILIO_REMITENTE` | no | vacío | Cuenta (`AC…`), nombre de la llave (`SK…`) y número (`+1…`) o servicio (`MG…`) de Twilio |
| `CLOVER_TWILIO_SECRETO` | **sí** | vacío | Secreto de esa llave de Twilio |
| `CLOVER_BOVEDA_CLAVES` | **sí** | 32 bytes al azar en base64 | Cifra los números de las cuentas bancarias. **Guardar una copia fuera de línea:** si se pierde, no se recuperan. En producción, sin ella la API no arranca |
| `CLOVER_NOTIFICADOR` | no | `correo` | Correo real con Amazon SES (con `simulado` los códigos van al buzón: prohibido en internet) |
| `CLOVER_CORREO_PROVEEDOR` | no | `ses` (por defecto) | Proveedor. No usar `resend` en internet: su política prohíbe los juegos de azar |
| `CLOVER_SES_REGION` | no | `us-east-2` (donde se verificó el dominio) | Enviar correos. No lleva llave: usa el rol de la tarea en AWS |
| `CLOVER_CORREO_REMITENTE` | no | `Clover <hola@DOMINIO>` | Remitente (dominio verificado en Amazon SES) |
| `CLOVER_CORREO_RESPONDER_A` | no | vacío o `soporte@DOMINIO` | A dónde llegan las respuestas |
| `CLOVER_SES_TEMA_AVISOS` | no | ARN del tema de SNS | Rebotes y quejas de Amazon SES. El tema debe firmar con `SignatureVersion` 2 y mandar a `POST /avisos/correo/ses`. Vacío: no se reciben |
| `CLOVER_PILOTO_CERRADO` | no | `true` | `true`: solo los invitados reciben códigos. `false`: se registra cualquiera (así está en internet desde el 30/12/2026) |
| `CLOVER_PILOTO_RELLENO_MS` | no | `150-450` | Espera al omitir un código (el tiempo no delata quién está invitado) |
| `CLOVER_LECTOR_DOCUMENTO` | no | `propio` | Quién lee la cédula: `propio` (en el mismo servidor, sin mandarla a nadie), `proveedor` (contratado; todavía responde 503) o `simulado` (solo pruebas) |
| `CLOVER_IDENTIDAD` | no | `propio` | Quién compara el rostro y hace la prueba de vida: los mismos tres valores. Con `propio` la API necesita 1 procesador y 2 GB |
| `CLOVER_LECTOR_RESULTADOS` | no | `propio` | Quién lee el resultado de las loterías: `propio` (Clover lee las páginas con permiso encendido en Configuración) o `apagado` (lo escribe el equipo) |
| `CLOVER_ANALISIS` | no | `propio` | Qué mira videos, fotos y papeles para el semáforo: `propio` corre en este servidor. `simulado` es solo para pruebas; en producción no se usa |
| `CLOVER_ALMACEN` | no | `s3` | Archivos fuera del disco del contenedor |
| `CLOVER_BD_SERVIDOR`, `_PUERTO`, `_NOMBRE`, `_USUARIO`, `_CLAVE`, `_SSL` | la clave, **sí** | solo en AWS | La base por partes, en vez de `CLOVER_DATABASE_URL` |
| `CLOVER_SES_CONJUNTO` | no | `clover` en AWS | Conjunto de configuración de SES: por ahí llegan rebotes y quejas |
| `CLOVER_KEEPALIVE_SEGUNDOS`, `CLOVER_APAGADO_SEGUNDOS` | no | `130` y `20` en AWS | Más que la espera del balanceador (120), y tiempo para terminar lo que se está atendiendo |
| `ANTHROPIC_API_KEY` | en producción | **secreta** | Llave del asistente. Con ella, el proveedor pasa solo a `claude`. En el computador va en `backend/.env`; se prueba con `python -m scripts.probar_asistente` |
| `CLOVER_ASISTENTE_PROVEEDOR` | no | `simulado` o `claude` | Solo para forzar uno. En producción, con `simulado` la API no arranca |
| `CLOVER_S3_ENDPOINT` | no | `https://<cuenta>.r2.cloudflarestorage.com` (R2) · `https://s3.<región>.amazonaws.com` (AWS) · `https://<proyecto>.supabase.co/storage/v1/s3` | Servicio S3 |
| `CLOVER_S3_REGION` | no | `auto` (R2) o la región | Firma V4 |
| `CLOVER_S3_BUCKET` | no | `clover-piloto` | Balde **privado** (sin acceso público) |
| `CLOVER_S3_ACCESS_KEY_ID` | **sí** | llave con permiso solo sobre ese balde | |
| `CLOVER_S3_SECRET_ACCESS_KEY` | **sí** | | |
| `CLOVER_S3_PREFIJO` | no | `piloto/` | Carpeta dentro del balde |
| `CLOVER_S3_ESTILO_RUTA` | no | `true` | `endpoint/balde/llave` (R2, Supabase). En AWS puede ser `false` |
| `CLOVER_S3_URL_SEGUNDOS` | no | `300` | Vida de un enlace de descarga firmado (máximo 900) |
| `CLOVER_ALMACEN_CARPETA` | no | `/tmp/clover-almacen` | Solo mientras el núcleo no aplique el pedido N3 (se pierde en cada despliegue) |
| `CLOVER_URL_PUBLICA` | no | `https://DOMINIO` | Enlaces en correos y para compartir rifas |
| `CLOVER_URL_RIFADORES` | no | `https://rifadores.DOMINIO` | Botones de los correos a quien rifa |
| `CLOVER_URL_VERIFICADOR` | no | `https://DOMINIO/verificar` | Enlace de verificación de boletos |
| `CLOVER_TRN_SELLADOR` | no | `simulado` en el piloto; `opentimestamps` en producción | Sello público de los boletos. En producción, con `simulado` la API no arranca. El real necesita la biblioteca `opentimestamps` en `requirements.lock` y salida a internet |
| `CLOVER_TRN_GENERADOR` | no | `simulado` o `propio` | Número aleatorio. En producción, con `simulado` el sorteo con número aleatorio queda «no disponible». `propio` saca el número de la lista sellada y de un faro público (drand): necesita salida a internet por https y no lleva llaves. Antes de prenderlo en producción, leer `docs/numero-aleatorio-en-produccion.md` |
| `CLOVER_SOCIAL_VIDEO` | no | `propio` | Convierte los videos en este servidor. `simulado` es solo para pruebas; en producción no se usa |
| `CLOVER_FFMPEG` | no | el que trae `imageio-ffmpeg` | Ruta de otro ffmpeg, si algún día hace falta |
| `CLOVER_MUX_CLAVE_ENTORNO`, `CLOVER_MUX_TOKEN_ID`, `CLOVER_MUX_TOKEN_SECRETO`, `CLOVER_MUX_SECRETO_AVISOS` | no | vacías | Mux, para el sorteo en vivo. Las usa `CLOVER_TRN_TRANSMISION=mux`: hacen falta las tres últimas. La primera solo mide lo que se ve y hoy nada la lee. El aviso (webhook) de Mux apunta a `/transmisiones/avisos/mux` |
| `CLOVER_YOUTUBE_CLAVE`, `CLOVER_FACEBOOK_CLAVE` | no | vacías | **Secretas.** Clave de transmisión de cada red. La red sin clave aparece «Sin conectar» y no cuenta para el mínimo de dos |
| `CLOVER_MUX_GRATIS` | no | sin poner | Señal gratis de Mux (igual pide un plan distinto del gratis): con marca de agua, se corta a los 5 minutos y se borra en un día. Sin poner, es gratis fuera de producción. En producción no puede ser `true` |
| `CLOVER_VIV_ESTUDIO` | no | `livekit` cuando estén sus llaves y las de Mux; `propio` con la sala de Clover; si no, `simulado` | El en vivo de los rifadores. Se lee del ambiente del proceso, no del archivo `.env` |
| `CLOVER_LIVEKIT_URL`, `CLOVER_LIVEKIT_API_KEY`, `CLOVER_LIVEKIT_API_SECRET` | no | vacías | La sala con cámara del en vivo. Las usa `CLOVER_VIV_ESTUDIO=livekit`; con `propio` son la sala de repuesto |
| `CLOVER_SALA_URL`, `CLOVER_SALA_URL_INTERNA`, `CLOVER_SALA_LLAVE`, `CLOVER_SALA_SECRETO` | no | vacías | La sala propia (`video/`). Las usa `CLOVER_VIV_ESTUDIO=propio`, con las de Mux. La primera es por donde entra la cámara (`wss://`); la segunda, por donde le habla la API, puede ser `http` dentro de la red. Las dos últimas son **secretas** |
| `CLOVER_VIDEO_URL`, `CLOVER_VIDEO_LLAVE` | no | vacías | El empaque propio (`video/empaque`). Las usa `CLOVER_VIV_ESTUDIO=propio`: el en vivo sale a la vez por ahí y por Mux. Vacías, solo por Mux. La primera es la dirección de adentro, puede ser `http`; la segunda es **secreta** y es la misma del empaque |
| `CLOVER_VIDEO_PRINCIPAL` | no | `mux` | `mux` o `propio`: cuál de los dos abre primero la gente. El otro queda de respaldo |
| `CLOVER_VIDEO_CEDE` | no | vacía | Solo la copia de ensayo (`true`), que usa la misma sala: si no hay cupo, no le quita la mezcla a otro en vivo |
| `CLOVER_BD_MITAD` | no | vacía | Solo la copia de ensayo (`true`), que usa el mismo servidor de la base: abre la mitad de las conexiones. Se lee del ambiente del proceso |
| `CLOVER_TRN_TRANSMISION` | no | `mux` cuando sus llaves estén puestas; si no, `simulada` | Transmisión en vivo. Se lee del ambiente del proceso, no del archivo `.env` |
| `CLOVER_CORS_ORIGENES` | no | `https://DOMINIO,https://www.DOMINIO,https://rifadores.DOMINIO` | Orígenes que pueden llamar desde el navegador |
| `CLOVER_PROXIES_CONFIABLES` | no | `100.64.0.0/10` (verificar) | De quién se acepta `X-Forwarded-For` para leer la IP real |
| `CLOVER_LIMITE_CONSULTAS_MINUTO` | no | `30` | Límite por IP en rutas sensibles (códigos, verificador, archivos). Se cuenta en PostgreSQL, entre todas las copias de la API |
| `CLOVER_CATALOGO_SEGUNDOS` | no | `3` | Cuánto sirve la misma lista de rifas a quien mira sin cuenta. `0`: se lee cada vez |
| `CLOVER_LIMITE_CONCURRENCIA` | no | `200` | Peticiones simultáneas antes de responder 503 |
| `CLOVER_HILOS_MODELOS` | no | `2`; en Amazon `1` | Hilos de los modelos propios (videos, letras, voz). No más que los procesadores de la tarea |
| `CLOVER_LOG_NIVEL` | no | `INFO` | Nunca `DEBUG` en internet |
| `CLOVER_LOG_JSON` | no | `true` | Registros estructurados |
| `CLOVER_MIGRAR_AL_ARRANCAR` | no | `false` en Railway (migra el paso previo) | |
| `CLOVER_TRABAJOS_INTERVALO_SEGUNDOS` | no | `30` | Trabajos periódicos (reservas vencidas, cola de correos…). `0`: la API no los corre, porque hay otro proceso con `arranque trabajos`. Ese proceso los corre siempre, aunque aquí diga `0` |
| `PORT` | no | la pone Railway | Puerto donde escucha uvicorn |

Fijas por código (no se configuran): sesión de 720 h, códigos de 10 min, 3 intentos, reenvío a los 60 s. Los
parámetros del negocio (tope diario de correos, reserva para códigos, intentos de avisos) están en la tabla
`parametros` con su fuente y se cambian desde el panel (A11) o por migración.

## Empaque del en vivo propio (`video/empaque`)

Solo las lee el empaque, no la API. En Amazon las pone `infra/aws/plantillas/60-video.yaml`. Lleva además
`CLOVER_VIDEO_LLAVE`, la misma de la API.

| Variable | Secreta | Valor | Para qué |
| --- | --- | --- | --- |
| `CLOVER_VIDEO_CUPO` | no | `1` | Cuántos en vivos recibe a la vez |
| `CLOVER_VIDEO_ENTRADA` | no | `rtmp://empaque:1935` | La dirección, de adentro, que se le da a la mezcla |
| `CLOVER_VIDEO_PUBLICA` | no | `https://video.DOMINIO` | Por dónde ve la gente |
| `CLOVER_VIDEO_ALMACEN` | no | `disco`; en internet, `s3` | Dónde se guarda |
| `CLOVER_VIDEO_S3_URL`, `CLOVER_VIDEO_S3_REGION` | no | vacía y `auto` | Con `s3`: la dirección de la cuenta de R2 |
| `CLOVER_VIDEO_S3_BALDE`, `CLOVER_VIDEO_S3_BALDE_ESTADO` | no | vacías | Con `s3`: el balde público y el privado |
| `CLOVER_VIDEO_S3_LLAVE`, `CLOVER_VIDEO_S3_SECRETO` | **sí** | vacías | Con `s3`: la llave de R2, solo para esos dos baldes |
| `CLOVER_VIDEO_CF_ZONA` | no | vacía | La zona de Cloudflare. Sin ella, lo que se corta se seguiría viendo desde la red hasta 5 minutos |
| `CLOVER_VIDEO_CF_LLAVE` | **sí** | vacía | La llave para borrar de la red, con solo el permiso *Cache Purge* |
| `CLOVER_VIDEO_PUERTO`, `CLOVER_VIDEO_ESPERA` | no | `8090` y `120` | Puerto para la API, y segundos que espera una señal que se fue |
| `CLOVER_VIDEO_CARPETA`, `CLOVER_VIDEO_ESPACIO_MB` | no | `/datos` y `4000` | Con `disco`: dónde, y cuánto debe haber libre para empezar otra |

## PostgreSQL (Railway, servicio `Postgres`)

Railway crea `PGUSER`, `PGPASSWORD` (**secreta**), `PGHOST`, `PGPORT`, `PGDATABASE` y `DATABASE_URL`. El backend
solo usa `CLOVER_DATABASE_URL` armada con esas referencias. **Sin dominio público** para la base (TCP proxy
apagado); si hace falta entrar desde afuera para una copia, se prende un rato y se apaga.

## Web de compradores (Vercel, `clover-compradores`)

| Variable | Secreta | Valor | Para qué |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_CLOVER_DATOS` | no | `api` | Sin esto muestra datos de ejemplo |
| `NEXT_PUBLIC_CLOVER_API_URL` | no | `https://api.DOMINIO` | API pública. Tiene que ser del mismo dominio que la web: la sesión va en una cookie y el navegador no la manda a otro sitio |
| `NEXT_PUBLIC_CLOVER_ENSAYO` | no | `1` | Banda de ensayo |

## Web de rifadores (Vercel, `clover-rifadores`)

| Variable | Secreta | Valor | Para qué |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_CLOVER_DATOS` | no | `api` | |
| `NEXT_PUBLIC_CLOVER_ENSAYO` | no | `1` | |
| `NEXT_PUBLIC_CLOVER_API` | no | `https://api.DOMINIO` | El navegador habla directo con la API, así un archivo pesado no pasa por dos servidores. Su dominio va en `CLOVER_CORS_ORIGENES`. Sin ponerla usa el proxy `/api-clover` (así corre en el computador) |
| `CLOVER_API_INTERNA` | no | `https://api.DOMINIO` | Destino del proxy `/api-clover` (se lee al compilar) |
| `NEXT_PUBLIC_CLOVER_CORREO_ENSAYO` | — | **no definir** | Entra solo con una cuenta de ejemplo (pedido W3) |

## Panel (Vercel, `clover-panel`)

| Variable | Secreta | Valor | Para qué |
| --- | --- | --- | --- |
| `CLOVER_DATOS` | no | `api` | |
| `CLOVER_API_URL` | no | `https://api.DOMINIO` | Solo en el servidor de Next |
| `CLOVER_ENTORNO` | no | `ensayo` | |

Recomendado: proteger el panel con *Vercel Authentication* o *Password Protection* además del ingreso propio
(al panel se entra con usuario, contraseña y código al correo; la contraseña se fija con `cli contrasena`).

## Apps móviles (EAS)

Solo variables públicas (quedan dentro de la app): `EXPO_PUBLIC_CLOVER_API_URL=https://api.DOMINIO`,
`EXPO_PUBLIC_CLOVER_ENSAYO=1`. Ver `infra/movil/LEEME.md`.

## Rotación

1. Correo (Amazon SES): no hay llave que rotar; las credenciales del rol de la tarea se renuevan solas.
2. S3: crear el par de llaves nuevo → cambiar las variables → desplegar → borrar el viejo. En AWS, con el rol, no aplica.
3. `CLOVER_SECRETO_APP`: al cambiarlo, los códigos pendientes dejan de servir (vencen en 10 min de todos modos) y
   las huellas viejas del registro de envíos ya no se pueden comparar. Las sesiones NO dependen de él.
4. `CLOVER_PASARELA_SECRETO` / `CLOVER_BANCO_SECRETO`: los avisos simulados en vuelo fallan la firma; se repiten.
5. `CLOVER_BOVEDA_CLAVES`: poner la nueva ADELANTE de la vieja (`nueva,vieja`) → desplegar → `cli rotar-boveda` → cuando
   diga que no queda ninguna con otra clave, quitar la vieja → desplegar. Nunca reemplazarla de una.
6. Base: *Regenerate password* en Railway → la referencia `${{Postgres.PGPASSWORD}}` se actualiza sola → redesplegar.
