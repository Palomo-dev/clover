# Reparto del rediseño de la web de rifadores

La base está lista: marco, estilos, kit y herramientas. Quedan tres flujos que se pueden pasar en paralelo.

## Para los tres

- **Tableros.** Cada nombre de abajo es un tablero de 1440. Casi todos tienen su versión de tableta con una `T` al final (`Premio` y `PremioT`). Para verlos, desde la carpeta de trabajo `webr26`: `python ver.py -r <salida>:Premio,PremioT:2:0.5`. En celular manda la app (`apps/rifadores-movil/src`) y `rifa26`.
- **Marco.** `Marco` para lo que lleva menú, `MarcoPasos` para crear. Las pantallas viejas usan `MarcoEscritorio`, que es el mismo `Marco` con otro nombre: cámbialo al pasar cada una. En celular, `celular={{ titulo, atras, acciones }}` pone la cabecera con título. `sinBarra` quita la barra de abajo cuando la página trae `BarraAccion` o es un chat.
- **Estilos.** Cada flujo escribe en su hoja (`src/estilos/f1.css`, `f2.css`, `f3.css`) con prefijo `rw-`, y borra lo suyo de `src/estilos/viejo/`. `viejo/comun.css` y las piezas viejas compartidas las borra quien termine de último.
- **Capturas.** `node rediseno/capturar.mjs despues R14 --ancho=1440` y `python rediseno/lamina.py salida.jpg 3 0.45 1440/R14 768/R14 390/R14 antes:1440/R14`. Un solo Chrome de captura a la vez en toda la máquina: antes de lanzar, mira que nadie más esté capturando. Los estados nuevos se agregan a `estados.json`, dentro de su grupo.
- **Pruebas.** Solo las de tu carpeta mientras trabajas; todas al final.
- **No tocar:** `src/locales/marco*`, `src/locales/kit/`, `src/estilos/marco.css`, `kit.css`, `viejo.css`, `src/app/layout.tsx`, `src/datos/`, los archivos de otro flujo ni `rediseno/capturar.mjs`. Si al marco o al kit le falta algo, agrégalo sin cambiar lo que ya hay y avisa.
- **Piezas viejas compartidas** (se usan, no se cambian; se van al final): `src/locales/{dialogo,estados,icono}.tsx`, `f6/comunes.tsx`, `f6/datos-locales.ts`, `f7/{comun,texto,logica}`.

| Flujo | Archivos propios | Hoja | Viejo que borra |
| --- | --- | --- | --- |
| A · Crear y panel de la rifa | `src/locales/f5/*`, `src/locales/f6/{panel-rifa,compartir,mapa-numeros,sello}.tsx` | `f1.css` | `viejo/f1.css` |
| B · Sorteo, entrega, liquidación, videos y perfil | `src/locales/f6/{sorteo,dia-sorteo,entrega,liquidacion}.tsx`, `src/locales/f7/{perfil,videos,video-nuevo}.tsx` | `f2.css` | `viejo/f2.css` |
| C · Mensajes, preguntas y asistente | `src/locales/f7m/*`, `src/locales/f7/{asistente,asistente-pagina,automaticas}.tsx`, `src/locales/panel-asistente.tsx` | `f3.css` | `viejo/f3.css` |

Cada flujo es dueño también de las pruebas de sus archivos y de las páginas de `src/app` de sus rutas.

**Segunda tanda, nadie la hace ahora:** `Combo*`, `Minimo*`, `Regalo*`, `Respaldo*`, `Territorio*`, `PanelTerritorio`, `Idioma*`, `Pais*`, `MainEN`, `PanelEN`, `Pagos*` (no hay ruta de pagos) y `Asistente40`. En los tableros de crear salen los pasos «Dónde» y «Respaldo»: no van. La app conserva Premio, Números, Sorteo, Pruebas, Póliza y Revisar.

**Niveles de garantías.** Los tableros que empiezan por `G` son de una rifa con cinco garantías (póliza, resolución). Los demás son «Verificada por Clover».

