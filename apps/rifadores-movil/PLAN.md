# Clover · Rifadores · App móvil — plan

Fuente de verdad: `diseno/rifa/` (f4.md … f7.md, COMUN.md y las mesas de `diseno/rifa/p/R01.html` … `R28.html`). Este plan no cambia textos ni cifras; si algo no cuadra, manda el diseño.

## Pila

- Expo (SDK y versiones exactas de `docs-ui/VERSIONES.md`), React Native, TypeScript estricto, **expo-router** (rutas por archivo, pilas y pestañas nativas).
- Componentes de `packages/ui-movil` (los listos según `docs-ui/SISTEMA-codigo.md`); tokens de `packages/tokens`. Lo que falte va en `src/locales/` y se anota en `ENTREGA.md`.
- Datos: solo por el repositorio de `packages/datos-rifadores` (tipos, datos de ejemplo, implementación API, lógica pura con el simulador). La app elige implementación con `EXPO_PUBLIC_DATOS=ejemplo|api` (por defecto `ejemplo`). Lo que falte va en `src/datos-local/` y se anota.
- Expo para web en el puerto **8102** (`expo start --web --port 8102`) para revisar a 390 × 844.

## Navegación

```
app/
  _layout.tsx                 Pila raíz: proveedores (repositorio, sesión, borrador), banda de ensayo, hojas
  index.tsx                   Redirige: sin cuenta → alta; con cuenta → (pestanas)/inicio
  alta/                       Pila sin pestañas (Flujo 4)
    bienvenida.tsx            R1
    registro.tsx              R2   (+ hoja «Sube el certificado»)
    codigo.tsx                R2.1
    verificacion/index.tsx    R3.0 resumen de pasos
    verificacion/permiso.tsx  R3.P permiso de cámara (previa → diálogo del sistema → negado)
    verificacion/cedula.tsx   R3.1 / R3.2 (?cara=frente|reverso)
    verificacion/biometria.tsx R3.3
    verificacion/selfie.tsx   R3.4
    estado.tsx                R4 (Aprobada · En revisión manual · Rechazada)
  (pestanas)/_layout.tsx      Pestañas: Inicio · Mis rifas · Crear · Mensajes (insignia 8) · Perfil
    inicio.tsx                R6
    mis-rifas.tsx             lista por estado (raíz sin código) → R13…R17 según estado
    crear.tsx                 no navega: el toque abre la hoja «¿Qué quieres crear?»
    mensajes.tsx              R22
    perfil.tsx                raíz de Perfil (filas en el orden de COMUN.md)
  crear-rifa/                 Pila sin pestañas, asistente por pasos (Flujo 5)
    _layout.tsx               barra de pasos 1–6, guardado de borrador al salir
    premio.tsx                R7
    numeros.tsx               R8 (simulador en vivo)
    sorteo.tsx                R9 (calendario solo con fechas válidas)
    evidencias.tsx            R10
    poliza.tsx                R11
    resumen.tsx               R12 (+ hojas «Elige cómo pagar» y pasarela simulada)
  rifa/[id]/
    revision.tsx              R13 (línea de tiempo; hoja «¿Publicar la rifa?»)
    panel.tsx                 R14
    sorteo.tsx                R15
    entrega.tsx               R16 (+ hoja de firma)
    liquidacion.tsx           R17 (+ comprobante)
  cuenta/
    historial.tsx             R18 (Rifas · Documentos · Soporte)
    datos-bancarios.tsx       R5 (también desde el alta)
    perfil-publico.tsx        R19 (+ vista previa a pantalla completa)
    grupos.tsx                R25 (+ hoja «Crear un grupo»)
    respuestas-automaticas.tsx R28
    notificaciones.tsx        ajustes de notificaciones
  videos/
    index.tsx                 R21
    subir.tsx                 R20 (eligiendo → subiendo → revisión previa → detalles → enviado)
  mensajes/
    [conversacion].tsx        R23
    canal/[rifaId].tsx        R24
    preguntas.tsx             R26
    asistente.tsx             R27 (?contexto=rifa|video)
```

