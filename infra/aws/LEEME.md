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
- **Para cobrar con Wompi en pruebas:** `UsaWompi=si` en `clover-base`; llenar los cuatro valores de Secrets Manager →
  `clover/wompi` con las llaves de pruebas; luego `UsaWompi=si` en `clover-tarea-api`. En Wompi, la URL de eventos es
  `https://<la API>/pasarela/notificaciones`.
- **Para transmitir los sorteos con Mux:** `UsaMux=si` en `clover-base`; llenar los cinco valores de Secrets Manager →
  `clover/mux`; luego `UsaMux=si` en `clover-tarea-api`. En Mux, el aviso (webhook) apunta a
  `https://<la API>/transmisiones/avisos/mux` y su secreto de firma es `secreto_avisos`. Producción exige un plan de pago:
  la señal gratis se corta a los 5 minutos.
- **Para el en vivo de los rifadores:** con Mux ya encendido, `UsaLiveKit=si` en `clover-base`; llenar los tres valores
  de Secrets Manager → `clover/livekit`; luego `UsaLiveKit=si` en `clover-tarea-api`.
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
