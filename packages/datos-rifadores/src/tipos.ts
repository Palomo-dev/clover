/**
 * Tipos del dominio del rifador (R1 a R28).
 * Los nombres de estados son los de `diseno/rifa/COMUN.md` («Nombres comunes»).
 * Montos en pesos colombianos enteros; fechas en ISO `AAAA-MM-DD`; horas `HH:MM`;
 * instantes en ISO completo con zona `-05:00`.
 */
import type { SorteoAleatorio, TipoSorteo } from './transparencia';

/** Fecha de calendario en ISO, sin hora: `2027-01-15`. */
export type FechaISO = string;
/** Instante en ISO 8601 con zona: `2026-11-30T09:41:00-05:00`. */
export type InstanteISO = string;
/** Pesos colombianos, entero sin decimales. */
export type Pesos = number;

// ---------------------------------------------------------------- Parámetros

/** De dónde sale un porcentaje: una regla legal o un supuesto que fija Clover. */
export type OrigenPorcentaje = 'ley' | 'supuesto';

/** Un porcentaje con su origen. `valor` va en por ciento: 2,9 % → `2.9`. */
export interface Porcentaje {
  valor: number;
  origen: OrigenPorcentaje;
}

/** Porcentajes que usa el simulador y la liquidación. Llegan del repositorio, nunca fijos. */
export interface Porcentajes {
  /** Derechos de explotación sobre el total emitido (ley: 14 %). */
  derechos: Porcentaje;
  /** Comisión de Clover sobre lo vendido, adelantada sobre el total emitido. */
  comision: Porcentaje;
  /** Póliza sobre el valor del premio, si se cotiza con la aseguradora aliada. */
  poliza: Porcentaje;
  /** Pasarela de pagos sobre lo vendido. */
  pasarela: Porcentaje;
  /** Valor mínimo del premio sobre el total emitido (ley: 40 %). */
  premioMinimo: Porcentaje;
  /**
   * Coljuegos 2025 (A-21): gastos de administración sobre los derechos (1 %). Solo cuando `GET /parametros`
   * los publica (`gastos_administracion_pb`); sin ellos el simulador no suma esa línea.
   */
  gastosAdministracion?: Porcentaje;
  /**
   * Coljuegos 2025 (A-21): impuesto de timbre sobre los derechos cuando superan `umbral` pesos
   * (`timbre_pb`, `timbre_umbral_uvt` × `uvt_valor`). Solo cuando la API publica los tres.
   */
  timbre?: Porcentaje & { umbral: Pesos };
}

/** Reglas de producto que también llegan como parámetro. */
export interface ReglasRifa {
  porcentajes: Porcentajes;
  /** Catálogo de tamaños de rifa (cantidad de boletos, cifras, regla de sorteo y estado). */
  tamanos: readonly TamanoRifa[];
  /** Días mínimos entre hoy y el sorteo (la fecha debe quedar a MÁS de estos días). */
  diasMinimosSorteo: number;
  /** Rifas por mes, contadas por mes de envío a revisión. */
  rifasPorMes: number;
  /** Desembolsos por encima de este monto piden doble aprobación. */
  umbralDobleAprobacion: Pesos;
  /**
   * @deprecated Coljuegos 2025 (A-01): las ventas cierran el día hábil anterior al sorteo. La fecha de cierre se lee
   * de la rifa (`Rifa.cierreVentas`); este número solo vale mientras la API diga `cierre_ventas_horas_antes`.
   */
  horasCierreAntesDelSorteo: number;
  /** Porcentaje vendido del escenario parcial del simulador (60). */
  escenarioParcial: number;
  /**
   * Cómo se cierran las ventas: el día hábil anterior al sorteo (Coljuegos 2025, A-01) o unas horas antes
   * (regla anterior). Con la API, sale de `cierre_ventas_regla`; si no viene, de `cierre_ventas_horas_antes`.
   */
  cierreVentas?: { regla: 'dia_habil_anterior' | 'horas_antes'; origen: OrigenParametro };
  /** Días mínimos se cuentan desde la solicitud de autorización (A-16); días extra de revisión que el calendario suma. */
  diasRevisionEsperados?: number;
  /** Minutos de la reserva de números (ley: 10). */
  reservaMinutos?: number;
  /** Plazo del ganador para reclamar el premio (A-02: un año). En meses si la API lo da así; si no, en días. */
  plazoReclamoPremio?: { meses?: number; dias?: number; origen: OrigenParametro };
  /** Plazo del rifador para entregar el premio, en días desde el sorteo. */
  plazoEntregaDias?: number;
  /** Días hábiles para subir la declaración jurada después del acta (A-19: 5). */
  plazoDeclaracionDiasHabiles?: number;
  /** Revisión manual de la identidad: días hábiles, por videollamada y hora límite («18:00»). */
  verificacionDiasHabiles?: number;
  verificacionVideollamadaDiasHabiles?: number;
  verificacionHoraLimite?: string;
  /** Edad mínima para comprar (ley: 18). */
  edadMinima?: number;
  /** Sorteo con número aleatorio en vivo (TR1). Sin definir: la API aún no lo ofrece y la opción se ve apagada. */
  sorteoAleatorio?: SorteoAleatorio;
}