- Pantallas de pasos (R2, R3, R7 a R12, R20, R23, R24, R27) sin barra de pestañas: viven fuera de `(pestanas)`.
- Crear: toque en la pestaña → hoja «¿Qué quieres crear?» (Una rifa / Un video). Con borrador → hoja «Tienes una rifa sin terminar»; sin cupo → aviso de cupo con «Preparar un borrador».
- Deslizar para volver (pila nativa), arrastrar para actualizar en R6, R14 y R22, filas deslizables en R22 (archivar, silenciar).
- Hojas inferiores: un componente de hoja con asa (de `ui-movil` si está; si no, local) y diálogos críticos con `Alert` nativo o hoja.

## Asistente de crear rifa (R7 a R12)

- Estado del borrador en un contexto (`BorradorRifa`) con el tipo del paquete de datos; cada cambio se guarda con el repositorio (`guardarBorrador`) y, si el repositorio no lo tiene, en `AsyncStorage` desde `src/datos-local/`.
- «Siguiente» se habilita solo si el paso valida (lógica pura del paquete: 40 %, fechas válidas, evidencias completas).
- R8 calcula en vivo con el simulador del paquete; cada porcentaje llega con su marca «ley» o «supuesto» y se pinta con el chip que corresponde.
- R9 pide al paquete las fechas válidas por lotería (más de 30 días, día de sorteo).
- R12: pago con hoja de pasarela **simulada** (la app nunca ve datos de tarjeta) → «Pagando» → «Enviado a revisión» → R13.

## Permisos del sistema (módulos de Expo)

| Pantalla | Permiso | Módulo | Estados dibujados |
| --- | --- | --- | --- |
| R3 | Cámara | `expo-camera` | previa propia · diálogo del sistema · negado con «Abrir Ajustes» |
| R7, R10 | Fotos | `expo-image-picker` | previa · diálogo · negado |
| R10 | Archivos (factura) | `expo-document-picker` | sin permiso |
| R20 | Cámara y micrófono | `expo-camera` | previa · diálogo · negado |
| R20 | Galería de video | `expo-image-picker` | previa · diálogo |
| R4, R22 | Notificaciones | `expo-notifications` | previa · diálogo (en Android solo desde 13) |

«Abrir Ajustes» con `Linking.openSettings()`. En web los permisos se simulan con el mismo flujo.

## Adaptadores simulados (`src/simulados/`)

Verificación de identidad (R3–R4), pasarela (R12), póliza (R11), chat con eco local (R23–R24), asistente y respuestas automáticas guionizados y siempre marcados «Inteligencia artificial» / «Respuesta automática» (R23, R26–R28). Bloqueo de teléfonos y enlaces de pago en el chat con la función pura del paquete y los avisos de COMUN.md.

## Datos que necesita cada pantalla

| Pantalla | Datos |
| --- | --- |
| R1 | reglas legales con porcentajes (14 %, 40 %, 2 rifas al mes), ejemplo con cifras |
| R2 | tipo de persona, datos de la empresa, envío y validación de código |
| R3–R4 | estado de verificación, motivo de rechazo |
| R5 | cuenta bancaria (titular, banco, tipo, número enmascarado), validación de titular |
| R6 | rifador, rifas activas, ventas de hoy, pendientes, cupo mensual |
| Mis rifas | rifas propias con estado |
| R7–R12 | borrador, categorías, simulador, loterías y fechas válidas, evidencias, cotización de póliza, desglose y pago |
| R13 | línea de tiempo de la revisión con observaciones |
| R14 | ventas en vivo, mapa de 1.000 números por bloques, compradores, enlace, piezas |
| R15 | cierre, reporte previo, resultado, ganador y su verificación |
| R16 | entrega: ganador, acta, fotos, firmas, declaración jurada |
| R17 | liquidación y estado del desembolso, comprobante |
| R18 | historial, reputación, documentos, soporte |
| R19 | perfil público, insignia (la pone el sistema) |
| R20–R21 | videos con estado, métricas, reglas de contenido |
| R22–R26 | bandeja, conversación, canal, grupos, preguntas |
| R27–R28 | sugerencias del asistente, configuración y registro de respuestas automáticas |

## Reparto en subagentes

