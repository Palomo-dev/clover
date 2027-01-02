# Clover en AWS · guía de salida

Estado: **preparado y ensayado en contenedores en el computador; nada está creado en AWS.** Lo que solo se puede
comprobar allá está marcado con ⚠.

## Cómo queda

```
Persona ─ https ─► CloudFront + cortafuegos ─► balanceador privado ─► compradores · rifadores · panel · API
                                                                                    API ─► PostgreSQL · S3 · correo (SES)
                                          trabajos automáticos (sin entrada de nadie) ─► PostgreSQL · S3 · correo (SES)
```

- Direcciones: `DOMINIO`, `rifadores.DOMINIO`, `panel.DOMINIO`, `api.DOMINIO`. Región: `us-east-2` (Ohio),
  la única que deja usar la cuenta. El certificado y el cortafuegos de CloudFront van en `us-east-1`.
- La base y el balanceador no tienen dirección en internet. Los secretos los crea AWS: nadie los ve ni los copia.
- La imagen de cada web lleva el dominio adentro: cambiar de dominio exige volver a desplegar.

| Pila | Archivo | Qué crea | Quién la aplica |
| --- | --- | --- | --- |
| `clover-cuenta` | `10-cuenta.yaml` | Avisos, presupuesto, registro de imágenes, permisos de GitHub | Una persona, una vez |
| `clover-base` | `20-base.yaml` | Red, PostgreSQL, archivos, secretos, permisos de las tareas | Una persona, una vez |
| `clover-correo` | `25-correo.yaml` | Dominio de envío, rebotes y quejas | Una persona, una vez |
| `clover-entrada` | `30-entrada.yaml` | CloudFront, balanceador, nombres (el cortafuegos, en `cortafuegos.json`) | Una persona, una vez |
| `clover-tarea-api` | `40-tarea-api.yaml` | Imagen y ajustes de la API y de los trabajos automáticos | GitHub, en cada despliegue |
| `clover-servicios` | `50-servicios.yaml` | Los cinco servicios, escalado y alarmas | GitHub, en cada despliegue |
| `clover-video` | `60-video.yaml` | Opcional: la sala, la mezcla y el empaque del en vivo propio, apagados | Una persona |
| `clover-ensayo` | `70-ensayo.yaml` | Opcional: la copia de ensayo, apagada | Una persona |

## Costo aproximado al mes, con poca gente

| Pieza | USD |
| --- | --- |
| API (Fargate ARM) | 29 |
| Tres webs y trabajos automáticos (Fargate Spot ARM) | 16 |
| Cinco direcciones de salida | 18 |
| Balanceador | 18 |
| PostgreSQL `db.t4g.micro`, 20 GB y copias | 14 |
| Cortafuegos | 9 |
| Secretos, nombres, imágenes, archivos y registros | 6 |
| **Total, sin impuestos** | **≈ 110** |

La API lleva un procesador y 2 GB porque ella misma lee las cédulas y compara los rostros (unos 14 USD de esos 29).
Si un proveedor se encarga de eso (`CLOVER_LECTOR_DOCUMENTO` y `CLOVER_IDENTIDAD`), vuelve a medio procesador y 1 GB.
Los trabajos automáticos llevan lo mismo porque convierten y miran los videos.

Las webs y los trabajos usan capacidad sobrante de AWS (`Ahorro=si` en `clover-servicios`): unos 35 USD menos al mes. A
cambio, AWS puede pedirla con dos minutos de aviso; ECS enciende otra copia y ningún trabajo se pierde, pero una web
puede quedar fuera un momento. Antes de abrir a mucha gente, `Ahorro=no`.

Es una estimación con precios de lista de `us-east-2`; confírmala en la calculadora de AWS antes de crear nada. Sube
con el tráfico. El correo cuesta 0,10 USD por cada mil. Base en dos zonas: unos 14 USD más. El presupuesto de
`clover-cuenta` avisa al 50, 80 y 100 % de 130 USD; **avisa, no apaga**.

## Paso a paso

Los comandos se corren en PowerShell desde la raíz del repositorio. Cambia lo que está en MAYÚSCULAS.

### 1. La cuenta (tú)

