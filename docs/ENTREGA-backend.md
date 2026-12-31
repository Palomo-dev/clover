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
.\.venv\Scripts\python -m scripts.migrar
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
- **Premio mínimo:** 40 % del total emitido en rifas autorizadas (Decreto 1068 de 2015, art. 2.7.3.12, modificado por el Decreto 1486 de 2024). En «Verificada por Clover» rige la regla propia de Clover: 30 % (decidido el 2026-12-24), que se cambia en el panel.
- **Máximo 2 rifas al mes por rifador**, contadas por el mes de envío a revisión. Falta confirmar cómo se cuenta el mes.
- **Fecha del sorteo a más de 30 días**: el día 31 es el primero válido.
- **Póliza:** por el valor del premio y vigente hasta 4 meses después del sorteo.
- **Tamaños y cifras:** 100/2, 1.000/3 y 10.000/4. El de 100.000 con serie está por validar (supuesto).
- **Premio:** nuevo, con factura a nombre del rifador, y boleto nominativo con QR.
- **Hora de cierre de ventas** (supuesto, ver 6.1): ¿el mismo día o el día hábil anterior?
- **Ganador no vendido** (supuesto): se sortea de nuevo con el siguiente sorteo de la misma lotería.
- **Edad mínima de 18 años** (supuesto: el decreto no la regula).
- **Grabación del sorteo con número aleatorio:** se guarda 24 meses desde el sorteo (`grabacion_meses_guardada`, supuesto del 25/12/2026). Falta confirmar cuánto exige la norma.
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

## 13. Prioridad 3 · integración de `dinero_entrega` (01/12/2026)

- **Integrado:** `INTEGRADOS = ["dinero_entrega"]`. Rama de migraciones unida al núcleo con `0009` (merge de `0008` y
  `dinero_entrega_0001`). Base principal migrada a `0009` sin vaciarla; la semilla del módulo creó 3 entregas y 2
  desembolsos a partir de las rifas ya sorteadas. API del 8000 reiniciada en `0.0.0.0` con 165 rutas.
- **Pedidos al núcleo atendidos:** `pagos.marcar_devuelto`; `boletos.anular_boleto` (y la máquina del boleto deja
  anular uno ya resuelto); rifas en venta, con ventas cerradas o con ganador no vendido pueden pasar a «cancelada»;
  `CLOVER_BANCO_SECRETO` (vacío en ensayo = el de la pasarela; obligatorio y propio en producción); «Otro motivo» en
  las listas de dinero y detalle opcional en «Entrega cerrada y conciliación sin diferencias» (migración `0008`); los
  eventos del módulo en `docs/backend-modulos.md` §7; la prueba de la matriz de permisos suma los de los módulos; la
  prueba de sustitutos ya no se salta (prueba los sustitutos directamente y que el dueño los reemplace).
- **Pendientes (no bloquean):** `sorteos.programar_nuevo_intento` («sortear de nuevo» decidido por el panel sigue en
  503); R15 y la liquidación de R17 siguen sin leer el estado real de la entrega y del desembolso (las apps deben usar
  `/entrega` y `/desembolso`); decidir si se liquida solo después del cierre de la entrega.

## 14. Pedidos del piloto al núcleo (infra/PEDIDOS.md §A) e integración de `piloto` (01/12/2026)

- **Criterio «API en internet»** (`Settings.ensayo_en_internet`): correo real, almacén S3 o `CLOVER_EN_INTERNET=true`
  (el mismo del arranque seguro del módulo `piloto`). La API del 8000 de este equipo (ensayo, buzón simulado, disco
  local) no cumple ninguno: conserva el buzón y la pasarela manual.
- **N1:** `app/core/seguridad_http.py` (`GuardaEnsayo`): en internet `/ensayo/buzon` → 404 (y fuera del OpenAPI), el
  resto de `/ensayo/*` exige sesión con `ensayo.herramientas` (401/403); segunda barrera en la ruta del buzón; en
  producción todo `/ensayo/*` → 404. Permiso nuevo en superadministrador y administrador (migración `0010`).
- **D1-a:** en internet la pasarela simulada aprueba sola: trabajo `aprobar_pagos_simulados` y, además, al consultar
  `GET /pagos/{referencia}`; aviso firmado con id fijo por pago (idempotente). Parámetros
  `pasarela_simulada_aprobacion_segundos` (5) y `pasarela_simulada_aprobacion_tipos` (compra de boletos y pago previo
  de la rifa: si solo se aprobaran compras, ningún rifador invitado podría publicar sin que el panel apruebe a mano;
  se quita `pago_previo_rifa` del parámetro si se quiere la letra estricta).
- **N2** notificador por `CLOVER_NOTIFICADOR`; **N3** almacén por `CLOVER_ALMACEN` (con S3 mal configurado falla
  claro, nunca cae al disco); **N4** cabeceras de seguridad, `no-store` en rutas personales y documentación apagada en
  internet; **N5** 413 sobre 1 MB (también por trozos); **N7** `requirements.lock` (el `Dockerfile`, de la sesión
  del piloto, aún instala de `requirements.txt`); **N9** panel solo con contraseña en internet y
  `scripts.contrasena_panel`; **N10** celular apagado antes de crear el código y `ingreso_celular` en `/entorno`.
