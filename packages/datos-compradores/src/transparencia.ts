/**
 * Tipos de la transparencia del sorteo (mesas TC1–TC5 de `diseno/sorteo/`; plan en
 * `docs/coljuegos/PLAN-transparencia.md`).
 *
 * Tres piezas, en lenguaje simple para el comprador (lo técnico va aparte, en «detalles técnicos»):
 * 1. **Sello público del boleto** (TC1, TC2): la huella del boleto (SHA-256) entra a un lote de 5 minutos con árbol de
 *    Merkle y la raíz del lote queda en un registro público. Decisión del usuario: **un solo registro** por ahora
 *    (variante A, Bitcoin con OpenTimestamps): el boleto puede quedar «sellando» unas horas y sigue siendo válido.
 * 2. **Sorteo con número aleatorio** (TC3): el número **acompaña a la lotería, no la reemplaza**. Gana el boleto de las
 *    últimas cifras del número al azar. Se sortea **entre todos los números emitidos** (norma p. 36): si cae en uno
 *    sin vender, no hay ganador en ese intento y el sorteo queda «próximo a reprogramar».
 * 3. **Sorteo en vivo** (TC4, TC5): **transmite Clover** (variante A), en la app, en la página pública y en YouTube
 *    y Facebook. El resultado no depende del video.
 *
 * Fechas en ISO con la zona de Colombia; números de boleto como texto con las cifras de la rifa («00427»).
 */
import type { FechaISO, Id, Loteria, Pesos } from './tipos';

// ---------------------------------------------------------------------------------------------
// Comunes

/** Paso de una línea de tiempo de transparencia (el sello, el sorteo en vivo, la prueba del sorteo). */
export interface PasoTransparencia {
  /** «Huella guardada», «Número pedido», «Lista de vendidos sellada». */
  titulo: string;
  estado: 'hecho' | 'en_curso' | 'pendiente';
  /** Cuándo pasó (con segundos si importan: el número se pide a las 20:00:00). */
  en?: FechaISO;
  /** Texto de apoyo tal como lo dibuja la mesa: «bloque 978.416», «71.904 boletos · huella c81d…44f0». */
  detalle?: string;
}

/** Un dato y su valor, para las listas «Dato · valor» de las mesas. */
export interface DatoTransparencia {
  dato: string;
  valor: string;
}

// ---------------------------------------------------------------------------------------------
// 1. Sello público del boleto (TC1)

/**
 * Estado del sello del boleto:
 * - `sellado`: el registro público confirmó el bloque (TC1a);
 * - `sellando`: la huella está guardada y enviada; falta que el registro la confirme. Puede tardar unas horas (TC1b);
 * - `demorado`: el registro no respondió a tiempo; se reintenta solo (TC1d).
 * En los tres el boleto es válido y participa (§7.1.5).
 */
export type EstadoSello = 'sellado' | 'sellando' | 'demorado';

/** Un paso de la prueba de inclusión (Merkle): el hermano y dónde va. */
export interface PasoMerkle {
  /** `izq`: el hermano va a la izquierda (nodo = H(0x01 ‖ hermano ‖ actual)); `der`: a la derecha. */
  lado: 'izq' | 'der';
  /** Hash del hermano, hexadecimal de 64 caracteres. */
  hash: string;
}

/**
 * Prueba de que la huella del boleto está en el lote sellado (árbol de Merkle con separación de dominios, como
 * RFC 6962: hoja = SHA-256(0x00 ‖ huella), nodo = SHA-256(0x01 ‖ izq ‖ der); el nodo impar sube sin duplicarse).
 * Se comprueba con `verificarPruebaMerkle`, sin Clover.
 */
export interface PruebaInclusion {
  /** Huella del boleto (hoja), hexadecimal de 64 caracteres. */
  huella: string;
  /** Hermanos de abajo hacia arriba. Vacío si el lote tiene un solo boleto. */
  pasos: PasoMerkle[];
  /** Raíz del lote: lo único que sale al registro público. */
  raiz: string;
}