/** De dónde sale un parámetro: la norma o un supuesto de Clover. */
export type OrigenParametro = 'ley' | 'supuesto';

// ---------------------------------------------------------------- Loterías

export type IdLoteria = 'medellin' | 'manizales' | 'bogota' | 'boyaca';

export interface Loteria {
  id: IdLoteria;
  nombre: string;
  /** Día de sorteo: 0 domingo … 6 sábado. */
  diaSemana: number;
  /** Hora del sorteo, `HH:MM`. */
  hora: string;
}

/** Cantidad de boletos de una rifa. Los tamaños válidos salen del catálogo (`ReglasRifa.tamanos`). */
export type CantidadBoletos = number;

/** «habilitado»: se puede usar; «por validar»: en validación con el operador, solo en ensayo. */
export type EstadoTamano = 'habilitado' | 'por validar';

/**
 * Cómo sale el número ganador del premio mayor de la lotería.
 * - `ultimas-cifras`: las últimas `cifras` del número del premio mayor.
 * - `numero-y-serie`: la última `cifrasSerie` cifra(s) de la serie, seguidas de las `cifrasNumero` cifras del número.
 */
export type ReglaSorteo =
  | { tipo: 'ultimas-cifras'; cifras: number }
  | { tipo: 'numero-y-serie'; cifrasNumero: number; cifrasSerie: number };

export interface TamanoRifa {
  boletos: CantidadBoletos;
  /** Cifras del número de boleto (y del número ganador). */
  cifras: number;
  regla: ReglaSorteo;
  estado: EstadoTamano;
}

// ---------------------------------------------------------------- Rifador y alta

export type TipoPersona = 'natural' | 'juridica';

export type EstadoVerificacion = 'Aprobada' | 'En revisión manual' | 'Rechazada';

export interface Verificacion {
  estado: EstadoVerificacion;
  enviada: InstanteISO;
  resuelta?: InstanteISO;
  /** Motivo, solo si fue rechazada. */
  motivo?: string;
  /** Fecha límite de la revisión, calculada por la API con días hábiles y festivos (R4). */
  respuestaEstimada?: { etiqueta: string; en: InstanteISO; texto: string; pie: string };
  /** false cuando el motivo no permite un nuevo intento. */
  puedeReintentar?: boolean;
}

export interface CuentaBancaria {
  banco: string;
  tipo: 'Ahorros' | 'Corriente';
  /** Solo los últimos cuatro dígitos; la app nunca guarda el número completo a la vista. */
  terminaEn: string;
  titular: string;
  documentoTitular: string;
  verificada: boolean;
}

export interface Rifador {
  id: string;
  nombre: string;
  tipoPersona: TipoPersona;
  nit?: string;
  representante?: { nombre: string; cedula: string };
  ciudad: string;
  descripcion: string;
  verificado: boolean;
  rifasRealizadas: number;
  premiosEntregados: number;
  /** `null`: la capa social aún no existe en la API (se muestra «—»). */
  seguidores: number | null;
  /** Referencia de la foto del perfil público (`ARC-…`). */
  fotoRef?: string;
  /** Mes y año de alta, `AAAA-MM`. */
  enCloverDesde: string;
  correo: string;
  celular: string;
  cuentaBancaria?: CuentaBancaria;
  verificacion?: Verificacion;
}

// ---------------------------------------------------------------- Rifa

export type EstadoRifa =
  | 'Borrador'
  | 'En revisión'
  | 'Con observaciones'
  | 'Radicada'
  | 'Autorizada'
  | 'En venta'
  | 'Ventas cerradas'
  | 'Sorteada'
  | 'Premio entregado'
  | 'Liquidada';

