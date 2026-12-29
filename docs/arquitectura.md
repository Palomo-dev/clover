# Clover · arquitectura del backend

Monolito modular en Python 3.12 + FastAPI, PostgreSQL 16 con Alembic. Un solo backend para las apps de
compradores, rifadores y el panel. Este documento es corto a propósito: dice cómo está partido el código,
qué contrato expone cada módulo y qué reglas no se rompen.

## 1. Capas y carpetas

```
backend/            (el código; la documentación vive en docs/ de la raíz)
  app/
    core/            configuración, base de datos, errores, registros, reloj, dinero, máquinas de estados,
                     seguridad, límite de consultas, paginación
    modulos/
      catalogo/      parámetros del negocio (con fuente), catálogo de tamaños de rifa, loterías, entorno,
                     herramientas de ensayo
      auditoria/     bitácora solo-agrega con huellas encadenadas
      acceso/        usuarios, roles, códigos de un solo uso, sesiones, notificador simulado
      rifadores/     perfil del rifador, verificación de identidad (con el módulo `identidad`), cuenta bancaria
      rifas/         rifa por pasos, simulador, pago previo, revisión, autorización, publicación, catálogo público
      operador/      capa de operador: interfaz + modos simulado / aliado / propio
      pagos/         pasarela simulada, aviso firmado idempotente, libro de doble partida
      boletos/       números, reservas con vencimiento, boletos nominativos, verificador público
      sorteos/       cierre de ventas, reporte previo, resultado en dos fuentes, ganador, liquidación, corrección
      aprobaciones/  doble aprobación genérica (quien pide no aprueba), acciones registradas por cada módulo
      archivos/      subida de archivos: almacén local simulado, límites por propósito, referencias ARC-…
    main.py          ensambla los routers
    trabajos.py      trabajos en segundo plano (vencer reservas, cerrar ventas vencidas)
  alembic/           migraciones
  tests/             pytest contra PostgreSQL real (base clover_test)
  scripts/           semilla, recorrido de ensayo y exportación del contrato
docs/
  arquitectura.md    este documento
  ENTREGA-backend.md qué quedó hecho y qué falta
  api/openapi.json   contrato de la API (lo genera backend/scripts/exportar_contrato.py)
  api/ESTADO.md      cada endpoint del alcance por pantalla: «listo» o «pendiente»
```

Cada módulo tiene `modelos.py` (tablas), `servicio.py` (lógica; su contrato está en el docstring),
`rutas.py` (endpoints delgados) y, si hace falta, `esquemas.py`.

**Fronteras.** Un módulo solo escribe sus propias tablas. Para cambiar algo de otro módulo llama a su
contrato público (las funciones documentadas abajo). Leer tablas ajenas para armar una respuesta se
permite solo en consultas de lectura. Los servicios hacen `commit` explícito al terminar una operación
de escritura; las funciones de contrato marcadas «no hace commit» se llaman dentro de la transacción de
quien llama.

## 2. Contratos entre módulos

| Módulo | Contrato | Para qué |
| --- | --- | --- |
| catalogo | `parametros(db) -> Parametros`, `validar_fecha_sorteo`, `fechas_validas`, `siguiente_sorteo`, `tamano_para_crear`, `cifras_para`, `regla_para`, `numero_ganador`, `formato_numero`, `parametros_desde_dict` | Toda regla legal, supuesto o tamaño se lee de aquí |
| auditoria | `registrar(db, accion, entidad, entidad_id, actor, datos)` | Cada cambio de estado y cada acción del panel |
| acceso | `dependencias.usuario_actual / usuario_opcional / requiere_rol / solo_admin / lectura_panel`, `servicio.agregar_rol` | Autenticación y roles |
| operador | `servicio.tramitar(db, modo, tipo, datos, rifa_id, rifador_id, actor)` | Seis trámites; usa el modo grabado en la rifa |
| pagos | `crear_pago`, `registrar_manejador(tipo, al_aprobar, al_rechazar)`, `asentar`, `PagoNoAplicable` | Cobros y libro contable |
| rifas | `ciclo.obtener`, `ciclo.cambiar_estado`, `ciclo.cupo_mes`, `ciclo.quien_aprobo`, `reglas.*` | Estado y cuentas de la rifa |
| boletos | `numeros.inicializar_numeros`, `numeros.conteos`, `numeros.cerrar_reservas_activas`, `numeros.ventas`, `numeros.formato_numero` | Números y ventas |

## 3. Modelo de datos (tablas)