/** Dónde quedó sellado (o quedará) el lote. Hoy un solo registro: Bitcoin con OpenTimestamps. */
export interface RegistroPublico {
  /** «Registro público de Bitcoin» (TC1a). */
  nombre: string;
  /** «Bitcoin, con OpenTimestamps» (TC1c, TC2b). */
  detalle: string;
  /** «Bitcoin · OpenTimestamps» (TC2d, web). */
  corto?: string;
  /** Bloque del registro (978416), cuando ya se conoce. */
  bloque?: number;
  /** Fecha y hora del bloque. */
  fechaBloque?: FechaISO;
  /** Transacción del registro, completa (la mesa la muestra corta: `huellaCorta`). */
  transaccion?: string;
  /** Enlace al bloque en un explorador público. */
  enlaceBloque?: string;
  /** Enlace para descargar la prueba `.ots`, cuando existe. */
  enlacePrueba?: string;
  /** El registro ya confirmó (en la mesa: «Confirmado»). */
  confirmado: boolean;
  /** Registro simulado (ensayo): no es una cadena pública. */
  ensayo?: boolean;
}

/** Por qué el sello se demora (TC1d). */
export interface DemoraSello {
  /** «El registro público no respondió a tiempo. Lo estamos intentando de nuevo solos.» */
  motivo: string;
  intentos: number;
  /** Próximo intento automático (la mesa: «3 · el próximo a las 02:10»). */
  proximoIntento?: FechaISO;
  /** Horas sin sello tras las que escribimos y lo revisa una persona (24). */
  avisoHoras: number;
  /** «Si en 24 horas no queda sellado, te escribimos y lo revisa una persona del equipo.» */
  aviso: string;
}

/** Sello público de un boleto (TC1a–TC1d). */
export interface SelloBoleto {
  boletoId: Id;
  rifaId: Id;
  numero: string;
  /** Código de verificación («CLV-0427-7KQ2»). */
  codigo: string;
  estado: EstadoSello;
  /** «Sellado», «Sellando: tu boleto ya es válido», «El sello público se está demorando». */
  estadoTexto: string;
  /** Título de la tarjeta: «Tu boleto tiene sello público», «Estamos sellando tu boleto»… */
  titulo: string;
  /** Párrafo de la tarjeta, en lenguaje simple (sin «blockchain»). */
  explicacion: string;
  /** Línea del talón del boleto: «Sello público · bloque 978.416» o «Sello público en camino». */
  etiquetaTalon: string;
  /** Huella del boleto (SHA-256), hexadecimal de 64 caracteres. Corta: `huellaCorta`; por grupos: `huellaEnGrupos`. */
  huella: string;
  /** Cuándo se guardó la huella (el boleto ya es válido desde aquí). */
  huellaGuardadaEn: FechaISO;
  /** Cuándo salió el lote al registro público. */
  enviadoEn?: FechaISO;
  /** Cuándo quedó sellado (solo `sellado`). */
  selladoEn?: FechaISO;
  /** Código del lote («L-0412»). */
  lote?: string;
  /** Cuántos boletos más hay en el lote: «Sellado junto con 1.284 boletos más». */
  selladoJuntoCon?: number;
  /** Prueba de inclusión en el lote (cuando el lote ya se armó). */
  prueba?: PruebaInclusion;
  registro: RegistroPublico;
  /** `sellando`: hacia cuándo suele quedar listo (estimación; el texto lo arma `esperaSello`). */
  estimadoHasta?: FechaISO;
  /** Solo `demorado`. */
  demora?: DemoraSello;
  /** Pasos del sello (TC1a: Compra, Huella guardada, Sello público; TC1b: Huella guardada, Enviada, Confirmado). */
  pasos: PasoTransparencia[];
  /** «Qué prueba el sello» (TC1a). */
  quePrueba: string[];
  /** «Qué datos forman la huella» (TC1c). */
  datosDeLaHuella: string;
  /** «Sellado junto con…»: por qué se juntan las huellas (TC1c). */
  explicacionLote: string;
  /** «Tu boleto es válido y participa» (TC1d): el sello es una prueba extra, no una condición para jugar. */
  garantia: { titulo: string; texto: string };
  /** Lo que abre el QR del boleto: el verificador con el código y la huella. */
  enlaceQr?: string;
  /** Enlace al PDF del boleto (TC1c «Descargar el boleto en PDF»). */
  enlacePdf?: string;
}

