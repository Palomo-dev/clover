# Contrato de componentes (web y móvil)

Firmas comunes de `@clover/ui-web` y `@clover/ui-movil`. Las dos implementaciones usan **los mismos nombres de componente y las mismas props de contenido**. Solo cambian los eventos y atributos nativos de cada plataforma:

- **Web**: `onClick`, `onChange`, `href`, `className`, `id`; los componentes extienden los atributos HTML de su elemento raíz.
- **Móvil**: `onPress`, `onChangeText`, `style`, `testID`.

`packages/ui-web/src/contrato.test.ts` revisa que esto se cumpla: compara los dos paquetes y falla si algo queda en un solo lado.

Convenciones:

- Las props van en español; `children` es el contenido.
- Todo valor de dato (precio, fecha, número de boleto, conteo, código) llega **ya formateado como texto** («$ 80.000», «15/01/2027 23:00», «0427»). Los componentes nunca abrevian ni parten datos (`white-space: nowrap` en web; `numberOfLines={1}` sin recorte en móvil).
- `etiqueta` es siempre el texto accesible (aria-label o accessibilityLabel).
- Los estados son props booleanas (`deshabilitado`, `cargando`, `seleccionado`) o una prop `estado` con una unión de textos.
- Un componente interactivo mide al menos 48 × 48 de área táctil.

Los tipos de abajo son orientativos; la verdad es el `interface …Props` exportado por cada paquete.

## Base

```ts
Icono       { nombre: NombreIcono; tamano?: 16|20|24|32|48; etiqueta?: string }          // listo
Logo        { variante?: NombreLogo; alto?: number; alt?/etiqueta? }                      // listo
Texto       { nivel?: "display"|"h1"|"h2"|"h3"|"cuerpo"|"cuerpo-fuerte"|"pie"|"dato"|"rotulo";
              mono?: boolean; tono?: "normal"|"secundario"|"verde"|"error"; como?: elemento (web);
              centrado?: boolean; balanceado?: boolean }
Negativo    { children }                                                                  // listo en móvil
```

## Acciones

```ts
Boton       { variante?: "principal"|"compra"|"secundario"|"texto"; bloque?: boolean;
              icono?: NombreIcono; iconoFinal?: NombreIcono; dato?: string  /* parte mono, ej. "$ 160.000" */;
              cargando?: boolean; deshabilitado?: boolean; href?: string (web: se vuelve <a>) }
BotonIcono  { icono: NombreIcono; etiqueta: string; variante?: "normal"|"relleno"|"tinta"|"compra"|"sobre-video"; presionado?: boolean }
            // Nota (web A, 01/12/2026): se suman «relleno» (cl-btn-icono--relleno, existe en el diseño) y presionado (aria-pressed).
```

## Formularios

```ts
Campo        { etiqueta: string; ayuda?: string; error?: string; opcional?: boolean; children: control }
             // Enlaza id, aria-describedby y aria-invalid con el control hijo.
// Nota (web A, 01/12/2026): en el diseño el sufijo es texto («COP», cl-entrada__sufijo), no un ícono. sufijo pasa a string
// y los íconos van en icono (antes, «buscar») e iconoFinal (después). Campo suma deshabilitado y como: "etiqueta"|"grupo".
Entrada      { tipo?: "texto"|"correo"|"telefono"|"numero"|"clave"|"buscar"; valor; prefijo?: string; sufijo?: string; icono?: NombreIcono; iconoFinal?: NombreIcono;
               error?: boolean; deshabilitado?: boolean; mono?: boolean /* cédula, montos */ }
AreaTexto    { valor; filas?: number }
Selector     { opciones: {valor: string; etiqueta: string}[]; valor; marcador?: string }
CodigoVerificacion { longitud?: 6; valor: string; alCambiar(valor: string) }
Casilla      { marcada: boolean; alCambiar(marcada: boolean); children: etiqueta }
Opcion       { seleccionada: boolean; alElegir(); children; descripcion?: string }  // radio dentro de GrupoOpciones
GrupoOpciones{ etiqueta: string; children }
Interruptor  { activo: boolean; alCambiar(activo: boolean); etiqueta: string }
CargaArchivo { titulo: string; ayuda?: string; estado?: "vacio"|"cargando"|"listo"|"error"; nombreArchivo?: string; alElegir() }
```

