# Pedidos de `asistente` a la integradora

Módulo: **Asistente** · Alcance: C30, C31, R27, R28 y A16. Sin modelo externo: en ensayo las respuestas son simuladas y deterministas.
Puerto de prueba: **8015** · Bases: `clover_asistente` (API) y `clover_test_asistente` (pruebas) · Prefijo de tablas: `asi_`

Provee: `riesgo_rifas` (sugerencia para A4; nunca decide).
Consume: `mensajeria.contexto` y `mensajeria.enviar_automatico` (sustituto: sin contexto; enviar responde 503 MODULO_NO_DISPONIBLE), eventos `rifa.estado_cambiado`.

Llena cada sección mientras trabajas. La integradora lee este archivo al integrar; lo que no esté aquí no se
integra. Escribe «nada» si una sección no aplica.

## Estado

- [ ] Listo para integrar (pruebas propias en verde con `python -m scripts.modulo asistente pruebas --todo`)

## Rutas nuevas (contrato, solo aditivo)

| Pantalla | Método | Ruta | Qué hace |
| --- | --- | --- | --- |

## Tablas y migraciones

Tablas nuevas (todas con `asi_`), revisiones de la rama `asistente` y si alguna es destructiva (no debería).

## Permisos nuevos por rol

## Listas de motivos nuevas

## Parámetros nuevos (con fuente «ley» o «supuesto»)

## Eventos que publica y que escucha

## Proveedores que registra y que usa

## Propósitos de archivo nuevos

## Pedidos al núcleo

Cambios en archivos que no son tuyos (núcleo, otros módulos, `docs/api/`). Di qué, por qué y cómo probarlo.
Nada de esto lo haces tú.

## Cambios de contrato para CAMBIOS.md

## Cómo probarlo a mano
