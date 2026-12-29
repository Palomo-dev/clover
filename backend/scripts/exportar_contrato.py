"""Exporta el contrato de la API para las apps.

    .venv\\Scripts\\python -m scripts.exportar_contrato

Escribe (en la carpeta `docs/api/` de la raíz del proyecto):
- `openapi.json`: el OpenAPI que genera FastAPI con lo implementado.
- `ESTADO.md`: TODOS los endpoints del alcance, por pantalla, marcados «listo» (ya está en la API) o
  «pendiente» (está en el plan y todavía no existe), más las convenciones del contrato.

No necesita la base de datos.
"""

import json
import os
import sys
from pathlib import Path

os.environ.setdefault("CLOVER_TRABAJOS_INTERVALO_SEGUNDOS", "0")
sys.stdout.reconfigure(encoding="utf-8", errors="replace")  # type: ignore[attr-defined]

RAIZ = Path(__file__).resolve().parents[2]
DESTINO = RAIZ / "docs" / "api"

# (pantalla, método, ruta, qué hace). Es el plan del alcance de esta entrega.
PLAN: list[tuple[str, str, str, str]] = [
    ("Todas", "GET", "/entorno", "Entorno y banda de ensayo"),
    ("Todas", "GET", "/parametros", "Porcentajes, límites legales, supuestos y tamaños, con su fuente"),
    ("Todas", "GET", "/salud", "Comprobación de vida"),
    ("C5 · R2 · A1", "POST", "/acceso/codigos", "Enviar código de un solo uso"),
    ("C5 · R2 · A1", "POST", "/acceso/sesiones", "Ingresar o crear la cuenta con el código"),
    ("Todas", "DELETE", "/acceso/sesiones/actual", "Cerrar sesión"),
    ("C5 · C16", "GET", "/usuarios/yo", "Mis datos"),
    ("C5", "PUT", "/usuarios/yo/datos", "Nombre, documento y mayoría de edad"),
    ("R2", "POST", "/rifador/registro", "Registro del rifador (natural o jurídica)"),
    ("R2 · R18", "GET", "/rifador/perfil", "Perfil del rifador"),
    ("R3", "POST", "/rifador/verificacion", "Enviar verificación de identidad (proveedor simulado)"),
    ("R4", "GET", "/rifador/verificacion", "Estado de la verificación"),
    ("R5", "PUT", "/rifador/cuenta-bancaria", "Registrar cuenta bancaria"),
    ("R5", "GET", "/rifador/cuenta-bancaria", "Cuenta bancaria (enmascarada)"),
    ("R6", "GET", "/rifador/inicio", "Inicio: rifas activas, ventas de hoy, tareas, cupo del mes"),
    ("R7", "POST", "/rifador/rifas", "Crear borrador"),
    ("Mis rifas", "GET", "/rifador/rifas", "Mis rifas (paginado)"),
    ("R13", "GET", "/rifador/rifas/{codigo}", "Detalle y línea de tiempo"),
    ("R7", "PUT", "/rifador/rifas/{codigo}/premio", "Premio"),
    ("R8", "PUT", "/rifador/rifas/{codigo}/numeros", "Números y precio"),
    ("R8", "POST", "/simulaciones", "Simulador de derechos, comisión, póliza y neto"),
    ("R8", "GET", "/tamanos-rifa", "Catálogo de tamaños con su regla"),
    ("R9", "GET", "/loterias", "Loterías y primera fecha posible"),
    ("R9", "GET", "/loterias/{codigo}/fechas", "Fechas válidas de sorteo"),
    ("R9", "PUT", "/rifador/rifas/{codigo}/sorteo", "Lotería y fecha"),
    ("R10", "POST", "/rifador/rifas/{codigo}/evidencias", "Agregar evidencia"),
    ("R10", "DELETE", "/rifador/rifas/{codigo}/evidencias/{evidencia_id}", "Quitar evidencia"),
    ("R11", "PUT", "/rifador/rifas/{codigo}/poliza", "Póliza aliada o propia"),
    ("R12", "GET", "/rifador/rifas/{codigo}/resumen", "Resumen y desglose del pago previo"),
    ("R12", "POST", "/rifador/rifas/{codigo}/pago-previo", "Pagar y enviar a revisión"),
    ("R13", "POST", "/rifador/rifas/{codigo}/reenvio", "Reenviar después de observaciones"),
    ("R13", "POST", "/rifador/rifas/{codigo}/publicacion", "Publicar rifa autorizada"),
    ("R15", "GET", "/rifador/rifas/{codigo}/sorteo", "Cierre, reporte, resultado y ganador"),
    ("R17", "GET", "/rifador/rifas/{codigo}/liquidacion", "Liquidación"),
    ("C1", "GET", "/categorias", "Categorías de premio"),
    ("C1", "GET", "/rifas", "Catálogo con filtros (paginado)"),
    ("C2", "GET", "/rifas/{codigo}", "Ficha de la rifa"),
    ("C3", "GET", "/rifas/{codigo}/garantias", "Sello de garantías con comprobantes"),
    ("C4", "GET", "/rifas/{codigo}/numeros", "Conteos y bloques de números"),
    ("C4", "GET", "/rifas/{codigo}/numeros/rango", "Estado de un rango de números (máx. 1.000)"),
    ("C4", "GET", "/rifas/{codigo}/numeros/{numero}", "Buscar un número y cercanos disponibles"),
    ("C4", "POST", "/rifas/{codigo}/reservas", "Reservar (con o sin sesión; al azar)"),
    ("C5 · C6 · C8", "GET", "/reservas/{reserva_id}", "Reserva y tiempo restante"),
    ("C5", "POST", "/reservas/{reserva_id}/asociacion", "Asociar reserva anónima a la cuenta"),
    ("C4", "DELETE", "/reservas/{reserva_id}", "Cancelar reserva"),
    ("C6", "POST", "/reservas/{reserva_id}/pagos", "Pagar la reserva"),
    ("C7 · C8", "GET", "/reservas/{reserva_id}/resultado", "Boleto emitido o pago fallido / reserva vencida"),
    ("C6 · R12", "GET", "/pagos/{referencia}", "Estado de un pago"),
    ("Pasarela", "POST", "/pasarela/notificaciones", "Aviso firmado de la pasarela (idempotente)"),
    ("C9", "GET", "/boletos", "Mis boletos (paginado)"),
    ("C10", "GET", "/boletos/{boleto_id}", "Detalle de boleto con QR"),
    ("C15", "GET", "/verificador/{codigo}", "Verificador público"),
    ("C11", "GET", "/rifas/{codigo}/resultado", "Resultado del sorteo"),
    ("A3", "GET", "/admin/certificados", "Certificados de empresa nuevos por revisar (paginado)"),
    ("A3", "POST", "/admin/certificados/{renovacion_id}/decision", "Aprobar o devolver un certificado"),
    ("A3", "GET", "/admin/verificaciones", "Cola de verificaciones (paginado)"),
    ("A3", "POST", "/admin/verificaciones/{verificacion_id}/decision", "Aprobar o rechazar verificación"),
    ("A4", "GET", "/admin/rifas", "Cola de rifas (paginado)"),
    ("A4", "GET", "/admin/rifas/{codigo}", "Expediente de la rifa"),
    ("A4", "POST", "/admin/rifas/{codigo}/decision", "Aprobar, devolver o rechazar"),
    ("A5", "POST", "/admin/rifas/{codigo}/radicacion", "Radicar ante el operador"),
    ("A5", "GET", "/admin/operador/tramites", "Trámites ante el operador"),
    ("A5", "GET", "/admin/operador/modo", "Modo de operador del entorno"),
    ("A6", "POST", "/admin/rifas/{codigo}/cierre-ventas", "Cierre de ventas y reporte previo"),
    ("A6", "GET", "/admin/sorteos", "Sorteos (paginado)"),
    ("A6", "GET", "/admin/sorteos/{sorteo_id}", "Sorteo con capturas"),
    ("A6", "POST", "/admin/sorteos/{sorteo_id}/capturas", "Capturar resultado (fuente 1 o 2)"),
    ("A6", "POST", "/admin/sorteos/{sorteo_id}/confirmacion", "Confirmar resultado y ganador"),
    ("A7 · R17", "POST", "/admin/rifas/{codigo}/liquidacion", "Calcular y registrar liquidación"),
    ("A7", "GET", "/admin/rifas/{codigo}/liquidacion", "Ver liquidación"),
    ("A10 · A12", "GET", "/admin/bitacora", "Bitácora"),
    ("A10 · A12", "GET", "/admin/bitacora/integridad", "Integridad de la cadena de huellas"),
    ("Ensayo", "GET", "/ensayo/buzon", "Buzón simulado (códigos)"),
    ("Ensayo", "GET", "/ensayo/reloj", "Hora del sistema en ensayo"),
    ("Ensayo", "PUT", "/ensayo/reloj", "Adelantar el reloj"),
    ("Ensayo", "POST", "/ensayo/pasarela/{referencia}/resultado", "Pasarela simulada"),
    # ---- Segunda ronda (01/12/2026) ----
    ("A1", "POST", "/acceso/panel/ingreso", "Panel: usuario y contraseña (envía el segundo factor)"),
    ("A1", "POST", "/acceso/panel/segundo-factor", "Panel: código del segundo factor; abre la sesión"),
    ("A11", "GET", "/admin/permisos", "Matriz de permisos por rol"),
    ("A11", "GET", "/admin/equipo", "Equipo del panel"),
    ("A2", "GET", "/admin/pendientes", "Pendientes por cola (no escribe en la bitácora)"),
    ("Panel", "GET", "/admin/motivos", "Listas de motivos estructurados"),
    ("Panel", "GET", "/admin/aprobaciones/acciones", "Acciones con doble aprobación"),
    ("Panel", "POST", "/admin/aprobaciones", "Pedir una doble aprobación"),
    ("Panel", "GET", "/admin/aprobaciones", "Doble aprobación: cola (paginado)"),
    ("Panel", "GET", "/admin/aprobaciones/{ident}", "Doble aprobación: detalle"),
    ("Panel", "POST", "/admin/aprobaciones/{ident}/aprobacion", "Segunda aprobación (quien pide no aprueba)"),
    ("Panel", "POST", "/admin/aprobaciones/{ident}/rechazo", "Rechazar con motivo"),
    ("Panel", "POST", "/admin/aprobaciones/{ident}/cancelacion", "Retirar el pedido (solo quien pidió)"),
    ("A10 · A12", "GET", "/admin/bitacora/eventos", "Bitácora paginada con actor y rifa"),
    ("A10 · A12", "GET", "/admin/bitacora/eventos/{evento_id}", "Un evento de la bitácora"),
    ("A10 · A12", "POST", "/admin/bitacora/exportaciones", "Exportar la bitácora (CSV; deja registro)"),
    ("A4", "POST", "/admin/rifas/{codigo}/reapertura", "Pedir la reapertura (doble aprobación)"),
    ("A4", "POST", "/admin/rifas/{codigo}/reapertura/aprobacion", "Aprobar la reapertura"),
    ("A4", "POST", "/admin/rifas/{codigo}/reapertura/rechazo", "Rechazar la reapertura"),
    ("A5", "GET", "/admin/tramites", "Trámites por paso (paginado)"),
    ("A5", "POST", "/admin/rifas/{codigo}/respuesta-operador", "Registrar la respuesta del operador"),
    ("A5", "POST", "/admin/rifas/{codigo}/desistimiento", "Desistir del trámite"),
    ("Ensayo", "POST", "/ensayo/operador/{codigo}/respuesta", "Respuesta simulada del operador"),
    ("A6", "POST", "/admin/rifas/{codigo}/reporte-previo", "Reenviar el reporte previo"),
    ("A6", "GET", "/admin/sorteos/calendario", "Calendario del mes"),
    ("A6", "POST", "/admin/sorteos/{sorteo_id}/pedidos-captura", "Pedir una nueva captura"),
    ("A6", "POST", "/admin/sorteos/{sorteo_id}/correccion", "Pedir la corrección del resultado"),
    ("A6", "POST", "/admin/sorteos/{sorteo_id}/correccion/aprobacion", "Aprobar la corrección"),
    ("A6", "POST", "/admin/sorteos/{sorteo_id}/correccion/rechazo", "Rechazar la corrección"),
    ("R2 · R5 · R7 · R10 · R11 · R19 · C13 · C21", "POST", "/archivos", "Subir un archivo (devuelve ARC-…)"),
    ("Todas", "GET", "/archivos/{referencia}", "Metadatos de un archivo"),
    ("Todas", "GET", "/archivos/{referencia}/contenido", "Descargar un archivo propio o permitido"),
    ("R7 · R10 · C21", "DELETE", "/archivos/{referencia}", "Borrar un archivo propio"),
    ("C1 · R7 · A11", "GET", "/categorias/catalogo", "Lista única de categorías y grupos"),
    ("A5 · A7 · R4", "GET", "/calendario/festivos", "Festivos de Colombia"),
    ("R14", "GET", "/rifador/rifas/{codigo}/ventas", "Ventas por día y compradores distintos"),
    ("R14", "GET", "/rifador/rifas/{codigo}/ventas/recientes", "Ventas recientes (paginado)"),
    ("R14", "GET", "/rifador/rifas/{codigo}/numeros/{numero}", "Un número y el alias de quien lo compró"),
    ("R7–R12", "DELETE", "/rifador/rifas/{codigo}", "Descartar un borrador"),
    ("R18", "GET", "/rifador/historial", "Rifas anteriores (paginado)"),
    ("C16 · R18", "GET", "/ayuda/preguntas", "Preguntas frecuentes de cada app"),
    ("R18", "GET", "/rifador/documentos", "Documentos y su estado"),
    ("R18", "POST", "/rifador/documentos/certificado", "Mandar un certificado nuevo"),
    ("R19", "GET", "/rifador/perfil-publico", "Perfil público"),
    ("R19", "PATCH", "/rifador/perfil-publico", "Editar el perfil público"),
    ("C2 · C4", "GET", "/rifas/{codigo}/conteos", "Conteos livianos con ETag"),
    ("C2 · C4", "GET", "/rifas/{codigo}/numeros/eventos", "Disponibilidad en vivo (SSE)"),
    ("C4", "GET", "/rifas/{codigo}/numeros/azar", "Números libres al azar (sin reservar)"),
    ("C16", "GET", "/usuarios/yo/cuenta", "Datos de la cuenta"),
    ("C16 · C18", "PATCH", "/usuarios/yo", "Cambiar datos sueltos"),
    ("C16", "POST", "/usuarios/yo/contacto", "Cambiar correo o celular: envía el código"),
    ("C16", "POST", "/usuarios/yo/contacto/confirmacion", "Cambiar correo o celular: confirma"),
    ("C16", "GET", "/usuarios/yo/notificaciones", "Preferencias de notificación"),
    ("C16", "PUT", "/usuarios/yo/notificaciones", "Guardar preferencias"),
    ("Notificaciones", "POST", "/usuarios/yo/dispositivos", "Registrar el token push"),
    ("Notificaciones", "DELETE", "/usuarios/yo/dispositivos/{token}", "Quitar el token push"),
    ("C16", "DELETE", "/usuarios/yo", "Eliminar la cuenta"),
    # Registro del jugador (Coljuegos 2025 §3.3.2.1) y municipios DIVIPOLA
    ("C5", "GET", "/municipios", "Buscar municipios DIVIPOLA (DANE)"),
    ("C5", "GET", "/municipios/departamentos", "Departamentos DIVIPOLA"),
    ("C5", "GET", "/municipios/ubicacion", "Municipio de una latitud y longitud"),
    ("C5", "GET", "/municipios/{codigo}", "Un municipio por código DANE"),
    ("C5", "GET", "/cuenta/jugador", "Mi registro de jugador"),
    ("C5", "PUT", "/cuenta/jugador", "Guardar y confirmar mis datos de jugador"),
    ("C5", "POST", "/cuenta/jugador/lecturas", "Leer el documento (escaneo)"),
    ("C5", "POST", "/cuenta/jugador/confirmacion", "Confirmar que mis datos siguen iguales (12 meses)"),
    # Cuenta del rifador (25/12/2026)
    ("R2", "POST", "/rifador/registro/validacion", "Revisar los datos antes de pedir el código de registro"),
    ("R3 · R4", "POST", "/rifador/verificacion/videollamada", "Pedir la verificación por videollamada"),
    ("R5", "POST", "/rifador/cuenta-bancaria/codigo", "Código que autoriza la cuenta bancaria"),
    ("R5", "POST", "/rifador/cuenta-bancaria/recordatorio", "«Lo hago después»: enlace y recordatorios"),
    ("A3", "GET", "/admin/videollamadas", "Videollamadas de verificación (paginado)"),
    ("A3", "PUT", "/admin/videollamadas/{videollamada_id}/agenda", "Agendar o cambiar la hora"),
    ("A3", "POST", "/admin/videollamadas/{videollamada_id}/resultado", "Aprobada, rechazada o no asistió"),
    # Idiomas y países (25/12/2026)
    ("Todas", "GET", "/idiomas", "Idiomas de Clover"),
    ("Todas", "GET", "/paises", "Países, su moneda y su hora"),
    ("A11", "GET", "/admin/configuracion/paises", "Países con su autoridad"),
    ("C16", "GET", "/textos-legales/{clave}", "Texto legal por idioma, con su versión"),
    ("C16", "GET", "/usuarios/yo/textos-legales", "Qué versión acepté y cuál me falta"),
    ("C16", "POST", "/usuarios/yo/textos-legales", "Aceptar la versión vigente"),
]