## Navegación

```ts
Cabecera      { variante?: "logo"|"titulo"|"grande"; titulo?: string; subtitulo?: string; rotulo?: string; alVolver?(); iconoVolver?: "atras"|"cerrar";
                inicio?: ReactNode; acciones?: ReactNode; linea?: boolean; transparente?: boolean }   // Nota (web A): subtitulo, rotulo, iconoVolver, inicio, linea y transparente salen del diseño
BarraPestanas { conjunto: "compradores"|"compradores-excluidos"|"rifadores"; activa: clave; alCambiar(clave); insignias?: Partial<Record<clave, number>> }
              // compradores: descubrir, rifas, boletos, mensajes, perfil · compradores-excluidos: boletos, mensajes, control, perfil · rifadores: inicio, mis-rifas, crear, mensajes, perfil
Pestanas      { pestanas: {clave; etiqueta; cuenta?: number}[]; activa; alCambiar(clave) }   // role=tablist
Segmentado    { opciones: {clave; etiqueta}[]; activa; alCambiar(clave); etiqueta: string }
Chips / Chip  { seleccionado?: boolean; icono?: NombreIcono; alPresionar? } (Chips = contenedor desplazable)
Pasos         { pasos: {titulo; detalle?; fecha?; estado: "hecho"|"actual"|"observacion"|"pendiente"}[] }   // Nota (web A): «observacion» existe en el diseño (is-observacion)
BarraPasos    { actual: number; total: number; titulo?: string; nota?: string }             // «Paso 2 de 6»
```

## Rifa

```ts
TarjetaRifa   { titulo; precio: string; fechaSorteo: string; faltan?: string /* "Sortea en 23 días" */; boletos?: string;
                vendidos?: number; total?: number; rifador?: string; verificado?: boolean; loteria?: string; premio?: string;
                minimo?: string /* "Desde 5: $ 10.000" */; alcance?: string /* "Solo Medellín" */; formato?: "vertical"|"fila";
                destacada?: boolean; nivel?: "verificada"|"cinco"; sello?: ReactNode|null; etiqueta?: ReactNode; href?/alPresionar? }
VisorMedios   { visible; medios: { clave; etiqueta; imagen?; nodo? }[]; inicial?; onCerrar; margenSuperior?; margenInferior? }   // solo móvil: fotos y video a pantalla completa, con acercar
FotoPremio    { proporcion?: "4:3"|"1:1"|"16:9"; etiqueta?: string; imagen?; alt?; categoria?: NombreCategoria|NombreIcono }   // sin foto: marcador Menta con el dibujo de la categoría
Ilustracion   { categoria: NombreCategoria; tamano?: number; sobreTrebol?: boolean; sobreOscuro?: boolean }   // dibujos en @clover/tokens/categorias
TarjetaInteres{ categoria: NombreCategoria; texto: string; elegida: boolean; alAlternar() }   // role=checkbox
Etiqueta      { tono: "activa"|"ganador"|"exito"|"pendiente"|"neutra"|"alerta"|"dato"; icono?: NombreIcono; children }
Verificado    { etiqueta?: string }
SelloGarantias{ nivel?: "verificada"|"cinco"; resolucion?: string /* solo con "cinco" y un número real */ }      // «Verificada por Clover» o «5 garantías»
Garantias     { items: {clave; titulo; detalle; icono: NombreIcono; estado?: "listo"|"pendiente"; comprobante?: string /* ruta */; alVer?()}[]; titulo?: string }  // completo
              // Nota (web A): icono y estado salen del diseño (cada garantía tiene su ícono; «pendiente» del lado del rifador)
Boleto        { orientacion?: "vertical"|"horizontal"; numero: string; rifa: string; sorteo: string; valor: string;
                titular: string; loteria: string; rifador?: string; nivel?: "verificada"|"cinco"; codigo?: string; alCopiar?();
                qr?: ReactNode; alAbrirQr?(); acciones?: ReactNode; legal?: string;
                estado?: "vigente"|"por-confirmar"|"ganador"|"no-ganador"|"vencido" }   // muescas recortadas, no pintadas
CuadriculaNumeros { numeros: {numero: string; estado: "libre"|"reservado"|"vendido"|"seleccionado"|"mio"|"ganador"}[];
                alAlternar(numero); etiqueta: string }      // role=grid, flechas para moverse
Progreso      { vendidos: number; total: number; texto?: string; etiqueta?: string }   // role=progressbar
```