## A · Crear rifa, revisión y panel de la rifa

Hoy el paso va dentro de `MarcoPasos` con el formulario viejo: un puente al final de `viejo/f1.css` le quita sus márgenes. El simulador es el `lateral`. El asistente se abre con el botón de información de la cabecera, y desde los formularios con `AbrirAsistente`.

| Captura | Ruta | Tableros |
| --- | --- | --- |
| R7 | `/crear/premio` | `Premio`, `PremioVacio`, `PremioErrores`, `PremioCategoria`, `PremioNo` (qué no se puede rifar), `PremioAgregar`, `PremioArchivo`, `PremioSubiendo` |
| R7-borrador | `?estado=borrador` | El diálogo de borrador ya lo abre Crear (`CrearBorrador`, `CrearOtra`). Este queda para quien entra directo a la ruta |
| R7-sin-cupo | `?estado=sin-cupo` | `PremioSinCupo`, `CrearSinCupo` |
| R8 | `/crear/numeros` | `Numeros` y, con póliza, `GNumeros`. También `NumerosVacio`, `NumerosPrecio`, `NumerosCantidad`, `NumerosCero`, `NumerosCien`, `NumerosCalculando` |
| R8-incumple | `?estado=incumple` | `NumerosSinPremio` |
| R8-calculo-todo, R8-calculo-60 | `?estado=calculo-todo`, `calculo-60` | `NumerosCalculo`, `Numeros60`, `GNumeros60` |
| R9 | `/crear/sorteo` | `Sorteo`, `SorteoSinFecha`, `SorteoSinLoteria`, `SorteoLoterias`, `SorteoTipos`, `SorteoSinForma`, `SorteoCambio`, `SorteoCargando`, `SorteoError` |
| TR1-aleatorio | `?estado=aleatorio` | `SorteoAzar`, `SorteoAzarCien` |
| TR1-aleatorio-no-disponible | `?estado=aleatorio-no-disponible` | `SorteoApagada`, `SorteoPronto`, `SorteoAvisado` |
| R10 | `/crear/evidencias` | `Evidencias`, `EvidenciasVacio`, `EvidenciasAgregar`, `EvidenciasLeyendo`, `EvidenciasLectura`, `EvidenciasValor`, `EvidenciasOtro`, `EvidenciasIlegible`, `EvidenciasNoPudo`, `EvidenciasErrores` |
| R10-error-tamano | `?estado=error-tamano` | `EvidenciasTamano`, `EvidenciasFormato` |
| R10-correccion-correccion | `?rifa=RF-00142&estado=correccion` | `EvidenciasCorregir`, `RevisionCorregir`, `RevisionCorregirError`, `RevisionCorregida` |
| R11 | `/crear/poliza` | `GPoliza`, `GPolizaCotizando`, `GPolizaCotizada`, `GPolizaElegida`, `GPolizaCondiciones`, `GPolizaFalta`, `GPolizaError` |
| R11-propia | `?estado=propia` | `GPolizaPropia`, `GPolizaPropiaError` |
| R12 | `/crear/resumen` | `Resumen`, `GResumen`, `GResumenPropia`, `ResumenAzar`, `ResumenDetalle`, `ResumenFaltan`, `ResumenFecha`, `ResumenCasillas`, `ResumenReglamento`, `ResumenMedio`, `ResumenPasarela`, `ResumenPagando`, `ResumenAbandono`, `ResumenSinCupo`, `ResumenGratis`, `ResumenGratisError`, `PagoPendiente`, `PagoRechazado`, `PagoSinRespuesta` |
| R12-enviado | `?estado=enviado` | `Enviada`, `EnviadaGratis` |
| (todos los pasos) | | `GuardadoFallido`, `SalirSinGuardar` |
| R13 | `/rifas/RF-00142/revision` | `Revision`, `GRevision`, `GRadicada`, `RevisionCargando`, `RevisionSinRed`, `RevisionComprobante`, `RevisionPrevia`, `RevisionMenu` |
| R13-observaciones | `?estado=observaciones` | `RevisionObservaciones` |
| R13-autorizada | `?estado=autorizada` | `RevisionAprobada`, `GAutorizada`, `RevisionPublicar`, `GPublicar`, `RevisionPublicarError`, `RevisionPublicada` |
| R14 | `/rifas/RF-00142` | `Panel`, `GPanel`, `PanelSinVentas`, `PanelNumeros`, `NumerosBuscar`, `NumerosBuscarError`, `NumerosLista`, `NumerosError`, `PanelComprobantes`, `GComprobantes`, `PanelReporte`, `PanelReporteListo`, `PanelCompradores`, `PanelTodos`, `PanelTodosNada`, `PanelCompradoresVacio` |
| R14-mas-opciones | gesto | `PanelMenu` |
| R14-compartir | `?estado=compartir` | `PanelCompartir`, `PanelPublicacion`, `PanelMensaje`, `PanelQR`, `PanelCopiado` |
| R14-comprador | `?estado=comprador` | `NumeroVendido`, `NumeroReservado`, `NumeroDisponible` |
| R14-bloque | `?estado=bloque` | `PanelNumeros`, `NumerosCien2` |
| R14-cerradas | `?estado=cerradas` | `PanelCerradas` |
| R14-lectura | `?estado=lectura` | `PanelTerminada`, `NumerosGanador` |
| R14-sin-conexion, -cargando, -error | `?estado=…` | `PanelSinRed`, `PanelCargando`, `PanelError` |
| R14-tracer | `/rifas/RF-00231` | `PanelAzar`, `NumerosCienMil`, `NumerosCienMil2`, `NumerosCienMil3` |
| TR3 | `/rifas/RF-00142/sello` | `Sello`, `SelloTodos`, `SelloTecnico`, `SelloVacio` |
| TR3-demorados, -cargando, -error | `?estado=…` | `SelloDemorado`, `SelloCargando`; el error, con el patrón de `PanelError` |