// ---------------------------------------------------------------------------------------------
// 2. Verificador público (TC2)

/** Cómo se comprobó: con el código escrito, con el QR (trae código y huella) o subiendo el PDF. */
export type FormaComprobacion = 'codigo' | 'qr' | 'pdf';

/**
 * Resultado de comprobar el sello:
 * - `valido_sellado`: las dos huellas coinciden y el sello está confirmado (TC2b, TC2d);
 * - `valido_sellando`: coinciden; el sello está en camino (el boleto es válido);
 * - `no_coincide`: el código existe pero los datos (o el archivo) no son los sellados (TC2c).
 */
export type ResultadoComprobacion = 'valido_sellado' | 'valido_sellando' | 'no_coincide';

/** Un dato distinto entre lo que se comprobó y lo sellado (tabla de TC2c). */
export interface DiferenciaSello {
  /** «Número», «Titular», «Huella». */
  dato: string;
  /** Clave técnica, si la API la trae («numero»). */
  clave?: string;
  /** Lo que dice el archivo (o el QR). */
  enArchivo: string;
  /** Lo que quedó sellado. */
  sellado: string;
}

/** Datos del boleto tal como los muestra el verificador (TC2b, TC2d). Titular con iniciales. */
export interface DatosBoletoSellado {
  rifa: string;
  numero: string;
  /** «Laura R.». */
  titular: string;
  /** Últimos cuatro dígitos del documento («4821»). */
  documentoTerminaEn?: string;
  /** «C.C.». */
  tipoDocumento?: string;
  vendidoEn: FechaISO;
  /** «Clover». */
  canal: string;
  /** «Medellín (Antioquia)». */
  municipio?: string;
  valor: Pesos;
  /** «Lotería tradicional» o «Número aleatorio». */
  tipoSorteo: string;
  fechaSorteo: FechaISO;
  loteria?: Loteria;
  premio: string;
  valorPremio: Pesos;
  /** «Un año después del sorteo». */
  caducaPremio: string;
  rifador: string;
  rifadorVerificado: boolean;
  /** «Res. 0000 de 2026». */
  autorizacion: string;
  /** «Vendido · participa». */
  estado: string;
}

/** Comprobación del sello de un boleto (TC2b–TC2d). */
export interface ComprobacionSello {
  resultado: ResultadoComprobacion;
  /** «Boleto válido y sellado», «Boleto válido · sello en camino», «Este boleto no coincide». */
  titulo: string;
  comprobadoCon: FormaComprobacion;
  /** Código del boleto comprobado. */
  codigo: string;
  comprobadoEn: FechaISO;
  huellas: {
    /** Huella calculada ahora con los datos (del boleto, del QR o del archivo). */
    calculada: string;
    /** Huella que quedó sellada. */
    sellada: string;
    coinciden: boolean;
    /** «Calculamos la huella con los datos de abajo y la comparamos con la que quedó sellada el 30/11/2026…». */
    explicacion: string;
  };
  /** Vacío si todo coincide. */
  diferencias: DiferenciaSello[];
  /** Los datos sellados (lo verdadero), no los del archivo. */
  datos: DatosBoletoSellado;
  /** El sello del boleto, con su prueba. */
  sello: Omit<SelloBoleto, 'boletoId'> & { boletoId?: Id };
  /** Si la prueba de Merkle llega a la raíz del lote (se recalcula; `undefined` si el lote aún no se armó). */
  pruebaValida?: boolean;
  /** Solo por PDF. El archivo se lee y no se guarda. */
  archivo?: { nombre: string; tamanoBytes?: number; hash?: string; guardado: false };
  /** Solo si no coincide: el boleto real («El boleto real es el 0427 a nombre de Laura R.»). */
  boletoReal?: { numero: string; titular: string };
  /** Solo si no coincide: «No uses este archivo como prueba…». */
  aviso?: { titulo: string; texto: string };
  /** «Compruébalo sin Clover» (TC2d), en tres pasos. */
  comprobarloSinClover: { titulo: string; detalle: string }[];
  /** «Mostramos el titular con iniciales y los últimos cuatro dígitos del documento.» */
  privacidad: string;
}

