# Módulo `piloto` · pedidos a la integradora

Los pedidos completos, con archivo y cambio exacto, están en **`infra/PEDIDOS.md` §A** (N1 a N10). Resumen:

- **N1 (prioridad):** con `CLOVER_NOTIFICADOR=correo`, `/ensayo/buzon` no existe y el resto de `/ensayo/*` exige
  sesión del panel con `ensayo.herramientas`. Prueba: `tests/piloto/test_ensayo_cerrado.py` (4 `xfail`).
  Decisión D1 pendiente sobre la pasarela simulada.
- **N2:** `acceso.notificador.notificador()` devuelve `notificador_correo()` con `CLOVER_NOTIFICADOR=correo`.
- **N3:** `archivos.almacen.almacen_actual()` devuelve `almacen_s3()` con `CLOVER_ALMACEN=s3`.
- **N4–N7, N9, N10:** cabeceras, límite de cuerpo, límites compartidos, versiones fijas, panel con contraseña,
  celular apagado de frente.
- **N8 · integración:** `PLAZAS["piloto"] = Plaza("pil_", 8016)`; rama `piloto_0001` (cuelga de `0009`, solo
  tablas `pil_`); bases `clover_piloto` y `clover_test_piloto` ya creadas.

Archivos nuevos de esta sesión fuera de la carpeta del módulo (adaptadores, sin tocar los existentes):
`app/modulos/acceso/notificador_correo.py`, `app/modulos/archivos/almacen_s3.py`, `backend/Dockerfile`,
`backend/.dockerignore`.

Eventos a los que se suscribe: `pago.estado_cambiado` (compra aprobada → aviso «boleto emitido») y
`sorteo.confirmado` (resultado a cada titular, aviso aparte al ganador). Solo encolan en `pil_envios`; nunca
fallan la operación.

Pruebas: `tests/piloto/` → **60 en verde, 4 xfail (N1)** contra `clover_test_piloto`.

Estado: **no listo para integrar** hasta que N1–N3 estén en el núcleo (sin N2 el módulo no tiene efecto en el
envío de códigos; sin N1 no se puede exponer).