- **N8:** plaza `piloto` (`pil_`, 8016), `INTEGRADOS = ["dinero_entrega", "piloto"]`, merge `0011`
  (`0010` + `piloto_0001`). Las 4 pruebas `xfail` del piloto pasan y se quitó la marca.
- **N6 no se hizo** (límites compartidos y por cuenta): es para producción, no bloquea el piloto.

## 15. Registro mínimo del jugador (Coljuegos, Requerimientos técnicos de rifas 2025, §3.3.2.1) (01/12/2026)

- **Leído:** §3.3.2.1, pp. 30–34 de `docs/coljuegos/requerimientos-tecnicos-rifas-2025-04.txt`. Además del resumen:
  el registro es para entrar a la «zona transaccional», correo y teléfono móvil son obligatorios, no se registra a
  menores de 18 (p. 33), se pide verificar la autenticidad de la identidad (p. 32) y controlar la territorialidad
  (rifas nacionales no venden fuera de Colombia; territoriales, fuera de su territorio).
- **Hecho (paquete del núcleo `app/modulos/jugadores/`, migración `0012`):** datos del jugador con origen por campo y
  fecha de confirmación; lectura del documento con adaptador (simulado en ensayo, real declarado → 503) que no guarda
  nada hasta confirmar, rechaza menores y borra fotos y lectura al confirmar o a los 30 minutos (parámetro);
  catálogo DIVIPOLA oficial (1.122, DANE en datos.gov.co, 24/01/2025), búsqueda y ubicación por coordenadas sin
  servicios externos; ubicación de reserva y pago con su hora y municipio (obligatoria en producción, marca en
  ensayo); sesión única; exigencia antes de pagar y cada 12 meses; parámetros con fuente «ley».
- **Criterios y dudas (ver `docs/coljuegos/DUDAS.md` D-11, D-13, D-14):**
  - *Sesión única:* «una sesión transaccional por usuario y en un solo DCR». Lo apliqué a todas las sesiones de las
    apps (web y móvil, compradores y rifadores): entrar en la web cierra el teléfono. El panel no cuenta. Si Coljuegos
    o el operador dicen que solo la sesión que compra, se afloja con el parámetro y el tipo de sesión.
  - *Ubicación:* hoy por la cabecera municipal más cercana (aproximado). Para saber con certeza el municipio y si el
    punto está fuera de Colombia hacen falta los límites del MGN del DANE (cargables, no descargados: son archivos
    grandes del geoportal). Por eso **no se bloquea por territorio** todavía; solo se captura.
  - *Autenticidad de la identidad:* el lector de documento es un paso; la verificación real (biometría o validación
    contra la Registraduría) es de un proveedor que decide el usuario.
- **En el 8000 de este equipo** la exigencia antes de comprar está apagada (`CLOVER_REGISTRO_JUGADOR_EXIGIDO=false`)
  hasta que las apps de compradores tengan la pantalla, para no cortar las pruebas desde el iPhone; el pago queda
  marcado `sin_registro_jugador`. La sesión única sí está activa.

## 16. Integración de `soporte_control` (01/12/2026)

- **Integrado:** `INTEGRADOS = ["dinero_entrega", "piloto", "soporte_control"]`. Merge `0013` de las dos cabezas:
  `dinero_entrega_0002` (revisión de Coljuegos que la sesión de dinero colgó de `0012` después de integrarse) y
  `soporte_control_0001` (cuelga de `0007`; su `down_revision` no se tocó). Una sola cabeza: `0013`.
- **Bloqueo de cuenta conectado (pedido 1, con el encargo de la integradora):** interfaz nueva `bloqueos_cuenta` en
  `app/core/proveedores.py` (`cuenta_bloqueada(db, usuario_id) -> bool`; sustituto: nadie bloqueado), registrada por
  el módulo (`contrato.BloqueosCuenta`, lee `sop_bloqueos` vigente). El núcleo la consulta en
  `acceso.servicio`: `solicitar_codigo` (no manda código), `ingresar` (después de validar el código, que queda
  usado), `sesion_por_token` (motivo «bloqueada»: la sesión abierta no sirve mientras dure; al levantarse vuelve a
  servir) y, por defensa, `boletos.servicio.pagar_reserva`. `usuario_actual` responde `403
  CUENTA_BLOQUEADA_POR_REVISION` con `detalles.motivo = "cuenta_bloqueada"`; `usuario_opcional` la trata como
  visitante. Como toda ruta con sesión pasa por ahí, también quedan cerrados pagar, publicar o enviar rifas, reclamar
  premios (y los websockets de mensajes cuando se integre social_mensajes). Prueba: `tests/test_bloqueo_cuenta.py` (bloqueada no pide código, no entra,
  su sesión no sirve y no paga; desbloqueada sí; bloquear a otra no toca a nadie). `contrato.exigir_cuenta_activa`
  del módulo usa el mismo error.
