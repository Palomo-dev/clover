# Piloto cerrado de Clover

> **26/12/2026: la salida es por AWS.** Los pasos, el costo y las comprobaciones están en
> [infra/aws/LEEME.md](../infra/aws/LEEME.md), que manda sobre lo que aquí diga de Railway, Vercel y R2 (§2, 3 y 5 a 8).
> Lo demás (qué es el piloto, invitados, riesgos, abogado) sigue vigente.

Para el usuario y para quien despliegue. Estado: **preparado, no desplegado**. Nada está creado en Railway, Vercel,
Resend, Cloudflare, Apple ni Google. Detalle técnico en `infra/` (empieza por `infra/ENTREGA.md`).

## 1. Qué es y qué no

**Es:** Clover en internet para un grupo pequeño de personas reales **invitadas por correo**. Entran con un código
que les llega a su correo de verdad, compran boletos, crean rifas, ven sorteos y reciben avisos por correo.

**No es:** dinero real. Los pagos, la validación de identidad y el operador de juegos siguen **simulados**; la
banda «Entorno de ensayo · Ninguna compra es real» sigue visible en las cinco apps. Tampoco hay ingreso por
celular (no hay proveedor de SMS) ni registro abierto: quien no está invitado no recibe nada.

## 2. Las piezas, en palabras

- La gente abre **tres webs** (compradores en `DOMINIO`, rifadores en `rifadores.DOMINIO`, panel en
  `panel.DOMINIO`), alojadas en **Vercel**, o las **apps móviles** repartidas por TestFlight y la prueba interna de
  Google Play.
- Todas hablan con **la API** (`api.DOMINIO`): un contenedor en **Railway** hecho con `backend/Dockerfile`.
- La API guarda todo en **PostgreSQL** (Railway, red privada, sin acceso desde internet).
- Los archivos que suben las personas (documentos, fotos, videos) van a un **balde privado compatible con S3**
  (recomendado Cloudflare R2; sirve AWS S3 o Supabase). Se descargan con enlaces firmados de 5 minutos.
- Los correos (códigos, boleto emitido, resultado, ganador) salen por **Amazon SES**, desde `hola@DOMINIO`.
- Ninguna pieza depende de Railway ni de Vercel: contenedor estándar, PostgreSQL estándar, API de S3.

## 3. Lo que tienes que conseguir, en orden

1. **Dominio** (p. ej. en Cloudflare Registrar, Namecheap o un registrador .co). Sin él no hay correo propio ni
   apps. Mejor si el DNS queda en **Cloudflare** (gratis), que además da R2.
2. **Amazon SES** (decidido el 24/12/2026; Resend prohíbe los juegos de azar en su política de uso). En la cuenta
   de AWS, SES → *Identities* → *Create identity* con el dominio, crea los registros DNS que te muestre y espera
   «Verified». Empieza en modo de prueba (200 correos al día y solo a direcciones verificadas): pide *Production
   access* contando que Clover es de rifas y que solo manda códigos y avisos. Responden en unas 96 horas y pueden
   negarlo. No hay llave: la API usa el rol de AWS. El envío se frena solo en 45.000 correos al día (se
   cambia en el panel).
3. **Balde S3**: en Cloudflare → R2 → *Create bucket* `clover-piloto` (privado), y un *API token* de R2 con
   permiso de lectura y escritura **solo** en ese balde. Guarda el *Access Key ID*, el *Secret* y el endpoint.
4. **Railway**: un proyecto nuevo `clover-piloto` con plan de pago (el gratis apaga servicios). Lo arma la
   directora con `infra/railway/LEEME.md`.
5. **Vercel**: tres proyectos (`clover-compradores`, `clover-rifadores`, `clover-panel`) conectados al
   repositorio de GitHub. Guía: `infra/vercel/LEEME.md`.
6. Para las apps móviles (puede ir después de las webs): **Apple Developer** (USD 99/año; la de empresa tarda) y
   **Google Play Console** (USD 25 una vez), más una cuenta gratis de **Expo**. Guía: `infra/movil/LEEME.md`.