/** Nombre de una categoría de la lista única (`GET /categorias/catalogo`), p. ej. «Motos». */
export type CategoriaPremio = string;

/** Categoría de la lista única de la API. */
export interface Categoria {
  /** Código estable («computadores-y-tecnologia»). */
  codigo: string;
  /** Nombre que elige el rifador («Computadores y tecnología»). */
  nombre: string;
  /** Grupo para los chips del comprador («tecnologia», «Tecnología»). */
  grupo: string;
  grupoNombre: string;
  estado: 'habilitada' | 'por validar';
  disponibleParaCrear: boolean;
}

/** Para qué es un archivo subido (`POST /archivos`). */
export type PropositoArchivo =
  | 'foto_premio'
  | 'video_premio'
  | 'evidencia'
  | 'poliza'
  | 'certificado_camara'
  | 'certificacion_bancaria'
  | 'identidad'
  | 'foto_perfil'
  | 'acta_entrega'
  | 'foto_entrega'
  | 'declaracion_jurada';

/** Archivo para subir: un `Blob`/`File` en la web o `{ uri, name, type }` en React Native. */
export type ArchivoParaSubir = Blob | { uri: string; name: string; type: string };

/** Archivo ya subido: lo que se guarda en la rifa es su `referencia`. */
export interface ArchivoSubido {
  referencia: string;
  proposito: PropositoArchivo;
  nombre: string;
  tipo: string;
  /** Bytes. */
  tamano: number;
  /** true en la fuente de ejemplo: el archivo no salió del dispositivo. */
  simulado?: boolean;
}

export interface Premio {
  nombre: string;
  categoria: CategoriaPremio;
  descripcion: string;
  valor: Pesos;
  fotos: number;
  tieneVideo: boolean;
  /** Referencias de las fotos subidas (`ARC-…`), la primera es la portada. */
  fotosRef?: string[];
  /** Referencia del video subido. */
  videoRef?: string;
}

export type EstadoEvidencia = 'Pendiente' | 'Cargada' | 'Por corregir' | 'Aprobada';

export interface Evidencia {
  id: 'factura' | 'serial' | 'propiedad';
  nombre: string;
  archivo?: string;
  estado: EstadoEvidencia;
  nota?: string;
  /** Datos de la evidencia, con las claves del contrato: serial (`vin`, `numero_motor`, `serial`, `imei`), factura (`numero_factura`, `a_nombre_de`, `nit`, `fecha`, `valor`), propiedad (`descripcion`). */
  datos?: Record<string, string | number>;
}

export interface Poliza {
  modo: 'aliada' | 'propia';
  numero?: string;
  valorAsegurado: Pesos;
  costo: Pesos;
  vigente: boolean;
  /** Referencia del PDF de la póliza propia (`ARC-…`). */
  documentoRef?: string;
}

export interface HitoRevision {
  estado: EstadoRifa;
  fecha: FechaISO;
  nota?: string;
}

export interface Rifa {
  id: string;
  titulo: string;
  estado: EstadoRifa;
  premio: Premio;
  boletos: CantidadBoletos;
  precio: Pesos;
  loteria: IdLoteria;
  fechaSorteo: FechaISO;
  horaSorteo: string;
  autorizacion?: string;
  poliza?: Poliza;
  comprobanteDerechos?: string;
  evidencias: Evidencia[];
  linea: HitoRevision[];
  creada: FechaISO;
  enviada?: FechaISO;
  vendidos: number;
  reservados: number;
  enlace: string;
  /** La API permite descartarla (borrador, o devuelta sin pagar). */
  puedeDescartar?: boolean;
  /** Cierre de ventas tal como lo da la rifa (`sorteo.cierre_ventas_en`); la app no lo calcula (A-01). */
  cierreVentas?: InstanteISO;
  /**
   * Cómo se elige al ganador (TR1). Sin definir = lotería tradicional. Con `aleatorio`, `loteria` no aplica y la hora
   * del sorteo la eligió el rifador.
   */
  tipoSorteo?: TipoSorteo;
}

/** Borrador del asistente de crear rifa (R7 a R12). Todo es opcional hasta enviarlo. */
export interface BorradorRifa {
  id: string;
  paso: number;
  premio: Partial<Premio>;
  boletos?: CantidadBoletos;
  precio?: Pesos;
  loteria?: IdLoteria;
  fechaSorteo?: FechaISO;
  evidencias: Evidencia[];
  poliza?: Poliza;
  actualizado: InstanteISO;
  /** Cierre de ventas que da la API para la fecha elegida (A-01). */
  cierreVentas?: InstanteISO;
  /** Cómo se elige al ganador (TR1). Sin definir = lotería tradicional. */
  tipoSorteo?: TipoSorteo;
  /** Hora del sorteo con número aleatorio, `HH:MM` (con lotería, la de la lotería). */
  horaSorteo?: string;
}

