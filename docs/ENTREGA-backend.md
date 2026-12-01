# Clover · entrega del backend (modo ensayo)

Fecha: 01/12/2026. Primera ronda: secciones 1 a 11. **Segunda ronda: sección 12.** Código en `backend/`; contrato de la API en `docs/api/`; arquitectura en
`docs/arquitectura.md`. Nada se subió a ningún lado ni se hizo commit: el repositorio git está
inicializado y sin commits.

## 1. Qué quedó hecho

**Cimientos.**
- **Aplicación:** FastAPI como monolito modular con nueve módulos (catálogo, auditoría, acceso, rifadores, rifas, operador, pagos, boletos, sorteos), cada uno con su contrato público.
- **Base de datos:** PostgreSQL 16 en Docker, puerto 55432. Dos migraciones Alembic reversibles.
- **Configuración:** variables `CLOVER_*` documentadas en `.env.example`. El entorno (`local`, `ensayo`, `produccion`) se valida al arrancar: producción rechaza el operador simulado y los secretos de ejemplo. `GET /entorno` entrega la banda de ensayo.
- **Errores:** formato único (`codigo` estable + `mensaje` en español, tuteando).
- **Registros:** JSON con id de petición.
- **Bitácora:** solo agrega. Un disparador en la base rechaza UPDATE, DELETE y TRUNCATE, cada evento guarda la huella del anterior y su integridad se verifica por API.
- **Herramientas:** OpenAPI en `/docs`, pytest contra PostgreSQL real, ruff sin observaciones.
- **CORS:** configurable por variable de entorno.
- **Trabajos en segundo plano:** dentro del proceso; vencen reservas y cierran ventas cuya hora pasó.

**Parámetros y tamaños.**
- Los porcentajes, límites y supuestos viven en la tabla `parametros`, cada uno con su fuente («ley» o «supuesto») y su referencia. `GET /parametros` los entrega.
- Los tamaños de rifa son un catálogo configurable (`tamanos_rifa`), cada uno con su regla de sorteo y su estado:
  - 100, 1.000 y 10.000: «habilitado».
  - 100.000: «por validar»; se arma con la última cifra de la serie más las 4 del número.
- Ningún código asume tres tamaños ni cuatro cifras.

**Acceso.**
- Registro e ingreso por correo o celular con código de un solo uso: el notificador simulado escribe en el buzón de ensayo y en la base solo se guarda la huella HMAC del código.
- Intentos limitados, reenvío con espera y sesiones con token opaco (en la base solo queda su huella).
- Roles: comprador, rifador, administrador y fiscalizador (solo lectura). El panel nunca crea cuentas.

**Recorrido del rifador (R1–R13, A3–A5).**
- **Alta:**
  - Registro como persona natural o jurídica (NIT con dígito de verificación de la DIAN).
  - Verificación con proveedor simulado y sus tres salidas: aprobada, revisión manual (con plazo) y rechazada con motivo del catálogo de R4. La revisión manual se resuelve en el panel.
  - Cuenta bancaria a nombre del titular verificado; solo se guardan los últimos 4 dígitos.
  - Inicio con cupo del mes.
- **Rifa por pasos:** premio, números y precio, sorteo (solo fechas válidas a más de 30 días), evidencias, póliza aliada o propia, resumen.
- **Simulador:** derechos, comisión, póliza y neto si vende todo o el 60 %, y aviso del 40 %.
- **Pago previo** por la pasarela simulada, con envío automático a revisión.
- **Panel:** aprobar, devolver con observaciones o rechazar (con devolución de derechos y comisión).
- **Operador:** radicación ante la capa de operador (simulado: radica y devuelve «Res. 0000 de 2026»; aliado y propio fallan con `OPERADOR_NO_DISPONIBLE`).
- **Publicación:** la hace el rifador y deja la rifa en venta.

**Recorrido del comprador (C1–C10, C15).**
- **Catálogo y ficha:** catálogo con filtros y paginación; ficha con sello de garantías y garantías con sus comprobantes.
- **Números:**
  - Disponibilidad por conteos, bloques, rangos de hasta 1.000 y búsqueda con cercanos; nunca la lista entera.
  - Reserva con o sin sesión, con vencimiento configurable y elección al azar.
- **Compra:**
  - Registro con nombre, documento y declaración de mayoría de edad.
  - Pago con la pasarela simulada y sus finales: aprobado, rechazado o reserva vencida, con los números liberados.
  - Boleto nominativo con código (`ENSAYO-CLV-0427-XXXX` en ensayo) y contenido del QR.
- **Después de comprar:** mis boletos, detalle y verificador público sin cuenta, que muestra el titular como «Laura R.» y nunca el documento.

**Sorteo y cuentas (R15, R17, A6).**
- **Cierre de ventas:** manual o automático. Cierra las reservas activas y genera el reporte previo, que se envía al operador.
- **Resultado:** se captura completo (número y serie) en dos fuentes que deben coincidir. Lo hacen tres personas distintas, y ninguna puede ser quien aprobó la rifa.
- **Ganador:** sale con la regla del tamaño. Si el número no se vendió, la rifa queda en el estado explícito `ganador_no_vendido`, y con la regla configurable «sortear de nuevo» se crea un nuevo intento con el siguiente sorteo de la misma lotería.
- **Resultado público:** consultable.
- **Liquidación:** ajuste de derechos y comisión a lo vendido, costo de pasarela y neto, con asientos de doble partida. El desembolso queda «en espera de la entrega».

**Contrato para las apps:** `docs/api/openapi.json` y `docs/api/ESTADO.md` (cada endpoint del alcance
por pantalla, «listo» o «pendiente»: hoy los 74 están listos). Se regenera con
`backend\.venv\Scripts\python -m scripts.exportar_contrato`.

## 2. Cómo correrlo

Todo está en `backend/README.md`. En corto, desde `backend\`:

```powershell
Copy-Item .env.example .env
```

```powershell
docker compose up -d db
```

```powershell
py -3.12 -m venv .venv
```

```powershell
.\.venv\Scripts\python -m pip install -r requirements-dev.txt
```

```powershell
.\.venv\Scripts\alembic upgrade head
```

```powershell
.\.venv\Scripts\python -m scripts.sembrar
```

```powershell
.\.venv\Scripts\uvicorn app.main:app --port 8000
```

```powershell
.\.venv\Scripts\python scripts\recorrido_ensayo.py
```

```powershell
.\.venv\Scripts\python -m pytest
```

Si el puerto 8000 está ocupado (en este equipo otra sesión levantó su copia de la API ahí), usa otro:
`uvicorn app.main:app --port 8010` y `python scripts\recorrido_ensayo.py --api http://127.0.0.1:8010`.

## 3. Endpoints por pantalla