- **catalogo:** `parametros` (clave, valor JSON, unidad, fuente `ley|supuesto`, referencia), `tamanos_rifa` (cantidad potencia de 10, cifras, regla de sorteo, estado `habilitado|por_validar`, fuente), `loterias`, `reloj_ensayo`.
- **auditoria:** `eventos_auditoria` (solo agrega: un disparador rechaza UPDATE, DELETE y TRUNCATE; cada fila guarda la huella SHA-256 de la anterior).
- **acceso:** `usuarios` (documento marcado sensible), `usuario_roles`, `codigos_acceso` (solo huella HMAC del código), `sesiones` (solo huella del token), `buzon_simulado`.
- **rifadores:** `perfiles_rifador`, `verificaciones_identidad` (las fotos viven en el almacén: aquí van sus referencias, que se sueltan a los 90 días), `cuentas_bancarias` (últimos 4 dígitos + referencia de bóveda simulada).
- **rifas:** `rifas` (premio, números, sorteo, póliza, pagos previos, parámetros congelados al pagar, autorización, modo de operador grabado), `evidencias_rifa`, `historial_estados_rifa`.
- **operador:** `tramites_operador`.
- **pagos:** `pagos`, `notificaciones_pasarela` (`evento_id` único), `movimientos_contables` (doble partida).
- **boletos:** `numeros_rifa` (una fila por número, creadas al publicar), `reservas`, `boletos` (índice único parcial rifa+número para no anulados).
- **sorteos:** `reportes_ventas`, `sorteos` (un intento por sorteo; si el ganador no se vendió hay intento 2), `capturas_resultado` (fuentes 1 y 2), `liquidaciones`.

## 4. Máquinas de estados

Todas en código (`MaquinaEstados`) y respaldadas por `CHECK` en la base. Una transición fuera de la tabla
lanza `TRANSICION_NO_PERMITIDA` (409).

- **Rifa:** borrador → en_revision → (aprobada | devuelta | rechazada); devuelta → en_revision;
  aprobada → radicada → (autorizada | rechazada); autorizada → en_venta → ventas_cerradas →
  (sorteada | ganador_no_vendido); ganador_no_vendido → (sorteada | ganador_no_vendido);
  sorteada → premio_entregado → liquidada. Borrador y devuelta → cancelada.
- **Reserva:** activa → (pagada | vencida | cancelada).
- **Pago:** pendiente → (aprobado | rechazado | por_devolver); aprobado → por_devolver → devuelto.
- **Boleto:** vigente → (ganador | no_ganador | anulado).
- **Verificación:** sin_enviar → (aprobada | en_revision_manual | rechazada); en_revision_manual → (aprobada | rechazada); rechazada → reintento.
- **Sorteo:** programado → confirmado.

## 5. Reglas que no se rompen

1. **Dinero en pesos enteros**, porcentajes en puntos básicos (1400 pb = 14 %), redondeo al peso con mitades hacia arriba (`core/dinero.py`).
2. **Fechas con zona**; la base guarda UTC y el negocio razona en America/Bogota (`core/reloj.py`). Nadie llama `datetime.now()`: se usa `reloj.ahora()`, que en ensayo se puede adelantar.
3. **Un número no se vende dos veces:** reservar es `UPDATE numeros_rifa ... WHERE estado = 'disponible'` en la misma transacción; si no se tomaron todos, se deshace todo. Además, índice único parcial en `boletos`.
4. **El aviso de pago es idempotente:** `evento_id` único y el pago se bloquea (`FOR UPDATE`) antes de aplicar; un pago que ya no está pendiente no se vuelve a aplicar. Un pago se confirma solo por el aviso firmado (HMAC), nunca por el navegador.
5. **Parámetros con fuente:** `catalogo/parametros_base.py` es el registro único; la migración lo siembra en `parametros` y `GET /parametros` lo publica. Al pagar los derechos, la rifa congela los parámetros vigentes y la liquidación usa esos.
6. **Sin datos de tarjeta:** el formulario es de la pasarela. Documentos y biometría simulados; columnas sensibles marcadas con `info={"sensible": True}` y la API solo muestra los últimos 4 dígitos.
7. **Separación de funciones:** quien aprobó una rifa no captura ni confirma su resultado; las dos fuentes y la confirmación son de tres personas distintas.

## 6. Entornos y capa de operador

`CLOVER_ENTORNO` = `local | ensayo | produccion`. `GET /entorno` devuelve el entorno y la banda
(«Entorno de ensayo · Ninguna compra es real»). En local y ensayo el operador DEBE ser `simulado` (la
configuración lo valida al arrancar); en producción no puede serlo. El modo queda grabado en cada rifa.
Las herramientas de ensayo (`/ensayo/*`: buzón, reloj, pasarela simulada) responden 404 en producción.

Capa de operador (`operador/adaptadores.py`): interfaz con seis trámites (registrar rifador, radicar
rifa, liquidar derechos, reportar boletería, registrar resultado, registrar entrega).
`OperadorSimulado` radica al instante y devuelve «Res. 0000 de 2026». `OperadorAliado` y
`OperadorPropio` existen y fallan con `OPERADOR_NO_DISPONIBLE` (503) y un mensaje que dice qué falta.

## 7. Errores y registros

Formato único: `{"error": {"codigo": "NUMEROS_NO_DISPONIBLES", "mensaje": "…", "detalles": {…}}}`.
Registros JSON (structlog) con `id_peticion`; nunca se registran cuerpos, tokens ni documentos.

## 8. Supuestos de esta arquitectura

- Los trabajos automáticos (`app/trabajos.py`) corren en su propio proceso en internet y dentro de la API en el computador. Cada uno toma su candado en la base: con varios procesos no se repite.
- El límite de consultas vive en PostgreSQL (`consultas_recientes`, sin direcciones ni cuentas a la vista): vale igual
  para todas las copias de la API.