CONVENCIONES = """## Convenciones del contrato

- **Autenticación:** `Authorization: Bearer <token>`; el token sale de `POST /acceso/sesiones`
  (`app`: `compradores`, `rifadores` o `panel`). En ensayo el código llega a `GET /ensayo/buzon`.
- **Errores:** siempre `{"error": {"codigo": "NUMEROS_NO_DISPONIBLES", "mensaje": "…", "detalles": {…}}}`.
  El `codigo` es estable y es lo que deciden las apps; el `mensaje` llega en el idioma pedido (o en español si
  no está traducido), tuteando, y se puede mostrar tal cual. Validación de campos: `DATOS_INVALIDOS`
  (422) con `detalles.campos`.
- **Idioma:** el guardado en la persona, luego `Accept-Language`, luego español (`es`, `en`, `pt`). La respuesta
  dice cuál en `Content-Language`. El país va aparte.
- **Listados paginados:** `?pagina=1&por_pagina=20` (máximo 100) → `{"items", "total", "pagina",
  "por_pagina", "paginas"}`.
- **Dinero:** pesos enteros (`80000`), nunca decimales, con su `moneda` (`COP`).
  **Fechas:** ISO 8601 con zona (`-05:00`).
- **Números de boleto:** texto con ceros a la izquierda según el tamaño (`"0427"`, `"75427"`), nunca menos
  de 4 cifras. El tamaño y su regla vienen de `GET /parametros` → `tamanos_rifa`.
- **Entorno:** `GET /entorno` → `banda.visible` y `banda.texto` para pintar la banda de ensayo.
- **Parámetros:** `GET /parametros` → `parametros` (con `fuente`: «ley» o «supuesto», y `texto` como
  «14 %») y `tamanos_rifa`. Las apps no escriben porcentajes, límites ni tamaños a mano.
- **Reserva sin sesión:** `POST /rifas/{codigo}/reservas` sin token devuelve `token_reserva` una sola vez;
  se manda en `X-Token-Reserva` para consultarla o asociarla a la cuenta.
- **CORS:** orígenes en `CLOVER_CORS_ORIGENES` (lista separada por comas).
"""