| Pantalla | Endpoints |
| --- | --- |
| Todas | `GET /entorno`, `GET /parametros`, `GET /salud`, `DELETE /acceso/sesiones/actual` |
| C5 · R2 · A1 (ingreso) | `POST /acceso/codigos`, `POST /acceso/sesiones`, `GET /usuarios/yo` |
| C5 paso 3 | `PUT /usuarios/yo/datos` |
| R1 | `GET /parametros` (reglas que ve el rifador) |
| R2 | `POST /rifador/registro`, `GET /rifador/perfil` |
| R3 | `POST /rifador/verificacion` |
| R4 | `GET /rifador/verificacion` |
| R5 | `PUT /rifador/cuenta-bancaria`, `GET /rifador/cuenta-bancaria` |
| R6 | `GET /rifador/inicio` |
| Mis rifas | `GET /rifador/rifas` |
| R7 | `POST /rifador/rifas`, `PUT /rifador/rifas/{codigo}/premio`, `GET /categorias` |
| R8 | `PUT /rifador/rifas/{codigo}/numeros`, `POST /simulaciones`, `GET /tamanos-rifa` |
| R9 | `GET /loterias`, `GET /loterias/{codigo}/fechas`, `PUT /rifador/rifas/{codigo}/sorteo` |
| R10 | `POST /rifador/rifas/{codigo}/evidencias`, `DELETE /rifador/rifas/{codigo}/evidencias/{id}` |
| R11 | `PUT /rifador/rifas/{codigo}/poliza` |
| R12 | `GET /rifador/rifas/{codigo}/resumen`, `POST /rifador/rifas/{codigo}/pago-previo`, `GET /pagos/{referencia}` |
| R13 | `GET /rifador/rifas/{codigo}`, `POST /rifador/rifas/{codigo}/reenvio`, `POST /rifador/rifas/{codigo}/publicacion` |
| R15 | `GET /rifador/rifas/{codigo}/sorteo` |
| R17 | `GET /rifador/rifas/{codigo}/liquidacion` |
| C1 | `GET /rifas`, `GET /categorias` |
| C2 | `GET /rifas/{codigo}` |
| C3 | `GET /rifas/{codigo}/garantias` |
| C4 | `GET /rifas/{codigo}/numeros`, `GET /rifas/{codigo}/numeros/rango`, `GET /rifas/{codigo}/numeros/{numero}`, `POST /rifas/{codigo}/reservas`, `DELETE /reservas/{id}` |
| C5 | `GET /reservas/{id}`, `POST /reservas/{id}/asociacion` |
| C6 | `POST /reservas/{id}/pagos`, `GET /pagos/{referencia}` |
| C7 · C8 | `GET /reservas/{id}/resultado` |
| C9 | `GET /boletos` |
| C10 | `GET /boletos/{id}` |
| C11 (mínimo) | `GET /rifas/{codigo}/resultado` |
| C15 | `GET /verificador/{codigo}` |
| A3 | `GET /admin/verificaciones`, `POST /admin/verificaciones/{id}/decision` |
| A4 | `GET /admin/rifas`, `GET /admin/rifas/{codigo}`, `POST /admin/rifas/{codigo}/decision` |
| A5 | `POST /admin/rifas/{codigo}/radicacion`, `GET /admin/operador/tramites`, `GET /admin/operador/modo` |
| A6 | `POST /admin/rifas/{codigo}/cierre-ventas`, `POST /admin/rifas/{codigo}/reporte-previo`, `GET /admin/sorteos`, `GET /admin/sorteos/{id}`, `POST /admin/sorteos/{id}/capturas`, `POST /admin/sorteos/{id}/confirmacion` |
| A7 (mínimo) | `POST /admin/rifas/{codigo}/liquidacion`, `GET /admin/rifas/{codigo}/liquidacion` |
| A10 · A12 | `GET /admin/bitacora`, `GET /admin/bitacora/integridad` |
| Pasarela | `POST /pasarela/notificaciones` (aviso firmado, idempotente) |
| Ensayo | `GET /ensayo/buzon`, `GET` y `PUT /ensayo/reloj`, `POST /ensayo/pasarela/{referencia}/resultado` |

## 4. Pruebas

**Corrida final completa (01/12/2026, después de reiniciar Docker), sobre la base `clover_test` recién migrada:
129 pasaron, 0 fallaron.** ruff: `All checks passed!` en `app`, `tests`, `scripts` y `alembic`.

```text
=== slowest 8 durations =============================
17.47s call     tests/test_boletos.py::test_rifa_de_100000_numeros_con_cinco_cifras
9.18s call     tests/test_sorteos.py::test_rifa_de_100000_gana_con_la_serie_y_el_numero
8.79s call     tests/test_concurrencia.py::test_veinte_hilos_en_una_rifa_de_100000
7.15s call     tests/test_cimientos.py::test_rifa_de_100000_numeros_se_crea_y_reserva_rapido
4.92s setup    tests/test_acceso.py::test_registro_de_comprador_con_correo_y_datos
2.36s call     tests/test_rifas.py::test_recorrido_completo_de_borrador_a_en_venta
2.33s call     tests/test_sorteos.py::test_cifras_ganadoras_para_100_1000_y_10000_boletos
1.74s call     tests/test_boletos.py::test_mis_boletos_agrupados_y_detalle
129 passed in 141.16s (0:02:21)
```

| Archivo | Casos | Qué cubre |
| --- | --- | --- |
| `test_cimientos.py` | 19 | entorno y banda, parámetros con fuente, dinero entero, **cuentas de la moto ($ 18.240.000, 59.440.000, 35.408.000, 71.672.000)**, **regla del 40 %**, **cifras ganadoras de 100 a 100.000 (5427/117 → 27, 427, 5427, 75427)**, tamaños «por validar» solo fuera de producción, máquinas de estados, bitácora inalterable, fechas a más de 30 días, rifa de 100.000 |
| `test_acceso.py` | 7 | código de un solo uso, intentos, sesiones, roles, el fiscalizador no actúa |
| `test_rifadores.py` | 28 | registro, NIT, las tres salidas de la verificación, A3, cuenta bancaria sin exponer datos, inicio y cupo |
| `test_rifas.py` | 21 | de borrador a en venta, **40 %**, **30 días**, **2 al mes**, pago previo, devolución, rechazo con asientos que cuadran, operador aliado → 503, simulador, catálogo, rifa de 100.000 |
| `test_boletos.py` | 32 | números por bloques y rangos, reservas, pago aprobado, rechazado y tardío, boletos, verificador sin datos sensibles |
| `test_concurrencia.py` | 4 | **20 hilos por el mismo número: gana 1** (en 1.000 y en 100.000), conjuntos cruzados, índice único en la base |
| `test_idempotencia_pago.py` | 4 | **el mismo aviso dos veces o desde dos hilos emite un solo boleto y un solo asiento**, firma inválida → 401, libro que cuadra |
| `test_sorteos.py` | 14 | cierre, dos fuentes con número y serie, separación de funciones, ganador no vendido con nuevo intento, ganador 75427 en 100.000, **liquidación de 900 vendidos = $ 71.672.000** |

**Rendimiento** (equipo del usuario, Docker en Windows, base en reposo):
- La prueba que crea una rifa de 100.000 y reserva sobre ella tardó 7 s en total (antes, con cinco suites a la vez y el disco casi lleno, la creación sola llegó a 41 s).
- Reservar 3 números en esa rifa: 0,15 s.

## 5. Salida real del recorrido de ensayo (primera ronda; la de la segunda está en §12.4)

Corrido por mí el 01/12/2026 con el código final sobre una base APARTE (`clover_recorrido`, migrada y sembrada
desde cero), con una API en `http://127.0.0.1:8010`. Así no toca los datos de la base principal que usan las
apps en el puerto 8000.