- Archivos (fotos, facturas, pólizas, documentos) se guardan como referencias opacas: la carga real a almacenamiento privado no está en esta entrega.
- El panel entra con código de un solo uso, igual que las apps. El segundo factor obligatorio de A1 queda pendiente.

## 9. Tamaños de rifa y números

Los tamaños salen del catálogo `tamanos_rifa`; ningún código asume cuántos hay ni cuántas cifras tienen.
Cada tamaño trae su **regla de sorteo**: la lista de partes del resultado oficial (número de 4 cifras y
serie de 3 del premio mayor) que forman el ganador, de la más significativa a la menos.

| Boletos | Cifras | Regla | Estado |
| --- | --- | --- | --- |
| 100 | 2 | últimas 2 del número | habilitado (ley) |
| 1.000 | 3 | últimas 3 del número | habilitado (ley) |
| 10.000 | 4 | las 4 del número | habilitado (ley) |
| 100.000 | 5 | última de la serie + las 4 del número (serie 117, número 5427 → 75427) | por validar (supuesto) |

En local y ensayo se pueden crear rifas «por validar»; en producción solo «habilitado». El resultado se
captura completo (número y serie) en las dos fuentes. Los números se muestran con ceros a la izquierda
según las cifras del tamaño y nunca con menos de 4 (`ancho_minimo_numero`): 0027, 0427, 75427.

**Almacenamiento:** una fila por número en `numeros_rifa`, creadas al publicar. Reservar es un `UPDATE`
por llave primaria, igual de rápido en 1.000 que en 100.000. La disponibilidad nunca se entrega entera:
conteos, 100 bloques con sus conteos, un rango de hasta 1.000 números, búsqueda de un número y elección al
azar entre los libres en SQL. Costo: publicar una rifa de 100.000 inserta 100.000 filas (segundos en un
equipo normal; ver los tiempos medidos en ENTREGA). Si algún día hay rifas de 1.000.000 (generador propio),
conviene pasar a almacenamiento disperso (solo filas reservadas o vendidas, con la misma llave única).

## 10. Contrato para las apps

- Listados paginados: `?pagina=&por_pagina=` → `{"items", "total", "pagina", "por_pagina", "paginas"}` (`core/paginacion.py`).
- `GET /parametros` → `{"parametros": [...], "tamanos_rifa": [...]}`; `GET /entorno` para la banda.
- CORS por `CLOVER_CORS_ORIGENES`. El contrato se regenera con `python -m scripts.exportar_contrato`.

## 11. Segunda ronda: permisos, doble aprobación y archivos

- **Permisos:** `acceso/dependencias.requiere_permiso(*permisos, lectura=False)`. La matriz vive en la tabla
  `permisos_rol` (sembrada desde `acceso/permisos_base.py`, igual a la del panel). El fiscalizador solo lee
  (`403 SOLO_LECTURA`); en lectura, `fiscalizacion.ver` también da acceso a las colas.
- **Motivos:** `catalogo/motivos.validar(db, lista, codigo, detalle)`; listas en la tabla `motivos`.
- **Doble aprobación:** `aprobaciones/servicio.registrar_accion(accion, objeto_tipo, permiso_pedir,
  permiso_aprobar, al_aprobar, validar_pedido, separacion, lista_motivos, lista_rechazo)`. La acción se ejecuta al
  aprobar, en la misma transacción. Hoy: `rifa.reabrir`, `sorteo.corregir`, `configuracion.cambiar_parametro`.
- **Archivos:** `archivos/servicio.validar_referencia(db, referencia, propietario_id, propositos)`; el
  contenido va al almacén (`CLOVER_ALMACEN_CARPETA`) con nombre del servidor; la ruta interna nunca sale.
- **Ingreso del panel:** `acceso/panel.py` (Argon2id, segundo factor, bloqueo, inactividad).
- **Fechas:** la conexión a PostgreSQL trabaja en America/Bogota; la huella de la bitácora se calcula en UTC.
- **Migraciones:** 0003 (segunda ronda), 0004 (rol de 24), 0005 (capturas con número de sorteo), 0006
  (`actor_rol` de 120). Todas aditivas.


## 12. Módulos de extensión (prioridad 3)

- Se declaran en `app/modulos/<m>/registro.py` (`Modulo`, en `app/core/modulos.py`) y se cargan si están en
  `app/modulos_integrados.py` o en `CLOVER_MODULOS`. `main.py`, `app/modelos.py`, el arnés de pruebas y la semilla
  los descubren solos.
- Migraciones: cadena del núcleo en `alembic/versions/` + una rama por módulo en `app/modulos/<m>/migraciones/`
  (`app/core/migraciones.py`, `scripts/migrar.py`). 0007 abre los propósitos de archivo a los módulos.
- Entre módulos: `app/core/eventos.py` (en la misma transacción, un savepoint por suscriptor) y
  `app/core/proveedores.py` (interfaces con dueño y sustituto). Detalle: `docs/backend-modulos.md`.
