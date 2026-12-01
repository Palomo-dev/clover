# Pedidos de `soporte_control` a la integradora

Módulo: **Soporte y control** · Alcance: A9, C16 (reclamos), R18 (soporte), A11 (escritura de permisos) y A12.
Puerto de prueba: **8012** · Bases: `clover_soporte_control` (API) y `clover_test_soporte_control` (pruebas) · Prefijo de tablas: `sop_`

Provee: Nada obligatorio. Usa los objetivos de reporte que registren los demás.
Consume: `proveedores.objetivo_reporte(tipo)`, `entregas.pausar` (sustituto: no hace nada), `aprobaciones.registrar_accion` para todo cambio de catálogo o permisos.

Llena cada sección mientras trabajas. La integradora lee este archivo al integrar; lo que no esté aquí no se
integra. Escribe «nada» si una sección no aplica.

## Estado

- [ ] Listo para integrar (pruebas propias en verde con `python -m scripts.modulo soporte_control pruebas --todo`)

## Rutas nuevas (contrato, solo aditivo)

| Pantalla | Método | Ruta | Qué hace |
| --- | --- | --- | --- |

## Tablas y migraciones

Tablas nuevas (todas con `sop_`), revisiones de la rama `soporte_control` y si alguna es destructiva (no debería).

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