1. Armazón: rutas, pestañas, hojas, banda de ensayo, proveedores, componentes locales que falten.
2. Flujo 4 (R1–R6) · 3. Flujo 5 (R7–R13) · 4. Flujo 6 (R14–R18) · 5. Flujo 7 (R19–R28). Cada uno compara con sus mesas a 390 × 844.
6. Integración: tipos, lint, pruebas, revisión en web 8102, `ENTREGA.md` y `BRECHAS-api.md`.

## Reglas que se cumplen en todas

«boleto»; porcentajes con marca ley/supuesto; teléfonos y enlaces de pago ocultos con aviso; banda «Entorno de ensayo · Ninguna compra es real» cuando `EXPO_PUBLIC_ENTORNO=ensayo`; español de Colombia, tuteando; `accessibilityRole`/`accessibilityLabel` en todo lo tocable, objetivos de 48 px; números en Geist Mono sin abreviar; verde ≤ 10 %.

## Segunda tanda · persona A · crear, vender y cobrar (26/12/2026)

Manda el tablero móvil aprobado (`rifa26`). «Servidor» quiere decir recorrido y visto en Expo para web contra la API real; «ejemplo», solo con los datos de ejemplo y sus pruebas.

| Tableros | Dónde está | Estado | En qué difiere del tablero |
| --- | --- | --- | --- |
| Bienvenida, Registro*, Codigo*, Ingresar | `app/alta/{bienvenida,registro,codigo}.tsx` | Servidor (persona natural) | Al ingresar no se dice si un correo ya tiene cuenta hasta escribir el código |
| Cedula*, Selfie*, Biometria*, Verificacion*, Estado* | `app/alta/verificacion/`, `app/alta/estado.tsx` | Servidor, con cámara simulada | — |
| Videollamada, SesionOtra | `app/alta/verificacion/videollamada.tsx`, `src/navegacion/AvisoSesion.tsx` | Ejemplo | «Tu sesión venció» usa la misma hoja y sí se vio con el servidor |
| Cuenta* | `app/cuenta/datos-bancarios.tsx` | Servidor | El titular se confirma con el documento registrado; la lista de bancos es de la app |
| Premio*, Numeros*, Minimo*, Territorio*, Sorteo* (elegir), Evidencias*, Resumen* | `app/crear-rifa/`, `src/flujos/f5/` | Servidor | «Clover registra el número desde dos fuentes» en vez de «Tú registras…» |
| MinimoCambiar, MinimoQuitar | `app/rifa/[id]/panel.tsx` | Ejemplo | El servidor no tiene ruta: con la API la fila solo se lee |
| Combo* | `src/flujos/combo/`, `src/flujos/f6/entregaCombo.ts` | Servidor (celular y moto) | Vivienda y carro, solo en ejemplo |
| Respaldo*, Revision*, GPublicar | `app/rifa/[id]/{respaldo,revision}.tsx` | Servidor (firma, publicar, activo y cerrado) | Póliza propia, tope y caso en uso: ejemplo |
| G* (cinco garantías) | las mismas pantallas | Servidor: panel, revisión, respaldo y comprobantes | Crear una autorizada y su pago previo: ejemplo |
| Panel*, Numero*, Sello* | `app/rifa/[id]/{panel,sello}.tsx` | Servidor | Compras, departamentos y premio favorito no salen: el servidor no los trae |
| Sorteo* (resultado), Dia* | `app/rifa/[id]/sorteo.tsx`, `src/flujos/f6/DiaSorteo.tsx` | Servidor: lotería con ganador; azar en vivo, sin vender y solicitud | «Primera fuente» y «Segunda fuente», sin nombre |
| Entrega*, Acta* | `app/rifa/[id]/entrega.tsx`, `src/flujos/f6/{EntregaServidor,ActaPasos,firmaPng}` | Servidor | Con el servidor la factura o la tarjeta de propiedad va en PDF, y se pide el código de quien ganó |
| Liq*, Liquidacion | `app/rifa/[id]/liquidacion.tsx`, `src/flujos/f6/pago.ts` | Servidor | LiqAuto: ejemplo |
| IdentidadAuto | `app/alta/estado.tsx` | Ejemplo | — |

Cada estado se abre desde Perfil → «Recorrido de pantallas».

## Segunda tanda · persona B · cuenta y comunidad (26/12/2026)

Mismo criterio: «Servidor» es recorrido y visto en Expo para web contra la API real; «ejemplo», solo con los datos de ejemplo.