- **Pedidos atendidos:** 1 (arriba, salvo lo de reclamos); 4 (PDF de la bitácora en A10: `auditoria.consultas`
  admite formatos extra registrados por un módulo, `registrar_formato`, y soporte_control registra «pdf»); 6
  (`scripts.sembrar.sembrar_extensiones` imprime sin caerse por la codificación de la consola); 8 («Otro motivo» en
  las seis listas de A9 y A11, en `catalogo/motivos_base.py`; entra con la siembra, sin migración).
- **Pedidos no atendidos:** 1, la parte «los reclamos deben seguir abiertos para una cuenta bloqueada»: choca con
  «bloqueada no entra» (no hay sesión con qué reclamar); queda para decidir (p. ej. una sesión limitada a
  `/cuenta/reclamos`). 2 (funciones públicas de escritura del catálogo y de acceso para A11: grande; sigue el
  adaptador `escritura_nucleo.py`, que solo corre al aprobarse una doble aprobación). 3 (estado «deshabilitada» de
  categorías: cambio de esquema y de reglas del núcleo; decisión de producto). 5 (huella HMAC de la cuenta bancaria:
  esquema de rifadores y no hay cómo llenarla para las cuentas viejas). 7 es informativo. `acceso.bloqueado` (A-07 de
  Coljuegos, que el módulo ya escucha) no se publica: es del plan de Coljuegos, fuera de este encargo.
- **Cambios en el módulo (ya de la integradora):** `registro.py` registra el proveedor sin `suppress(ValueError)` y
  el formato «pdf» de la bitácora; `contrato.exigir_cuenta_activa` usa el error del núcleo; comentario de
  `declaraciones.LISTAS_NUCLEO_SIN_OTRO`.
- **Choques:** código de error `CUENTA_BLOQUEADA` (el módulo lo proponía con 403; el núcleo ya lo usa con 423 para el
  bloqueo temporal del panel por contraseñas) → el bloqueo de A9 sale con código propio
  `CUENTA_BLOQUEADA_POR_REVISION`. Sin choques de tablas, rutas, permisos, eventos, parámetros ni propósitos de
  archivo. La sesión de `dinero_entrega` sigue escribiendo en su carpeta (ya integrada) y agregó
  `dinero_entrega_0002` sobre `0012`.
- **Funciones de PostgreSQL:** nada nuevo respecto del núcleo (JSONB, secuencias con `nextval`, índices parciales y
  `array_agg` ya se usaban).
- **Pruebas saltadas del módulo:** ninguna (`skip`, `xfail` o `skipif`: 0).
- **Suite completa** (`clover_test`, sin `CLOVER_MODULOS`, núcleo + dinero_entrega + piloto + soporte_control):
  **447 passed, 0 failed, 0 skipped** en 39 min 31 s (antes 388; suman las 43 del módulo, las 2 de
  `test_bloqueo_cuenta.py` y las pruebas nuevas de Coljuegos que la sesión de dinero dejó en `tests/dinero_entrega/`).
  ruff y formato al día. Después de la corrida solo cambió el texto del mensaje del bloqueo (mismo código); se volvió
  a correr `test_bloqueo_cuenta.py`: 2 de 2.
- **Base principal `clover`:** `scripts.migrar` subió `soporte_control_0001`, `dinero_entrega_0002` (Coljuegos, de la
  sesión de dinero) y `0013`; `alembic_version = 0013`. Siembra: las 6 opciones «otro». Semilla de ensayo del módulo:
  REC-2026-0001 y 0002, SP-0001, un bloqueo en chat simulado y 1 alerta (documento compartido); 0 bloqueos de cuenta.
  Usuarios 79 → 94 (los nuevos llegaron por uso de las apps durante la integración, no por la semilla), rifas 22,
  boletos 951: nada bajó.
- **API del 8000:** reiniciada en `0.0.0.0` con 215 rutas; `/salud` por la red y `/ensayo/buzon` responden 200.
  Contrato regenerado: 238 de 238 listos; `CUENTA_BLOQUEADA_POR_REVISION` en `ERRORES.md`.

## 17. Integración de `social_contenido` (01/12/2026)

- **Integrado:** `INTEGRADOS = ["dinero_entrega", "piloto", "soporte_control", "social_contenido"]`. Merge `0014` de
  las dos cabezas: `0013` y `social_contenido_0001` (cuelga de `0007`; su `down_revision` no se tocó). No apareció
  ninguna cabeza nueva de otro módulo integrado (dinero_entrega sigue en `dinero_entrega_0002`, bajo `0013`). Una sola
  cabeza: `0014`.
- **Interfaz `relaciones`:** `RelacionesClover` cumple `app/core/proveedores.Relaciones` (mismos cuatro métodos y
  mismos nombres de parámetros) y, con el módulo integrado, `obtener("relaciones")` ya no es el sustituto. Lo prueba
  `tests/social_contenido/test_integracion.py`, que compara las firmas con `inspect`. Es el bloqueo **entre
  personas** (C23). No hay que confundirlo con `bloqueos_cuenta` (A9).