### Compra mínima y combos (24/12/2026)

```ts
Buscador      { valor; alCambiar; etiqueta; ayuda?; alBuscar?; alFiltrar?; filtros?: number }   // el único buscador del sistema
CantidadBoletos { cantidad: number; alCambiar; minimo?: number; maximo: number; atajos?: number[] }
NumerosElegidos { numeros: string[]; minimo: number; alQuitar?; alCompletar? }                   // «Llevas 3 de 5»
ListaPremios  { premios: {clave; nombre; detalle?; valor?; imagen?; alt?; estado?: ReactNode}[] }
BloqueCombo   { cantidad: number }                                                               // «Una persona gana los 3»
```

## Conversación y perfil

```ts
Burbuja       { tipo: "propia"|"ajena"|"asistente"|"automatica"; hora?: string; children }
AvisoBloqueo  { children }                 // cl-chat__bloqueo
ContextoChat  { titulo; detalle; foto?: ReactNode; href?/alPresionar? }
DatoOculto    { children? }                // «dato oculto»
Perfil        { nombre; usuario?; verificado?; detalle?; avatar?: ReactNode; cifras?: {valor; etiqueta}[] }
Avatar        { nombre: string; tamano?: 32|40|72; rifador?: boolean; imagen?: string; decorativo?: boolean }   // iniciales por defecto
              // Nota (web A): el diseño solo tiene 32 (--s), 40 y 72 (--l); 48 y 64 no existen en clover.css
```

## Estados, avisos y capas

```ts
EstadoVacio   { icono?: NombreIcono; titulo; detalle?; accion?: ReactNode }
EstadoError   { icono?; titulo; detalle?; accion?: ReactNode }   // caja blanca, ícono negro y palabra; nunca rojo
Cargando      { texto?: string }                                 // símbolo con cl-giro; respeta reducir movimiento
Esqueleto     { forma?: "linea"|"bloque"|"tarjeta"; ancho?; alto? }
Aviso         { tono?: "info"|"exito"|"alerta"; titulo?; children; accion? }   // role=status / alert
Notificacion  { children; accion?; alCerrar? }                   // toast, role=status
BandaEnsayo   { children? = "Ninguna compra es real. Los pagos son de prueba." }   // después de la etiqueta «ENSAYO», como en el diseño
LineaResponsable { children? = "Juega con responsabilidad · +18 · Aplican condiciones" }
Dialogo       { abierto; alCerrar(); titulo; descripcion?; children; acciones? }  // role=dialog, foco atrapado, Escape
HojaInferior  { abierta; alCerrar(); titulo; children; acciones? }
Lista / ElementoLista { titulo; detalle?; dato?; icono?; final?: ReactNode; href?/alPresionar? }
Preguntas { preguntas: { clave; pregunta; respuesta }[] }   // se abren para leer la respuesta
Resumen       { filas: {etiqueta; valor; fuerte?: boolean}[]; total?: {etiqueta; valor} }
Video         { titulo; rifador; precio; fechaSorteo; vendidos; total; seguido?; alSeguir?; children? (medio) }
```

## Panel (solo web)

```ts
MesaPanel, MenuLateral { secciones: {clave; etiqueta; icono; cuenta?}[]; activa; alCambiar }
Tabla         { columnas: {clave; titulo; alineacion?; mono?}[]; filas; seleccionada?; alElegir?(fila); vacio?: ReactNode }
Detalle, Datos { filas: {etiqueta; valor; mono?}[] }, Documentos { items }, Acciones { children }, Cifra { valor; etiqueta; cambio? }
SoloLectura   { children? }
```