```text
[0] Entorno
    GET    /entorno  →  200
      · entorno: ensayo
      · banda: Entorno de ensayo · Ninguna compra es real
      · operador: simulado
    ingreso con código de un solo uso (buzón simulado): andrea.gomez@clover.example → roles ['administrador']
    ingreso con código de un solo uso (buzón simulado): julian.torres@clover.example → roles ['administrador']
    ingreso con código de un solo uso (buzón simulado): camila.rios@clover.example → roles ['administrador']
    ingreso con código de un solo uso (buzón simulado): valentina.ortiz@clover.example → roles ['administrador']
    reloj de ensayo → 2026-12-01 07:59 (desplazamiento 0 s)
      · derechos_explotacion_pb: 14 % (ley)
      · premio_minimo_pb: 40 % (ley)
      · comision_plataforma_pb: 8 % (supuesto)
      · pasarela_pb: 2,9 % (supuesto)
      · tamaños de rifa: 100 (habilitado), 1.000 (habilitado), 10.000 (habilitado), 100.000 (por_validar)

[R2] Rifador: registro con código y datos de la empresa
    ingreso con código de un solo uso (buzón simulado): rifador129941@ejemplo.com → roles []
    POST   /rifador/registro  →  201
      · titular: Motos del Pacífico 129941 S.A.S.
      · NIT: 912994158-8

[R3–R4] Verificación de identidad (proveedor simulado)
    POST   /rifador/verificacion  →  201
      · estado: Aprobada

[R5] Cuenta bancaria a nombre del titular verificado
    PUT    /rifador/cuenta-bancaria  →  200
      · cuenta: terminada en 4321

[R6] Inicio del rifador
    GET    /rifador/inicio  →  200
      · cupo: Te quedan 2 rifas en diciembre

[R7] Crear rifa: premio
    POST   /rifador/rifas  →  201
      · borrador: RF-00200
    PUT    /rifador/rifas/RF-00200/premio  →  200

[R8] Números y precio, con el simulador
    POST   /simulaciones  →  200
      · pagas por adelantado: $ 18.240.000 = $ 11.200.000 + $ 6.400.000 + $ 640.000
      · si vendes todo, te quedan: $ 59.440.000
      · si vendes el 60 %, te quedan: $ 35.408.000
      · con $ 90.000: Con este precio, el premio debe valer al menos $ 36.000.000. El tuyo vale $ 32.000.000. Baja el precio o la cantidad de boletos.
    PUT    /rifador/rifas/RF-00200/numeros  →  200

[R9] Sorteo: solo fechas válidas a más de 30 días
    GET    /loterias/medellin/fechas  →  200
      · primera fecha posible (Lotería de Medellín): 2027-01-01
    PUT    /rifador/rifas/RF-00200/sorteo  →  200

[R10] Evidencias del premio
    POST   /rifador/rifas/RF-00200/evidencias  →  201
    POST   /rifador/rifas/RF-00200/evidencias  →  201
    POST   /rifador/rifas/RF-00200/evidencias  →  201

[R11] Póliza con la aseguradora aliada
    PUT    /rifador/rifas/RF-00200/poliza  →  200
      · póliza: Aseguradora aliada · prima $ 640.000

[R12] Resumen y pago previo por la pasarela simulada
    GET    /rifador/rifas/RF-00200/resumen  →  200
      · total a pagar: $ 18.240.000
    POST   /rifador/rifas/RF-00200/pago-previo  →  201
      · pago: PG-73PMW7HY3D por $ 18.240.000
    POST   /ensayo/pasarela/PG-73PMW7HY3D/resultado  →  200
      · aviso firmado de la pasarela: rifa_en_revision
      · estado de la rifa: En revisión

[A4] Panel: revisión de la rifa (Andrea Gómez aprueba)
    GET    /admin/rifas  →  200
      · en la cola: RF-00200
    POST   /admin/rifas/RF-00200/decision  →  200

[A5] Radicación ante el operador (modo simulado)
    POST   /admin/rifas/RF-00200/radicacion  →  200
      · estado: autorizada
      · autorización: Res. 0000 de 2026
      · radicado: RAD-SIM-2UQ4W6SE

[R13] El rifador publica la rifa autorizada
    POST   /rifador/rifas/RF-00200/publicacion  →  200
      · estado: En venta

[C1] Comprador: catálogo
    GET    /rifas  →  200
      · rifas de motos en venta: RF-00200 Moto Yamaha MT-03 2027, RF-00142 Moto Yamaha MT-03 2027

[C2–C3] Ficha y garantías
    GET    /rifas/RF-00200  →  200
      · premio: Moto Yamaha MT-03 2027 · $ 32.000.000
    GET    /rifas/RF-00200/garantias  →  200
      · sello: Rifador verificado · Premio verificado · Autorizada · Res. 0000 de 2026 · Póliza vigente · Derechos pagados

[C4] Números y reserva sin sesión
    GET    /rifas/RF-00200/numeros  →  200
      · disponibles: 1000
    POST   /rifas/RF-00200/reservas  →  201
      · reservados: 0001, 0427, 0999
      · vence: 2026-12-01T08:09:04.756622-05:00
      · otra persona intenta el 0427: NUMEROS_NO_DISPONIBLES: El 0427 lo reservó otra persona. Cercanos disponibles: 0425, 0426 y 0428.

[C5] Registro del comprador y datos para el boleto nominativo
    ingreso con código de un solo uso (buzón simulado): compradora129941@ejemplo.com → roles ['comprador']
    POST   /reservas/a4c81088-d688-4709-9056-0280d33d2201/asociacion  →  200
    PUT    /usuarios/yo/datos  →  200

[C6] Resumen y pago: la pasarela avisa por servidor, con firma, y el aviso llega DOS veces
    POST   /reservas/a4c81088-d688-4709-9056-0280d33d2201/pagos  →  201
      · total: $ 240.000
    POST   /pasarela/notificaciones  →  200
      · aviso 1: duplicado=False · efecto=boletos_emitidos
    POST   /pasarela/notificaciones  →  200
      · aviso 2: duplicado=True · efecto=boletos_emitidos

[C7] Boleto nominativo con QR
    GET    /reservas/a4c81088-d688-4709-9056-0280d33d2201/resultado  →  200
      · boleto: BOLETO DE ENSAYO N.º 0001 · ENSAYO-CLV-0001-H93K · titular Laura R.
      · boleto: BOLETO DE ENSAYO N.º 0427 · ENSAYO-CLV-0427-3MCW · titular Laura R.
      · boleto: BOLETO DE ENSAYO N.º 0999 · ENSAYO-CLV-0999-MENS · titular Laura R.
      · contenido del QR: https://ensayo.clover.example/verificar/ENSAYO-CLV-0427-3MCW

[C9–C10] Mis boletos y detalle
    GET    /boletos  →  200
      · resumen: 1 rifa · 3 boletos
    GET    /boletos/e2fa3bb3-81ed-42a1-9f15-304b31589f88  →  200
      · estado: En venta · Faltan 31 días

[C15] Verificador público, sin cuenta
    GET    /verificador/ENSAYO-CLV-0427-3MCW  →  200
      · resultado: Boleto válido · titular Laura R.
    GET    /verificador/CLV-0427-ZZZZ  →  404
      · código inventado: No encontramos ese código. Revisa que esté completo: CLV, cuatro cifras y cuatro letras o números. Si lo copiaste de un mensaje, compáralo con el talón del boleto.

[C8] Pago rechazado: los números quedan libres
    POST   /rifas/RF-00200/reservas  →  201
    POST   /reservas/af88b324-c2cd-404f-b65d-ff057e508528/pagos  →  201
    POST   /ensayo/pasarela/PG-VQ6MS87TXM/resultado  →  200
    GET    /reservas/af88b324-c2cd-404f-b65d-ff057e508528/resultado  →  200
      · variante: pago_fallido · El pago no se completó
      · números: 0428 Disponible
      · cobro: No se hizo ningún cobro.

[C8] Reserva vencida: pasan los 10 minutos sin pago
    POST   /rifas/RF-00200/reservas  →  201
    reloj de ensayo → 2026-12-01 08:10 (desplazamiento 659 s)
    GET    /reservas/79778097-7c91-44fd-b6d9-3b1262a50a08/resultado  →  200
      · variante: reserva_vencida · Tu reserva venció
      · números: 0429 Disponible
      · cobro: No se hizo ningún cobro.

[A6] Cierre de ventas
    reloj de ensayo → 2027-01-01 20:01 (desplazamiento 2721713 s)
    las sesiones duran 30 días: tras el salto del reloj todos vuelven a ingresar con código
    ingreso con código de un solo uso (buzón simulado): andrea.gomez@clover.example → roles ['administrador']
    ingreso con código de un solo uso (buzón simulado): julian.torres@clover.example → roles ['administrador']
    ingreso con código de un solo uso (buzón simulado): camila.rios@clover.example → roles ['administrador']
    ingreso con código de un solo uso (buzón simulado): valentina.ortiz@clover.example → roles ['administrador']
    ingreso con código de un solo uso (buzón simulado): rifador129941@ejemplo.com → roles ['rifador']
    ingreso con código de un solo uso (buzón simulado): compradora129941@ejemplo.com → roles ['comprador']
    POST   /admin/rifas/RF-00200/cierre-ventas  →  200
      · reporte previo: emitidos 1000, vendidos 3, no vendidos 997, recaudo $ 240.000

[A6] Resultado en dos fuentes y confirmación (tres personas distintas)
    reloj de ensayo → 2027-01-01 23:40 (desplazamiento 2734852 s)
      · quien aprobó la rifa intenta capturar: No puedes capturar el resultado de esta rifa: aprobaste esta rifa. Lo hace alguien de Clover que no la aprobó.
    POST   /admin/sorteos/c039e491-0104-4d0f-ace7-97995c5776b5/capturas  →  200
    POST   /admin/sorteos/c039e491-0104-4d0f-ace7-97995c5776b5/capturas  →  200
    POST   /admin/sorteos/c039e491-0104-4d0f-ace7-97995c5776b5/confirmacion  →  200
      · número ganador: 0427
      · resultado: ganador_vendido

[C11 / R15] Resultado consultable
    GET    /rifas/RF-00200/resultado  →  200
      · premio mayor: 5427 serie 117
      · ganador: N.º 0427 · Laura R.
      · tus números: 0427 ganador, 0001 no_ganador, 0999 no_ganador
      · ¿ganaste?: True
      · sin sesión (C11) el nombre del ganador se oculta: None

[R17] Liquidación
    POST   /admin/rifas/RF-00200/liquidacion  →  201
      · boletos_vendidos: 3
      · ventas: $ 240.000
      · costo_pasarela: $ 6.960
      · devolucion_derechos: $ 11.166.400
      · devolucion_comision: $ 6.380.800
      · desembolso: $ 17.780.240
      · pagado_por_adelantado: $ 18.240.000
      · neto_despues_de_costos: − $ 459.760
      · estado_desembolso: espera_entrega
    GET    /rifador/rifas/RF-00200/liquidacion  →  200

[A10] Bitácora
    GET    /admin/bitacora/integridad  →  200
      · cadena de huellas íntegra: True (52 eventos)

[fin] Reloj de ensayo a la hora real
    reloj de ensayo → 2026-12-01 07:59 (desplazamiento 0 s)

Recorrido completo sin errores.
```