- **Objetivos de reporte** `video`, `pregunta` y `perfil`: quedan registrados y `objetivo_reporte(tipo)` los
  encuentra (`describir` y `ocultar` probados con un video real). **`soporte_control` no los consume.** Su A12 es
  fiscalización, no reportes de contenido. Quien los usa es `reportes.py` de `social_mensajes` (A14), que todavía no
  está integrado.
- **Pedidos atendidos:**
  - **1.** `archivos.servicio.abrir_publico(db, referencia, propositos=None)`: sin permisos ni bitácora, nunca abre lo
    sensible ni lo de identidad, y si se le pasan `propositos` solo abre esos. El adaptador del módulo lo usa con
    `video_contenido`, `portada_video` y `foto_perfil`, y ya no lee `ruta_interna`. Prueba:
    `test_archivos.py::test_abrir_publico_sin_permisos_pero_nunca_lo_sensible`.
  - **2.** Interfaz nueva `preguntas` en `proveedores`. Métodos: `contar` (sustituto 0), `pendientes_rifador`
    (sustituto `None`) y `responder_automatico` (sustituto 503). El núcleo no importa el módulo.
    - La ficha C2 (`rifas/catalogo_publico.py`) devuelve el conteo real de preguntas.
    - `GET /rifador/inicio` devuelve `preguntas_sin_responder` real (R6/R22). En `rifadores/servicio.py` se importa
      como `obtener_interfaz`, porque ese archivo ya llama `proveedores` a otra cosa.
    - `test_rifador_r2.py::test_inicio_trae_contadores_en_null` acepta `0` cuando el dueño está activo.
  - **4, en parte.** `responder_automatico` del asistente va en la misma interfaz. Falta `pendientes(db, rifa_codigo)`:
    el módulo no lo implementa.
  - **7.** Ya estaba hecho desde la integración de `dinero_entrega`: `test_permisos_r2` suma los permisos de los
    módulos. El módulo sigue sin declarar permisos propios: usa `videos.ver`, `videos.decidir`,
    `autorizaciones.tramitar` y `reportes.sancionar`.
  - **8.** No hizo falta tocar nada: `main.py` ya registra `Modulo.trabajos` como
    `social_contenido.retirar_videos_sin_venta`. Hay una prueba que lo comprueba.
- **Pedidos no atendidos:**
  - **3.** Territorio desde la autorización (evento `rifa.autorizada` con departamentos). Es del plan de Coljuegos
    (territorialidad, D-13) y el núcleo no tiene ese dato. Sigue el supuesto: sin registro, la rifa es nacional, y
    A5/A13 lo registran a mano.
  - **5.** Entregas públicas con acta para C19. Es de `dinero_entrega` (otra carpeta, sesión activa), así que va como
    pedido a esa sesión o como método nuevo de la interfaz `entregas`.
  - **6.** Unificar los alias. Es una decisión de producto, ver el choque más abajo.
- **Arreglos en el núcleo encontrados al integrar:**
  - `test_modulos_marco.py::test_ninguna_ruta_se_declara_dos_veces` **no revisaba nada.** Con FastAPI 0.165 los
    routers incluidos quedan como `_IncludedRouter` y `app.routes` solo trae `/docs` y `/openapi.json`. Ahora baja a
    `original_router` y exige más de 200 rutas.
  - Se revisaron a mano los solapes con parámetros entre las 52 operaciones del módulo y las demás: no hay ninguno.
- **Cambios en el módulo (ahora de la integradora):**
  - `adaptador_video.VideoSimulado.abrir` usa `abrir_publico`.
  - `preguntas.PreguntasClover` y su registro en `registro.py`.
  - `tests/social_contenido/test_perfiles.py` devuelve el proveedor `sanciones` que hubiera antes, en vez de borrarlo.
    Con `social_mensajes` integrado, si lo borraba dejaba al resto de la suite sin el real.
  - Prueba nueva `tests/social_contenido/test_integracion.py` (4 pruebas).
- **Choques (no resueltos, para decidir):**
  - **Código `ALIAS_INVALIDO`.** Acceso lo usa para el alias de la cuenta (2–40 caracteres, con espacios) y el módulo
    para el alias social (3–20, `[a-z0-9._]`), con mensajes distintos. `ERRORES.md` solo muestra el de acceso. Es el
    mismo tema que el pedido 6.
  - **Propósito `video_contenido` (futuro).** `asistente`, todavía no integrado, también lo registra, pero con
    `tipos.VIDEO` (100 MB) y no con los 200 MB de este módulo. `registrar_proposito` deja ganar al último que
    registra, así que al integrar el asistente el límite de R20 quedaría en 100 MB sin aviso.
  - **Nombres de eventos parecidos.** `usuario.bloqueado` y `usuario.desbloqueado` (entre personas) frente a
    `cuenta.bloqueada` y `cuenta.desbloqueada` (A9) y `acceso.bloqueado` (A-07). No chocan, pero se pueden confundir;
    quedó anotado en §7.
  - Sin choques de tablas (`soc_`), rutas, permisos, listas de motivos, parámetros (`soc_`) ni nombres de interfaz.