La cuenta es del [AWS nuevo](https://docs.aws.amazon.com/accounts/latest/reference/sign-up-for-aws.html): no tiene usuario
raíz ni usuarios de IAM. Se entra con el AWS Builder ID, y AWS pone reglas que no se pueden quitar, como la región.

1. En [AWS Settings](https://settings.aws.com) activa el segundo factor de tu AWS Builder ID.
2. Ahí mismo, *Billing → Upgrade*: pasa al plan pago. Los créditos se siguen gastando primero, y **no se puede
   devolver**. Con el plan gratis no se puede comprar el dominio en Route 53, y al acabarse los créditos o los seis
   meses la cuenta se cierra.
3. No pongas *spend limit* cuando haya gente de verdad: al llegar al tope, AWS detiene el proyecto.
4. En tu computador, `aws login`: abre el navegador, eliges el proyecto y queda conectado hasta 12 horas.

```powershell
aws login --profile clover --region us-east-2
```

```powershell
$env:AWS_PROFILE = "clover"; $env:AWS_REGION = "us-east-2"; aws sts get-caller-identity
```

### 2. El dominio y el certificado (tú)

1. Compra el dominio. Si el DNS queda en Route 53, crea la zona y guarda su Id: los registros se crean solos. Si
   queda en Cloudflare, los registros se copian a mano y van con la nube **gris** (solo DNS).
2. En *Certificate Manager*, **región us-east-1**, pide un certificado público para `DOMINIO` y `*.DOMINIO`, con
   validación por DNS. Crea el registro que muestra y espera a que diga *Issued*. Guarda su ARN.

### 3. Cuenta y base

El sujeto de GitHub lleva los números del dueño y del repositorio, porque se creó después del 15/07/2026:

```powershell
aws cloudformation deploy --stack-name clover-cuenta --template-file infra/aws/plantillas/10-cuenta.yaml --capabilities CAPABILITY_NAMED_IAM --parameter-overrides CorreoAlertas=TU_CORREO "SujetoGitHub=repo:Palomo-dev@174207357/clover@1479797002:environment:produccion"
```

Confirma el enlace que llega al correo: sin eso no llegan las alarmas.

En una cuenta nueva faltan los permisos internos de cuatro servicios. Sin ellos la base falla con «Unable to assume the
service linked role». Si alguno ya existe, dice *has been taken*: está bien.

```powershell
foreach ($s in 'ecs','rds','elasticloadbalancing','ecs.application-autoscaling') { aws iam create-service-linked-role --aws-service-name "$s.amazonaws.com" }
```

La plantilla de la base necesita la lista de direcciones de CloudFront. Compara este valor con el que trae por defecto
y, si es distinto, pásalo como `ListaCloudFront`:

```powershell
aws ec2 describe-managed-prefix-lists --filters Name=prefix-list-name,Values=com.amazonaws.global.cloudfront.origin-facing --query "PrefixLists[0].PrefixListId" --output text
```

```powershell
aws cloudformation deploy --stack-name clover-base --template-file infra/aws/plantillas/20-base.yaml --capabilities CAPABILITY_NAMED_IAM
```

### 4. Correo

```powershell
aws cloudformation deploy --stack-name clover-correo --template-file infra/aws/plantillas/25-correo.yaml --parameter-overrides Dominio=DOMINIO ZonaRoute53=ID_DE_LA_ZONA
```

Sin Route 53, quita `ZonaRoute53` y copia los seis registros que salen en *Outputs*. Después, en SES → *Account
dashboard*, pide *Production access*: explica que son códigos de ingreso y avisos que la persona pidió, no publicidad,
y cómo se tratan los rebotes. Mientras no lo aprueben, SES solo envía a correos verificados allí.

### 5. Entrada

Primero el cortafuegos. Devuelve su ARN, que va en el comando siguiente:

```powershell
aws wafv2 create-web-acl --region us-east-1 --cli-binary-format raw-in-base64-out --cli-input-json file://infra/aws/cortafuegos.json --query Summary.ARN --output text
```

```powershell
aws cloudformation deploy --stack-name clover-entrada --template-file infra/aws/plantillas/30-entrada.yaml --parameter-overrides Dominio=DOMINIO CertificadoArn=ARN_DEL_CERTIFICADO CortafuegosArn=ARN_DEL_CORTAFUEGOS ZonaRoute53=ID_DE_LA_ZONA
```

Tarda unos 15 minutos. Sin Route 53, apunta `DOMINIO`, `www`, `rifadores`, `panel` y `api` a *DireccionCloudFront*.
Hasta el primer despliegue responden 503: es normal.

### 6. GitHub

1. *Settings → Environments → New*: `produccion`. En *Deployment branches* deja solo `main`, y ponte como
   *Required reviewer*: ningún despliegue sale sin tu clic.
2. En ese entorno, como **variables** (ninguna es secreta): `DOMINIO`, `ECR_REGISTRO`, `AWS_ROL_DESPLIEGUE` y
   `AWS_ROL_CLOUDFORMATION`. Las tres últimas salen en los *Outputs* de `clover-cuenta`.
3. El flujo ya está en `.github/workflows/desplegar.yml`. Si cambias `infra/aws/github/desplegar.yml`, cópialo otra vez.
4. *Actions → Desplegar → Run workflow*. Construye, migra la base y enciende los servicios.

Cuando la API ya responda, conecta los rebotes (ella confirma la suscripción sola):

```powershell
aws cloudformation deploy --stack-name clover-correo --template-file infra/aws/plantillas/25-correo.yaml --parameter-overrides ConectarAvisos=si
```

### 7. La primera persona del panel

Al panel se entra con usuario, contraseña y un código al correo. La primera cuenta se crea desde una consola que se
abre solo para eso. En la consola de AWS abre **CloudShell** (ya trae lo necesario) y pega:

```bash
exporta() { aws cloudformation list-exports --query "Exports[?Name=='$1'].Value" --output text; }
RED="awsvpcConfiguration={subnets=[$(exporta clover-subredes-publicas)],securityGroups=[$(exporta clover-grupo-api)],assignPublicIp=ENABLED}"
TAREA=$(aws ecs run-task --cluster clover --launch-type FARGATE --task-definition clover-api --enable-execute-command --network-configuration "$RED" --query 'tasks[0].taskArn' --output text)
aws ecs wait tasks-running --cluster clover --tasks "$TAREA"
aws ecs execute-command --cluster clover --task "$TAREA" --container api --interactive --command "/bin/sh"
```

Adentro (la contraseña se pide sin mostrarla, no va en el comando):

```bash
cd /app
python -m app.modulos.piloto.arranque cli probar-correo TU_CORREO
python -m app.modulos.piloto.arranque cli crear-admin --correo TU_CORREO --nombres NOMBRE --apellidos APELLIDO
python -m app.modulos.piloto.arranque cli contrasena --correo TU_CORREO --usuario-panel USUARIO
exit
```

Y al salir, cierra esa tarea: `aws ecs stop-task --cluster clover --task "$TAREA"`. Repítelo con una segunda persona:
los pasos de dinero piden dos.

## Comprobar después del primer despliegue ⚠

- [ ] Las cuatro direcciones abren y `https://www.DOMINIO` pasa a `https://DOMINIO`.
- [ ] `https://api.DOMINIO/ensayo/buzon` y `https://api.DOMINIO/docs` responden 404.
- [ ] Llega el código al correo, a Gmail y a Outlook, y no cae en no deseados.
- [ ] Subir una foto, un PDF y un video desde el celular, y volver a verlos.
- [ ] El chat recibe un mensaje sin recargar y sigue vivo a los 3 minutos.
- [ ] **La IP de cada persona.** Es lo único del límite que no se pudo ensayar: depende de la dirección con la que
      CloudFront entra a la red. Con PowerShell 7:

```powershell
1..35 | ForEach-Object { (Invoke-WebRequest -Uri https://api.DOMINIO/acceso/codigos -Method Post -ContentType 'application/json' -Body "{`"canal`":`"correo`",`"destino`":`"limite$_@ejemplo.com`"}" -Headers @{ 'X-Forwarded-For' = "203.0.113.$_" } -SkipHttpErrorCheck).StatusCode }
```

  Las últimas deben dar `429`. En ese mismo minuto pide un código desde un celular **con datos móviles**: debe
  funcionar. Si no hay 429, se está creyendo la cabecera falsa; si el celular también queda bloqueado, todas las
  personas comparten cupo. En los dos casos se corrige `CLOVER_PROXIES_CONFIABLES` en `40-tarea-api.yaml`.

- [ ] Restaurar una copia de la base (abajo) antes de invitar gente.

## El día a día

- **Desplegar:** *Run workflow*. Si la versión nueva no arranca sana, ECS deja la anterior.
- **Volver atrás:** *Run workflow* con `volver_a` = el commit anterior. No deshace migraciones: si la nueva borró o
  cambió una columna que el código viejo usa, hay que corregir hacia adelante.
- **Cambiar un ajuste** (tamaño, invitados…): el parámetro se cambia una vez en la pila y los despliegues lo conservan:

```powershell
aws cloudformation deploy --stack-name clover-tarea-api --template-file infra/aws/plantillas/40-tarea-api.yaml --parameter-overrides Memoria=2048
```

  Después corre *Desplegar* para que los servicios tomen la tarea nueva.
- **Registros:** CloudWatch → `/clover/api` y `/clover/web`. **Alarmas:** llegan al correo del paso 3.
- **Trabajos automáticos** (cerrar ventas, sorteos, avisos, correos, videos): servicio `trabajos`, una sola copia. Si se
  quedan callados 10 minutos llega la alarma `clover-trabajos-detenidos`; si uno rápido se queda pegado 5 minutos, ECS lo
  reinicia solo. Sus registros están en `/clover/api`, con el nombre `trabajos/…`.
- **Más de 2 copias de la API:** primero sube la base a `db.t4g.small` (cada copia abre hasta 35 conexiones). El límite
  por persona se cuenta en cada copia; el del cortafuegos es común. Al desplegar conviven las copias viejas y las nuevas:
  no lo hagas en medio de un en vivo grande.
- **Un en vivo muy grande (apagado de fábrica):** quien mira puede ir a copias aparte y no quitarle procesador a las
  compras. Medido solo en un computador, no en Amazon (`docs/en-vivo-propio.md`). Necesita la base en `db.t4g.small` y se
  enciende con tiempo, en este orden; para apagarlo, al revés (primero `VivoAparte=no`, después `CopiasVivo=0`):

```powershell
# 1. Crea el destino sin mandarle a nadie. 2. Enciende la copia. 3. Cuando `clover-vivo` esté sano, le manda la gente.
aws cloudformation deploy --stack-name clover-entrada --template-file infra/aws/plantillas/30-entrada.yaml --parameter-overrides VivoAparte=no
aws cloudformation deploy --stack-name clover-servicios --template-file infra/aws/plantillas/50-servicios.yaml --parameter-overrides CopiasVivo=1
aws cloudformation deploy --stack-name clover-entrada --template-file infra/aws/plantillas/30-entrada.yaml --parameter-overrides VivoAparte=si
```

- **Cortafuegos:** por dirección y cada 5 minutos, 300 ingresos, 6.000 pedidos a la API y las páginas, y aparte 60.000 de
  lo que reparte la red (fotos, videos, archivos de las webs y el pulso del en vivo: unas 400 personas mirando desde la
  misma red). Si en `30-entrada.yaml` se guarda una ruta nueva, va también en las dos reglas de `cortafuegos.json`. Para
  aplicar un cambio, pide el `Id` y el `LockToken` y pásalos con el archivo:

```powershell
aws wafv2 list-web-acls --region us-east-1 --scope CLOUDFRONT
aws wafv2 update-web-acl --region us-east-1 --cli-binary-format raw-in-base64-out --id ID --lock-token LOCK_TOKEN --cli-input-json file://infra/aws/cortafuegos.json
```

## El en vivo propio (opcional, apagado de fábrica)

Sin esta parte el en vivo sigue como está. Qué es cada pieza y qué falta medir: `docs/en-vivo-propio.md`.

```
Cámara ─ wss ─► CloudFront ─► balanceador ─► sala ─► mezcla 1 ─► Mux
Cámara ─ video directo (UDP 7882 o TCP 7881) ─► sala ─► mezcla 2 ─► empaque ─► R2 ─► red de Cloudflare ─► la gente
```

- **En Fargate, con dirección pública.** Es igual a lo demás, no hay máquinas que actualizar y apagado vale cero. El video
  de la cámara no puede pasar por el balanceador: entra directo a la sala, cifrado. No hay servidor TURN propio; si una red
  no deja pasar el video, a los dos intentos la API pasa a esa persona a LiveKit.
- **Tope de la cuenta: 12 procesadores de Fargate.** Un en vivo usa 10,5 con `ProcesadorMezcla=4096` y la API 1: no queda
  sitio para desplegar ni para otra copia de la API. Sirve para ensayar. Con público, primero subir el tope o bajar la
  mezcla a 2048 (un en vivo usa 6,5) si el ensayo muestra que alcanza.

### Prepararlo (una vez, no se cobra)

1. **Cloudflare, tú.** En la cuenta donde está `DOMINIO`:
   - R2: dos baldes, `clover-en-vivo` y `clover-en-vivo-estado`. Solo al primero, *Settings → Custom Domains*:
     `video.DOMINIO`. No actives la dirección `r2.dev`.
   - En ese balde, *CORS policy*: orígenes `https://DOMINIO`, `https://rifadores.DOMINIO` y `https://panel.DOMINIO`; métodos
     `GET` y `HEAD`.
   - *Caching → Cache Rules*: nombre igual a `video.DOMINIO` → *Eligible for cache*. En *Edge TTL*, usar el `cache-control`
     del origen, y en *Status code TTL*, de 400 en adelante, *no-store*. En *Browser TTL*, respetar el origen. Sin esta regla
     cada persona le pide el video a R2; sin lo del código, un archivo que todavía no existía queda «no encontrado» 3 minutos.
   - *Caching → Tiered Cache*: *Smart Tiered Cache*.
   - Dos llaves: una de R2, *Object Read & Write* y solo para esos dos baldes; otra de la API, *Zone → Cache Purge* y solo
     para esa zona.
2. **Secretos, tú.** La cuenta no deja crear secretos nuevos, así que van en `clover/mux`, que ya existe: Secrets Manager →
   `clover/mux` → *Edit*, y **agrega** estos campos sin tocar los otros. Los tres primeros los inventas: letras y números al
   azar, 32 o más en los dos secretos.

   | Campo | Qué es |
   | --- | --- |
   | `sala_llave`, `sala_secreto` | El nombre de la llave y el secreto de la sala |
   | `video_llave` | La que usa la API para hablarle al empaque |
   | `r2_llave`, `r2_secreto` | *Access Key ID* y *Secret Access Key* de R2 |
   | `cloudflare_purga` | La llave para borrar de la red lo que se corta |
   | `livekit_url`, `livekit_llave`, `livekit_secreto` | Los de LiveKit, la sala de repuesto. Solo con `UsaLiveKit=si` |

   Lo más fácil: `powershell -ExecutionPolicy Bypass -File infra/aws/llaves-video.ps1`. Pide las tres de Cloudflare,
   toma las de LiveKit de `backend/.env`, inventa las otras tres y las agrega sin tocar las demás. Se puede repetir: Enter deja la que ya estaba.

   Si falta uno, lo que lo usa no arranca. No los pongas en `20-base.yaml`: al aplicarla se borrarían los valores.
3. **Las pilas.** Mira antes los cambios con `--no-execute-changeset`: en la cuenta y en la base solo debe aparecer lo nuevo.
   Si falla con *The security token included in the request is invalid*, CloudFormation no acepta la sesión de `aws login`:
   agrega `--role-arn arn:aws:iam::CUENTA:role/clover-cloudformation-montaje`. Ese rol se creó a mano el 2027-01-01: solo lo
   asume CloudFormation en esta cuenta; tiene `PowerUserAccess` y, en IAM, solo los roles `clover-*` menos él mismo. La pila
   que se aplica con él lo sigue usando: si se borra, pásale otro.

```powershell
aws cloudformation deploy --stack-name clover-cuenta --template-file infra/aws/plantillas/10-cuenta.yaml --capabilities CAPABILITY_NAMED_IAM
aws cloudformation deploy --stack-name clover-base --template-file infra/aws/plantillas/20-base.yaml --capabilities CAPABILITY_NAMED_IAM --tags proyecto=clover
aws cloudformation deploy --stack-name clover-entrada --template-file infra/aws/plantillas/30-entrada.yaml --parameter-overrides Sala=si
```

   Apunta `sala.DOMINIO` a *DireccionCloudFront*, con la nube **gris**.
4. **La imagen.** En GitHub, entorno `produccion`, variable `CON_EMPAQUE` = `si`, y corre *Desplegar*.
5. **El video, apagado:**

```powershell
aws cloudformation deploy --stack-name clover-video --template-file infra/aws/plantillas/60-video.yaml --parameter-overrides Encender=no Dominio=DOMINIO Etiqueta=COMMIT_DESPLEGADO R2Direccion=https://CUENTA.r2.cloudflarestorage.com CloudflareZona=ID_DE_LA_ZONA
```

### Encender

La API, una sola vez, y después *Desplegar*. Va **antes** de encender: con el video prendido no queda sitio en el tope de 12
para cambiar la API. Mientras tanto los en vivos siguen por LiveKit; si no está configurado, no se podría abrir ninguno.

```powershell
aws cloudformation deploy --stack-name clover-tarea-api --template-file infra/aws/plantillas/40-tarea-api.yaml --parameter-overrides UsaVideoPropio=si UsaLiveKit=si
```

El video, cada vez:

```powershell
aws cloudformation deploy --stack-name clover-video --template-file infra/aws/plantillas/60-video.yaml --parameter-overrides Encender=si
```

No despliegues con el video encendido mientras el tope sea de 12.

`VideoPrincipal` queda en `mux`: la gente ve por Mux y lo propio corre al lado. Cambiarlo a `propio` es la última decisión.

### Comprobar ⚠

- [ ] `https://sala.DOMINIO/rtc/validate` responde 401 (pide permiso) y `https://sala.DOMINIO/twirp/x` responde 404.
- [ ] En `/clover/video`, la sala anota su dirección pública y el empaque no dice `faltan_variables`.
- [ ] Un en vivo desde un celular **con datos móviles** y otro con wifi. Ver que la sala es la propia y no la de repuesto:
      en `/clover/api` no debe salir `en_vivo_sala_de_repuesto` ni `en_vivo_cambia_de_sala`.
- [ ] Un trozo (`.m4s`) y la lista (`.m3u8`) de `video.DOMINIO` traen `cf-cache-status: HIT` al pedirlos dos veces seguidas, y
      la lista no se queda vieja más de 4 segundos.
- [ ] CloudWatch → ECS → `mezcla`: procesador máximo. Menos de 40 % permite bajar a 2048.
- [ ] Terminar uno y ver la grabación. Cortar otro desde el panel y ver que el enlace deja de abrir en 10 segundos.

### Apagar

```powershell
aws cloudformation deploy --stack-name clover-video --template-file infra/aws/plantillas/60-video.yaml --parameter-overrides Encender=no
```

Con LiveKit configurado (`UsaLiveKit=si`) no hay que tocar la API: los en vivos salen por allá mientras esto esté apagado. Sin
LiveKit no habría en vivos: antes, `UsaVideoPropio=no` y *Desplegar*. Apagar en pleno en vivo lo corta; espera unos minutos
después del último para que se arme la grabación. Lo ya grabado se sigue viendo. A las 6 horas de encendido llega un aviso.

### Cuánto cuesta

Encendido: **0,43 USD la hora** con la mezcla en 4096, o 0,28 con 2048, haya o no en vivo. Apagado, cero. Todo el mes
encendido serían 317 o 202.

| Al mes, en USD | Ensayo de 2 horas | 20 en vivos de 30 min · 100 personas | 1.000 personas | 10.000 personas |
| --- | --- | --- | --- | --- |
| Amazon, encendido 1 hora por en vivo (4096) | 0,87 | 8,70 | 8,70 | 8,70 |
| R2: guardar (primer mes; al año, 3,60) | 0 | 0,13 | 0,13 | 0,13 |
| R2 y Cloudflare: repartir | 0 | 0 | 0 | 0 |
| Mux al lado: recibir y guardar | 3,00 | 16,44 | 16,44 | 16,44 |
| **Total** | **≈ 4** | **≈ 25** | **≈ 25** | **≈ 25** |
| Lo mismo solo con Mux | 3 | 16 | 416 | 4.130 |

- La última fila y el ahorro cuentan solo con `VideoPrincipal=propio`. Con `mux` se paga lo de Mux y además lo de Amazon.
- Si parte de la gente cae al respaldo, Mux cobra esos minutos después de 100.000 al mes: con 10.000 personas, un 5 % son 160.
- **Sin la regla de Cloudflare**, 10.000 personas serían unos 540 millones de lecturas a R2: 190 USD.
- Salida de Amazon hacia R2, Mux y las cámaras: unos 4 GB por hora (estimado), dentro de los 100 GB gratis si lo demás no los
  gasta; si no, 0,09 por GB. No incluye lo que esa gente le pide a la API ni LiveKit.
- Precios del 2027-01-01, sin impuestos: [Fargate ARM en Ohio](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonECS/current/us-east-2/index.json)
  0,03238 por procesador y 0,00356 por GB cada hora;
  [dirección pública](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonVPC/current/us-east-2/index.json) 0,005 por hora;
  [R2](https://developers.cloudflare.com/r2/pricing/) 0,0185 por GB al mes, 4,50 y 0,36 por millón de escrituras y lecturas,
  con 10 GB, 1 millón y 10 millones gratis; [Mux](https://www.mux.com/docs/pricing/video) 720p *plus*: 0,025 por minuto
  recibido, 0,0024 por minuto guardado y 0,0008 por minuto visto.
- Antes de abrirlo a mucha gente, pedir a Cloudflare por escrito que acepta video en vivo de un sitio de rifas desde R2. Sus
  [condiciones](https://www.cloudflare.com/service-specific-terms-application-services/) piden un servicio pago de su
  plataforma para repartir video, y no nombran a R2.

## La copia de ensayo

Otro Clover en `ensayo.DOMINIO`, con sus cuentas, su base y sus archivos, para ensayar y medir sin meter datos inventados
en el de verdad. Comparte con producción el balanceador, el servidor de la base, los secretos, y la sala y el empaque del en
vivo. SMS, avisos al celular, pagos y asistente son simulados; el correo es de verdad y solo sale para los invitados.

### Montarla (una vez)

1. **Certificado, tú.** ACM en `us-east-1`, para `ensayo.DOMINIO` y `*.ensayo.DOMINIO`. Se valida en Cloudflare.
2. **Las imágenes.** *Ensayo*, en GitHub: construye la API y las webs de la copia. No publica nada en producción.
3. **La pila, apagada:**

```powershell
$de = { param($r) aws cloudformation describe-stack-resource --stack-name clover-entrada --logical-resource-id $r --query StackResourceDetail.PhysicalResourceId --output text }
$balanceador = & $de Balanceador
$dns = aws elbv2 describe-load-balancers --load-balancer-arns $balanceador --query "LoadBalancers[0].DNSName" --output text
aws cloudformation deploy --stack-name clover-ensayo --template-file infra/aws/plantillas/70-ensayo.yaml --tags proyecto=clover-ensayo --parameter-overrides Encender=no Etiqueta=COMMIT Dominio=ensayo.DOMINIO DominioProduccion=DOMINIO CertificadoArn=EL_DEL_PASO_1 CortafuegosArn=EL_DE_PRODUCCION EscuchaArn=$(& $de Escucha) BalanceadorDns=$dns OrigenVpcId=$(& $de Origen) CopiaEstaticosId=$(& $de CopiaEstaticos) CopiaMediosId=$(& $de CopiaMedios) CopiaPulsoId=$(& $de CopiaPulso) UsaLiveKit=EL_DE_CLOVER-TAREA-API
```

4. **Cloudflare, tú.** `ensayo`, `api.ensayo`, `rifadores.ensayo` y `panel.ensayo` a *DireccionCloudFront*, con la nube **gris**.
   Y en la *CORS policy* del balde `clover-en-vivo`, agrega `https://ensayo.DOMINIO`, `https://rifadores.ensayo.DOMINIO` y
   `https://panel.ensayo.DOMINIO`.
5. **La base.** Crea `clover_ensayo`, un rifador verificado con su rifa `RF-00101` en venta, una compradora y dos personas
   del panel. Todos los códigos llegan al correo que pongas: las otras cuentas usan un alias del mismo buzón
   (`nombre+comprador@`, `nombre+panel1@`, `nombre+panel2@`). Gmail los recibe; si el tuyo no, mira las variables del guion.

```powershell
$c = "$env:LOCALAPPDATA\clover-ensayo"
cd backend; .venv\Scripts\python -m scripts.preparar_ensayo llave $c; cd ..
function Preparar($opcion) {
  $orden = @("python", "-m", "scripts.preparar_ensayo") + @($opcion | Where-Object { $_ })
  $ambiente = @(@{ name = "CLOVER_PREPARA_LLAVE"; value = [IO.File]::ReadAllText("$c\publica.txt") }, @{ name = "CLOVER_PREPARA_CORREO_RIFADOR"; value = "TU_CORREO" })
  $cambios = @{ containerOverrides = @(@{ name = "api"; command = $orden; environment = $ambiente }) } | ConvertTo-Json -Depth 5
  [IO.File]::WriteAllText("$c\tarea.json", $cambios)
  $valor = { param($n) aws cloudformation list-exports --query "Exports[?Name=='$n'].Value" --output text }
  $red = "awsvpcConfiguration={subnets=[$(& $valor clover-subredes-publicas)],securityGroups=[$(& $valor clover-grupo-api)],assignPublicIp=ENABLED}"
  $tarea = aws cloudformation describe-stacks --stack-name clover-ensayo --query "Stacks[0].Outputs[?OutputKey=='TareaApiArn'].OutputValue" --output text
  $arn = aws ecs run-task --cluster clover --task-definition $tarea --capacity-provider-strategy "capacityProvider=FARGATE_SPOT,weight=1" --network-configuration $red --overrides "file://$c\tarea.json" --query "tasks[0].taskArn" --output text
  aws ecs wait tasks-stopped --cluster clover --tasks $arn
  $registro = aws logs get-log-events --log-group-name /clover/ensayo --log-stream-name "api/api/$($arn.Split('/')[-1])" --query "events[].message" --output text
  Push-Location backend; $registro | .venv\Scripts\python -m scripts.preparar_ensayo abrir $c; Pop-Location
}
Preparar
```

   Las contraseñas del panel quedan en `panel.txt`, en esa carpeta. En el registro de Amazon solo queda una línea cerrada que
   abre la llave de tu computador. `Preparar --reiniciar`, con la copia apagada, borra todo y la deja como nueva.

### Prender, medir y apagar

```powershell
aws cloudformation deploy --stack-name clover-ensayo --template-file infra/aws/plantillas/70-ensayo.yaml --parameter-overrides Encender=si
Preparar --sesiones
$env:CLOVER_DOMINIO = "ensayo.DOMINIO"; $env:CLOVER_SALA = "sala.DOMINIO"; $env:CLOVER_RIFA = "RF-00101"
$env:CLOVER_SESION_RIFADOR = "$c\rifador.sesion"; $env:CLOVER_SESION_PANEL = "$c\panel.sesion"; $env:CLOVER_SESION_REVISOR = "$c\revisor.sesion"
```

Con eso corre `video/pruebas/medir_internet.py`. Las sesiones del panel se cierran a los 15 minutos sin uso, y la del rifador si
alguien ingresa con esa cuenta: se piden otra vez. Para medir el en vivo también hay que encender `clover-video`.

- **No midas durante un en vivo de verdad.** La sala es una sola y solo cabe uno: la copia nunca le quita el cupo, pero si ya
  lo tiene, el de verdad sale solo por Mux o por LiveKit hasta que la copia termine.
- No la prendas con producción en dos copias de la API: no caben las conexiones de la base.
- Si la copia falla mucho, puede sonar la alarma `clover-fallas-5xx`: el balanceador es el mismo.

Para apagarla, lo mismo con `Encender=no`. La base y los archivos quedan.

Para pasarla a un commit nuevo: *Ensayo*, `Encender=no Etiqueta=COMMIT`, `Preparar` (migra) y `Encender=si`.

Para medir un cambio del empaque antes de publicarlo, `clover-video` con `Etiqueta=ensayo-COMMIT`. Es el mismo de producción:
hazlo sin nadie al aire, y al terminar devuélvele la etiqueta que tenía.

### Borrarla

Apágala, corre `Preparar --vaciar` y después:

```powershell
aws s3 rm s3://BALDE/clover/ensayo/ --recursive
aws cloudformation delete-stack --stack-name clover-ensayo
```

Faltan el certificado, los cuatro nombres de Cloudflare y los tres orígenes del balde. La base `clover_ensayo` queda vacía
(unos 8 MB): el guion no borra bases. Las imágenes `ensayo-…` salen solas al llegar a 15.

### Cuánto cuesta

Prendida, unos **0,06 USD la hora**: 2,75 procesadores y 5,5 GB en Fargate Spot (≈ 0,033, calculado con 70 % de descuento; el
precio cambia) y cinco direcciones públicas (0,025). Apagada, cero, salvo centavos por las imágenes. El en vivo propio va
aparte: 0,43 la hora.

## Recuperar la base

Se puede volver a cualquier segundo de los últimos 14 días. Nunca se pisa la base actual: se crea otra al lado.

```powershell
aws rds restore-db-instance-to-point-in-time --source-db-instance-identifier clover --target-db-instance-identifier clover-recuperada --restore-time 2026-12-31T15:00:00Z --db-subnet-group-name GRUPO_DE_SUBREDES --vpc-security-group-ids GRUPO_DE_LA_BASE --db-parameter-group-name AJUSTES --no-publicly-accessible
```

Los tres nombres se ven en RDS → `clover` → *Connectivity* y *Configuration*. Si solo era un ensayo, compruébala y
bórrala. Si es de verdad: apaga los servicios, renombra `clover` a `clover-danada` y `clover-recuperada` a `clover` (así
conserva la dirección que usa la API) y vuelve a encender. Los archivos borrados se recuperan 30 días por versiones en S3.

## Pasar la base a PostgreSQL 18

`VersionBase` dice la versión; mientras no se cambie, la base sigue igual. La base se apaga unos minutos y **no hay vuelta
atrás**: volver a la 16 es restaurar una copia. Por eso, antes:

- [ ] Restaurar una copia de verdad (paso anterior) y pasar esa copia a la 18. Si la organización de AWS no deja
      restaurar, no seguir: tampoco habría cómo devolverse.
- [ ] Elegir una hora sin sorteos ni en vivo.

Después, con una copia manual recién hecha, mirar el cambio (`--no-execute-changeset`) y aplicarlo:

```powershell
aws cloudformation deploy --stack-name clover-base --template-file infra/aws/plantillas/20-base.yaml --capabilities CAPABILITY_NAMED_IAM --tags proyecto=clover --parameter-overrides VersionBase=18
```

Al terminar, comprobar `https://api.DOMINIO/entorno`, entrar, comprar un boleto de prueba y mirar el panel.

## Pausar o cerrar

- **Pausar:** borra solo la pila `clover-servicios`. La base, los archivos y el correo quedan; se vuelve con *Desplegar*.
  El balanceador, la base y el cortafuegos se siguen cobrando.
- **Cerrar:** es definitivo; hablarlo antes. La base y el balanceador tienen protección contra borrado, y los archivos y
  una copia final de la base se conservan.

## Antes de cobrar dinero real

Con `Entorno=ensayo` los pagos, la identidad y el banco son simulados. Pasar a `Entorno=produccion` no basta:

- **Sin esto la API no arranca:** `Sellador=opentimestamps` y el asistente real (`UsaAsistente=si` en `clover-base` y en
  `clover-tarea-api`, con su llave pegada en Secrets Manager → `clover/asistente`).
- **Para pagar con Wompi en pruebas (no cobra):** en Secrets Manager → `clover/mensajes` (la cuenta no deja crear otro
  secreto), agregar sin borrar las demás `wompi_llave_publica`, `wompi_llave_privada`, `wompi_secreto_eventos` y
  `wompi_secreto_integridad`, con las llaves de pruebas; luego `UsaWompi=si` en `clover-tarea-api`. Si falta una, la tarea
  no arranca. En Wompi, ambiente de pruebas, la URL de eventos es `https://<la API>/pasarela/notificaciones`. Mientras
  `Entorno=ensayo`, el servidor no acepta las llaves de producción.
- **Para pagar con Mercado Pago en pruebas (no cobra):** en el mismo secreto, agregar sin borrar las demás
  `mercadopago_llave_publica` (Public Key), `mercadopago_llave_privada` (Access Token) y `mercadopago_secreto_avisos` (la
  clave secreta de los Webhooks), con las credenciales de prueba; luego `UsaMercadoPago=si` en `clover-tarea-api`. Si falta
  una, la tarea no arranca. En Mercado Pago → Tus integraciones → la aplicación → Webhooks, la URL es
  `https://<la API>/pasarela/notificaciones`, con los eventos «Pagos» y «Contracargos». Con Wompi también encendido, de
  cada cuatro pagos nuevos tres van a Mercado Pago. Mientras `Entorno=ensayo`, el servidor no cobra con la llave de una
  cuenta de verdad: responde 503.
- **Para cobrar con llave Bre-B:** ningún banco está listo hasta cargar su formato con un correo real
  (`python -m scripts.revisar_correo_banco correo.eml` dice lo que falta). Después:
  1. `RecibirAvisosBanco=si` en `clover-correo` (la región tiene que recibir correo en SES). Sin Route 53, copia el registro
     de *RegistroMxAvisosBanco*. El MX es de `avisos.DOMINIO`: el correo del dominio principal no cambia.
  2. Activar la regla; CloudFormation no lo hace. Solo puede haber un conjunto activo por región, así que mira antes que no
     haya otro: `aws ses describe-active-receipt-rule-set`, y luego
     `aws ses set-active-receipt-rule-set --rule-set-name clover-recibir`.
  3. `UsaLlaveBreb=si` en `clover-tarea-api`.
  4. En el panel, Finanzas → Pagos con llave: la llave (la aprueba otra persona), el correo del banco (código de Gmail,
     prueba de $ 1.000 y otra aprobación) y, al final, prenderla en Ajustes.

  Los correos quedan en un balde privado aparte y se borran a los 30 días. Para apagar: primero en el panel; luego
  `aws ses set-active-receipt-rule-set` sin nombre deja de recibir.
- **Para el botón de Bancolombia:** con Mercado Pago encendido, se prende en el mismo sitio del panel.
- **Para transmitir los sorteos con Mux:** `UsaMux=si` en `clover-base`; llenar los cinco valores de Secrets Manager →
  `clover/mux`; luego `UsaMux=si` en `clover-tarea-api`. En Mux, el aviso (webhook) apunta a
  `https://<la API>/transmisiones/avisos/mux` y su secreto de firma es `secreto_avisos`. Producción exige un plan de pago:
  la señal gratis se corta a los 5 minutos.
- **Para el en vivo de los rifadores:** con Mux ya encendido, llenar los tres valores de LiveKit en Secrets Manager →
  `clover/mux` (con `llaves-video.ps1`); luego `UsaLiveKit=si` en `clover-tarea-api`.
- **Para los SMS y los avisos al celular:** `UsaMensajes=si` en `clover-base`; llenar en Secrets Manager →
  `clover/mensajes` lo que se use; luego, en `clover-tarea-api`, `UsaMensajes=si`, `Push=expo` y `Sms=infobip` con su
  `InfobipUrl` (o `Sms=twilio` con `TwilioCuenta`, `TwilioLlave` y `TwilioRemitente`). Expo no necesita llave, salvo que
  se encienda allá la seguridad reforzada.
- **Para las notificaciones de las dos webs:** `UsaAvisosWeb=si` en `clover-base` y luego en `clover-tarea-api`. La llave la
  genera Amazon (`clover/avisos-web`, 0,40 USD al mes) y no hay que llenar nada.
- **Sin esto arranca, pero esas partes responden «no configurado»:** pasarela que acepte rifas, por escrito (Wompi las
  excluye); verificación de identidad; banco para los premios; número aleatorio real si hay sorteos sin lotería. Cada
  una hay que programarla cuando se escoja el proveedor.
- Textos legales y autorización de datos revisados por abogado; respuesta sobre si los datos pueden estar fuera de
  Colombia (AWS no tiene región en el país).
- Base en dos zonas (`BaseEnDosZonas=si`) y una segunda persona con todos los permisos.
