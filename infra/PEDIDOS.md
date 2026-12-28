# Pedidos del piloto a otras sesiones

Sesión que pide: **piloto** (despliegue del piloto cerrado). Cada pedido dice archivo, cambio exacto y por qué.
Nada de esto lo editó esta sesión: son archivos de otros dueños. La directora los reparte.

Estado de referencia: pruebas del módulo `piloto` en `backend/tests/piloto/` (las que dependen de un pedido están
marcadas `xfail` y dicen cuál).

---

## A. Integradora del backend (núcleo)

### N1 · PRIORIDAD — Cerrar las herramientas de ensayo cuando la API está en internet

**Por qué.** Hoy, en `ensayo`:
- `GET /ensayo/buzon?destino=…` devuelve los últimos códigos de ingreso de **cualquier** correo sin pedir sesión
  (`app/modulos/catalogo/rutas.py`, función `buzon`). En internet, cualquiera entra a cualquier cuenta.
- `GET /ensayo/reloj` no pide sesión (`PUT` sí pide `ensayo.reloj`: bien).
- `POST /ensayo/pasarela/{referencia}/resultado` (`app/modulos/pagos/rutas.py`) lo puede llamar el pagador.
- `POST /ensayo/banco/{codigo}/resultado`, `/ensayo/pasarela/devoluciones/…`, `/ensayo/pasarela/contracargos…`,
  `/ensayo/pasarela/corte` (`app/modulos/dinero_entrega/rutas.py`) aceptan **cualquier** sesión: un comprador
  invitado puede dar por transferido un desembolso.
- `POST /ensayo/asistente/mensaje-comprador` acepta cualquier sesión (cuando el asistente se integre).

**Cambio exacto.**

1. `app/core/config.py`, en `Settings`:
   ```python
   notificador: str = Field(default="simulado", pattern="^(simulado|correo)$")

   @property
   def ensayo_en_internet(self) -> bool:
       """Correo real = la API está expuesta: herramientas de ensayo solo para el panel y sin buzón."""
       return self.notificador != "simulado"
   ```
2. `app/main.py`, en `crear_app()`, junto a `_cerrar_herramientas_de_ensayo`:
   ```python
   if not s.permite_herramientas_de_ensayo:
       _cerrar_herramientas_de_ensayo(app)
   elif s.ensayo_en_internet:
       _ensayo_solo_panel(app)
   ```
   con un middleware `_ensayo_solo_panel` que, para rutas `== /ensayo` o que empiecen por `/ensayo/`:
   - `/ensayo/buzon` → `404 NO_ENCONTRADO` siempre (y se quita del OpenAPI, como ya hace
     `_cerrar_herramientas_de_ensayo`);
   - el resto → resuelve el `Authorization: Bearer` con `acceso.servicio.sesion_por_token`; sin sesión `401`;
     sin el permiso nuevo `ensayo.herramientas` (`acceso.permisos.puede`) `403 SIN_PERMISO`.
   Excepción: ver la decisión D1 sobre la pasarela.
3. `app/modulos/acceso/permisos_base.py`: agregar `"ensayo.herramientas"` a `superadministrador` (y por la copia,
   a `administrador`), con su migración de catálogo (fila en `permisos_rol`).
4. En `catalogo/rutas.py`, función `buzon`: además del middleware, negarse si `ensayo_en_internet` (segunda
   barrera, como el resto de las rutas de ensayo).
5. Quitar el `xfail` de `backend/tests/piloto/test_ensayo_cerrado.py` cuando pase (avisar a esta sesión, que es
   la dueña del archivo; o la integradora lo quita al integrar el módulo).

**Prueba que lo comprueba:** `backend/tests/piloto/test_ensayo_cerrado.py` (4 `xfail` hoy:
buzón 404, reloj con sesión, pasarela y banco con permiso del panel).

**D1 · Decisión pendiente (directora / usuario): la pasarela simulada en el piloto.** El encargo pide que el
resultado de la pasarela simulada exija sesión del panel. Pero hoy **así compra un invitado**: la web abre la
pasarela simulada y el mismo comprador pulsa «aprobar». Si solo el panel puede, ningún invitado completa una
compra sin que alguien del equipo la apruebe a mano. Opciones:
- **D1-a (recomendada):** en el piloto la pasarela simulada **aprueba sola** cada pago de compra unos segundos
  después de crearlo (un trabajo del núcleo, con aviso firmado como hoy), y `/ensayo/pasarela/…/resultado` queda
  solo para el panel (para probar rechazos). Cumple el encargo y no frena compras. Requiere un cambio pequeño en
  `pagos` y que las webs muestren «Pago de ensayo aprobado automáticamente» (pedidos W1, M1).