/**
 * Resultado de comprobar un boleto por QR o por PDF (TC2a–TC2d).
 * `encontrado: false`: el código no tiene la forma de un boleto (`formato`), no existe (`no_existe`), el boleto fue
 * anulado y no tiene sello (`anulado`), el archivo no es un boleto de Clover (`no_es_boleto`) o el PDF pesa demasiado
 * (`muy_grande`, más de 5 MB). `mensaje` va tal cual en la pantalla.
 */
export type VerificacionSello =
  | ({ encontrado: true } & ComprobacionSello)
  | { encontrado: false; motivo: 'formato' | 'no_existe' | 'anulado' | 'no_es_boleto' | 'muy_grande'; mensaje: string };

/** Reporte de un archivo que no coincide (TC2c «Reportar este archivo»). Va al equipo y a la bitácora. */
export interface ReporteArchivo {
  codigo: string;
  /** SHA-256 del archivo, si se conoce (la API lo pide). */
  hashArchivo?: string;
  diferencias: DiferenciaSello[];
  nota?: string;
}

/** Lo que se le pasa a `verificarBoletoPdf`: el `File`/`Blob` (web), una URI local (móvil) o, en ejemplo, un nombre. */
export type ArchivoBoleto = Blob | { uri: string; nombre?: string; tipo?: string } | { nombre: string; tamano?: number } | string;

// ---------------------------------------------------------------------------------------------
// 3. Sorteo con número aleatorio (TC3) y sorteo en vivo (TC4, TC5)

/** Cómo se elige al ganador de la rifa. El número aleatorio acompaña a la lotería, no la reemplaza. */
export type TipoSorteo = 'loteria' | 'numero_aleatorio';

/**
 * Entre quiénes se sortea. `emitidos` (todos los números, norma p. 36): si cae en uno sin vender, se reprograma.
 * `vendidos` es la variante que hay que preguntar a Coljuegos (TC3a); hoy no se usa.
 */
export type UniversoSorteo = 'emitidos' | 'vendidos';

/**
 * Momento del sorteo para el comprador:
 * - `antes`: cuenta regresiva y recordatorio (TC4a);
 * - `en_vivo`: el número se pidió y se espera, o llegó y se está verificando el boleto (TC4b, TC4d, TC5a);
 * - `resultado`: hay ganador (TC4c, TC3b);
 * - `sin_vender`: el número cayó en un boleto sin vender; «próximo a reprogramar» (TC4e);
 * - `reprogramar`: detenido, suspendido o sin armar a tiempo; espera nueva fecha de la autoridad.
 */
export type MomentoSorteo = 'antes' | 'en_vivo' | 'resultado' | 'sin_vender' | 'reprogramar';

/**
 * Estado detallado del sorteo con número aleatorio (el del backend). El comprador ve `MomentoSorteo`.
 * `armando`/`armado`: el doble control del equipo; `solicitado`: el número se pidió; `sin_respuesta`: falla abierta.
 */