// ---------------------------------------------------------------- Ventas

export type EstadoNumero = 'Disponible' | 'Reservado' | 'Vendido';

export interface Comprador {
  alias: string;
  nombre: string;
  ciudad: string;
}

export interface Venta {
  id: string;
  boletos: number[];
  comprador: Comprador;
  instante: InstanteISO;
  total: Pesos;
  medio: 'PSE' | 'Tarjeta débito o crédito' | 'Nequi' | 'Daviplata';
}

export interface ResumenVentas {
  rifaId: string;
  vendidos: number;
  reservados: number;
  disponibles: number;
  recaudo: Pesos;
  hoy: { boletos: number; recaudo: Pesos };
  compradoresDistintos: number;
  /** Boletos vendidos por día de los últimos 7 días, del más viejo al más nuevo. */
  ultimosDias: { fecha: FechaISO; boletos: number }[];
}

// ---------------------------------------------------------------- Sorteo, entrega, liquidación

export interface ResultadoSorteo {
  rifaId: string;
  loteria: IdLoteria;
  fecha: FechaISO;
  numeroPremioMayor: string;
  /** Serie del premio mayor (la usan los tamaños con regla «numero-y-serie»). */
  seriePremioMayor?: string;
  cifras: number;
  boletoGanador: number;
  vendido: boolean;
  ganador?: Comprador & { verificado: FechaISO };
  cierreVentas: InstanteISO;
  vendidosAlCierre: number;
  /** Datos para coordinar la entrega con el ganador (R15). */
  ganadorEntrega?: {
    numero: string;
    nombrePublico: string;
    nombreCompleto: string;
    ciudad: string;
    verificacionIdentidad: 'pendiente' | 'verificada' | 'rechazada';
    verificacionTexto: string;
    notificado?: InstanteISO;
    identidadVerificada?: InstanteISO;
  };
  /** Cuándo cerraron las ventas y cuándo se publicó el resultado. */
  ventasCerradas?: InstanteISO;
  resultadoPublicado?: InstanteISO;
  /** Pasos del resultado y la identidad del ganador, con su estado. */
  lineaGanador?: PasoLinea[];
}

/** Paso de una línea de tiempo que viene de la API. */
export interface PasoLinea {
  paso: string;
  titulo: string;
  estado: 'hecho' | 'actual' | 'pendiente';
  fecha?: InstanteISO;
}

export type EstadoEntrega = 'Por coordinar' | 'Pendiente de validación' | 'Validada';

export interface Entrega {
  rifaId: string;
  estado: EstadoEntrega;
  fecha?: FechaISO;
  lugar?: string;
  acta?: string;
  declaracion?: string;
}

export type EstadoDesembolso = 'Entrega registrada' | 'En revisión' | 'Aprobado' | 'Transferido';

export interface Liquidacion {
  rifaId: string;
  ventas: Pesos;
  pasarela: Pesos;
  derechosAjustados: Pesos;
  devolucionDerechos: Pesos;
  comisionAjustada: Pesos;
  devolucionComision: Pesos;
  desembolso: Pesos;
  adelanto: Pesos;
  /** Pasos hechos y el actual (`actual: true`, sin fecha si aún no ocurre). */
  linea: { estado: EstadoDesembolso; fecha?: FechaISO; nota?: string; actual?: boolean }[];
  dobleAprobacion: boolean;
  cuentaTerminaEn: string;
  /** «Por ser mayor que $ 20.000.000, tu desembolso lo aprueban dos personas de Clover.» */
  textoDobleAprobacion?: string;
  cuentaDestino?: { banco: string; tipo: string; titular: string; terminaEn: string };
  /** Texto del estado del desembolso tal como lo da la API («Espera la entrega del premio»). */
  estadoTexto?: string;
}

// ---------------------------------------------------------------- Inicio e historial

export type TipoPendiente = 'pregunta' | 'video' | 'observacion' | 'entrega' | 'datos';

export interface Pendiente {
  id: string;
  tipo: TipoPendiente;
  texto: string;
  ruta: string;
}