- **Funciones de PostgreSQL nuevas, todas en `descubrir.py` y `videos.py` del módulo:**
  - En el puntaje del feed: `extract(epoch …)`, `greatest` y `least`.
  - `= ANY(array)` para el territorio.
  - Contención JSONB `@>` para filtrar la cola A13 por chequeo.
  - Ya se usaban en el núcleo: `ARRAY`, `cardinality`, `CHECK` con `~`, `INSERT … ON CONFLICT` e índice sobre
    `lower(alias)`.
  - Para otra base habría que reescribir el puntaje (o calcularlo en Python) y el filtro por chequeo.
- **Pruebas saltadas del módulo:** ninguna (0 `skip`, `xfail` o `skipif`).
- **Limitaciones del módulo que siguen** (su `ENTREGA.md` §8):
  - Respuestas sin `response_model`.
  - Video simulado: sin conversión ni miniaturas.
  - Los videos de rifadores suspendidos siguen en el feed, porque `sanciones` solo expone `vigente(usuario)`.
  - La revisión previa es simulada.
- **Suite completa** (`clover_test`, sin `CLOVER_MODULOS`, núcleo + dinero_entrega + piloto + soporte_control +
  social_contenido): **507 passed, 0 failed, 0 skipped** en 13 min 33 s (antes 447; suman las 55 del módulo, sus 4 de integración y 1 de `abrir_publico`). ruff y formato al día (excluidos `asistente` y `social_mensajes`).
- **Base principal `clover`:**
  - `scripts.migrar` subió `social_contenido_0001` y `0014`; `alembic_version = 0014`.
  - Siembra: las listas `retiro_video` y `ocultar_pregunta` (9 motivos) y los 16 parámetros `soc_`.
  - Semilla de ensayo del módulo:
    - 7 videos (6 publicados en 6 rifas en venta y 1 en revisión con riesgo alto), con 7 archivos MP4 de ensayo.
    - 3 preguntas en RF-00151 (1 respondida), 4 perfiles sociales y laura.r siguiendo al rifador de la primera rifa.
  - Las semillas de los demás módulos no agregaron nada.
  - Usuarios 94, rifas 22, boletos 951: nada bajó. Archivos 40 → 47.
- **API del 8000:**
  - Reiniciada en `0.0.0.0` con 257 rutas; `/salud` por la red y `/ensayo/buzon` responden 200.
  - `GET /descubrir` sirve los videos de la semilla.
  - `/videos/VD-00001/contenido` con `Range` responde 206 (ya por `abrir_publico`).
  - La ficha de RF-00151 dice `preguntas: 3`.
- **Contrato:** regenerado, 290 de 290 listos.

## 18. Integración de `social_mensajes` (01/12/2026)

- **Integrado:** `INTEGRADOS = ["dinero_entrega", "piloto", "soporte_control", "social_contenido", "social_mensajes"]`.
  Merge `0015` de las dos cabezas: `0014` y `social_mensajes_0001` (cuelga de `0007`; su `down_revision` no se tocó).
  No apareció ninguna cabeza nueva de otro módulo integrado. Una sola cabeza: `0015`.
- **Sanciones conectadas en el núcleo (pedido 1 y encargo de la integradora).** `acceso.servicio` consulta
  `proveedores.obtener("sanciones").vigente` (`sancion_vigente`, `cuenta_expulsada`, `exigir_sin_suspension`):
  - **Expulsión aprobada** (A15 «cierra la cuenta»): `solicitar_codigo` no manda código, `ingresar` no abre sesión (el
    código queda usado) y `sesion_por_token` devuelve el motivo «expulsada», con lo que `usuario_actual` responde `403
    CUENTA_EXPULSADA` en toda ruta con sesión (`usuario_opcional` la trata como visitante). Al levantarse, la misma
    sesión vuelve a servir. **Excepción decidida:** la dependencia nueva `usuario_para_apelar` acepta la sesión del
    expulsado SOLO en `GET /cuenta/sanciones` y `POST /cuenta/sanciones/{codigo}/apelacion` (el PLAN del módulo y A15
    dicen que el expulsado ve su sanción y apela). Al pedir código, el error no trae el código de la sanción (quien
    pide no probó ser el dueño).
  - **Suspensión** (incluida la preventiva de una expulsión por aprobar): según g3 A15 («No puede comprar, escribir,
    publicar videos ni crear rifas o grupos. Conserva sus boletos, ve sus sorteos y puede reclamar premios») **sí
    entra**: no se le cierra la sesión. `403 CUENTA_SUSPENDIDA` con la fecha de fin en el mensaje (la preventiva, sin
    fecha) en: `boletos.reservar` (con sesión), `asociar_reserva`, `pagar_reserva`; `rifas.crear_borrador`,
    `iniciar_pago_previo` (pagar y enviar), `reenviar`, `publicar`; y en `social_contenido` `videos.subir`,
    `preguntas.preguntar` y `preguntas.responder`. `exigir_sin_suspension` también exige que no haya bloqueo de A9.
  - Códigos `CUENTA_SUSPENDIDA` y `CUENTA_EXPULSADA` (403), los mismos que el módulo ya usaba en el chat con el mismo
    significado, distintos de `CUENTA_BLOQUEADA_POR_REVISION`. `detalles`: `{motivo, sancion, hasta, preventiva}`.
  - Tiempo real del módulo: `_usuario_por_token` traduce el motivo «expulsada» a 4403 (antes de esto habría caído en
    4401); el SSE responde 403 `CUENTA_EXPULSADA` igual.
  - Pruebas: `tests/test_sanciones_nucleo.py` (4, con proveedor falso) y `tests/social_mensajes/test_integracion.py`
    (flujo real de A14/A15: suspendido no reserva y sí entra; expulsado no entra, WebSocket 4403, SSE 403, pero ve y
    apela su sanción).