## 6. Supuestos que tomé (y los que tomaron los módulos)

1. **Cierre de ventas: 3 horas antes del sorteo** (parámetro, supuesto). Los documentos chocan: el panel dice 3 horas, rifadores dice 20:00, compradores 18:00, y el documento base lee en el decreto que las boletas no vendidas no se venden el día del sorteo. Elegí el parámetro del panel y lo marqué para el abogado (punto 7).
2. **Publicación:** la rifa autorizada espera a que el rifador toque «Publicar», como en R13, y no se publica sola. No se puede publicar si ya pasó el cierre.
3. **Reserva sin sesión** (C4 permite reservar antes de ingresar): devuelve un `token_reserva` de un solo uso para asociarla luego a la cuenta.
4. **Pago tardío:** si llega aprobado después de vencer la reserva o de cerrar las ventas, el pago queda «por devolver» y no se emiten boletos. La reserva no se prolonga mientras la pasarela confirma (duda abierta de C6).
5. **Pago rechazado:** cancela la reserva y libera los números de inmediato (C8 variante A).
6. **Liquidación:**
   - Se calcula al confirmarse el sorteo y queda con el desembolso «en espera de la entrega».
   - Derechos y comisión se ajustan a lo vendido; la póliza no se devuelve.
   - Redondeo al peso, con las mitades hacia arriba.
   - Usa los parámetros congelados al pagar los derechos.
7. **Rechazo:** si el panel o el operador rechaza la rifa, se devuelven derechos y comisión (supuesto de R12); la póliza no.
8. **Tamaño 100.000:**
   - El ganador es la última cifra de la serie seguida de las 4 del número (serie 117, número 5427 → 75427). Así las 4 últimas cifras del boleto siguen siendo las del premio mayor, como en los otros tamaños.
   - Queda «por validar»: el decreto prohíbe series en las boletas, y falta confirmar con el operador y el abogado que usar una cifra de la serie es aceptable y que esa cifra sale pareja.
9. **Ancho de los números:** ceros según las cifras del tamaño, pero nunca menos de 4 (0027 en una rifa de 100). Las tres apps ya diseñaron «0427» en todas las rifas. Es el parámetro `ancho_minimo_numero`.
10. **Resultado público (C11):** sin sesión solo se ve el número ganador; el nombre «Laura R.» lo ven la ganadora y el rifador (R15). El verificador (C15) sí muestra «Laura R.» por boleto, como lo diseñó compradores.
11. **Ingreso al panel:** con código de un solo uso, igual que las apps. La contraseña y el segundo factor obligatorio de A1 quedan pendientes.
12. **Verificación:**
    - Revisión manual: plazo de 2 días hábiles; con videollamada, 3.
    - Los días hábiles se cuentan de lunes a viernes, sin festivos.
    - Hoy son constantes del módulo de rifadores; deberían pasar a parámetros.
13. **NIT:** se valida con el algoritmo de la DIAN. El NIT de ejemplo del diseño (900.000.000-0) no lo pasa (el dígito correcto es 5); la semilla lo conserva como marcador porque entra directo a la base.
14. **Cuenta bancaria:** en ensayo queda confirmada de inmediato; en producción la confirmaría una persona.
15. **Quién compra:**
    - Administradores y fiscalizadores no compran.
    - El rifador no compra en su propia rifa.
    - Máximo 10 números por reserva (supuesto de C4).
16. **Separación de funciones:**
    - Quien aprobó la rifa no cierra las ventas a mano, no captura ni confirma el resultado.
    - Las dos fuentes y la confirmación son de tres personas distintas.
    - El cierre automático lo hace el sistema.
17. **Fotos del premio:** de 3 a 8 (constantes de R7).
18. **Una evidencia por tipo:** subir otra la reemplaza.
19. **Documento del comprador:** se guarda completo, porque el boleto es nominativo y se necesita para la entrega. La API solo muestra los últimos 4 dígitos.
20. **Biometría y cédula:** no se guardan; solo la referencia opaca del proveedor simulado.
21. **Sesiones:** duran 30 días. El recorrido vuelve a ingresar después de adelantar el reloj.
22. **Archivos** (fotos, facturas, pólizas, certificados): por ahora son referencias de texto; no hay carga real a almacenamiento.
23. **Libro contable:** los asientos de la semilla se cargan agregados por rifa, para que el libro cuadre con los boletos sembrados.

## 7. Parámetros legales que esperan al abogado

Todos están en `parametros` (o en `tamanos_rifa`) con fuente «ley», menos los marcados:
- **Derechos de explotación:** 14 % del total emitido, por adelantado, y su ajuste a lo vendido (el ajuste lo marqué como supuesto).
- **Premio mínimo:** 40 % del total emitido.
- **Máximo 2 rifas al mes por rifador**, contadas por el mes de envío a revisión. Falta confirmar cómo se cuenta el mes.
- **Fecha del sorteo a más de 30 días**: el día 31 es el primero válido.
- **Póliza:** por el valor del premio y vigente hasta 4 meses después del sorteo.
- **Tamaños y cifras:** 100/2, 1.000/3 y 10.000/4. El de 100.000 con serie está por validar (supuesto).
- **Premio:** nuevo, con factura a nombre del rifador, y boleto nominativo con QR.
- **Hora de cierre de ventas** (supuesto, ver 6.1): ¿el mismo día o el día hábil anterior?
- **Ganador no vendido** (supuesto): se sortea de nuevo con el siguiente sorteo de la misma lotería.
- **Edad mínima de 18 años** (supuesto: el decreto no la regula).
- **Devolución de derechos y comisión si la rifa no se autoriza** (supuesto).

## 8. Lo que no alcancé o no pude probar

- **Fuera de alcance, como pedía el encargo:**
  - Videos y recomendación, perfiles, mensajería, asistente, moderación.
  - Verificación y entrega al ganador (R16, C12–C14).
  - Desembolsos reales, notificaciones reales, frontends, despliegue y CI.
- **Sin hacer dentro del alcance:**
  - Contraseña y segundo factor del panel (A1).
  - Carga real de archivos (todo son referencias).
  - Festivos en los días hábiles.
  - Límite de consultas compartido entre réplicas.
  - Cancelar un borrador.
  - Aplazar o cancelar una rifa con devolución a los compradores.
  - Doble aprobación.
  - Pasar a parámetros los plazos de la revisión manual.
  - Cola de trabajos con workers aparte (hoy corren dentro de la API).
- **Probado solo en parte:**
  - El escenario «rechaza» del operador simulado: depende de una variable de entorno y no tiene prueba.
  - Publicar por HTTP una rifa de 100.000: sí está probado crearla, reservar y sortear.
- **Almacenamiento de números:** si llegan rifas de 1.000.000 (generador propio), conviene el almacenamiento disperso de arquitectura §9.
- **Reloj de ensayo:** adelantar el reloj es global para la API que lo recibe. Las rifas cuyo cierre queda atrás se cierran solas con el trabajo en segundo plano. Por eso el recorrido corre en su propia base.

## 9. Incidente de Docker (cerrado)

- **01/12/2026, madrugada:** el disco C: se llenó (llegó a 291 MB libres), Docker Desktop dejó de responder y la corrida de pruebas se detuvo.
- **Reinicio, autorizado por el usuario, en dos intentos:**
  - `docker desktop restart` no hizo nada.
  - Cerrar y abrir Docker Desktop lo reinició, pero falló al configurar su distribución WSL2 («Docker Desktop distro installation failed»).
- **Recuperación:** el usuario liberó espacio (borró la caché de npm) y Docker volvió.
- **Contenedores:** de los míos levanté solo `clover-db`, que había quedado «Exited (255)». No toqué ningún otro contenedor, imagen ni volumen, ni corrí ningún `prune`. Según la sesión que dirige, volvieron los contenedores de los otros proyectos (supabase de go-admin-erp, evolution-api y zbf-puerta).
- **Bases:** borré las cuatro bases de prueba de los subagentes (`clover_test_a` a `_d`), que eran mías y ya no se usaban.
- **Disco:** quedaron 9,4 GB libres en C: al terminar.

