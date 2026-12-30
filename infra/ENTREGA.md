# Entrega · preparación del piloto cerrado (01/12/2026)

Sesión: piloto. **Preparado, no desplegado.** No se creó nada en ningún proveedor, no se llamó a Resend, Railway,
Vercel ni AWS, no hay llaves reales en ningún archivo, no hay commits.

## Qué quedó

**Correo real (Resend).** `backend/app/modulos/acceso/notificador_correo.py`: cliente HTTP de Resend con la
biblioteca estándar (sin dependencias nuevas), reintentos con espera (429 respeta `Retry-After`, 5xx y red con
espera exponencial), llave de idempotencia en la cola, errores sin la llave, `repr` sin la llave. Se elige con
`CLOVER_NOTIFICADOR=correo` (**falta pedido N2 en el núcleo**). Canal celular → SMS con el proveedor de
`CLOVER_SMS`; sin proveedor, `422 INGRESO_SOLO_CORREO` «Por ahora el ingreso es solo con correo». Plantillas sobrias en texto y HTML (`piloto/textos.py`): código de ingreso,
boleto emitido, resultado del sorteo, aviso al ganador, y genérica para los avisos de otros módulos.

**Piloto cerrado.** Módulo `backend/app/modulos/piloto/` (prefijo `pil_`, rama `piloto_0001`):
- Desde el 30/12/2026 en internet se registra cualquiera (`SoloInvitados=false`). Lo que sigue vale al encenderlo.
- Lista de invitados, por correo o por celular; solo ellos (o el equipo del panel) reciben el código. A los
  demás: misma respuesta, nada enviado, espera de 150–450 ms para que el tiempo no delate la lista.
- Panel: `GET/POST /admin/piloto/invitados`, `POST /admin/piloto/invitados/retiro` (cierra sesiones),
  `GET /admin/piloto/envios`, `POST /admin/piloto/consentimientos/consulta`; permisos `piloto.ver` /
  `piloto.invitar`; bitácora con el correo enmascarado. Correos y celulares siempre en el cuerpo, nunca en la ruta.
- Comando: `python -m app.modulos.piloto.cli invitar|retirar|listar|crear-admin|verificar|rotar-boveda|probar-correo`.
  Con `verificar --produccion` dice todo lo que falta para salir.
- Tope diario (`piloto_tope_correos_dia` = 45.000, con reserva de 15 para códigos): al llegar, ningún código sale
  (`503 TOPE_DIARIO_CORREOS`, igual para todos) y los avisos esperan al día siguiente.
- Registro de envíos (`pil_envios`): sin códigos, destino como HMAC; el correo en claro solo mientras un aviso
  espera en la cola.
- Avisos por eventos del núcleo, encolados y enviados por un trabajo seguro con varias réplicas (`SKIP LOCKED`),
  sin repetidos (clave única), con reintentos (2, 4, 8, 16 min) y que nunca tumban la compra o el sorteo.

**Autorización de datos.** `GET /piloto/consentimiento` (texto rotulado «PENDIENTE DE ABOGADO»,
`pendiente_de_abogado: true`), `POST /piloto/consentimientos` (versión, fecha, canal; exigido antes del código;
responde igual para cualquier correo), `GET /cuenta/consentimientos`, `POST /cuenta/consentimientos/retiro`
(deja de enviar correos y cierra sesiones).

**Almacén S3.** `backend/app/modulos/archivos/almacen_s3.py`: firma AWS V4 propia (probada con los vectores
oficiales de AWS), mismas validaciones que el local (mismas rutas y extensiones rechazadas), enlaces firmados de
30 s a 15 min, sirve para R2, S3, Supabase y MinIO (ruta o dominio). Se elige con `CLOVER_ALMACEN=s3`
(**falta pedido N3**).

**Arranque seguro.** Con correo real, S3 o `CLOVER_EN_INTERNET=true`, la API no arranca si hay secretos de
ejemplo o cortos, CORS con `*`/`http`/localhost, URLs de ejemplo, base local, buzón simulado, disco local, o
`DEBUG`; dice qué variable, nunca el valor.

**Contenedor.** `backend/Dockerfile` en dos etapas, `python:3.12-slim-bookworm`, usuario `clover` (uid 10001),
código de solo lectura, `HEALTHCHECK` a `/salud`, `CMD` con `exec` (uvicorn es PID 1). Arranque
(`piloto/arranque.py`): espera la base, migra con `pg_advisory_lock`, siembra solo catálogo, uvicorn con
`--proxy-headers` y proxies confiables por variable, sin cabecera `server`, cabeceras ≤ 16 KB, 200 conexiones,
sin registro de acceso (el núcleo ya registra sin IP ni consulta).

**Infra.** `infra/railway/`, `infra/vercel/`, `infra/movil/`, `infra/env/` (cuatro `.env.example` y
`VARIABLES.md`), `infra/PEDIDOS.md`, `docs/PILOTO.md` (incluye «Paso a AWS»).

## Cómo se probó (salidas reales)