- D1-b: el pagador puede decidir solo **su** pago (como hoy) y todo lo demás de `/ensayo/*` exige panel. Más
  simple, pero se aparta del encargo.
- D1-c: solo el panel, y alguien del equipo aprueba cada compra. Frena el piloto.

### N2 · Elegir el notificador por correo con `CLOVER_NOTIFICADOR`

**Archivo:** `app/modulos/acceso/notificador.py`, función `notificador()`.
```python
def notificador() -> Notificador:
    s = obtener_settings()
    if s.notificador == "correo":
        from app.modulos.acceso.notificador_correo import notificador_correo
        return notificador_correo()
    if s.permite_herramientas_de_ensayo:
        return NotificadorSimulado()
    return NotificadorSinProveedor()
```
**Por qué:** el adaptador real ya está en `app/modulos/acceso/notificador_correo.py` (archivo nuevo, de esta
sesión). Las pruebas del piloto hacen hoy lo mismo con `monkeypatch`. Falla cerrado: sin el módulo `piloto`
activo y con `CLOVER_PILOTO_CERRADO=true`, no sale ningún código.

**Mejora opcional (después):** que `enviar(...)` reciba `tipo="codigo_ingreso" | "aviso"` explícito. Hoy el
adaptador reconoce los códigos por la forma del texto («código … 123456») que fijan `acceso/servicio.py` y
`acceso/panel.py`; si alguien cambia ese texto sin el número de 6 cifras, el código se trataría como aviso (se
encola y sale por el trabajo, sin perderse, pero sin el control de tope de códigos).

### N3 · Elegir el almacén S3 con `CLOVER_ALMACEN`

**Archivo:** `app/modulos/archivos/almacen.py`, función `almacen_actual()`.
```python
def almacen_actual() -> Almacen:
    from app.modulos.archivos.almacen_s3 import almacen_s3, config_almacen
    if config_almacen().usa_s3:
        return almacen_s3()
    if obtener_settings().es_produccion:
        return AlmacenNoConfigurado()
    return AlmacenLocal(CARPETA_ALMACEN)
```
**Por qué:** en Railway el disco del contenedor se borra en cada despliegue; los documentos y videos de los
invitados se perderían. El adaptador (`almacen_s3.py`, nuevo) aplica las mismas validaciones del local (probado
con las mismas rutas y extensiones malas).
**Opcional:** en la descarga de archivos grandes (videos), responder `302` a `AlmacenS3.url_firmada(ruta)` (5 min)
en vez de pasar los bytes por la API.

### N4 · Cabeceras de seguridad en la API

**Archivo:** `app/main.py` (o `app/core/registros.py`): middleware que agregue a toda respuesta
`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`,
`Content-Security-Policy: default-src 'none'; frame-ancestors 'none'` (salvo `/docs`), y fuera de `local`
`Strict-Transport-Security: max-age=31536000; includeSubDomains`. `Cache-Control: no-store` en `/acceso/*`,
`/cuenta/*`, `/usuarios/*` y `/admin/*`.
**Y:** con `ensayo_en_internet`, `docs_url=None` y `openapi_url=None` (o detrás del panel): el contrato completo
no necesita estar público durante el piloto.
**Por qué:** la API va a estar en internet; hoy no manda ninguna de estas cabeceras.

### N5 · Límite de tamaño del cuerpo

**Archivo:** `app/main.py`: middleware que rechace con `413 CUERPO_DEMASIADO_GRANDE` todo cuerpo de más de
1 MB (por `Content-Length` y contando si viene en trozos), salvo `POST /archivos`, que ya tiene sus límites por
propósito. **Por qué:** hoy un JSON gigante se lee entero en memoria antes de validarse. (uvicorn ya queda con
cabeceras de máximo 16 KB y 200 conexiones simultáneas: `app/modulos/piloto/arranque.py`.)

### N6 · Límite por cuenta y compartido (antes de producción, no bloquea el piloto)

**Hecho el 2026-12-28:** las ventanas viven en PostgreSQL (`consultas_recientes`) y las compras cuentan además por
cuenta. Lo de abajo es el pedido original.

`app/core/limites.py` guarda las ventanas en memoria y por IP. Con más de una réplica el cupo se multiplica, y
detrás del proxy de Vercel (web de rifadores) todas las personas comparten IP. Para producción: almacén
compartido (Redis o la base) y límite por cuenta/destino además de por IP.