El mapa de números usa `CuadriculaNumeros` y `MapaNumeros` de ui-web.

## B · Sorteo, entrega, liquidación, videos y perfil

| Captura | Ruta | Tableros |
| --- | --- | --- |
| R15 | `/rifas/RF-00142/sorteo` | `SorteoResultado`, `SorteoVerificando`, `SorteoVerificado`, `SorteoRechazada`, `SorteoSinVender`, `SorteoEvidencia`, `SorteoComo`, `SorteoReporte` |
| R15-cerradas | `?estado=cerradas` | `SorteoCerradas`, `SorteoEsperando` |
| R15-cargando, -error | `?estado=…` | `SorteoCargando2`, `SorteoSinRed` |
| TR2 | `/rifas/RF-00231/sorteo` | `DiaAntes`, `DiaSolicitud`, `DiaPrueba` |
| TR2-en-vivo | `?estado=en-vivo` | `DiaVivo`, `DiaVivoSinRed` |
| TR2-ganador | `?estado=ganador` | `DiaGanador` |
| TR2-sin-vender | `?estado=sin-vender` | `DiaSinVender`, `DiaSinVenderError` |
| R16 | `/rifas/RF-00142/entrega` | `Acta`, `ActaFotos`, `ActaCamara`, `ActaFirmas`, `ActaFirmar`, `ActaSinFirma`, `ActaDeclaracion`, `ActaFaltan`, `ActaConfirmar`, `EntregaErrores` |
| R16-pendiente | `?estado=pendiente` | `Entrega`, `EntregaEnviada` |
| R16-esperando | `?estado=esperando` | `EntregaConfirmada`, `EntregaRegistrada`, `EntregaObservaciones` |
| R16-validada, -cargando, -error | `?estado=…` | `EntregaValidada`, `EntregaCargando`; el error, con el patrón de `PanelError` |
| R17 | `/rifas/RF-00142/liquidacion` | `Liquidacion`, `GLiquidacion`, `LiqTransferida`, `LiqDetalle`, `LiqNoCuadra` |
| R17-comprobante, -aprobado, -devuelto | `?estado=…` | `LiqComprobante`, `LiqAprobada`, `LiqDevuelta` |
| R17-revision, -cargando, -error | `?estado=…` | `Liquidacion` en revisión, `LiqCargando`; el error, con el patrón de `PanelError` |
| R19 | `/perfil` | `Perfil`, `PerfilPublico`, `PerfilVista`, `PerfilAutorizada`, `PerfilInsignia`, `PerfilSinInsignia`, `PerfilPendiente`, `PerfilRevision`, `PerfilVacio`, `Notificaciones`, `NotificacionesNo` |
| R19-editando | `?estado=editando` | `PerfilEditando`, `PerfilFoto`, `PerfilSubiendo`, `PerfilGuardado`, `PerfilSalir` |
| R19-errores | `?estado=errores` | `PerfilLargo`, `PerfilTelefono`, `PerfilEnlace`, `PerfilPromesa` |
| R19-cargando, -error | `?estado=…` | `PerfilCargando`, `PerfilError` |
| R20 | `/videos/nuevo` | `SubirVideo`, `SubirReglas`, `SubirRifa`, `SubirSinRifas`, `SubirObservaciones`, `SubirDescartar` |
| R20-eligiendo | `?estado=eligiendo` | `SubirOk`, `SubirPortada`, `SubirCorto`, `SubirLargo`, `SubirHorizontal`, `SubirFormato`, `SubirPesado` |
| R20-permiso | `?estado=permiso` | `SubirGrabar`, `SubirGrabando`, `SubirToma`, `SubirTomaCorta`, `SubirCamaraNo` |
| R20-subiendo | `?estado=subiendo` | `SubirSubiendo`, `SubirFallo`, `SubirRevisando` |
| R20-texto, -enviado | `?estado=…` | `SubirCambio`, `SubirConfirmar`, `SubirEnviado` |
| R21 | `/videos` | `MisVideos`, `VideoPublicado`, `VideoRevision`, `VideoAuto`, `VideoPersona`, `VideoCancelar`, `VideosComo`, `VideosMenu`, `VideosRetirados`, `VideoRetirado` |
| R21-rechazado, -retirar, -vacio | `?estado=…` | `VideoRechazado`, `VideosRechazados`, `VideoRetirar`, `VideosVacio`, `VideosVacioSinRifa` |
| R21-cargando, -error | `?estado=…` | `VideosCargando`, `VideosError` |