## 10. Estado en que queda el entorno

- **Base principal `clover`:** migrada (0002) y sembrada desde cero con los datos de ejemplo: RF-00142 con 640 vendidos, Laura y su 0427, el equipo del panel. Reloj en la hora real.
- **API del puerto 8000:** responde contra esa base. Ese proceso lo levantó otra sesión el 30/11 a las 11:37 p. m., así que corre el código de esa hora. **Conviene reiniciarlo** (no lo maté porque no es mío) para que tome lo último:
  - resultado C11 sin el nombre del ganador,
  - cierre automático de ventas,
  - hora de cierre de ventas guardada,
  - orígenes CORS nuevos.
- **CORS:** ahora incluye 3101–3103, 8101 y 8102 (lo pidió rifadores web).
- **Base `clover_recorrido` y API del 8010:** son mías, para el recorrido. La API del 8010 queda apagada al terminar.
- **Base `clover_test`:** la usa pytest y se vacía en cada prueba.

## 11. Qué conviene resolver en el backend antes de la segunda ronda

Sale de los cinco `apps/*/BRECHAS-api.md`. No lo implementé. Las dos rutas de C4 que estaban pendientes
(`/numeros/rango` y `/numeros/{numero}`) ya existen y las usan compradores web y rifadores web.

**Prioridad 1 · para que las apps trabajen en vivo sin parches**

1. **Contrato más completo:**
   - Documentar en el OpenAPI las respuestas 401, 403, 404, 409 y 429 con el esquema de error, y la lista de códigos estables (compradores web §5).
   - Responder siempre con `Content-Type: application/json; charset=utf-8`. La API ya manda UTF-8 correcto («últimas» llega como `\u00fa`); la doble codificación que vio rifadores web es del cliente, pero el `charset` explícito la evita.
2. **Quitar los N+1:** campos que hoy obligan a pedir una ficha por cada fila.
   - Tarjeta de C1: `valor_premio`, `cierre_ventas_en`, `reservados`, `estado` e id del rifador.
   - Ficha C2: `ancho_numero`, `usa_serie`, id del rifador y número de preguntas.
   - Boleto compacto de C9: código, fecha de compra ISO y valor pagado.
   - C15: `rifa_codigo`, cantidad, vendidos, cierre y lotería aparte.
   - Reserva: `creado_en`.
   - Listas del panel: `rifador_codigo`, `reglas_que_fallan` y `vendidos`.
3. **Fechas siempre con zona de Bogotá** (`-05:00`): `GET /rifador/inicio` devuelve algunas en UTC. Y fechas ISO en las líneas de tiempo de C10 y C15 (hoy solo texto).
4. **Categorías:** una sola lista de dominio para todas las apps. Hoy compradores usa otras («Tecnología», «Viajes»…). Además, varias categorías por filtro y tramos de cantidad en `GET /rifas`.
5. **Roles del panel y reglas en el servidor:**
   - Roles finos (operaciones, finanzas, moderación, cumplimiento, superadministrador) con la matriz de A11.
   - `403 SOLO_LECTURA` para el fiscalizador.
   - Motivo estructurado (`motivo_codigo` + detalle con mínimo) y `GET /admin/motivos`.
   - Los 9 motivos de A3.
   - Sembrar a Santiago Mejía y Daniel Cárdenas.
6. **A1 completo:** usuario y contraseña (Argon2id), segundo factor obligatorio, bloqueo a los 5 intentos y cierre por inactividad.
7. **`GET /admin/pendientes` sin escribir en la bitácora**, y bitácora paginada con el nombre del actor, `rifa_codigo`, filtros y registro de exportación. Hoy cada consulta del panel deja un evento.
8. **Subida de archivos simulada** que devuelva la referencia: evidencias (R10), fotos y video (R7), certificados (R2, R5) y fotos del ganador (C13).

**Prioridad 2 · completar los recorridos que ya existen**

9. **Rifador:**
   - R14: ventas por rifa y por día, ventas recientes, compradores distintos, enlace para compartir.
   - R15: datos del ganador para coordinar.
   - R17: línea del desembolso con fechas y cuenta de destino; parámetro `umbral_doble_aprobacion`.
   - R18: historial, documentos y soporte.
   - R19: `GET` y `PATCH` del perfil público.
   - `DELETE /rifador/rifas/{codigo}` para descartar un borrador.
   - Contadores de mensajes y preguntas en el inicio.
10. **Comprador:**
    - C16: `PATCH /usuarios/yo` para datos sueltos, preferencias de notificación, reclamos de soporte y borrar la cuenta.
    - Registro del token de notificaciones push.
11. **Disponibilidad en vivo** para C2 y C4 (SSE o una ruta liviana de conteos) y revisar el rendimiento de `/numeros/{numero}` (5 s en la medición de rifadores web, tomada con la base saturada).
12. **Panel A5 y A6:**
    - A5: radicación propia con datos escritos a mano, registrar la respuesta del operador, desistir y la respuesta simulada con demora.
    - A6: número y fecha del sorteo de la lotería en la captura, capturas reemplazadas en el detalle, pedir una nueva captura, corrección del resultado con doble aprobación y calendario mensual.
13. **Doble aprobación genérica** (`/admin/aprobaciones`) para A4 (reapertura), A6 (corrección), A7 (desembolsos sobre $ 20.000.000 y devoluciones), A11 (cambios de configuración) y A15.
14. **Parámetros que faltan:** `plazo_entrega`, `umbral_desembolso`, plazos de verificación y festivos (`GET /calendario/festivos`).

**Prioridad 3 · módulos nuevos (eran fuera de alcance)**

15. **Dinero y entrega:**
    - A7: desembolsos, conciliación, devoluciones, contracargos.
    - Entrega: R16, C12–C14 y A8.
    - A9: reclamos y fraude.
16. **A11 con escritura** y **A12** fiscalización dedicada.
17. **Capa social:**
    - Descubrir y videos: C17, R20, R21 y A13.
    - Perfiles y seguidores: C18–C23 y R19.
    - Mensajes, canal y grupos: C24–C28 y R22–R25.
    - Preguntas: C20 y R26.
    - Reportes y sanciones: C29, A14 y A15.
18. **Asistente:** C30, C31, R27, R28 y A16.

## 12. Segunda ronda (01/12/2026)

Aprobada por el usuario: prioridades 1 y 2 de la sección 11 (puntos 1 a 14). La prioridad 3 no entró.
Contrato: `docs/api/openapi.json` y `docs/api/ESTADO.md` (**128 de 128 endpoints del plan, listos**; 114 rutas
en total). Cambios para las apps: **`docs/api/CAMBIOS.md`**. Códigos de error: `docs/api/ERRORES.md` (184).

### 12.1 Qué se hizo de cada punto

