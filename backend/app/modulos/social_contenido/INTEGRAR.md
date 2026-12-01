# Pedidos de `social_contenido` a la integradora

Módulo: **Social: contenido** · Alcance: C17, C18, R20, R21, A13, C19, C21–C23, C20 y R26.
Puerto de prueba: **8013** · Bases: `clover_social_contenido` (API) y `clover_test_social_contenido` (pruebas) · Prefijo de tablas: `soc_`

Provee: `relaciones` (bloqueos, privacidad, seguidores) y objetivos de reporte de su contenido (p. ej. `video`, `comentario`, `perfil`).
Consume: `sanciones.vigente` (sustituto: nadie sancionado).

Llena cada sección mientras trabajas. La integradora lee este archivo al integrar; lo que no esté aquí no se
integra. Escribe «nada» si una sección no aplica.

## Estado

- [ ] Listo para integrar (pruebas propias en verde con `python -m scripts.modulo social_contenido pruebas --todo`)

## Rutas nuevas (contrato, solo aditivo)

| Pantalla | Método | Ruta | Qué hace |
| --- | --- | --- | --- |

## Tablas y migraciones

Tablas nuevas (todas con `soc_`), revisiones de la rama `social_contenido` y si alguna es destructiva (no debería).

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