En R16, R17 y R15 quien gana aparece con nombre porque la entrega ya lo exige; en todo lo demás, solo el alias. La cuadrícula del cierre en `sorteo.tsx` se dibuja con `CuadriculaNumeros`.

## C · Mensajes, preguntas y asistente

| Captura | Ruta | Tableros |
| --- | --- | --- |
| R22 | `/mensajes` | `Mensajes`, `MensajesBuscar`, `MensajesNada`, `MensajesFila`, `MensajesMenu`, `MensajesGrupos`, `MensajesArchivados`, `MensajesArchivada`, `MensajesSilenciada`, `MensajesBloqueados`, `MensajesSinPreguntas`, `MensajesCargando`, `MensajesError`, `MensajesSinRed` |
| R22-notificaciones, -negado, -vacio | `?estado=…` | `MensajesPermiso`, `MensajesAvisosNo`, `MensajesVacio` |
| R23 | `/mensajes/CV-laura` | `Conversacion`, `ConversacionLimpia`, `ConversacionEnviada`, `ConversacionError`, `ConversacionCargando`, `ConversacionAuto`, `ConversacionAutoNo`, `ConversacionTelefono`, `ConversacionTelOculto`, `ChatMas`, `ChatAdjuntar`, `CompradorPerfil` |
| R23-enlace, -bloqueada, -reportar, -sugerencia | `?estado=…` | `ConversacionOculta`, `ConversacionBloqueada` (y `ChatBloquear`, `ConversacionTeBloqueo`), `ChatReportar` (y `ChatReportado`), `ConversacionSugerida` (y `ConversacionCargandoSug`) |
| R24 | `/mensajes/CV-canal` | `Canal`, `CanalVacio`, `CanalMas`, `CanalEscribir`, `CanalNovedad`, `CanalIdea`, `CanalFoto`, `CanalPublicada`, `CanalBorrar`, `CanalBorrada`, `CanalCerradas`, `CanalLiquidada` |
| R24-revision, -error, -confirmar | `?estado=…` | `CanalPresion`, `CanalTelefono`, `CanalConfirmar` |
| R25 | `/mensajes/grupos` | `Grupos`, `ChatGrupo`, `GrupoInfo`, `GrupoMas`, `GrupoCerrar`, `GrupoLleno`, `GruposLimite`, `GruposCargando` |
| R25-crear, -invitar, -vacio | `?estado=…` | `GrupoCrear`, `GrupoElegir`, `GrupoError`, `GrupoInvitar`, `GruposVacio` |
| R26 | `/preguntas` | `Preguntas`, `PreguntasFiltro`, `PreguntasRespondidas`, `PreguntaResponder`, `PreguntaSugerida`, `PreguntaVacia`, `PreguntaCargando`, `PreguntaMas`, `PreguntaOcultar`, `PreguntaPublicada` |
| R26-revision, -confirmar, -vacio | `?estado=…` | `PreguntaPromesa`, `PreguntaTelefono`, `PreguntaConfirmar`, `PreguntasVacio` |
| R27 | `/asistente` | `Asistente`, `AsistenteMenu`, `AsistenteComo`, `AsistenteFalta`, `AsistenteAdjuntar`, `AsistenteEscribiendo`, `AsistenteLlenar`, `AsistenteConfirmar`, `AsistenteAplicada`, `AsistenteAutorizacion`, `AsistenteNo`, `AsistenteNoSabe`, `AsistenteBorrar`, `AsistenteError` |
| R27-descripcion, -factura, -videos | `?estado=…` | `AsistenteDescripcion`, `AsistenteFactura` (y `AsistenteLeyendo`, `AsistenteRevisar`, `AsistenteNoLee`), `AsistenteVideo` (y `AsistenteGuion`, `AsistenteGuionTexto`, `AsistenteSubtitulos`) |
| Asistente-panel, R27-panel-r10 | botón de información | No hay tablero del panel: conserva lo que hace y usa las piezas de `Asistente` |
| R28 | `/respuestas-automaticas` | `RespuestasAuto`, `AutoPrimera`, `AutoOpciones`, `AutoRegistro`, `AutoRegistroVacio`, `AutoReportar`, `AutoReportado` |
| R28-cambios, -activar, -desactivado | `?estado=…` | `AutoCambios` (y `AutoGuardado`, `AutoSalir`), `AutoPrimera`, `AutoApagadas` |
| R28-error, -cargando, -error-carga, -sin-rifas | `?estado=…` | `AutoSinTemas`, el patrón de `MensajesCargando` y `MensajesError`, `AutoSinRifas` |

En celular el chat abierto va con `sinBarra` y `celular={{ titulo, atras: '/mensajes' }}`. Un puente al final de `viejo/comun.css` le da alto al chat viejo: bórralo al terminar. `panel-asistente.tsx` lo abren el marco y `f5/asistente-pasos.tsx` con `<PanelAsistente alCerrar ruta?>`: conserva esa forma.

## Defectos que ya estaban y toca arreglar al pasar cada pantalla

- A 390, `Firmas` en la entrega y los títulos en la lista de videos se parten letra por letra (B). El resumen de crear encima textos (A).
- A 390, `/asistente` no muestra la conversación, solo «Lo que falta» y las sugerencias (C).
- En el panel de la rifa los números del mapa se cortan contra el borde de la celda a 1440 (A).