export type EstadoSorteoAleatorio =
  | 'programado'
  | 'armando'
  | 'armado'
  | 'solicitado'
  | 'sin_respuesta'
  | 'ganador'
  | 'sin_vender'
  | 'detenido'
  | 'suspendido'
  | 'no_armado'
  | 'reprogramado';

/** La rifa vista desde su sorteo (TC3a, TC5a). */
export interface RifaDelSorteo {
  id: Id;
  /** Código público de la rifa («RF-00231»): va en el enlace de la página pública. */
  codigo?: string;
  nombre: string;
  rifador: string;
  rifadorVerificado?: boolean;
  /** «Cali (Valle del Cauca)». */
  ciudad?: string;
  /** «Res. 0000 de 2026». */
  autorizacion: string;
  cantidadBoletos: number;
  /** Vendidos al cierre (o hasta ahora, si no ha cerrado). */
  vendidos?: number;
  precioBoleto: Pesos;
  valorPremio: Pesos;
  /** Moneda de los montos (ISO), solo si no son pesos colombianos: cada rifa va en la moneda de su país. */
  moneda?: string;
  fechaSorteo: FechaISO;
  cierreVentas: FechaISO;
  /** Cifras con que se escribe el número («00427» → 5). */
  cifras: number;
  /** Solo si la rifa usa lotería. */
  loteria?: Loteria;
}

/** «Cómo se elige al ganador» (TC3a), en lenguaje simple. */
export interface ComoSeElige {
  /** «Un número que nadie puede elegir». */
  titulo: string;
  /** «Esta rifa no usa la lotería. El ganador sale de un número al azar que pide Clover…». */
  explicacion: string;
  /** Los tres pasos: se cierra la lista, el número sale en vivo, las últimas 5 cifras. */
  pasos: { titulo: string; detalle: string }[];
  /** «Un ejemplo» (ilustrativo; el número real se conoce solo en el sorteo). */
  ejemplo: { numeroAleatorio: string; ultimasCifras: string; boletoGanador: string; nota: string };
  /** «Si el número cae en un boleto sin vender». */
  sinVender: { titulo: string; texto: string };
  universo: UniversoSorteo;
  /** Por qué se sortea entre todos los emitidos (norma p. 36) y qué variante queda por preguntar. */
  notaUniverso: string;
  /** «Por qué esta rifa no usa la lotería». */
  porQueNoLoteria?: { titulo: string; texto: string };
}

/** Lista de vendidos sellada al cierre de ventas (sin nombres). */
export interface ListaVendidosSellada {
  cerradaEn: FechaISO;
  vendidos: number;
  emitidos: number;
  /** Huella SHA-256 de la lista (completa). */
  huella: string;
  /** Enlace para descargar la lista (números, sin nombres). */
  enlace?: string;
}

/** De dónde sale el número al azar y su prueba. */
export interface FuenteNumeroAleatorio {
  /** «Chainlink VRF». */
  servicio: string;
  /** Red pública: «[por definir]» mientras no se elija (marcador del diseño). */
  red: string;
  /** Transacción de la respuesta (con el número y su prueba). */
  transaccion?: string;
  /** Transacción de la solicitud. */
  solicitud?: string;
  /** Contrato que pide y verifica el número. */
  contrato?: string;
  /** Enlace a la respuesta en el explorador de bloques. */
  enlaceExplorador?: string;
  /** Si el contrato aceptó la prueba del número. */
  pruebaVerificada: boolean;
  /** Generador simulado (ensayo). */
  ensayo?: boolean;
}

/** El número al azar recibido (TC3b, TC5a). */
export interface NumeroAleatorio {
  /** El número completo, en decimal. */
  valor: string;
  /** Las últimas cifras (las de la rifa): «31508». */
  ultimasCifras: string;
  cifras: number;
  /** Cuándo se pidió (a la hora autorizada en punto: 20:00:00). */
  solicitadoEn: FechaISO;
  /** Cuándo llegó con su prueba (20:01:29). */
  recibidoEn: FechaISO;
  fuente: FuenteNumeroAleatorio;
}