### N7 · Versiones fijas de dependencias

`backend/requirements.txt` tiene rangos (`fastapi>=0.115,<1`…): cada construcción de la imagen puede traer
versiones nuevas sin probar. Agregar `backend/requirements.lock` (p. ej. `pip freeze` del entorno con el que
pasa la suite) y que el `Dockerfile` instale de ahí (esta sesión cambia el `Dockerfile` cuando exista).
Hoy coinciden con el `.venv` local (fastapi 0.165.0, SQLAlchemy 2.1.9, uvicorn 0.55.0…), pero no está
garantizado. Y pasar `httpx` a `requirements.txt` solo si alguien lo usa en producción (el piloto no lo usa).

### N8 · Integrar el módulo `piloto`

- `app/core/modulos.py`: `PLAZAS["piloto"] = Plaza("pil_", 8016)` (la prueba del marco
  `test_las_tablas_de_cada_modulo_llevan_su_prefijo` busca la plaza; sin ella falla con `KeyError` en `--todo`).
  Bases ya creadas: `clover_piloto` y `clover_test_piloto`.
- `docs/backend-modulos.md` §1: fila 6 `piloto`.
- `app/modulos_integrados.py`: agregar `"piloto"` cuando N1–N3 estén. Rama `piloto_0001` cuelga de `0009`
  (solo tablas `pil_`): unir cabezas con un `merge`.
- `docs/backend-modulos.md` §7: nuevos suscriptores de `pago.estado_cambiado` (boleto emitido) y
  `sorteo.confirmado` (resultado y ganador) — encolan correos; nunca fallan la operación.
- Nota: `scripts/modulo.py` no sirve para `piloto` hasta que exista la plaza; mientras, se usan las variables a
  mano (ver `infra/ENTREGA.md`).

### N9 · Ingreso al panel en el piloto

Hoy, fuera de producción, al panel se entra solo con un código al correo (`acceso/servicio.py`, `ingresar` con
`app="panel"`). En internet basta con robar el correo de alguien del equipo. **Cambio:** con
`ensayo_en_internet`, rechazar `app="panel"` en `/acceso/sesiones` (como en producción) y usar
`/acceso/panel/ingreso` (contraseña + segundo factor) también en el piloto. El comando
`python -m app.modulos.piloto.cli crear-admin` deja a la primera persona; falta cómo fijar su contraseña
(¿comando del núcleo?).

### N10 · Ingreso por celular apagado, de frente

El adaptador ya responde `422 INGRESO_SOLO_CORREO` al intentar enviar por celular. Más limpio: en
`acceso/servicio.solicitar_codigo`, si `canal == "celular"` y `notificador == "correo"`, responder ese error
**antes** de crear el código, y que `GET /entorno` diga `ingreso_celular: false` para que las apps escondan la
opción (aditivo al contrato).

---

## B. Módulo dinero_entrega

### D-1 · Rutas de ensayo con permiso

**Hecho el 2026-12-28:** piden `finanzas.pedir`. Lo de abajo es el pedido original.

`app/modulos/dinero_entrega/rutas.py`: `/ensayo/banco/{codigo}/resultado`, `/ensayo/pasarela/devoluciones/…`,
`/ensayo/pasarela/contracargos…` y `/ensayo/pasarela/corte` usan `usuario_actual`. Cambiar a
`requiere_permiso("finanzas.pedir")` (o el que corresponda). El middleware de N1 las cubre en internet, pero la
segunda barrera debe estar en la ruta. **Por qué:** hoy un comprador puede dar por transferido un desembolso.

---

## C. Web de compradores (`apps/compradores-web`)

- **W1-a** `apps/compradores-web/vercel.json` = contenido de `infra/vercel/compradores-web.vercel.json`.
- **W1-b · Autorización de datos antes del código.** En la pantalla de ingreso, antes de «Enviar código»:
  mostrar el texto de `GET /piloto/consentimiento` (enlace «Leer autorización» + casilla obligatoria «Autorizo el
  tratamiento de mis datos») con el rótulo visible «Texto provisional, pendiente de revisión legal» mientras
  `pendiente_de_abogado` sea `true`. Al marcar y enviar: `POST /piloto/consentimientos {correo, version, canal:
  "web_compradores"}` y luego `POST /acceso/codigos`. Si responde `409 VERSION_DESACTUALIZADA`, recargar el
  texto. **Por qué:** sin autorización vigente el código no sale (a propósito y sin avisar, para no delatar la
  lista).