| # | Punto | Estado | Qué quedó |
| --- | --- | --- | --- |
| 1 | Contrato más completo | Hecho | Todas las rutas declaran 400/401/403/404/409/422/429 con `ErrorRespuesta`. `ERRORES.md` se genera del código. Respuestas con `charset=utf-8`; la «ú» doble codificada que vio RW era del cliente. |
| 2 | Quitar los N+1 | Hecho | Campos aditivos en C1, C2, C7, C9, C10, C15, reservas y las listas del panel (A4/A5 con `rifador_codigo`, `reglas_que_fallan`, `vendidos`, `riesgo`, `vence`; A6 con `vendidos` y comprador ganador). Verificado sin N+1 en A4 (mismo número de consultas con 1 y con 6 rifas). |
| 3 | Fechas con zona de Bogotá | Hecho | La conexión a PostgreSQL trabaja en America/Bogota y `reloj.ahora()` devuelve `-05:00`. La huella de la bitácora se calcula en UTC: la cadena vieja sigue íntegra (298 eventos verificados en la base principal). Líneas de tiempo con `fecha` ISO. |
| 4 | Categorías únicas | Hecho (no aditivo en el contenido) | Tabla `categorias_premio` con 11 categorías, sus grupos para C1 y su estado (Viajes «por validar»). `GET /categorias/catalogo`; `/rifas` filtra por `grupo`, varias `categorias` y tramos de cantidad. `GET /categorias` sigue con su forma. |
| 5 | Roles del panel y reglas en el servidor | Hecho | Matriz de A11 en la tabla `permisos_rol` (igual a la del panel). Cada ruta `/admin/*` pide su permiso; `403 SOLO_LECTURA` para el fiscalizador. Motivos estructurados (40 listas, 196 motivos) validados en el servidor. Los 9 motivos de A3. Equipo sembrado con roles finos (smejia y dcardenas nuevos). |
| 6 | A1 completo | Hecho | Usuario y contraseña con Argon2id, segundo factor por código, bloqueo a los 5 intentos (30 min), cierre a los 15 min sin actividad y máximo 12 h. El ingreso solo con código sigue en ensayo. Credenciales de ensayo en `backend/credenciales-ensayo.example.env`; nunca en la bitácora. |
| 7 | Pendientes sin auditar y bitácora | Hecho | `GET /admin/pendientes` no escribe; las consultas del equipo ya no llenan la bitácora (las del fiscalizador sí, por la autoridad). Bitácora paginada con actor, `rifa_codigo`, filtros y exportación CSV que deja registro. El PDF no. |
| 8 | Subida de archivos | Hecho | Adaptador de almacén local (`backend/almacen/`, fuera de git), tipo validado por los bytes, límites por propósito, nombres generados por el servidor, sin rutas fuera de la carpeta, descarga solo para el dueño o el panel con permiso. Los pasos del rifador aceptan `ARC-…`. Producción: falla con `503` hasta que haya almacenamiento real. |
| 9 | Rifador (R14–R19, descartar, contadores) | Hecho, salvo soporte de R18 | Ventas por día y recientes, enlace, datos de coordinación del ganador (R15), línea del desembolso y cuenta destino (R17), historial y documentos (R18), perfil público (R19), descartar borrador, contadores en null. Soporte de R18 y seguidores de R19 quedan para la prioridad 3. |
| 10 | Comprador (C16 y push) | Hecho, salvo reclamos | `PATCH /usuarios/yo`, cambio de correo o celular con código, preferencias, borrar la cuenta (con boletos no se puede; conserva nombre y documento por obligación legal), tokens push. Los reclamos de C16 son de A9 (prioridad 3). |
| 11 | Disponibilidad en vivo y rendimiento | Hecho | SSE (`/numeros/eventos`), `/conteos` con ETag y 304, azar sin reservar, bloques de varios niveles. Medido en la base en reposo (abajo). |
| 12 | Panel A5 y A6 | Hecho, salvo asignación previa | A5: radicación propia con datos, respuesta del operador, desistimiento, cola de trámites por paso, respuesta simulada con demora. A6: número y fecha del sorteo en la captura, capturas anteriores, pedir nueva captura, corrección con doble aprobación, calendario. No hice «pedir confirmación a una persona» ni la asignación previa de fuentes. |
| 13 | Doble aprobación genérica | Hecho para A4, A6 y A11 | `/admin/aprobaciones` con «quien pide no aprueba» en el servidor, separación por acción y ejecución en la misma transacción. Acciones: `rifa.reabrir` (anula la devolución pendiente del pago previo), `sorteo.corregir`, `configuracion.cambiar_parametro`. A7 y A15 la usarán cuando existan. |
| 14 | Parámetros que faltaban | Hecho | `umbral_doble_aprobacion`, `plazo_entrega_dias`, `plazo_reclamo_premio_dias`, plazos de verificación y festivos de Colombia 2026–2027 (`GET /calendario/festivos`). Los plazos de A4 (72 h) y A5 (2 y 15 días hábiles) quedaron como constantes nombradas en `rifas/servicio.py`, no como parámetros. |

### 12.2 Pruebas

**Suite completa: 259 pasan, 0 fallan** (2 min 51 s, base `clover_test` recién migrada a 0006). Son las 129 de
la primera ronda más 130 nuevas: permisos y panel 26, A3–A5 20, A6 7, rifador 17, comprador 30, archivos 30.
Incluyen las que pidió el encargo: el fiscalizador recibe `SOLO_LECTURA` en cada escritura, cada rol según la
matriz (moderación no decide perfiles ni rifas; cumplimiento captura pero no confirma), **quien pide no aprueba**
(`MISMA_PERSONA`) en las tres acciones, y la carga de archivos (tipos falsos, tamaño, rutas `../`, enlaces que
salen de la carpeta, archivos ajenos). ruff: `All checks passed!`, formato al día.

### 12.3 Rendimiento medido (base en reposo, API del puerto 8000, 20 peticiones, mediana · p95)

| Ruta | Rifa de 1.000 (RF-00142) | Rifa de 100.000 (RF-00201) |
| --- | --- | --- |
| `/numeros/{numero}` | 25 ms · 35 ms | 24 ms · 30 ms |
| `/numeros` (bloques) | 32 ms · 34 ms | 36 ms · 58 ms |
| `/numeros/rango` (1.000 números) | 27 ms · 37 ms | 28 ms · 36 ms |
| `/conteos` | 18 ms · 23 ms | 19 ms · 41 ms |
| `/numeros/azar` (10) | 22 ms · 27 ms | 26 ms · 43 ms |
| ficha C2 | 50 ms · 146 ms | 39 ms · 60 ms |

En la primera ronda, rifadores web midió 5 s en `/numeros/{numero}` con la base saturada. Con caché y consultas
por bloque, el peor caso medido por el subagente con la base cargada fue `/numeros` de 100.000 justo después de
un cambio: 239 ms de mediana. Una tabla de contadores por bloque lo bajaría si llega mucho tráfico.

### 12.4 Recorrido de ensayo (segunda ronda)

Corrido por mí con el código final sobre una base aparte (`clover_recorrido`, sembrada desde cero), con una API en el
puerto 8010. Esa API corrió con `CLOVER_LIMITE_CONSULTAS_MINUTO=120` porque el guion simula a siete personas desde
una sola IP (el límite normal es 30 por minuto). Lo nuevo frente a la primera ronda:
- el equipo entra con contraseña y segundo factor;
- finanzas recibe `403 SIN_PERMISO` al intentar aprobar;
- cada salto del reloj obliga a volver a entrar por el cierre por inactividad;
- confirma Daniel (superadministrador) y liquida Camila (finanzas).

