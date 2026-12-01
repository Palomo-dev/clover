# Rifadores · datos y decisiones comunes (R1 a R28)

Fuente única para los cuatro flujos de la app de rifadores. Alineado con `comp/CONTEXTO.md` (compradores) el 30/11/2026. Si algo choca con `encargo/LEEME.md`, manda el encargo; si choca con el manual de marca, manda el manual. Lo marcado **(supuesto)** es una decisión de diseño, no un dato real: en pantalla se muestra como tal.

## Plataforma: app móvil nativa (iOS y Android, React Native)

- Marco de 390 × 844 con barra de estado arriba (hora 9:41, señal, batería) y zona segura inferior (indicador de inicio). Nada de barra de navegador ni URL.
- Barra de pestañas nativa abajo (Inicio, Mis rifas, Crear, Mensajes, Perfil), sobre la zona segura.
- Acciones secundarias y selecciones en **hojas inferiores** (bottom sheets) con asa; confirmaciones críticas en hoja o diálogo nativo.
- Gestos: deslizar para volver, arrastrar para actualizar en listas en vivo, deslizar filas de la bandeja (archivar, silenciar).
- Permisos del sistema donde tocan, con una pantalla previa propia que explica para qué («Clover necesita tu cámara para…») y el diálogo del sistema después: cámara (R3, R10, R20), galería/fotos (R7, R10, R20), micrófono (R20), notificaciones (R6 o R22). Estado de permiso negado con enlace a Ajustes.
- Teclado nativo visible en pantallas de escritura (R2 código, R23, R24, R26) con la vista ajustada encima.
- Un solo diseño para las dos plataformas; lo que cambiaría en Android se anota aparte (botón atrás del sistema, barra de navegación inferior de Android, diálogos Material, selector de archivos).

## Navegación (decidido al unificar)

- **Inicio** → R6. **Mis rifas** → lista de sus rifas por estado (raíz sin código); cada fila abre R13, R14, R15, R16 o R17 según el estado.
- **Crear** → hoja inferior «¿Qué quieres crear?» con «Una rifa» (→ R7, o la hoja «Tienes una rifa sin terminar» si hay borrador) y «Un video» (→ R20). Sin cupo mensual, «Una rifa» muestra el aviso de cupo y ofrece «Preparar un borrador».
- **Mensajes** → R22. Desde ahí: R23, R24, R25, R26, R27 y R28.
- **Perfil** → raíz sin código: encabezado con nombre, insignia de verificado y «Ver mi perfil público»; filas en este orden: «Perfil público» (R19) · «Mis videos» (R21) · «Historial y cuenta» (R18) · «Datos bancarios» (R5) · «Grupos» (R25) · «Respuestas automáticas» (R28) · «Notificaciones» · «Cerrar sesión».
- Pantallas de pasos (R2, R3, R7 a R12, R20, R23, R24, R27) van sin barra de pestañas.
- Bandeja en R22: 8 mensajes sin leer (insignia «8» en la pestaña Mensajes) y 4 preguntas sin responder. Video en revisión: «Prueba de manejo en Cali», enviado el 30/11/2026. Compradores distintos de la rifa de la moto: **412** (con 640 boletos vendidos); el canal llega a los 412.

## La historia que cuentan las 28 pantallas

- **Rifador:** Motos del Valle S.A.S. (persona jurídica), NIT `900.000.000-0` (marcador). Representante legal: Andrés Gómez (inventado), C.C. `0.000.000.000` (marcador). Verificado. Cali. 12 rifas realizadas, 12 premios entregados, 3.400 seguidores. En Clover desde 03/2025.
- **Rifa principal:** «Moto Yamaha MT-03 2027», categoría Motos. Premio $ 32.000.000. 1.000 boletos (0000 a 0999) a $ 80.000. Sorteo con la Lotería de Medellín el 15/01/2027 a las 23:00 (viernes), por las **últimas tres cifras** del número del premio mayor (ver «Numeración» abajo). Autorización «Res. 0000 de 2026» (marcador). Póliza «Póliza N.º 000000» de la aseguradora aliada (marcador genérico: no nombrar marcas reales). Derechos: «Comprobante N.º 000000».
- **Hoy** (para pantallas «en vivo»: R6, R14, R22–R26): lunes 30/11/2026. Van **640 boletos vendidos (64 %)**, 18 reservados, 342 disponibles, recaudo $ 51.200.000. Ventas de hoy: 38 boletos, $ 3.040.000.
- **Comprador de ejemplo:** Laura Restrepo, alias «laura.r», Medellín, C.C. terminada en 4821. Compró el boleto N.º 0427 el 30/11/2026 ($ 80.000); código de verificación `CLV-0427-7KQ2`.
- **Otras rifas** (solo como referencia o historial): «iPhone 17 Pro» (100 boletos a $ 150.000, Lotería de Manizales) y «Nevera Samsung 400 L» (100 boletos a $ 60.000, Lotería de Bogotá). Pertenecen a otros rifadores (Celulares del Eje S.A.S. y Electro Hogar Cali S.A.S.); en la app de rifadores no aparecen como propias.
- **Historial de Motos del Valle** (R18): rifas pasadas inventadas de motos, con fecha de sorteo, boletos vendidos y «Premio entregado». Ejemplo: «Moto Honda CB190R 2026», 1.000 boletos a $ 40.000, sorteo 18/09/2026, Lotería de Medellín, ganador boleto 0815, entregado 02/10/2026.