## 4. Registros DNS (plantilla; los valores exactos los dan los proveedores)

| Tipo | Nombre | Valor | Para |
| --- | --- | --- | --- |
| A / ALIAS | `DOMINIO` (raíz) | el que muestre Vercel al agregar el dominio | Web de compradores |
| CNAME | `www` | el que muestre Vercel (`cname.vercel-dns.com` o uno propio del proyecto) | Web de compradores |
| CNAME | `rifadores` | el que muestre Vercel | Web de rifadores |
| CNAME | `panel` | el que muestre Vercel | Panel |
| CNAME | `api` | el `….up.railway.app` que muestre Railway (y su TXT de verificación si lo pide) | API |
| CNAME (3) | `<código>._domainkey` | los tres que dé SES (`<código>.dkim.amazonses.com`) | DKIM |
| MX | `send` (dominio *MAIL FROM* propio, opcional) | `feedback-smtp.<región>.amazonses.com`, prioridad 10 | Rebotes |
| TXT | `send` | `v=spf1 include:amazonses.com ~all` | SPF |
| TXT | `_dmarc` | `v=DMARC1; p=none; rua=mailto:dmarc@DOMINIO` (a las 2–4 semanas, `p=quarantine`) | DMARC |

En Cloudflare, los registros de Vercel y Railway van con la nube **gris** (solo DNS), no naranja: los dos
proveedores emiten su propio certificado. El balde R2 no necesita DNS (es privado).

## 5. Antes de desplegar: lo que debe estar hecho (bloqueante)

| # | Qué | Quién | Por qué bloquea |
| --- | --- | --- | --- |
| 1 | **Pedido N1** (buzón cerrado y `/ensayo/*` solo para el panel) | integradora | Sin él, cualquiera lee los códigos de cualquiera en `/ensayo/buzon` y entra a su cuenta |
| 2 | **Pedido N2** (el núcleo usa el notificador por correo) | integradora | Sin él la API sigue mandando los códigos al buzón simulado: no llega ningún correo |
| 3 | **Pedido N3** (el núcleo usa el almacén S3) | integradora | Sin él los archivos se borran en cada despliegue |
| 4 | Pedido N8 (integrar el módulo `piloto`) | integradora | Para que `--todo` y el contrato lo incluyan |
| 5 | Decisión **D1** (cómo se aprueba un pago simulado) | directora / tú | Define si los invitados pueden comprar solos |
| 6 | Autorización de datos en las webs y apps (W1-b, W2-b, M1, M2) | sesiones de apps | Sin aceptar el texto no sale el código (a propósito) |
| 7 | **Revisión del texto de autorización por un abogado** | tú | Vas a tratar datos de personas reales (Ley 1581 de 2012) |
| 8 | Pedido N9 (panel con contraseña y segundo factor) | integradora | Recomendado: hoy al panel se entra solo con un código al correo |

## 6. Paso a paso para desplegar

1. Comprueba la configuración antes de subirla, en tu computador, con las mismas variables que irán a Railway
   (en un archivo `.env` fuera del repositorio, nunca en `infra/`):
   ```powershell
   cd backend; .venv\Scripts\python -m app.modulos.piloto.cli verificar
   ```
   Debe decir «Configuración lista para internet». Si no, lista qué variable falta (nunca muestra valores).
2. **Railway**: crear `Postgres` y `clover-api` como dice `infra/railway/LEEME.md`, poner las variables de
   `infra/env/backend.env.example` y desplegar. El paso previo migra la base (con candado) y siembra **solo el
   catálogo** (parámetros, permisos, loterías, festivos). **No corras `scripts.sembrar`**: crea personas y
   rifas de ejemplo con nombres reales inventados.
3. Si falta un secreto o hay CORS abierto, la API **no arranca** y el registro de Railway dice qué variable es.
4. Comprueba la API: `https://api.DOMINIO/salud` → `{"estado":"ok"}`; `https://api.DOMINIO/entorno` → `es_ensayo:
   true`; `https://api.DOMINIO/ensayo/buzon?destino=x@y.co` → **404** (si no da 404, apaga todo: falta N1).