> **Nota (web B, 01/12/2026).** Lo que quedó en `@clover/ui-web/src/panel` amplía estas firmas (detalle en `docs-ui/componentes/web-panel-avanzados.md`):
> - `MesaPanel { etiqueta; menu: ReactNode; children; completa? }`. `completa` ocupa la ventana; sin ella, la mesa mide 1440 × 900.
> - Nuevos: `AreaPanel { children; detalle? }`, `ColaPanel { titulo; rotulo?; resumen?; acciones?; herramientas?; pie? }` y `Paginacion { texto; alAnterior?; alSiguiente? }`.
> - `MenuLateral`: `alCambiar?` es opcional. Cada sección admite además `grupo?` y `href?`, y se agregan `usuario? { nombre; rol?; iniciales? }`, `encabezado?`, `etiqueta?` y `denso?`.
> - `Tabla`:
>   - `etiqueta` es obligatoria: es el `caption`.
>   - `filas` es `{ clave; celdas: Record<clave, ReactNode>; subs? }[]`.
>   - Las columnas admiten además `principal?` y `subMono?`, y la tabla admite `envoltura?`.
> - `Detalle { titulo; referencia?; estado?; children; acciones? }`.
> - `Datos`: cada fila admite `nota?`, y la lista admite `una?`.
> - `Documentos { items: { clave; nombre; icono?; href?; alAbrir? }[] }`.
> - `Acciones { children; campo?; nota? }`.
> - `Cifra`: se agregan `detalle?` y `cambioBueno?`.
> - En la web, la hora del `Calendario` es un campo de texto HH:MM en 24 horas, no el `type="time"` nativo, que en es-CO muestra «p. m.».

## Nuevos (lo débil del diseño, ahora componentes)

```ts
Calendario    { valor?: string /* "2027-01-15" */; minimo?; maximo?; alElegir(fecha); conHora?: boolean; hora?; alElegirHora? }
              // cuadrícula de días role=grid, flechas, Inicio/Fin, RePág/AvPág; formato visible DD/MM/AAAA
GraficaBarras { datos: {etiqueta: string; valor: number}[]; formato?(v): string; resaltada?: number; titulo: string }
GraficaLinea  { series: {nombre; puntos: {etiqueta; valor}[]}[]; formato?; titulo: string }
              // SVG propio, sin librerías; tabla accesible equivalente; verde solo para lo bueno
Simulador     { precio: number; boletos: number; costos: {etiqueta; valor}[]; alCambiar?; formato? }
              // ingresos, costos, utilidad; aviso si la utilidad es negativa
MarcoCamara   { modo: "qr"|"documento"|"rostro"; estado: "pidiendo-permiso"|"denegado"|"listo"|"leyendo"|"error";
                instruccion: string; children?: vista de cámara que pone la app; alReintentar?; alUsarArchivo? }
MapaNumeros   { total: number; estados: Record<string, "vendido"|"reservado"|"ganador">; etiqueta: string }
              // mini (no táctil por celda); resumen textual accesible
Pasarela      { concepto; total: string; medios: {clave: "pse"|"nequi"|"tarjeta"|"daviplata"; etiqueta}[];
                medio?; alElegirMedio; alPagar; cargando?; proveedor: string }
              // nunca pide datos de tarjeta: redirige a la pasarela; rótulo «Pago procesado por <proveedor>»
```