```text
[0] Entorno
    GET    /entorno  →  200
      · entorno: ensayo
      · banda: Entorno de ensayo · Ninguna compra es real
      · operador: simulado
    A1 · agomez: contraseña + código a a•••@clover.example → roles ['operaciones'], 31 permisos
    A1 · jtorres: contraseña + código a j•••@clover.example → roles ['operaciones'], 31 permisos
    A1 · vortiz: contraseña + código a v•••@clover.example → roles ['cumplimiento'], 29 permisos
    A1 · dcardenas: contraseña + código a d•••@clover.example → roles ['superadministrador'], 38 permisos
    A1 · crios: contraseña + código a c•••@clover.example → roles ['finanzas'], 11 permisos
    reloj de ensayo → 2026-12-01 12:05 (desplazamiento 0 s)
      · derechos_explotacion_pb: 14 % (ley)
      · premio_minimo_pb: 40 % (ley)
      · comision_plataforma_pb: 8 % (supuesto)
      · pasarela_pb: 2,9 % (supuesto)
      · tamaños de rifa: 100 (habilitado), 1.000 (habilitado), 10.000 (habilitado), 100.000 (por_validar)

[R2] Rifador: registro con código y datos de la empresa
    ingreso con código de un solo uso (buzón simulado): rifador144749@ejemplo.com → roles []
    POST   /rifador/registro  →  201
      · titular: Motos del Pacífico 144749 S.A.S.
      · NIT: 914474925-7

[R3–R4] Verificación de identidad (proveedor simulado)
    POST   /rifador/verificacion  →  201
      · estado: Aprobada

[R5] Cuenta bancaria a nombre del titular verificado
    PUT    /rifador/cuenta-bancaria  →  200
      · cuenta: terminada en 4321

[R6] Inicio del rifador
    GET    /rifador/inicio  →  200
      · cupo: Te quedan 2 rifas en diciembre

[R7] Crear rifa: premio
    POST   /rifador/rifas  →  201
      · borrador: RF-00210
    PUT    /rifador/rifas/RF-00210/premio  →  200

[R8] Números y precio, con el simulador
    POST   /simulaciones  →  200
      · pagas por adelantado: $ 18.240.000 = $ 11.200.000 + $ 6.400.000 + $ 640.000
      · si vendes todo, te quedan: $ 59.440.000
      · si vendes el 60 %, te quedan: $ 35.408.000
      · con $ 90.000: Con este precio, el premio debe valer al menos $ 36.000.000. El tuyo vale $ 32.000.000. Baja el precio o la cantidad de boletos.
    PUT    /rifador/rifas/RF-00210/numeros  →  200

[R9] Sorteo: solo fechas válidas a más de 30 días
    GET    /loterias/medellin/fechas  →  200
      · primera fecha posible (Lotería de Medellín): 2027-01-01
    PUT    /rifador/rifas/RF-00210/sorteo  →  200

[R10] Evidencias del premio
    POST   /rifador/rifas/RF-00210/evidencias  →  201
    POST   /rifador/rifas/RF-00210/evidencias  →  201
    POST   /rifador/rifas/RF-00210/evidencias  →  201

[R11] Póliza con la aseguradora aliada
    PUT    /rifador/rifas/RF-00210/poliza  →  200
      · póliza: Aseguradora aliada · prima $ 640.000

[R12] Resumen y pago previo por la pasarela simulada
    GET    /rifador/rifas/RF-00210/resumen  →  200
      · total a pagar: $ 18.240.000
    POST   /rifador/rifas/RF-00210/pago-previo  →  201
      · pago: PG-EEHRWQ9WAB por $ 18.240.000
    POST   /ensayo/pasarela/PG-EEHRWQ9WAB/resultado  →  200
      · aviso firmado de la pasarela: rifa_en_revision
      · estado de la rifa: En revisión

[A4] Panel: revisión de la rifa (Andrea Gómez aprueba)
    GET    /admin/rifas  →  200
      · en la cola: RF-00200, RF-00201, RF-00210
      · finanzas intenta aprobar (matriz de A11): SIN_PERMISO: Tu rol no tiene permiso para hacer esto. Pídeselo a quien administra el equipo.
    POST   /admin/rifas/RF-00210/decision  →  200

[A5] Radicación ante el operador (modo simulado)
    POST   /admin/rifas/RF-00210/radicacion  →  200
      · estado: autorizada
      · autorización: Res. 0000 de 2026
      · radicado: RAD-SIM-GGUEFMKP

[R13] El rifador publica la rifa autorizada
    POST   /rifador/rifas/RF-00210/publicacion  →  200
      · estado: En venta

[C1] Comprador: catálogo
    GET    /rifas  →  200
      · rifas de motos en venta: RF-00210 Moto Yamaha MT-03 2027, RF-00142 Moto Yamaha MT-03 2027

[C2–C3] Ficha y garantías
    GET    /rifas/RF-00210  →  200
      · premio: Moto Yamaha MT-03 2027 · $ 32.000.000
    GET    /rifas/RF-00210/garantias  →  200
      · sello: Rifador verificado · Premio verificado · Autorizada · Res. 0000 de 2026 · Póliza vigente · Derechos pagados

[C4] Números y reserva sin sesión
    GET    /rifas/RF-00210/numeros  →  200
      · disponibles: 1000
    POST   /rifas/RF-00210/reservas  →  201
      · reservados: 0001, 0427, 0999
      · vence: 2026-12-01T12:15:52.475491-05:00
      · otra persona intenta el 0427: NUMEROS_NO_DISPONIBLES: El 0427 lo reservó otra persona. Cercanos disponibles: 0425, 0426 y 0428.

[C5] Registro del comprador y datos para el boleto nominativo
    ingreso con código de un solo uso (buzón simulado): compradora144749@ejemplo.com → roles ['comprador']
    POST   /reservas/3a452d51-aeba-4242-90bf-64ceb3687087/asociacion  →  200
    PUT    /usuarios/yo/datos  →  200

[C6] Resumen y pago: la pasarela avisa por servidor, con firma, y el aviso llega DOS veces
    POST   /reservas/3a452d51-aeba-4242-90bf-64ceb3687087/pagos  →  201
      · total: $ 240.000
    POST   /pasarela/notificaciones  →  200
      · aviso 1: duplicado=False · efecto=boletos_emitidos
    POST   /pasarela/notificaciones  →  200
      · aviso 2: duplicado=True · efecto=boletos_emitidos

[C7] Boleto nominativo con QR
    GET    /reservas/3a452d51-aeba-4242-90bf-64ceb3687087/resultado  →  200
      · boleto: BOLETO DE ENSAYO N.º 0001 · ENSAYO-CLV-0001-KCHV · titular Laura R.
      · boleto: BOLETO DE ENSAYO N.º 0427 · ENSAYO-CLV-0427-YDZX · titular Laura R.
      · boleto: BOLETO DE ENSAYO N.º 0999 · ENSAYO-CLV-0999-Z9UB · titular Laura R.
      · contenido del QR: https://ensayo.clover.example/verificar/ENSAYO-CLV-0427-YDZX

[C9–C10] Mis boletos y detalle
    GET    /boletos  →  200
      · resumen: 1 rifa · 3 boletos
    GET    /boletos/54b7ce2c-4346-4089-8c36-1e9b51de60dc  →  200
      · estado: En venta · Faltan 31 días

[C15] Verificador público, sin cuenta
    GET    /verificador/ENSAYO-CLV-0427-YDZX  →  200
      · resultado: Boleto válido · titular Laura R.
    GET    /verificador/CLV-0427-ZZZZ  →  404
      · código inventado: No encontramos ese código. Revisa que esté completo: CLV, cuatro cifras y cuatro letras o números. Si lo copiaste de un mensaje, compáralo con el talón del boleto.

[C8] Pago rechazado: los números quedan libres
    POST   /rifas/RF-00210/reservas  →  201
    POST   /reservas/636c3931-f8ee-44f3-885d-a8f07f2f4941/pagos  →  201
    POST   /ensayo/pasarela/PG-ACCAM6ZCXT/resultado  →  200
    GET    /reservas/636c3931-f8ee-44f3-885d-a8f07f2f4941/resultado  →  200
      · variante: pago_fallido · El pago no se completó
      · números: 0428 Disponible
      · cobro: No se hizo ningún cobro.

[C8] Reserva vencida: pasan los 10 minutos sin pago
    POST   /rifas/RF-00210/reservas  →  201
    reloj de ensayo → 2026-12-01 12:16 (desplazamiento 659 s)
    GET    /reservas/272bcad3-1912-4347-943d-70b2cb425df2/resultado  →  200
      · variante: reserva_vencida · Tu reserva venció
      · números: 0429 Disponible
      · cobro: No se hizo ningún cobro.

[A6] Cierre de ventas
    reloj de ensayo → 2027-01-01 20:01 (desplazamiento 2706906 s)
    las sesiones duran 30 días: tras el salto del reloj todos vuelven a ingresar con código
    A1 · agomez: contraseña + código a a•••@clover.example → roles ['operaciones'], 31 permisos
    A1 · jtorres: contraseña + código a j•••@clover.example → roles ['operaciones'], 31 permisos
    A1 · vortiz: contraseña + código a v•••@clover.example → roles ['cumplimiento'], 29 permisos
    A1 · dcardenas: contraseña + código a d•••@clover.example → roles ['superadministrador'], 38 permisos
    A1 · crios: contraseña + código a c•••@clover.example → roles ['finanzas'], 11 permisos
    ingreso con código de un solo uso (buzón simulado): rifador144749@ejemplo.com → roles ['rifador']
    ingreso con código de un solo uso (buzón simulado): compradora144749@ejemplo.com → roles ['comprador']
    POST   /admin/rifas/RF-00210/cierre-ventas  →  200
      · reporte previo: emitidos 1000, vendidos 3, no vendidos 997, recaudo $ 240.000

[A6] Resultado en dos fuentes y confirmación (tres personas distintas)
    reloj de ensayo → 2027-01-01 23:40 (desplazamiento 2720045 s)
    el panel cierra la sesión tras 15 minutos sin actividad (A1): el equipo vuelve a ingresar
    A1 · agomez: contraseña + código a a•••@clover.example → roles ['operaciones'], 31 permisos
    A1 · jtorres: contraseña + código a j•••@clover.example → roles ['operaciones'], 31 permisos
    A1 · vortiz: contraseña + código a v•••@clover.example → roles ['cumplimiento'], 29 permisos
    A1 · dcardenas: contraseña + código a d•••@clover.example → roles ['superadministrador'], 38 permisos
    A1 · crios: contraseña + código a c•••@clover.example → roles ['finanzas'], 11 permisos
      · quien aprobó la rifa intenta capturar: No puedes capturar el resultado de esta rifa: aprobaste esta rifa. Lo hace alguien de Clover que no la aprobó.
    POST   /admin/sorteos/25b0908b-b10c-46c9-9446-d5428d4b8a65/capturas  →  200
    POST   /admin/sorteos/25b0908b-b10c-46c9-9446-d5428d4b8a65/capturas  →  200
    POST   /admin/sorteos/25b0908b-b10c-46c9-9446-d5428d4b8a65/confirmacion  →  200
      · número ganador: 0427
      · resultado: ganador_vendido

[C11 / R15] Resultado consultable
    GET    /rifas/RF-00210/resultado  →  200
      · premio mayor: 5427 serie 117
      · ganador: N.º 0427 · Laura R.
      · tus números: 0427 ganador, 0001 no_ganador, 0999 no_ganador
      · ¿ganaste?: True
      · sin sesión (C11) el nombre del ganador se oculta: None

[R17] Liquidación
    POST   /admin/rifas/RF-00210/liquidacion  →  201
      · boletos_vendidos: 3
      · ventas: $ 240.000
      · costo_pasarela: $ 6.960
      · devolucion_derechos: $ 11.166.400
      · devolucion_comision: $ 6.380.800
      · desembolso: $ 17.780.240
      · pagado_por_adelantado: $ 18.240.000
      · neto_despues_de_costos: − $ 459.760
      · estado_desembolso: espera_entrega
    GET    /rifador/rifas/RF-00210/liquidacion  →  200

[A10] Bitácora
    GET    /admin/bitacora/integridad  →  200
      · cadena de huellas íntegra: True (153 eventos)

[fin] Reloj de ensayo a la hora real
    reloj de ensayo → 2026-12-01 12:05 (desplazamiento 0 s)

Recorrido completo sin errores.
```