def main() -> None:
    from app.core import modulos as extensiones
    from app.main import crear_app

    app = crear_app()
    esquema = app.openapi()
    # El plan de cada módulo de extensión activo se suma al del núcleo (Modulo.plan_contrato).
    PLAN.extend(fila for m in extensiones.activos() for fila in m.plan_contrato if fila not in PLAN)
    DESTINO.mkdir(parents=True, exist_ok=True)
    (DESTINO / "openapi.json").write_text(json.dumps(esquema, ensure_ascii=False, indent=2), encoding="utf-8")

    implementadas = {(m.upper(), ruta) for ruta, ops in esquema["paths"].items() for m in ops}
    # Los WebSocket no salen en OpenAPI: se cuentan como «WS» desde los routers de los módulos activos.
    from fastapi.routing import APIWebSocketRoute

    implementadas |= {
        ("WS", r.path)
        for m in extensiones.activos()
        for router in m.routers
        for r in router.routes
        if isinstance(r, APIWebSocketRoute)
    }
    listos = sum(1 for _, m, r, _ in PLAN if (m, r) in implementadas)
    lineas = [
        "# Contrato de la API de Clover · estado",
        "",
        "Generado por `backend/scripts/exportar_contrato.py`. El OpenAPI completo de lo implementado está en",
        "[openapi.json](openapi.json); con la API corriendo también en `http://127.0.0.1:8000/docs`.",
        "",
        f"**{listos} de {len(PLAN)} endpoints del alcance están listos.** «listo» = existe en la API y lo",
        "cubren pruebas; «pendiente» = está en el plan con esa ruta y todavía no existe.",
        "",
        "| Pantalla | Método | Ruta | Qué hace | Estado |",
        "| --- | --- | --- | --- | --- |",
    ]
    for pantalla, metodo, ruta, que in PLAN:
        estado = "listo" if (metodo, ruta) in implementadas else "pendiente"
        lineas.append(f"| {pantalla} | `{metodo}` | `{ruta}` | {que} | {estado} |")
    extra = sorted(implementadas - {(m, r) for _, m, r, _ in PLAN})
    if extra:
        lineas += ["", "Además, implementados fuera del plan:", ""]
        lineas += [f"- `{m} {r}`" for m, r in extra]
    lineas += ["", CONVENCIONES]
    (DESTINO / "ESTADO.md").write_text("\n".join(lineas), encoding="utf-8")
    print(f"Contrato exportado en {DESTINO}: {listos} de {len(PLAN)} listos, {len(esquema['paths'])} rutas.")
    print(f"Códigos de error documentados: {exportar_errores()}.")


