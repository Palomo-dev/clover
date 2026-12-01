# Pedidos de `social_mensajes` a la integradora

Módulo: **Social: mensajes** · Alcance: C24–C28, R22–R25, C29, A14 y A15.
Puerto de prueba: **8014** · Bases: `clover_social_mensajes` (API) y `clover_test_social_mensajes` (pruebas) · Prefijo de tablas: `msj_`

Provee: `sanciones` (A15), `mensajeria` (contexto y respuesta automática para el asistente) y objetivos de reporte `mensaje` y `grupo`.
Consume: `relaciones.puede_escribir` y `relaciones.esta_bloqueado` (sustituto: todos pueden escribir).

Llena cada sección mientras trabajas. La integradora lee este archivo al integrar; lo que no esté aquí no se
integra. Escribe «nada» si una sección no aplica.

## Estado

- [ ] Listo para integrar (pruebas propias en verde con `python -m scripts.modulo social_mensajes pruebas --todo`)

## Rutas nuevas (contrato, solo aditivo)

| Pantalla | Método | Ruta | Qué hace |
| --- | --- | --- | --- |

## Tablas y migraciones

Tablas nuevas (todas con `msj_`), revisiones de la rama `social_mensajes` y si alguna es destructiva (no debería).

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