> **Nota (móvil B, 01/12/2026).** `@clover/ui-movil` sigue las props que ya tiene `@clover/ui-web/src/avanzados`, que amplían estas firmas sin romperlas (todo opcional):
> - `Calendario`: `motivoNoDisponible?(fecha) => string | null` (el motivo se lee con el día), `etiqueta?` («Fecha del sorteo»), `etiquetaHora?` («Hora del sorteo»), `leyenda?` (true).
> - `GraficaBarras` / `GraficaLinea`: `descripcion?`, `nombreEje?`, `nombreValor?` (barras), `alto?`, `tabla?: "alternable"|"visible"|"oculta"`; cada serie de línea admite `resaltada?` (la única en verde).
> - `Simulador`: `costos[].valor` puede ser `number | (ingresos) => number`; `costos[].detalle?`, `escenarios?: number[]` (%, por defecto `[100]`), `premio?`, `minimoPremio?` (0,4), `titulo?`.
> - `MarcoCamara`: `alPermitir?`, `mensajeError?`, `accionAlterna?: ReactNode`.
> - `MapaNumeros`: `alElegirBloque?(desde, hasta)` (bloques de 100, nunca celda por celda).
>
> Solo en móvil: `Calendario` acepta `mesInicial?`, `horas?: string[]` (opciones en vez del campo de hora de la web) y `ayudaHora?`; `MarcoCamara` acepta `alAbrirAjustes?` (`Linking.openSettings()`) y `alto?`, y su `alUsarArchivo` es `() => void` (la app abre el selector; en la web recibe el `File`). Ficha: `docs-ui/componentes/movil-avanzados.md`.

## Añadidos de la web (web A, 01/12/2026)

Componentes que el diseño dibuja y la web exporta además de los de arriba (el móvil puede sumarlos con las mismas props):

```ts
Cuenta        { children /* "09:42" */; icono?: NombreIcono; grande?: boolean }        // cl-cuenta
LeyendaNumeros{ items?: {estado; texto}[] }                                            // cl-leyenda
QrMarcador    { etiqueta? }                                                             // QR de marcador del boleto
Chat          { etiqueta?; children }  DiaChat { children }                            // cl-chat (role=log), cl-chat__dia
Redactar      { valor; alCambiar; alEnviar; alAdjuntar?; marcador?; deshabilitado? }    // cl-redactar
Numero        { numero; estado?; alAlternar?; estatico?: boolean }                      // una celda cl-numero
```

Y props comunes de la web: `comoEnlace?: ElementType` (para `Link` de Next.js) en Boton, BarraPestanas, TarjetaRifa, Garantias, ContextoChat y ElementoLista; `enLinea?: boolean` en Dialogo y HojaInferior (solo galerías y maquetas).

> **Nota (móvil A, 01/12/2026).** `@clover/ui-movil` sigue las props de la web (las notas de «web A» de arriba), con estas diferencias propias de React Native (ficha completa: `docs-ui/componentes/movil.md`):
>
> - Eventos nativos: `onPress` donde el contrato dice `href?/alPresionar?` (TarjetaRifa, ContextoChat, ElementoLista, Chip, Numero) y `onChangeText` en Entrada y AreaTexto (también aceptan `alCambiar`, como la web). Sin `comoEnlace` ni `enLinea`.
> - `Selector` usa `alCambiar(valor)` y abre una HojaInferior con radios (no hay `<select>` común a iOS, Android y web).
> - Añadidos solo móvil (opcionales): `Avatar.tamano` admite además 48 y 64; `Interruptor.etiquetaVisible`; `Chip.discontinuo`; `Progreso.fina`; `FotoPremio.tono` y proporción `16:10`; `Cuenta.etiqueta` (nombre en palabras); `Cargando.tamano`; `margenInferior` en BarraPestanas, HojaInferior y Redactar (margen seguro); `CajaIcono`, `Giro`, `LineaPunteada` y `useReducirMovimiento` como piezas de base.
> - `Cuenta`, `LeyendaNumeros`, `QrMarcador` (`tamano?` en vez de `etiqueta`), `Chat`, `DiaChat`, `Redactar` y `Numero` (con `onPress` en vez de `alAlternar`) existen también en móvil.


## Insignia de rifador verificado (01/12/2026)

```ts
InsigniaVerificado { tamano?: 16|18|20|24|40 = 16; etiqueta?: string = "Rifador verificado"; decorativo?: boolean }
Cabecera      { …; verificado?: boolean }   // insignia junto al título; decorativa si el subtítulo dice «verificado»
ElementoLista { …; verificado?: boolean }   // insignia junto al título
Garantias     // la fila con clave "rifador" usa siempre la insignia (ignora `icono`)
Verificado    // usa la insignia; con soloIcono su nombre por defecto es «Rifador verificado»
```