| Tableros | Dónde está | Estado | En qué difiere del tablero |
| --- | --- | --- | --- |
| Regalos*, Regalo* | `app/rifa/[id]/regalos/`, `src/pantallas/regalos/` | Servidor: crear, programar, adelantar, elegir, datos, prueba y canal. Ejemplo: atrasado, prueba que no coincide y cancelar | Dinero sale como «Pronto»: el servidor lo tiene apagado |
| Notificaciones*, PermisoNotif* (y la lista de avisos) | `app/cuenta/{avisos,notificaciones}.tsx`, `src/pantallas/avisos/` | Servidor. El permiso real, solo en un celular | La lista de avisos no tenía tablero móvil: sigue el de la web |
| IdiomaPais, IdiomaCambiado, Pais*, MainEN/PT, PanelEN/PT | `app/cuenta/idioma.tsx`, `src/idiomas/` | Servidor, en inglés y portugués | Traducidos: menú, Inicio, panel de la rifa, avisos, idioma y textos legales. Lo demás sigue en español y la pantalla lo dice. «Avísame» de otros países no sale: no hay ruta |
| Textos legales | `app/cuenta/legal.tsx`, `src/pantallas/cuenta/legales.tsx` | Servidor | Dice que son borradores |
| Perfil, PerfilPublico, PerfilAsi, PerfilFoto | `app/(pestanas)/perfil.tsx`, `app/cuenta/perfil-publico.tsx` | Servidor: foto, descripción y vista previa | Sin «a tiempo» ni reclamos resueltos: el servidor no los trae |
| Historial*, Doc* | `app/cuenta/historial.tsx`, `src/pantallas/historial/` | Servidor | DocSubir y DocEnviado, solo ejemplo: el servidor no recibe la renovación, así que con la API lleva a Soporte. Tampoco deja bajar póliza ni resolución |
| HistorialSoporte, Soporte* | `src/pantallas/historial/soporte.tsx` | Servidor: caso con captura, respuesta del equipo y cierre | — |
| Subir*, MisVideos, Videos*, Video* | `app/videos/`, `src/flujos/f7/video.tsx`, `src/datos/video.ts` | Servidor: subir, revisar, publicar, corregir y retirar. Ejemplo: cámara, video corto | SubirAuto sin los tres pasos: el servidor no dice en qué etapa va. En el celular la portada es una imagen que se elige |
| ComboVideo* | — | Sin construir | No hay ruta de quien rifa para marcar qué premios salen |
| Mensajes*, Conversacion*, Chat*, CompradorPerfil | `app/(pestanas)/mensajes.tsx`, `app/mensajes/`, `src/pantallas/mensajes/` | Servidor: leer, escribir, ocultos, foto, rifa, silenciar, archivar, no leída, reportar y bloqueo de los dos lados | En el celular los mensajes nuevos llegan cada 10 s; en web, al instante |
| Canal* | `app/mensajes/canal/[rifaId].tsx` | Servidor: publicar con foto y borrar. Ejemplo: canal con resultado | — |
| Grupos*, Grupo* | `app/cuenta/grupos.tsx`, `src/pantallas/mensajes/grupo.tsx` | Servidor: crear, solicitudes, escribir, editar y cerrar. No se envió ninguna invitación | La lista de Mensajes muestra un ícono en vez de la foto del grupo |
| Preguntas*, Pregunta* | `app/mensajes/preguntas.tsx` | Servidor: responder, ocultar, mostrar y reportar. Ejemplo: editar la respuesta | PreguntaSugerida, solo ejemplo: no hay ruta |
| Asistente*, MinimoAsistente | `src/flujos/f7/AsistenteServidor.tsx`, `src/pantallas/asistente/` | Servidor: descripción, factura, evidencias, guion, subtítulos, mínimo, deshacer, sin red y guardadas | «Conversaciones guardadas» y «Nueva conversación» van en el menú, sin tablero. Los subtítulos se copian: no hay ruta para ponerlos |
| RespuestasAuto, Auto* | `app/cuenta/respuestas-automaticas.tsx` | Servidor: ajustes, encender, apagar, registro y reporte | El registro no dice quién preguntó: el servidor no lo trae |