### 12.5 Estado del entorno

- **Base principal `clover`:** migrada de 0002 a 0006 sin vaciarla. Conserva los datos que crearon las apps: 53 usuarios y 19 rifas, 4 de ellas de 100.000. Tiene el equipo del panel con roles finos y contraseñas de ensayo, y **2 casos pendientes por cola**:
  - A3: verificaciones en revisión manual;
  - A4: rifas por revisar;
  - A5: rifas por radicar;
  - A6: sorteos por capturar y sorteos por confirmar.
- **Reponer pendientes** (sin tocar lo demás), desde `backend\`: `.\.venv\Scripts\python -m scripts.sembrar --pendientes`. Las rifas de A5 y A6 las aprobó agomez: por la separación de funciones, ella no captura ni confirma sus sorteos.
- **Equipo:** `--equipo` ajusta roles y contraseñas del panel.
- **API del puerto 8000:** reiniciada con el código final, contra la base principal. Para levantarla de nuevo, desde `backend\`: `Start-Process .\.venv\Scripts\uvicorn.exe -ArgumentList "app.main:app","--host","0.0.0.0","--port","8000" -WindowStyle Hidden -RedirectStandardOutput api-8000.log -RedirectStandardError api-8000.err.log`.
  En ensayo la API queda visible en la red local (`http://192.168.80.13:8000`, para probar desde el iPhone en la
  misma Wi-Fi). En producción `/ensayo/*` no existe aunque escuche en la red: 404 antes de autenticar y fuera del
  OpenAPI. El arranque del 01/12 agrega a `CLOVER_CORS_ORIGENES` los orígenes `http://192.168.80.13:<puerto>` de las
  apps (3000–3003, 3101–3103, 8081, 8101, 8102, 19006). El límite por IP (30 por minuto) se queda igual: solo aplica
  a pedir códigos, ingreso del panel, subir archivos y el verificador, no a navegar.
- **Bitácora:** íntegra.
- **Disco:** C: con unos 90 GB libres.

### 12.6 Lo que no funciona o quedó a medias (sin adornos)

- **Cambios no aditivos** (están en `CAMBIOS.md`):
  - **Categorías:** compradores debe pasar a los grupos.
  - **Permisos:** finanzas y moderación ya no ven A4 ni A6; el rol viejo `administrador` lo conserva todo.
  - **Sesiones del panel:** se cierran por inactividad.
  - **Fechas:** salen con `-05:00`.
  - **A3:** aprobar sin la aprobación automática del proveedor pide una nota de 20 caracteres.
- **Ingreso del panel:** el límite de 30 por minuto y por IP puede estorbar si el equipo sale a internet por una sola IP. Es un ajuste de configuración.
- **Exportación de la bitácora:** solo CSV; el PDF responde `422 FORMATO_NO_DISPONIBLE`.
- **«Permitir un nuevo intento» de A3:** se deduce del motivo y de la bitácora; falta su columna en `verificaciones_identidad`.
- **Caché de conteos:** es por proceso y se valida contra la base en cada petición, así que es exacta con varias réplicas, pero no ahorra la consulta de validación.
- **Subida de archivos:**
  - El lector usa una parte privada de Starlette (1.10): hay que revisarlo si se actualiza.
  - No hay cuota por usuario.
  - Un corte del proceso entre guardar y confirmar puede dejar un archivo huérfano.
  - Producción no tiene almacenamiento real.
- **Constantes que deberían ser parámetros:**
  - Plazos de A4 (72 h) y A5 (2 y 15 días hábiles).
  - Plazos del panel: 15 min de inactividad, 12 h de sesión, 5 intentos, 30 min de bloqueo.
- **A6:** no hice la asignación previa de las tres personas del sorteo ni «pedir confirmación a una persona».
- **R18:** soporte. **R19:** seguidores. **C16:** reclamos. Los tres son de la prioridad 3.
- **Correcciones que tocan la entrega:** la pausa de la entrega del premio durante una corrección no existe, porque no existe el módulo de entregas.
- **Prueba de rendimiento:** la de 100.000 tiene un margen amplio (60 s para crear las filas) por Docker en Windows. Con la base en reposo tarda unos 6 s.

### 12.7 Prioridad 3: cómo repartirla

Cada módulo es una sesión. Los contratos que ya existen y sirven a todos: archivos (`POST /archivos`), doble
aprobación (`registrar_accion`), motivos (`catalogo.motivos.validar`), permisos (`requiere_permiso`), bitácora,
parámetros con fuente y festivos.

| Módulo | Pantallas | Depende de | Ola |
| --- | --- | --- | --- |
| **M1 · Entrega del premio** | R16, C12–C14, A8 | Sorteos y archivos (hechos). Verificación del ganador con el proveedor simulado y archivos de identidad. Trámite `registrar_entrega` del operador. | 1 |
| **M2 · Reclamos y fraude** | A9, C16 (reclamos), R18 (soporte) | Nada nuevo; se enlaza a pagos, boletos y entregas por referencia. | 1 |
| **M3 · Configuración y fiscalización** | A11 (escritura de loterías, tamaños, categorías y matriz), A12 | Doble aprobación (hecha). A12 es de solo lectura y exportaciones con marca de agua. | 1 |
| **M4 · Perfiles, seguidores e intereses** | C18–C23, C19, R19 (seguidores) | Nada nuevo. Bloqueos y privacidad aquí. | 1 |
| **M5 · Preguntas de la rifa** | C20, R26 | M4 (perfil público del que pregunta), pero puede empezar con alias. | 1 |
| **M6 · Videos y Descubrir** | C17, R20, R21 | Archivos (hecho; falta un servicio de video y transcodificación). | 1 |
| **M7 · Dinero** | A7: desembolsos (doble aprobación sobre el umbral), conciliación, devoluciones, contracargos | **M1** para desembolsar (solo con la entrega cerrada). Conciliación y devoluciones pueden empezar en la ola 1. | 2 |
| **M8 · Mensajería** | C24–C28, R22–R25 (chat, grupos, canal; filtros de teléfonos y enlaces de pago) | **M4** (perfiles y bloqueos). Tiempo real: SSE o WebSocket. | 2 |
| **M9 · Moderación** | A13–A15 (videos, reportes, sanciones) y C29 | **M6** (videos), **M8** (mensajes), **M4** (perfiles). Sanciones con doble aprobación. | 2 |
| **M10 · Asistente** | C30, C31, R27, R28, A16 | Casi todo: usa la misma API con los permisos de quien habla; respuestas automáticas sobre **M5** y **M8**. | 3 |
| Transversal · Notificaciones reales | push, correo, SMS | Dispositivos (hecho). Necesita proveedores reales: decisión del usuario. | cuando se elija proveedor |

En paralelo: los seis de la ola 1 (M1 a M6) no comparten tablas ni rutas. La ola 2 empieza con M7 apenas M1
cierre la entrega, y con M8 y M9 cuando estén M4 y M6. El asistente va al final. Las migraciones conviene
centralizarlas en una sola sesión, como en esta ronda, para que no se pisen.