- **W1-c · Mensaje tras pedir el código.** No decir «Te enviamos un código» sino «Si tu correo está en el piloto,
  te llega un código en un minuto. Revisa también correo no deseado.» **Por qué:** a quien no está invitado no se
  le envía nada y la respuesta de la API es idéntica.
- **W1-d · Errores nuevos** (mensaje tal cual): `TOPE_DIARIO_CORREOS` (503), `CORREO_NO_ENVIADO` (503),
  `INGRESO_SOLO_CORREO` (422), `PILOTO_NO_CONFIGURADO` (503), `VERSION_DESACTUALIZADA` (409).
- **W1-e · Ingreso por celular:** esconder la opción en el piloto (o mostrar «Por ahora el ingreso es solo con
  correo»).
- **W1-f · Cuenta:** sección «Tus datos» con `GET /cuenta/consentimientos` (versión, fecha, canal) y el botón
  «Retirar autorización» → `POST /cuenta/consentimientos/retiro` (confirmar antes: cierra todas las sesiones).
- **W1-g · Pasarela simulada:** según la decisión D1.
- **W1-h:** no leer nunca `/ensayo/buzon` fuera de desarrollo local.

## D. Web de rifadores (`apps/rifadores-web`)

- **W2-a** `apps/rifadores-web/vercel.json` = `infra/vercel/rifadores-web.vercel.json`.
- **W2-b** Lo mismo que W1-b…W1-f con `canal: "web_rifadores"`.
- **W3** `apps/rifadores-web/src/datos/api.ts` línea 12: hoy
  `NEXT_PUBLIC_CLOVER_CORREO_ENSAYO ?? 'andres.gomez@ejemplo.com'` — sin variable entra solo con esa cuenta
  leyendo `/ensayo/buzon`. Cambiar el valor por defecto a `undefined` (sin entrada automática). En el piloto la
  variable no se define. (Dueño del uso: `packages/datos-rifadores/src/api/repositorio-api.ts`, ver F.)

## E. Panel (`apps/panel`)

- **W4-a** `apps/panel/vercel.json` = `infra/vercel/panel.vercel.json`.
- **W4-b · Pantalla «Piloto» (en A11 o propia):** lista `GET /admin/piloto/invitados` (correo, nota, si ya
  tiene cuenta, si dio la autorización; filtro «ver retirados»), botón «Invitar» (`POST /admin/piloto/invitados
  {correo, nota}`), acción «Retirar del piloto» con confirmación (`POST /admin/piloto/invitados/retiro {correo}`:
  cierra sus sesiones), resumen del día `GET /admin/piloto/envios` (enviados / tope, omitidos, fallidos,
  pendientes) y consulta de autorizaciones `POST /admin/piloto/consentimientos/consulta {correo}`. Permisos:
  `piloto.ver` (ver) y `piloto.invitar` (invitar y retirar).
- **W4-c:** ingreso con contraseña + segundo factor si se aplica N9.

## F. Capas de datos (`packages/datos-compradores`, `packages/datos-rifadores`)

- Métodos para `GET /piloto/consentimiento`, `POST /piloto/consentimientos`, `GET /cuenta/consentimientos`,
  `POST /cuenta/consentimientos/retiro` y los códigos de error de W1-d (después de que la integradora regenere
  `docs/api/`).
- `packages/datos-rifadores/src/api/repositorio-api.ts` (~l. 814): la entrada automática por `/ensayo/buzon`
  solo si `correoEnsayo` viene definido **y** la API responde `es_ensayo` **y** el buzón existe; si `/ensayo/buzon`
  da 404, no reintentar.

## G. Apps móviles (`apps/compradores-movil`, `apps/rifadores-movil`)

- **M1 / M2** `eas.json` = `infra/movil/eas.json` (cambiar `api.DOMINIO`).
- Lo mismo que W1-b…W1-f con `canal: "movil_compradores"` / `"movil_rifadores"`.
- `app.json`: `bundleIdentifier`/`package` y `associatedDomains`/`intentFilters` con el dominio propio cuando
  exista (hoy `clover.co`, que no es del usuario). Ver `infra/movil/LEEME.md`.
- Rifadores: `EXPO_PUBLIC_CORREO_ENSAYO` sin valor por defecto (igual que W3).

## H. Sistema de diseño (`packages/ui-web`, `packages/ui-movil`)

- Componente «Autorización de datos»: casilla obligatoria + enlace al texto completo en hoja/modal + rótulo
  «Texto provisional» mientras `pendiente_de_abogado`. Accesible (la casilla con su etiqueta, el enlace no es
  la etiqueta). Lo usan W1-b, W2-b y las móviles.