export interface ResumenInicio {
  hoy: FechaISO;
  rifasActivas: Rifa[];
  ventasHoy: { boletos: number; recaudo: Pesos };
  cupo: { mes: string; usadas: number; maximo: number; proximaFecha?: FechaISO };
  pendientes: Pendiente[];
  /** `null`: el módulo de mensajes aún no existe en la API (se muestra «—»). */
  mensajesSinLeer: number | null;
  /** `null`: el módulo de preguntas aún no existe en la API. */
  preguntasSinResponder?: number | null;
}

export interface RifaPasada {
  id: string;
  titulo: string;
  boletos: CantidadBoletos;
  precio: Pesos;
  vendidos: number;
  loteria: IdLoteria;
  fechaSorteo: FechaISO;
  /** −1 si no hubo ganador vendido. */
  boletoGanador: number;
  /** Fecha de la entrega del premio; vacía si aún no se registra. */
  entregado: FechaISO;
  estado: EstadoRifa;
  /** Cifras del boleto («0427» → 4). */
  cifras?: number;
  /** Textos que arma la API: «1.000 boletos a $ 80.000 · 900 vendidos», «Ganó el N.º 0427 · …». */
  boletosTexto?: string;
  sorteoTexto?: string;
  ganadorTexto?: string;
}

export interface CasoSoporte {
  id: string;
  asunto: string;
  estado: 'Abierto' | 'Respondido' | 'Cerrado';
  fecha: FechaISO;
}

export interface Documento {
  id: string;
  nombre: string;
  fecha: FechaISO;
  tipo?: 'certificado_camara' | 'verificacion_identidad' | 'certificacion_bancaria' | 'poliza';
  grupo?: 'empresa' | 'rifas';
  /** «Verificado», «Vigente», «En revisión»… */
  estado?: string;
  detalle?: string;
  /** Vencimiento, si se conoce. */
  vence?: FechaISO;
  rifaId?: string;
}

// ---------------------------------------------------------------- Videos

export type EstadoVideo = 'En revisión' | 'Publicado' | 'Rechazado' | 'Retirado';

export interface Video {
  id: string;
  titulo: string;
  rifaId: string;
  estado: EstadoVideo;
  enviado: FechaISO;
  duracion: string;
  vistas: number;
  guardados: number;
  ventas: number;
  motivo?: string;
}

export interface NuevoVideo {
  rifaId: string;
  titulo: string;
  texto: string;
  /** Nombre del archivo local elegido; la subida es simulada. */
  archivo: string;
  portadaSegundo: number;
}

// ---------------------------------------------------------------- Mensajes

export type TipoConversacion = 'comprador' | 'grupo' | 'canal';

export interface Conversacion {
  id: string;
  tipo: TipoConversacion;
  titulo: string;
  rifaId?: string;
  ultimo: string;
  instante: InstanteISO;
  sinLeer: number;
  bloqueada?: boolean;
  miembros?: number;
}

export type AutorMensaje = 'rifador' | 'comprador' | 'sistema' | 'automatica';

export interface Mensaje {
  id: string;
  conversacionId: string;
  autor: AutorMensaje;
  texto: string;
  instante: InstanteISO;
  /** Avisos de lo que se ocultó (teléfono o enlace de pago). */
  avisos?: AvisoOcultado[];
}

export type AvisoOcultado = 'telefono' | 'enlace-pago';

export interface Grupo {
  id: string;
  nombre: string;
  descripcion: string;
  miembros: number;
  rol: 'Creador' | 'Administrador';
}

export interface Pregunta {
  id: string;
  rifaId: string;
  alias: string;
  texto: string;
  instante: InstanteISO;
  respuesta?: string;
  automatica?: boolean;
}

// ---------------------------------------------------------------- Asistente y respuestas automáticas

export interface SugerenciaAsistente {
  id: string;
  titulo: string;
  texto: string;
  aplicable: boolean;
}

export type TemaAutomatico = 'fecha' | 'precio' | 'premio' | 'entrega' | 'pago' | 'autorizacion';

export interface ConfiguracionAutomatica {
  rifaId: string;
  activa: boolean;
  temas: Record<TemaAutomatico, boolean>;
}

export interface RegistroAutomatico {
  id: string;
  rifaId: string;
  pregunta: string;
  respuesta: string;
  instante: InstanteISO;
}

// ---------------------------------------------------------------- Sesión

export interface Sesion {
  rifador: Rifador;
  hoy: FechaISO;
  ensayo: boolean;
}