- **«Bloquear también» de C29 (pedido 2):** método nuevo `relaciones.bloquear(db, de, a) -> bool` en
  `app/core/proveedores.py` (sin commit; sustituto: no hace nada, lo anota con `logging.warning` y devuelve `False`).
  `social_contenido.relaciones.RelacionesClover.bloquear` reutiliza la función de `PUT /bloqueos/{codigo}` (refactor:
  `_bloquear_par`, sin commit; corta los seguimientos, bitácora y `usuario.bloqueado`); no bloquea a sí mismo, a
  cuentas del panel ni a cuentas inactivas (`False`). `social_mensajes.reportes.crear` usa el valor que devuelve
  (antes marcaba `bloqueo_aplicado: true` con solo encontrar el método) y, si el bloqueo falla, el reporte ya guardado
  no se pierde. Prueba con el proveedor real: después de reportar con «bloquear», `esta_bloqueado` es True en las dos
  direcciones, `puede_escribir` es False y ninguno puede escribir en la conversación (403).
- **Pedidos atendidos:** 1 y 2 (arriba); 4 (adaptador en `soporte_control`: `reglas.al_mensaje_filtrado` escucha
  `mensaje.filtrado` y, si hubo teléfono o dato/enlace de pago, abre la alerta «contacto_fuera» de A9 sin extracto; un
  correo o enlace de redes solo, no; prueba en `test_integracion.py`); 6 (contrato: los routers del módulo entran
  solos; `scripts.exportar_contrato` ahora cuenta los WebSocket de los módulos activos como «WS», así
  `/mensajes/tiempo-real` sale «listo»; eventos en `docs/backend-modulos.md` §7).
- **Pedidos no atendidos:**
  - 1, la parte «el expulsado sin sesión abierta pueda apelar» (enlace firmado en el correo de la expulsión): grande,
    queda para decidir. Hoy solo apela quien conserva la sesión en el teléfono.
  - 3 (interfaz `riesgo_reportes` del asistente para A14/A15): la interfaz debe acordarse con `asistente`, que no está
    integrado; `sugerencia` sigue en `null`.
  - 4, «levantar el bloqueo de un mensaje» (lo pidió soporte_control): no existe en el módulo.
  - 5 (`scripts.sembrar --reiniciar` falla al bajar `0004` con roles de 18 caracteres): hallazgo correcto del núcleo,
    pero arreglarlo pide decidir si `--reiniciar` debe borrar el esquema en vez de bajar migraciones; no se tocó.
  - `GET /rifador/inicio` → `mensajes_sin_leer` sigue en `null` (no estaba pedido; haría falta un método de
    `mensajeria`). La app usa `GET /mensajes/contador`.
- **Cambios en el módulo (ahora de la integradora):** `rutas.py` (`/cuenta/sanciones…` con `usuario_para_apelar`; SSE
  revisa «expulsado» antes que «no autenticado»), `tiempo_real.py` (motivo «expulsada» → 4403), `reportes.py`
  (`bloqueo_aplicado` con el resultado real). Pruebas: `tests/social_mensajes/conftest.py` (nuevo: el módulo se
  probó con el sustituto de `relaciones`; con `social_contenido` integrado, un comprador por defecto solo recibe de
  quien sigue y las escenas no crean seguimientos, así que sus pruebas vuelven al sustituto salvo las marcadas
  `relaciones_reales`), `test_reportes.py::test_no_se_reporta_lo_que_no_se_ve_ni_lo_propio` (`video` ya es
  reportable: un video inexistente da 404; `TIPO_NO_REPORTABLE` se prueba con un tipo que nadie registra) y
  `test_integracion.py` (nuevo, 6 pruebas: firmas de `sanciones`, `mensajeria` y `relaciones.bloquear`; sanciones
  reales; bloquear también; A14 con `video`, `pregunta` y `perfil`; alerta de A9).