/** Resultado de un intento del sorteo con número aleatorio (TC3b, TC4c, TC4e). */
export interface ResultadoAleatorio {
  intento: number;
  /** El número que salió (las últimas cifras): «31508» o, sin vender, «86203». */
  numero: string;
  /** Si ese boleto se vendió. `false`: no hay ganador en este intento (TC4e). */
  vendido: boolean;
  /** Solo si se vendió: el ganador con iniciales y cuándo compró. */
  ganador?: { titular: string; compradoEn?: FechaISO };
  numeroAleatorio: NumeroAleatorio;
  /** Entrega del premio (TC4c «Pendiente»). */
  entregaPremio?: 'pendiente' | 'entregado';
  /** «El ganador es el boleto 31508. Motos del Valle S.A.S. lo contacta…» o, sin vender, la explicación. */
  explicacion: string;
}

/** Detalles técnicos (TC3c): para quien quiera revisar la cadena de bloques por su cuenta. */
export interface DetallesTecnicosSorteo {
  contrato: string;
  solicitud: string;
  respuesta: string;
  /** Bloque de la respuesta: «[n.º de bloque]» mientras sea un marcador del diseño. */
  bloque: string;
  /** Confirmaciones pedidas a la red: «[n]» mientras sea un marcador. */
  confirmacionesPedidas: string;
  /** Huella completa de la lista de vendidos. */
  huellaLista: string;
  red: string;
  servicio: string;
  /** «[firma auditora]» y «12/2026»: marcadores del diseño hasta que haya auditoría. Con el faro público no hay. */
  auditoria?: { firma: string; fecha: string };
  /** Número al azar propio: la ronda del faro público y el texto con el que se junta. No hay contrato ni bloque. */
  faro?: { ronda: string; semilla: string };
  /** Cómo comprobarlo en tres pasos. */
  pasos: { titulo: string; detalle: string }[];
  /** «Lista de vendidos (números, sin nombres)», «Código del contrato y su auditoría». */
  enlaces: { texto: string; url?: string }[];
}

/** Red social donde se transmite (mínimo dos a la vez, §2.2 e). */
export type RedTransmision = 'youtube' | 'facebook';

/**
 * Transmisión del sorteo (TC4, TC5). Transmite Clover (variante A): app, página pública, YouTube y Facebook, con la
 * misma señal. Solo es obligatoria con número aleatorio (§2.2 p. 22).
 */
export interface TransmisionSorteo {
  /** Quién transmite: Clover (decisión del usuario). */
  transmite: 'clover';
  /**
   * `programada` (aún no empieza), `en_vivo`, `reconectando` (se cayó la principal y pasa sola a la alterna, TC4d),
   * `finalizada` (con grabación) o `cancelada`.
   */
  estado: 'programada' | 'en_vivo' | 'reconectando' | 'finalizada' | 'cancelada';
  senal: 'principal' | 'alterna';
  /** El video en vivo (HLS) de la señal que está al aire. Cambia si se pasa a la otra; no viene si no hay video. */
  video?: string;
  /** Personas conectadas en la app y la página (TC4b: 3.218). */
  conectados?: number;
  /** Portada (§2.2 f): etiqueta, título y descripción. */
  portada: { etiqueta: string; titulo: string; descripcion: string };
  /** Redes: «Aquí en Clover y al mismo tiempo en estas redes. Es la misma señal.» */
  redes: { red: RedTransmision; nombre: string; enlace: string }[];
  /** Al aire desde y hasta (TC4c: «En vivo de 20:00 a 20:14»). */
  inicio?: FechaISO;
  fin?: FechaISO;
  /** Grabación, al terminar (con su huella, que se sella como un boleto). */
  grabacion?: { enlace?: string; duracionSegundos: number; huella?: string };
  /** «Dura unos 15 minutos». */
  duracionAproximadaMinutos?: number;
  /** Aviso en pantalla mientras se reconecta: «Pasando a la señal alterna». */
  aviso?: string;
  /** Solo `reconectando` (TC4d): «La transmisión se cortó un momento» y que el sorteo sigue igual. */
  corte?: { titulo: string; texto: string };
  /** «Aquí en Clover y al mismo tiempo en estas redes. Es la misma señal.» (TC4a). */
  dondeVerlo?: string;
  /** «A las 20:00 en punto el sistema pide el número al azar, frente a la cámara…» (TC4a). */
  queVasAVer?: string;
}

