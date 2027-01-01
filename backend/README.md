# Clover · backend

API de Clover, la plataforma de rifas legales en Colombia. Un solo backend para las apps de
compradores y rifadores (móvil y web) y el panel de administración. Esta versión corre en **modo
ensayo**: ninguna compra es real, la pasarela, el operador, el proveedor de identidad y los mensajes
son simulados.

- Arquitectura, contratos entre módulos y reglas: [docs/arquitectura.md](../docs/arquitectura.md)
- Qué quedó hecho, endpoints por pantalla y supuestos: [docs/ENTREGA-backend.md](../docs/ENTREGA-backend.md)
- Contrato para las apps y sus cambios: [docs/api/](../docs/api/) (`openapi.json`, `ESTADO.md`, `CAMBIOS.md`, `ERRORES.md`)

## Lo que necesitas

- Python 3.12, Docker con Compose. Nada más se instala de forma global.
- El puerto 55432 libre en tu equipo (la base de Clover no usa el 5432, que suele estar ocupado).

## Levantarlo desde cero (PowerShell, dentro de `backend\`)

1. Configuración:

```powershell
Copy-Item .env.example .env
```

2. Base de datos (PostgreSQL 18 en el puerto 55432 del anfitrión; crea también la base de pruebas):

```powershell
docker compose up -d db
```

3. Entorno virtual y dependencias (quedan en `backend\.venv`):

```powershell
py -3.12 -m venv .venv
```

```powershell
.\.venv\Scripts\python -m pip install -r requirements-dev.txt
```

4. Migraciones (crea las tablas y siembra parámetros y loterías):

```powershell
.\.venv\Scripts\python -m scripts.migrar
```

5. Datos de ejemplo (Motos del Valle S.A.S., la Moto Yamaha MT-03 2027 con 640 boletos vendidos,
   Laura Restrepo y su boleto 0427, el equipo del panel):

```powershell
.\.venv\Scripts\python -m scripts.sembrar
```

   Para borrar todo y volver a la historia inicial: `.\.venv\Scripts\python -m scripts.sembrar --reiniciar`.
   Borra y recrea el esquema. Solo funciona con una base de este computador, nunca en producción ni con la API en internet.

6. Arrancar la API:

```powershell
.\.venv\Scripts\uvicorn app.main:app --host 0.0.0.0 --port 8000
```

   En ensayo la API queda visible en la red local (p. ej. `http://192.168.80.13:8000`), para probar las apps
   desde un teléfono en la misma Wi-Fi; en producción `/ensayo/*` no existe aunque escuche en la red (404 y fuera
   del OpenAPI). Para el navegador del teléfono, agrega su origen a `CLOVER_CORS_ORIGENES`
   (p. ej. `http://192.168.80.13:3000`). Solo en tu equipo: `--host 127.0.0.1`.

   Documentación interactiva (OpenAPI): <http://127.0.0.1:8000/docs>.
   Entorno y banda de ensayo: <http://127.0.0.1:8000/entorno>.

7. Con la API corriendo, en otra terminal, el recorrido completo (rifador crea y publica; comprador
   reserva, paga y recibe su boleto; se cierra, se sortea y se liquida):

```powershell
.\.venv\Scripts\python scripts\recorrido_ensayo.py
```

## Pruebas y lint

Las pruebas usan la base `clover_test` (la crea el contenedor la primera vez) y la vacían en cada caso.

```powershell
.\.venv\Scripts\python -m pytest
```

```powershell
.\.venv\Scripts\ruff check app tests scripts
```

En GitHub, `.github/workflows/backend.yml` corre lo mismo en cada solicitud de cambios, con PostgreSQL 18 y la suite repartida en 8 partes
(`scripts/repartir_pruebas.py`). No despliega ni usa secretos.

## Cómo se entra en ensayo

**Apps de compradores y rifadores:** no hay contraseñas. Pide un código con `POST /acceso/codigos` (correo o
celular), léelo en el buzón simulado `GET /ensayo/buzon?destino=...` y entra con `POST /acceso/sesiones`
(`app` = `compradores` o `rifadores`). La respuesta trae el token para `Authorization: Bearer ...`.

**Panel (A1):** usuario y contraseña → código al correo → sesión. `POST /acceso/panel/ingreso`
`{usuario, contrasena}` y luego `POST /acceso/panel/segundo-factor` `{intento, codigo}` (el código está en el
buzón simulado). Las contraseñas **ficticias** de ensayo están en `credenciales-ensayo.example.env`. La sesión
se cierra a los 15 minutos sin actividad. En ensayo también sirve el ingreso solo con código (`app: "panel"`).

| Quién | Usuario del panel | Correo | Rol |
| --- | --- | --- | --- |
| Andrea Gómez | agomez | andrea.gomez@clover.example | operaciones |
| Julián Torres | jtorres | julian.torres@clover.example | operaciones |
| Camila Ríos | crios | camila.rios@clover.example | finanzas |
| Santiago Mejía | smejia | santiago.mejia@clover.example | moderación |
| Valentina Ortiz | vortiz | valentina.ortiz@clover.example | cumplimiento |
| Daniel Cárdenas | dcardenas | daniel.cardenas@clover.example | superadministrador |
| Usuario de la autoridad | fiscal.01 | fiscal.01@autoridad.example | fiscalización (solo lectura) |
| Motos del Valle S.A.S. | — | andres.gomez@ejemplo.com | rifador |
| Laura Restrepo | — | laura@ejemplo.com | compradora |

Los permisos de cada rol son la matriz de A11 (`GET /admin/permisos`).