5. Haz la **comprobación de la IP real** de `infra/railway/LEEME.md` (§ IP real).
6. **Vercel**: los tres proyectos con `infra/vercel/LEEME.md` y sus variables; dominios.
7. Prueba de correo (gasta 1 del cupo), desde el servicio de Railway (*Settings → Shell*, o `railway run`):
   ```powershell
   python -m app.modulos.piloto.cli probar-correo tu@correo.com
   ```

## 7. Sembrar lo mínimo e invitar a la primera persona

Desde la consola del servicio en Railway (todo queda en la bitácora con actor «sistema»):

```powershell
python -m app.modulos.piloto.cli crear-admin --correo tu@correo.com --nombres Tu --apellidos Nombre
```

```powershell
python -m app.modulos.piloto.cli invitar primera.persona@correo.com --nota "Primera invitada"
```

```powershell
python -m app.modulos.piloto.cli listar
```

Después: la persona abre `https://DOMINIO`, acepta la autorización, escribe su correo, pide el código y debe
llegarle en menos de un minuto (si no, que revise correo no deseado). En el panel, *Piloto → Envíos de hoy* (o
`GET /admin/piloto/envios`) debe mostrar 1 enviado. Si sale «omitido», el motivo dice por qué
(`no_invitado` / `sin_consentimiento`). En el registro de envíos del panel se ve si salió; en SES → *Account dashboard*, los rebotes y las quejas.

Desde ahí, invita y retira desde el panel (`piloto.invitar`) o con el comando. Retirar a alguien cierra sus
sesiones y deja de enviarle correos.

## 8. Copias de seguridad y cómo restaurar

- **Railway**: activa *Backups* del volumen de PostgreSQL (diarios, retención 7 días o más).
- **Además, una copia lógica diaria fuera de Railway** (si Railway falla o se cierra la cuenta). Con PostgreSQL 16
  instalado en un computador de confianza y el *TCP Proxy* de la base prendido solo durante la copia:
  ```powershell
  pg_dump --format=custom --no-owner --file "clover-$(Get-Date -Format yyyyMMdd).dump" "postgresql://USUARIO:CLAVE@HOST:PUERTO/railway"
  ```
  El archivo tiene datos personales: guárdalo **cifrado** (p. ej. 7-Zip con AES-256 y contraseña larga) en un
  lugar distinto a Railway, y borra las copias de más de 30 días. Apaga el *TCP Proxy* al terminar.
- **Restaurar** (ensáyalo una vez antes de invitar gente): crea una base nueva en Railway y
  ```powershell
  pg_restore --clean --if-exists --no-owner --dbname "postgresql://USUARIO:CLAVE@HOST:PUERTO/railway" clover-AAAAMMDD.dump
  ```
  luego apunta `CLOVER_DATABASE_URL` a la nueva y redespliega (el paso previo deja la base al día).
- **Archivos**: R2 no guarda versiones. Para el piloto se acepta; si hace falta, copia periódica del balde con
  `rclone sync` a otro balde.

## 9. Cómo apagar el piloto

- **Freno inmediato (sin desplegar):** en el panel, parámetro `piloto_tope_correos_dia` = 0 → no sale ningún
  código, nadie nuevo entra. Para sacar a todos ya: retirar a cada invitado (cierra sus sesiones).
- **Pausa:** Railway → `clover-api` → *Remove deployment* (la base queda); Vercel → cada proyecto → *Pause*.
- **Cierre definitivo:** avisar a los invitados; exportar lo que la ley obligue a conservar (pregunta al abogado
  cuánto tiempo y qué); copia cifrada final; borrar el servicio y la base en Railway, el balde en R2, revocar la
  identidad de SES, quitar los testers de TestFlight y Play, borrar los registros DNS de `api`, `rifadores` y
  `panel`.

## 10. Riesgos abiertos, sin adornos

1. **Hoy no se puede desplegar:** faltan N1, N2 y N3 en el núcleo. Con el núcleo actual en internet, los códigos
   no salen por correo y el buzón los muestra a cualquiera.