/** Sorteo con lotería (TC4f): lo hace y lo transmite la lotería; no hay transmisión obligatoria. */
export interface SorteoConLoteria {
  loteria: Loteria;
  /** «Esta rifa se sortea con la Lotería de Medellín». */
  titulo: string;
  /** «El sorteo lo hace y lo transmite la lotería, no Clover. Gana el boleto que coincide con…». */
  explicacion: string;
  cifras: number;
  enlaceResultados: { texto: string; url: string };
  /** «Después del sorteo verás». */
  despues: DatoTransparencia[];
  /** «Con lotería la norma no exige transmisión (p. 22…)». */
  nota: string;
  /** Número ganador, cuando ya se registró. */
  numeroGanador?: string;
}

/** Recordatorio del sorteo (TC4a): un aviso el día antes o, si se activa después de esa hora, la mañana del sorteo. */
export interface RecordatorioSorteo {
  activo: boolean;
  /** Cuándo sale el aviso; no viene si no está activo o si ya salió. */
  avisaEn?: FechaISO;
  /** Lo que se dice al activarlo, si la fuente lo trae. */
  texto?: string;
}

/** El sorteo de una rifa para el comprador (TC3, TC4). */
export interface SorteoRifa {
  rifa: RifaDelSorteo;
  tipo: TipoSorteo;
  momento: MomentoSorteo;
  /** Solo con número aleatorio. */
  estado?: EstadoSorteoAleatorio;
  /** «Esperando respuesta», «Ganador vendido», «Sin vender · próximo a reprogramar». */
  estadoTexto: string;
  /** Intento actual (1 la primera vez; sube con cada reprogramación). */
  intento: number;
  /** Fecha y hora autorizada del sorteo. */
  horaAutorizada: FechaISO;
  /** Solo con número aleatorio. */
  comoSeElige?: ComoSeElige;
  /** Solo con lotería (TC4f). */
  conLoteria?: SorteoConLoteria;
  /** Lista de vendidos sellada al cierre (desde el cierre de ventas). */
  listaSellada?: ListaVendidosSellada;
  /** «Qué está pasando» (TC4b) / «Así va el sorteo» (TC5a) / «Paso a paso» (TC3b). */
  pasos: PasoTransparencia[];
  /** En vivo, mientras se espera el número: confirmaciones de la red (TC4b «1 de 3 confirmaciones»). */
  confirmaciones?: { recibidas: number; pedidas: number };
  /** El número, apenas llega (antes de saber si el boleto se vendió: TC5a «Verificando el boleto 31508»). */
  numeroAleatorio?: NumeroAleatorio;
  /** El resultado del intento, cuando ya se sabe si el boleto se vendió. */
  resultado?: ResultadoAleatorio;
  /** Solo `sin_vender` o `reprogramar` (TC4e): el sorteo espera nueva fecha de la autoridad. */
  reprogramacion?: {
    /** «Próximo a reprogramar». */
    estadoTexto: string;
    /** Cuando la autoridad ya la autorizó. */
    nuevaFecha?: FechaISO;
    /** «La define la autoridad». */
    nuevaFechaTexto: string;
    /** «No tienes que hacer nada. Te avisamos la nueva fecha apenas la autoricen.» */
    aviso: string;
  };
  /** Intentos del sorteo, del primero al último (más de uno si hubo reprogramación). */
  intentos: { intento: number; estado: EstadoSorteoAleatorio; numero?: string; fecha: FechaISO }[];
  /** Solo con número aleatorio. */
  transmision?: TransmisionSorteo;
  /** Detalles técnicos (TC3c), cuando ya hay número. */
  detallesTecnicos?: DetallesTecnicosSorteo;
  /** Los boletos de quien mira en esta rifa («00427»). Vacío sin sesión. */
  tusBoletos: string[];
  /** Solo con sesión. */
  recordatorio?: RecordatorioSorteo;
  /** Aviso de falla en vivo («Estamos esperando el número: la solicitud sigue abierta en la cadena.»). */
  falla?: string;
  /** «El resultado no depende de la transmisión: el número queda publicado con su prueba…». */
  notaVideo: string;
  /** «+18 · Juega con responsabilidad». */
  avisoLegal: string;
  /** Datos simulados (ensayo). */
  ensayo?: boolean;
}