def _traducido(mensaje: str) -> bool:
    """El ejemplo puede venir cortado (la expresión de abajo lee solo la primera línea del mensaje)."""
    import re

    from app.core.traducciones.errores import ERRORES

    ejemplo = re.sub(r"\{[^}]*\}", "{}", mensaje).strip()
    return len(ejemplo) > 12 and any(es.startswith(ejemplo) for es in ERRORES)


def exportar_errores() -> int:
    """Escribe docs/api/ERRORES.md: cada código de error estable con un mensaje de ejemplo y su módulo."""
    import re

    from app.core.traducciones.errores import POR_CODIGO

    patron = re.compile(
        r'(?:ErrorClover|Conflicto|SinPermiso|NoAutenticado|\b_error(?:_campo)?|return|return \(|"codigo":)\(?\s*'
        r'"([A-Z][A-Z0-9]*_[A-Z0-9_]{2,})",\s*(?:"mensaje": )?(?:f?"([^"]*)")?'
        r'|NoEncontrado\(\s*f?"([^"]*)"(?:\s*f?"[^"]*")*,\s*"([A-Z][A-Z0-9_]{3,})"'
    )
    codigos: dict[str, tuple[str, set[str]]] = {}
    base = Path(__file__).resolve().parents[1] / "app"
    from app.core import modulos as extensiones

    # Solo el núcleo y los módulos de extensión activos: el código a medio hacer de otros no entra al contrato.
    ajenos = {n for n in extensiones.PLAZAS if n not in extensiones.nombres_activos()}
    for archivo in sorted(base.rglob("*.py")):
        if archivo.relative_to(base).parts[:2] in {("modulos", n) for n in ajenos}:
            continue
        texto = archivo.read_text(encoding="utf-8")
        modulo = archivo.parent.name
        for m in patron.finditer(texto):
            codigo = m.group(1) or m.group(4)
            mensaje = (m.group(2) if m.group(1) else m.group(3)) or ""
            previo = codigos.get(codigo, (mensaje, set()))
            codigos[codigo] = (previo[0] or mensaje, previo[1] | {modulo})
    fijos = {
        "NO_AUTENTICADO": "Ingresa de nuevo para seguir.",
        "SIN_PERMISO": "No tienes permiso para hacer esto.",
        "NO_ENCONTRADO": "No encontramos lo que buscas.",
        "DATOS_INVALIDOS": "Revisa los datos…",
        "TRANSICION_NO_PERMITIDA": "No se puede pasar … de «…» a «…».",
        "ERROR_INTERNO": "Algo salió mal…",
        "DEMASIADAS_CONSULTAS": "Hiciste muchas consultas seguidas…",
    }
    for c, m in fijos.items():
        codigos.setdefault(c, (m, {"core"}))
    lineas = [
        "# Códigos de error de la API de Clover",
        "",
        "Generado por `backend/scripts/exportar_contrato.py` a partir del código. Formato de todo error:",
        '`{"error": {"codigo": "…", "mensaje": "…", "detalles": {…}}}`. Las apps deciden por `codigo` (estable)',
        "y muestran `mensaje` (tuteando). Los mensajes con `{…}` llevan datos del caso. «en, pt»: el ejemplo ya está",
        "traducido; los demás llegan en español (app/core/traducciones/errores.py).",
        "",
        "| Código | Mensaje de ejemplo | Módulo | Traducido |",
        "| --- | --- | --- | --- |",
    ]
    for codigo in sorted(codigos):
        mensaje, modulos = codigos[codigo]
        traducido = "en, pt" if codigo in POR_CODIGO or _traducido(mensaje) else ""
        lineas.append(
            f"| `{codigo}` | {mensaje.replace('|', '/')[:140]} | {', '.join(sorted(modulos))} | {traducido} |"
        )
    (DESTINO / "ERRORES.md").write_text("\n".join(lineas) + "\n", encoding="utf-8")
    return len(codigos)


if __name__ == "__main__":
    main()