## Fechas del flujo de creación (Flujo 5)

El flujo de creación muestra cómo Motos del Valle creó la rifa de la moto.

- Creación: martes 10/11/2026. Envío a revisión el mismo día.
- Línea de tiempo de R13: Enviada 10/11/2026 → Con observaciones 12/11/2026 (pidieron la factura legible) → Corregida 12/11/2026 → Radicada ante el operador 14/11/2026 → Autorizada 20/11/2026 (Res. 0000 de 2026) → En venta desde 21/11/2026.
- **Calendario de R9 (fechas válidas):** solo días de sorteo de la lotería elegida y a más de 30 días de hoy (10/11/2026 → primera fecha posible 11/12/2026).
  - Lotería de Medellín: viernes. Lotería de Manizales: miércoles. Lotería de Bogotá: jueves. Lotería de Boyacá: sábado.
  - Con Medellín se habilitan: 11/12, 18/12 y 25/12/2026; 01/01, 08/01, 15/01, 22/01 y 29/01/2027. Todo lo demás se ve deshabilitado. Elegida: viernes 15/01/2027, 23:00.

## Numeración de boletos y cifras del sorteo

Los boletos siempre se muestran con cuatro dígitos (`N.º 0427`), para que la numeración se vea igual en las tres apps. Cuántas cifras del premio mayor cuentan depende del tamaño de la rifa:
- 100 boletos: `N.º 0000` a `N.º 0099`, ganan las **dos** últimas cifras.
- 1.000 boletos: `N.º 0000` a `N.º 0999`, ganan las **tres** últimas cifras.
- 10.000 boletos: `N.º 0000` a `N.º 9999`, ganan las **cuatro** cifras.
Texto de ayuda: «El ganador es el boleto cuyas últimas tres cifras coinciden con las del premio mayor de la Lotería de Medellín del 15/01/2027.»
Si el número ganador no se vendió **(supuesto)**: el premio se sortea de nuevo entre los boletos vendidos con el siguiente sorteo de la misma lotería; la regla se muestra antes de comprar y al crear la rifa.

## Cupo mensual

Máximo 2 rifas al mes, contadas por mes de envío a revisión. Noviembre 2026: 1 usada (la moto) → «Te queda 1 rifa en noviembre». Variante sin cupo: «Ya creaste 2 rifas en noviembre. Podrás crear otra desde el 01/12/2026.»

## Simulador y liquidación: porcentajes y cuentas

Porcentajes **(supuesto)**; los fija Clover en la configuración del panel. En pantalla, una nota: «Porcentajes de ejemplo. Los valores finales los confirma Clover.»

| Concepto | Base | % | Cuándo se paga |
| --- | --- | --- | --- |
| Derechos de explotación | total de boletos emitidos | 14 % (regla legal, no es supuesto) | Por adelantado; se ajusta a lo vendido al cerrar |
| Comisión Clover | lo vendido (se adelanta sobre el total emitido) | 8 % (supuesto, igual que `panel/COMUN.md`) | Por adelantado; se ajusta a lo vendido al cerrar |
| Póliza | valor del premio | 2 % (supuesto) | Por adelantado, si se cotiza con la aseguradora aliada; no se devuelve |
| Pasarela de pagos | lo vendido | 2,9 % (supuesto, igual que `panel/COMUN.md`) | Se descuenta de cada venta |
| Premio mínimo | total emitido | 40 % (regla legal) | — |

### Rifa de la moto: 1.000 boletos × $ 80.000 = total emitido $ 80.000.000

- Premio mínimo (40 %): $ 32.000.000. El premio vale $ 32.000.000 → **cumple, justo en el mínimo**.
- **Pagas por adelantado: $ 18.240.000** = derechos $ 11.200.000 + comisión $ 6.400.000 + póliza $ 640.000.
- Con póliza propia, el adelanto es $ 17.600.000 (derechos + comisión).

**Si vendes todo (1.000 boletos, $ 80.000.000):**
- Pasarela (2,9 %): − $ 2.320.000
- Ajuste de derechos y comisión: $ 0 (ya pagaste lo justo)
- Te desembolsamos: $ 77.680.000
- Menos lo que pagaste por adelantado ($ 18.240.000): **te quedan $ 59.440.000**
- Menos el valor del premio ($ 32.000.000): **ganancia estimada $ 27.440.000**