**Casos pendientes para el panel** (2 por cola, sin tocar lo demás):

```powershell
.\.venv\Scripts\python -m scripts.sembrar --pendientes
```

**Solo el equipo del panel** (roles y contraseñas, aditivo):

```powershell
.\.venv\Scripts\python -m scripts.sembrar --equipo
```

**Regenerar el contrato** (`docs/api/openapi.json`, `ESTADO.md`, `ERRORES.md`):

```powershell
.\.venv\Scripts\python -m scripts.exportar_contrato
```

## Registro del jugador (Coljuegos 2025 §3.3.2.1)

Antes de la primera compra la persona completa su registro (`/cuenta/jugador`): puede escanear su documento
(lector simulado en ensayo), revisar y confirmar; cada dato guarda su origen y la confirmación vale 12 meses. La
reserva y el pago llevan la ubicación (obligatoria en producción). Un ingreso nuevo cierra la sesión anterior.
Municipios: DIVIPOLA del DANE en `app/modulos/jugadores/datos/` (fuente en `FUENTE.md`); los límites oficiales del
MGN se cargan con `python -m scripts.cargar_limites_municipios <archivo.geojson> --fuente "…"`.

`CLOVER_REGISTRO_JUGADOR_EXIGIDO=false` apaga la exigencia antes de comprar (solo fuera de producción; el pago queda
marcado). `CLOVER_UBICACION_COMPRA_OBLIGATORIA` fuerza la ubicación (vacío = sí en producción, no fuera).

## API en internet (piloto cerrado)

La API se considera **en internet** si `CLOVER_NOTIFICADOR=correo` (correo real), `CLOVER_ALMACEN=s3` (balde
externo) o `CLOVER_EN_INTERNET=true`. Entonces, fuera de producción: `/ensayo/buzon` no existe (404), el resto de
`/ensayo/*` exige sesión con el permiso `ensayo.herramientas` (superadministrador), la pasarela simulada **aprueba
sola** cada pago a los `pasarela_simulada_aprobacion_segundos` (decisión D1-a; el panel puede seguir probando
rechazos), al panel se entra solo con contraseña y código, el ingreso por celular se apaga
(`GET /entorno` → `ingreso_celular: false`) y `/docs` y `/openapi.json` se apagan. En este equipo (ensayo, buzón
simulado, disco local) todo sigue como antes. En producción `/ensayo/*` no existe. Siempre: cabeceras de seguridad
y cuerpos de máximo 1 MB (salvo `POST /archivos`).

Contraseña del panel para una persona del equipo (la pide sin mostrarla):

```powershell
.venv\Scripts\python -m scripts.contrasena_panel --usuario agomez
```

**Versiones fijas** (`requirements.lock`, producción): se regenera después de cambiar `requirements.txt` y pasar la
suite, con la clausura de dependencias de `requirements.txt` del `.venv` (ver el encabezado del archivo).

## Módulos de extensión (prioridad 3)

Cinco módulos se construyen en paralelo, cada uno con su carpeta, su rama de migraciones, sus bases y su puerto
(8011 a 8015). Reglas, servicios comunes, eventos y proveedores: [docs/backend-modulos.md](../docs/backend-modulos.md).

```powershell
.venv\Scripts\python -m scripts.migrar                          # migra núcleo + módulos activos y siembra el catálogo
.venv\Scripts\python -m scripts.modulo <modulo> pruebas         # pruebas de un módulo en su propia base
.venv\Scripts\python -m scripts.modulo <modulo> api             # su API en su puerto
```

## Herramientas de ensayo (no existen en producción)

| Ruta | Para qué |
| --- | --- |
| `GET /ensayo/buzon?destino=` | Leer los códigos que «se enviaron» |
| `PUT /ensayo/reloj` | Adelantar el reloj para llegar al cierre y al sorteo (administrador) |
| `POST /ensayo/pasarela/{referencia}/resultado` | Decidir el final de un pago: aprobado o rechazado |
| `POST /ensayo/operador/{codigo}/respuesta` | Respuesta del operador simulado a una rifa radicada |

## Variables de entorno

Todas empiezan por `CLOVER_` y están explicadas en `.env.example`. Las más importantes:
`CLOVER_ENTORNO` (`local`, `ensayo`, `produccion`), `CLOVER_DATABASE_URL`, `CLOVER_MODO_OPERADOR`
(en local y ensayo solo `simulado`), `CLOVER_PASARELA_SECRETO` y `CLOVER_SECRETO_APP` (en producción
deben venir de un gestor de secretos; los valores de ejemplo se rechazan al arrancar). También
`CLOVER_BANCO_SECRETO` y `CLOVER_BOVEDA_CLAVES`, que cifra las cuentas bancarias: si se pierde, los
números no se recuperan.

Quién cobra, quién paga y quién manda los mensajes se elige con `CLOVER_PASARELA`, `CLOVER_BANCO`,
`CLOVER_PUSH` y `CLOVER_SMS`. Para agregar un proveedor: su clase en el registro (`pagos/pasarela.py`,
`dinero_entrega/proveedores.py` o `avisos/canales.py`) y su mesa en `tests/proveedores/mesas.py`; con eso
le corren las mismas pruebas que a los demás.

Para saber qué falta antes de salir a producción (dice nombres, nunca valores):

```bash
CLOVER_MODULOS=piloto python -m app.modulos.piloto.cli verificar --produccion
```

Los porcentajes y límites del negocio no son variables de entorno: viven en la tabla `parametros`
con su fuente («ley» o «supuesto») y se consultan en `GET /parametros`.