/** Página pública del sorteo (TC5a): el mismo sorteo, sin sesión, con su enlace único. */
export interface PaginaPublicaSorteo extends SorteoRifa {
  /** Enlace único de la rifa: «https://goclover.app/sorteos/RF-00231». */
  enlace: string;
  /** «La norma pide que esta página esté dentro del dominio principal que registre el Operador Tecnológico…». */
  notaDominio: string;
  /** «Los resultados quedan guardados aquí con su prueba.» */
  pie: string;
}

/** Un reproductor abierto, para contar cuántas personas miran. La sesión es al azar y no dice quién es. */
export interface ReproductorSorteo {
  sesion: string;
  destino: 'pagina' | 'app';
  dispositivo: 'android' | 'iphone' | 'computador' | 'otros';
}

/** Cada cuánto avisa un reproductor que sigue abierto. */
export const PRESENCIA_MS = 30_000;

/** Un código nuevo para cada reproductor. No es un secreto: solo evita contarlo dos veces. */
export function sesionReproductor(): string {
  const hex = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  return `${hex(8)}-${hex(4)}-4${hex(3)}-8${hex(3)}-${hex(12)}`;
}

let miSesion: string | undefined;
/** El de este aparato mientras la app siga abierta: quien sale y vuelve a entrar a la transmisión cuenta una sola vez. */
export const sesionDeEsteAparato = (): string => (miSesion ??= sesionReproductor());

/** Opciones de `sorteo`, `paginaPublicaSorteo` y `suscribirSorteo`. */
export interface OpcionesSorteo {
  /** Un intento anterior (por defecto, el último). */
  intento?: number;
  /** Solo en el repositorio de ejemplo: fuerza el escenario de la mesa (la API decide el suyo). */
  simular?: EscenarioSorteo;
}

/**
 * Escenarios del ejemplo, uno por mesa: `antes` (TC4a), `en_vivo` (TC4b), `numero_recibido` (TC5a),
 * `senal_caida` (TC4d), `resultado` (TC3b, TC4c), `sin_vender` (TC4e).
 */
export type EscenarioSorteo = 'antes' | 'en_vivo' | 'numero_recibido' | 'senal_caida' | 'resultado' | 'sin_vender';

/** Opciones de `selloBoleto`. */
export interface OpcionesSello {
  /** Solo en el repositorio de ejemplo: fuerza el estado del sello (TC1a sellado, TC1b sellando, TC1d demorado). */
  simular?: EstadoSello;
}

/** Opciones de `comprobarSello` y `verificarBoletoPdf`. */
export interface OpcionesComprobacion {
  /** Solo en el repositorio de ejemplo: fuerza el resultado (TC2b/TC2d coincide, TC2c no coincide). */
  simular?: 'coincide' | 'no_coincide' | 'sellando';
}