**Si vendes el 60 % (600 boletos, $ 48.000.000):**
- Pasarela (2,9 %): − $ 1.392.000
- Derechos ajustados: 14 % de $ 48.000.000 = $ 6.720.000 → te devolvemos $ 4.480.000
- Comisión ajustada: 8 % de $ 48.000.000 = $ 3.840.000 → te devolvemos $ 2.560.000
- Te desembolsamos: $ 53.648.000 (= 48.000.000 − 1.392.000 + 4.480.000 + 2.560.000)
- Menos lo que pagaste por adelantado ($ 18.240.000): **te quedan $ 35.408.000**
- Menos el valor del premio ($ 32.000.000): **ganancia estimada $ 3.408.000**

Comprobación: 48.000.000 − 6.720.000 − 3.840.000 − 1.392.000 − 640.000 = 35.408.000.

**Variante de error del 40 % (R8):** si sube el precio a $ 90.000, el total emitido es $ 90.000.000 y el premio debe valer al menos $ 36.000.000. Mensaje: «Con este precio, el premio debe valer al menos $ 36.000.000. El tuyo vale $ 32.000.000. Baja el precio o la cantidad de boletos.» Botón Siguiente deshabilitado.

### Cierre real (R15 a R17)

- Cierre de ventas: 15/01/2027 a las 20:00 (tres horas antes del sorteo) **(supuesto)**.
- Vendidos al cierre: **900 boletos (90 %)**, $ 72.000.000. 100 boletos sin vender no participan.
- Resultado: Lotería de Medellín, sorteo del 15/01/2027, número del premio mayor **5427** → últimas tres cifras **427**. Boleto ganador **N.º 0427**, de Laura Restrepo («laura.r»). Identidad verificada el 18/01/2027.
- Entrega: 22/01/2027, sede de Motos del Valle en Cali (dirección marcador).
- **Liquidación:**
  - Ventas: $ 72.000.000
  - Pasarela (2,9 %): − $ 2.088.000
  - Derechos ajustados: 14 % de $ 72.000.000 = $ 10.080.000 → devolución $ 1.120.000
  - Comisión ajustada: 8 % de $ 72.000.000 = $ 5.760.000 → devolución $ 640.000
  - **Desembolso: $ 71.672.000** (= 72.000.000 − 2.088.000 + 1.120.000 + 640.000)
  - Pagado por adelantado: $ 18.240.000 → neto después de costos: $ 53.432.000; después del premio: $ 21.432.000.
  - Estado del desembolso: Entrega registrada 22/01/2027 → En revisión → Aprobado 26/01/2027 (doble aprobación, por ser más de $ 20.000.000) → Transferido 27/01/2027 a la cuenta terminada en 4321 (marcador).

## Nombres comunes (úsalos igual en todos los flujos)

- Pestañas: **Inicio, Mis rifas, Crear, Mensajes, Perfil**.
- Estados de una rifa (lo que ve el rifador): **Borrador · En revisión · Con observaciones · Radicada · Autorizada · En venta · Ventas cerradas · Sorteada · Premio entregado · Liquidada**. Equivalencias con el panel: «Con observaciones» = «Devuelta»; la aprobación interna de Clover («Aprobada») el rifador la ve dentro de «En revisión»; «Sorteo por confirmar» se ve como «Ventas cerradas». Id de la rifa de la moto: `RF-00142`.
- Estados de un video: **En revisión · Publicado · Rechazado · Retirado**.
- Estados de verificación: **Aprobada · En revisión manual · Rechazada**.
- «Sello de garantías» con sus cinco partes, en este orden y con este texto (igual que compradores): **Rifador verificado · Premio verificado · Autorizada · Res. 0000 de 2026 · Póliza vigente · Derechos pagados**.
- Estados de número: **Disponible · Reservado · Vendido** (compradores añade «Tuyo»).
- Pasarela: «pasarela de pagos», nunca una marca real. Medios: PSE, Tarjeta débito o crédito, Nequi, Daviplata.
- Banda de ensayo: «Entorno de ensayo · Ninguna compra es real».
- Asistente: se llama **«Asistente de Clover»** y siempre lleva la etiqueta «Inteligencia artificial».
- Respuestas automáticas: etiqueta **«Respuesta automática»**.
- Aviso de bloqueo en chat: «Ocultamos un número de teléfono. En Clover los pagos y los datos de contacto no se comparten por chat.» / «Ocultamos un enlace de pago. Los boletos solo se pagan dentro de Clover.»
- Línea obligatoria en piezas de venta y donde se compra: «Juega con responsabilidad · +18 · Aplican condiciones».
- Formatos: `$ 80.000`, `15/01/2027`, `23:00`, boleto `N.º 0427`. Todo número en Geist Mono 500, sin abreviar (nada de «80k» ni «32 M»).