- **Interfaces:** `ProveedorSanciones` y `ProveedorMensajeria` cumplen las firmas de `app/core/proveedores.py` y
  `obtener(...)` ya no da el sustituto (prueba con `inspect`). A14 recibe reportes de `video`, `pregunta` y `perfil`
  (los de social_contenido; `perfil` ahora lo describe social_contenido, no la lectura directa de `usuarios`).
- **Choques:**
  - `ALIAS_INVALIDO`: `social_mensajes` no lo usa. Sigue el choque conocido entre acceso y social_contenido.
  - `CUENTA_SUSPENDIDA` y `CUENTA_EXPULSADA` salen del núcleo y del módulo con el mismo significado y mensajes distintos
    (el del núcleo habla de comprar y rifas; el del módulo, de escribir). No es choque de significado.
  - Códigos genéricos repetidos con el mismo sentido (`ARCHIVO_INVALIDO`, `MOTIVO_DESCONOCIDO`, `RIFA_NO_ENCONTRADA`,
    `USUARIO_NO_ENCONTRADO`, `PESTANA_INVALIDA`, `FILTRO_INVALIDO`, `DEMASIADOS_ADJUNTOS`); `ESTADO_INVALIDO` lo usa el
    módulo para una pestaña inválida y `sorteos` para un filtro de estado: mismo tipo de error, sin conflicto real.
  - Sin choques de tablas (`msj_`), rutas (se revisaron los solapes con parámetros entre las rutas del módulo y
    las demás: ninguno), permisos (usa los de A11), parámetros, listas de motivos, eventos, propósitos de archivo ni
    acciones de doble aprobación.
  - De producto: con el proveedor real de `relaciones`, invitar a un grupo y abrir un chat respetan «Quién puede
    escribirte» de C23 (un comprador, por defecto, solo recibe de quien sigue). Es lo que pide el diseño, pero cambia lo
    que el módulo vio en su recorrido (allí todos podían escribir).
- **Funciones de PostgreSQL:** las del módulo (secuencias con `nextval`, `INSERT … ON CONFLICT`, `FOR UPDATE`, JSONB)
  ya se usaban en el núcleo; nada nuevo.
- **Pruebas saltadas del módulo:** ninguna (0 `skip`, `xfail` o `skipif`).
- **Suite completa** (`clover_test`, sin `CLOVER_MODULOS`, núcleo + los cinco módulos integrados): **795 passed, 0
  failed, 0 skipped** en 15 min 25 s (antes 507; suman las 278 del módulo y 10 nuevas de la integradora: 4 de
  `test_sanciones_nucleo.py` y 6 de `test_integracion.py`). Una corrida anterior dio 2 fallas: el ajuste de
  `test_reportes.py` (arriba) y `test_cimientos.py::test_rifa_de_100000_numeros_se_crea_y_reserva_rapido` (330 s para
  crear 100.000 números con el equipo cargado: esa corrida tardó 61 min; sola pasa y en la corrida final también).
  ruff y formato al día (excluido `asistente`).
- **Base principal `clover`:** `scripts.migrar` subió `social_mensajes_0001` y `0015`; `alembic_version = 0015`.
  Siembra: la lista `reporte_usuario` y los parámetros del módulo. Semilla de ensayo del módulo: chat de Laura con
  Motos del Valle (CV-000001, teléfono y enlace de pago ocultos), Laura con andres.m, grupo «Moteros de Medellín»
  (CV-000003), canal de RF-00142 (CV-000004) con dos novedades, RP-00001 por revisar contra juanca88 y SN-00001
  (suspensión de 30 días de pao.v con apelación por resolver: pao.v no compra ni crea rifas durante 30 días en el
  8000). 5 conversaciones y 17 mensajes. Las semillas de los demás módulos no agregaron nada. Usuarios 95, rifas 22,
  boletos 954, archivos 47: nada bajó.
- **API del 8000:** reiniciada en `0.0.0.0` con 303 rutas; `/salud` por la red y `/ensayo/buzon` responden 200;
  `/mensajes/bandeja` sin sesión, 401.
- **Contrato:** regenerado, 343 de 343 listos (el WebSocket incluido); `CUENTA_SUSPENDIDA` y `CUENTA_EXPULSADA` en
  `ERRORES.md` (acceso, social_mensajes).

## 19. Integración de `asistente` (01/12/2026)

- **Integrado:** los seis módulos de la plaza están en `INTEGRADOS` (`asistente` al final). Merge `0016` de `0015` y
  `asistente_0001` (cuelga de `0007`; su `down_revision` no se tocó). No apareció ninguna cabeza nueva de otro módulo.
  Una sola cabeza: `0016`. Hay una carpeta nueva `app/modulos/transparencia` (otra sesión, no integrada): quedó fuera
  del lint y de la suite.