2. **El texto de autorización no es legal todavía.** Es un borrador rotulado «pendiente de abogado». Además los
   datos quedan fuera de Colombia (Railway en EE. UU., R2, Amazon SES): eso es transferencia internacional de datos y
   el abogado debe decir qué hace falta.
3. **No se probó nada contra los proveedores reales** (por regla de este encargo): Resend y S3 se probaron con
   dobles y con los vectores de firma oficiales de AWS; la imagen se construyó en local pero no corrió en Railway;
   las webs no se compilaron con la configuración de Vercel. El primer despliegue es también la primera prueba.
4. **IP real sin verificar.** Si `CLOVER_PROXIES_CONFIABLES` queda mal, el límite por IP no sirve. Hay una prueba
   concreta para hacer tras el primer despliegue.
5. **No delatar la lista es aproximado.** La respuesta es idéntica y se espera 150–450 ms al omitir, pero alguien
   paciente midiendo tiempos podría notar diferencias.
6. **Una sola réplica.** Basta para el piloto. El límite por IP y los candados de los trabajos ya viven en la base:
   se puede subir a dos sin duplicar nada.
7. **Panel con solo código al correo** mientras no se aplique N9.
8. **Sesiones de 30 días.** Un teléfono perdido sigue con sesión; retirar a la persona la cierra.
9. **Cupo de correo:** 90 al día. Una rifa con muchos compradores puede agotar el día con avisos de resultado
   (los avisos se frenan antes y dejan 15 para códigos; los que no salen, salen al día siguiente).
10. **Correo nuevo cae en spam** los primeros días aunque SPF/DKIM/DMARC estén bien. Avisa a los invitados.
11. **Nombre «Clover»** en tiendas: ya existe una marca grande con ese nombre; Apple puede rechazarlo.
12. **Pagos simulados (D1)**: si se aplica el encargo al pie de la letra, los invitados no pueden aprobar su
    propio pago simulado.

## 11. Paso a AWS

Ya está escrito: `infra/aws/` (plantillas, imagen de las webs, despliegue y guía). Esta tabla queda como resumen.

| Pieza del piloto | En AWS |
| --- | --- |
| Contenedor de la API (Railway) | ECS en Fargate (o App Runner) detrás de un Application Load Balancer; imagen en ECR. La misma `backend/Dockerfile` |
| PostgreSQL (Railway) | RDS for PostgreSQL 16, Multi-AZ, copias automáticas con recuperación a un punto en el tiempo |
| Balde R2 | S3 (mismo código: cambiar `CLOVER_S3_ENDPOINT`, región y `CLOVER_S3_ESTILO_RUTA=false`), cifrado con KMS |
| Correo | Amazon SES, con el rol de la tarea (ya programado: `correo_ses.py`) |
| Webs (Vercel) | Contenedores en ECS detrás de CloudFront (`infra/aws/web/Dockerfile`) |
| Variables secretas | Secrets Manager (o Parameter Store) inyectadas en la tarea de ECS |
| Proxy y límite por IP | CloudFront/ALB + AWS WAF (límite compartido por IP); `CLOVER_PROXIES_CONFIABLES` = red de la VPC |
| Registros | CloudWatch Logs (ya salen en JSON y sin datos personales) |
| DNS | Route 53 o se queda en Cloudflare |

**Qué hay que decidir antes:**
- **Región.** AWS no tiene región en Colombia; la más cercana con todo es São Paulo (`sa-east-1`); `us-east-1`
  es más barata. Hay una *Local Zone* de AWS en Bogotá (verificar disponibilidad y servicios), que sirve para
  cómputo cerca pero no reemplaza una región para la base.
- **Alojamiento en Colombia:** si Coljuegos, la SIC o el operador exigen que los datos o los registros de juego
  estén en el país, AWS no sirve tal cual: habría que usar un proveedor con centro de datos en Colombia para esa
  parte. Preguntarlo antes de producción.
- **Copias y recuperación:** cuánto se puede perder (RPO) y en cuánto se vuelve (RTO); copias en otra región;
  ensayo de restauración cada trimestre.
- **Cuentas separadas** para ensayo y producción (AWS Organizations), y quién tiene acceso a qué.