- `backend/tests/piloto/` contra `clover_test_piloto` (`CLOVER_MODULOS=piloto`):
  **`60 passed, 4 xfailed in 142.88s`**. Los 4 `xfail` son el pedido N1 (buzón 404, reloj con sesión, pasarela y
  banco simulados con permiso del panel): fallan hoy porque el núcleo aún no lo tiene.
  Incluye: no invitado no recibe nada y la respuesta es idéntica; invitado sin autorización no recibe; retirado
  pierde sesiones; tope corta igual para todos; registro sin código ni correo; buzón vacío con el notificador
  real; celular apagado; Resend caído → 503 claro y registro; la llave no aparece en errores, `repr`, respuestas
  ni registros; S3 rechaza lo mismo que el local; firmas V4 = vectores de AWS; avisos de compra y sorteo de punta
  a punta; reintentos y tope de la cola; configuración insegura rechazada.
- `ruff check` y `ruff format` limpios en todos los archivos de esta sesión.
- **Imagen:** `docker build -t clover-backend:piloto backend/` → construyó (`naming to
  docker.io/library/clover-backend:piloto … DONE`), 350 MB. El primer intento falló por BuildKit (conexión con
  containerd) y el segundo por un error de sintaxis momentáneo en `social_mensajes/tiempo_real.py` (otra sesión
  editando); el tercero pasó sin cambiar nada mío.
- Contenedor corriendo contra `clover_piloto` en `127.0.0.1:8016`: `/salud` → `{"estado":"ok"}`, `/entorno` →
  ensayo con banda, salud de Docker `healthy`, `id` → `uid=10001(clover)`, escribir en `/app` → «Permission
  denied». Con `CLOVER_EN_INTERNET=true` y secretos de ejemplo no arranca y lista 8 variables.
- Dos contenedores migrando **a la vez** una base vacía: uno aplicó 11 revisiones, el otro esperó el candado y
  aplicó 0; ambos «Base al día», salida 0. (Bases temporales borradas.)

## Lo que NO quedó o no se pudo comprobar

- **Bloqueante para desplegar:** N1, N2 y N3 en el núcleo (ver `docs/PILOTO.md` §5). Sin N2 el correo real no
  se usa; sin N1 el buzón deja leer códigos; sin N3 los archivos se pierden.
- Nada probado contra los proveedores reales (Resend, R2, Railway, Vercel, tiendas): por regla del encargo.
- La IP real detrás de Railway (`CLOVER_PROXIES_CONFIABLES=100.64.0.0/10`) es una propuesta: hay que comprobarla
  con la prueba de `infra/railway/LEEME.md` tras el primer despliegue.
- Las webs no se compilaron con la configuración de Vercel (carpetas de otras sesiones).
- No corrí `pruebas --todo` de toda la suite: `scripts.modulo` no conoce la plaza `piloto` (pedido N8) y la
  prueba del marco de prefijos falla con `KeyError` sin ella. Mis pruebas no tocan tablas ni rutas del núcleo.
- El texto de autorización es un marcador; falta el abogado. La autorización se registra antes de verificar el
  correo (la verificación ocurre al usar el código): que el abogado diga si basta.
- `requirements.txt` con rangos: la imagen trae las versiones del día (hoy iguales al `.venv`). Pedido N7.
- Decisión D1 (pasarela simulada) sin tomar.

## Lo que el usuario debe hacer, en orden

1. Comprar el dominio (ideal con DNS en Cloudflare).
2. En Amazon SES (24/12/2026: reemplaza a Resend, que prohíbe juegos de azar): crear la identidad del dominio, sus
   registros DNS, esperar «Verified» y pedir *Production access*. No lleva llave.
3. En Cloudflare R2: balde privado `clover-piloto` y token solo para ese balde.
4. Pedir al abogado el texto de autorización (y lo de datos fuera de Colombia).
5. Decidir D1 (cómo se aprueba un pago simulado) con la directora.
6. Esperar a que la integradora aplique N1, N2, N3 (y N8, N9) y las apps la autorización (W1, W2).
7. Dar el visto bueno a la directora para crear Railway y Vercel con `infra/` (ella despliega).
8. Tras el despliegue: comprobar `/ensayo/buzon` → 404, prueba de IP real, `probar-correo`, `crear-admin`,
   invitar a la primera persona y ver que le llega el código (`docs/PILOTO.md` §6–7).
9. Activar copias de seguridad y ensayar una restauración antes de invitar a más gente.
10. Para las apps: Apple Developer (pedirla ya, tarda) y Google Play; luego `infra/movil/LEEME.md`.

## Cómo correr las pruebas de esta sesión

```powershell
cd backend; $env:CLOVER_MODULOS="piloto"; $env:CLOVER_ENTORNO="ensayo"; $env:CLOVER_DATABASE_URL="postgresql+psycopg://clover:clover_local@127.0.0.1:55432/clover_piloto"; $env:CLOVER_DATABASE_URL_PRUEBAS="postgresql+psycopg://clover:clover_local@127.0.0.1:55432/clover_test_piloto"; .venv\Scripts\python -m pytest tests/piloto
```