- **Proveedor de modelo:** sin configuración rige `simulado` (determinista, sin red). `claude` sigue apagado y su
  paquete `anthropic` NO se instaló ni se agregó a `requirements.txt`; se importa de forma perezosa dentro de
  `ProveedorClaude` (sin el paquete: `503 ASISTENTE_NO_DISPONIBLE`). En producción, `simulado` lanza `ValueError` al
  arrancar: `_al_iniciar` ahora lee los ajustes (antes fallaba recién en la primera pregunta, con un 500), igual que el
  operador simulado del núcleo; con `claude` nunca cae al simulado. Prueba: `tests/asistente/test_integracion.py`
  (incluye una conversación con los sockets bloqueados: 0 intentos de conexión).
- **Choque `video_contenido` (resuelto así, a decisión de la integradora):** `social_contenido` (dueño, R20) lo registra
  con 200 MB y el asistente lo volvía a registrar con `tipos.VIDEO` (100 MB); ganaba el último. El asistente ya no lo
  registra: usa el de social_contenido si existe (subtítulos de R27 aceptan `video_premio` o `video_contenido`).
  `archivos.tipos.registrar_proposito` ahora lanza `ValueError` si un propósito ya registrado (del núcleo o de un
  módulo) se redefine con un límite distinto; registrarlo igual sigue siendo idempotente. Pruebas:
  `test_modulos_marco.py` y `test_integracion.py` (el límite sigue en 200 MB).
- **Interfaces:** `riesgo_rifas` (`asistente.riesgo.RiesgoRifas`) cumple la firma de `app/core/proveedores.py`. El
  detalle A4 la llamaba, pero **`RifaPanelDetalle` no tenía el campo y la respuesta lo descartaba**: se agregó
  `sugerencia: SugerenciaPanel | None` (aditivo). `mensajeria` es la real de social_mensajes: R28 publica en el chat
  real y R23 lee el hilo real (prueba marcada `mensajeria_real`). El `conftest.py` del módulo **borraba la mensajería
  real** después de cada prueba propia; ahora la aparta y la devuelve (sus pruebas siguen con el sustituto o su falsa).
  El asistente no usa `preguntas` (no responde preguntas públicas de C20 por `responder_automatico`): queda como pedido.
  «Sugerencia del asistente» de A14/A15 (`riesgo_reportes`, pedido 3 de social_mensajes): el asistente no ofrece nada
  usable; sigue en `null`.
- **Compra guiada:** `controles.exigir` ahora llama `boletos.servicio.validar_compra` (contrato público nuevo, pedido 6:
  venta y cierre, quién compra, sanción de A15 y bloqueo de A9; `reservar` usa la misma función). Antes el suspendido
  recibía el resumen y el 403 llegaba al confirmar con la propuesta ya cancelada. Prueba de integración con los
  proveedores reales: registro, ubicación, sesión única, bloqueo de A9 y suspensión de A15; y
  `test_sanciones_nucleo.py::test_validar_compra_es_el_mismo_control_que_reservar`.
- **Pedidos atendidos:** 3 (A4), 4 (tabla de eventos), 6 (`validar_compra`). **No atendidos:** 1 (paquete `anthropic`:
  por instrucción, el proveedor real queda apagado), 2 (volver públicas las funciones del núcleo que lee: grande), 5
  (paso del asistente en el recorrido de ensayo: no hizo falta para integrar). 7 es informativo.
- **Otros arreglos:** `test_modulos_marco.py::test_con_un_modulo_en_construccion…` usaba «asistente» como módulo en
  construcción; ahora lo simula sacándolo de los integrados.
- **Choques:** `video_contenido` (arriba). Sin choques de tablas (`asi_`), rutas, permisos (usa `asistente.ver` y
  `asistente.corregir`), parámetros, listas de motivos ni eventos. Detalle menor: el panel espera `accion` en texto
  («Rechazar») y el asistente manda un código (`revisar_primero`); anotado en CAMBIOS.
- **Funciones de PostgreSQL:** nada nuevo (JSONB, secuencia con `nextval`/`lpad`, `SKIP LOCKED` ya se usaban).
- **Pruebas saltadas del módulo:** ninguna (0 `skip`, `xfail` o `skipif`).
- **Suite completa** (`clover_test`, sin `CLOVER_MODULOS`, núcleo + los seis módulos): **926 passed, 0 failed, 0
  skipped** en 20 min 59 s (antes 795; suman las 124 del módulo, 6 de integración y 1 de `validar_compra`). ruff y
  formato al día (excluido `transparencia`).
- **Base principal `clover`:** `scripts.migrar` subió `asistente_0001` y `0016`; `alembic_version = 0016`. Semilla de
  ensayo: automáticas en RF-00142 (2 preguntas en el registro), una conversación de Laura (9 mensajes) y 1 caso de A16.
  Usuarios 95, rifas 22, boletos 954, archivos 47: nada bajó.
- **Contrato:** regenerado, 374 de 374 listos (31 operaciones nuevas).
- **API del 8000:** reiniciada en `0.0.0.0` con 331 rutas; `/salud` por 192.168.80.13 y `/ensayo/buzon` responden 200;
  `/asistente/presentacion` sin sesión, 401.
