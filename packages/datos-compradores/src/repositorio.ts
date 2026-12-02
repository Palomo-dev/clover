/**
 * Interfaz del repositorio de datos del comprador. Las pantallas leen y escriben solo por aquí.
 * Hay dos implementaciones: `ejemplo` (en memoria, con la historia de Laura) y `api` (backend).
 */
import type {
  ArchivoBoleto,
  OpcionesComprobacion,
  OpcionesSello,
  OpcionesSorteo,
  PaginaPublicaSorteo,
  RecordatorioSorteo,
  ReporteArchivo,
  SelloBoleto,
  SorteoRifa,
  VerificacionSello,
} from './transparencia';
import type {
  Boleto,
  ArchivoSubido,
  CatalogoCategorias,
  Categoria,
  Comprobante,
  Comprador,
  ConteosRifa,
  Conversacion,
  Cuenta,
  DatosCuenta,
  EventoLinea,
  Grupo,
  Id,
  Loteria,
  MedioPago,
  Mensaje,
  Numero,
  PerfilComprador,
  PreferenciasNotificacion,
  Pregunta,
  Privacidad,
  Reclamo,
  ReclamoCuentaDetalle,
  Reporte,
  Reserva,
  RespuestaAsistente,
  ResultadoPago,
  ResultadoSorteo,
  Rifa,
  RifaPasada,
  Rifador,
  VerificacionBoleto,
  Video,
  DatosJugador,
  EstadoRegistro,
  ImagenDocumento,
  LecturaDocumento,
  Municipio,
  Ubicacion,
  Departamento,
  ParametrosCompra,
  FechaISO,
} from './tipos';

export type CodigoError =
  | 'no_encontrado'
  | 'no_disponible'
  | 'reserva_vencida'
  | 'codigo_invalido'
  | 'sin_sesion'
  | 'sin_conexion'
  | 'bloqueado'
  | 'no_implementado'
  | 'rango_invalido'
  /** 409 DATOS_NOMINATIVOS: el nombre no cambia porque ya hay boletos a su nombre. */
  | 'datos_nominativos'
  /** 409 CUENTA_CON_BOLETOS: boletos por sortear, un premio por reclamar o una reserva activa. */
  | 'cuenta_con_boletos'
  /** 409 CUENTA_CON_RIFAS: es rifador con rifas en curso. */
  | 'cuenta_con_rifas'
  /** 409 DESTINO_EN_USO: el correo o el celular ya es de otra cuenta. */
  | 'destino_en_uso'
  /** 429 DEMASIADAS_CONSULTAS (o esperar para reenviar un código). */
  | 'demasiadas_consultas'
  /** El registro del jugador dice que tiene menos de 18 años: no puede comprar. */
  | 'menor_de_edad'
  /** El lector no pudo leer el documento (foto borrosa, reflejo, no es una cédula). */
  | 'documento_ilegible'
  /** Falta completar el registro del jugador antes de comprar (norma §3.3.2.1). `detalle.faltan`, `detalle.pantalla`. */
  | 'registro_incompleto'
  /** Pasaron 12 meses desde la última confirmación de los datos: confirmarlos para seguir comprando. */
  | 'registro_por_actualizar'
  /** El documento del registro está vencido (CE, PPT, PEP). */
  | 'documento_vencido'
  /** Ese documento ya está registrado en otra cuenta. */
  | 'documento_en_uso'
  /** Los boletos de la cuenta están a nombre de otro documento. */
  | 'documento_distinto'
  /**
   * 401 SESION_REEMPLAZADA (sesión única, A-06): se abrió Clover en otro dispositivo. El token se olvida;
   * mostrar el aviso y volver a ingresar.
   */
  | 'sesion_reemplazada'
  /** 423 VENTAS_SUSPENDIDAS (A-14): Clover suspendió las ventas. `detalle.motivo` si lo hay. */
  | 'ventas_suspendidas'
  /** 422 UBICACION_REQUERIDA (A-08, producción): pedir el permiso de ubicación y volver a intentar. */
  | 'ubicacion_requerida'
  | 'desconocido';

export class ErrorDatos extends Error {
  readonly codigo: CodigoError;
  /** Datos extra, p. ej. los números que ya no estaban disponibles. */
  readonly detalle?: unknown;
  constructor(codigo: CodigoError, mensaje?: string, detalle?: unknown) {
    super(mensaje ?? codigo);
    this.name = 'ErrorDatos';
    this.codigo = codigo;
    this.detalle = detalle;
  }
}

/**
 * Tamaño de la rifa por cantidad de boletos, en tramos que no se cruzan:
 * hasta 100; de 101 a 1.000; de 1.001 a 10.000; más de 10.000.
 */
export type TamanoRifa = 'hasta_100' | 'hasta_1000' | 'hasta_10000' | 'mas_de_10000';

export interface FiltroRifas {
  /** Nombre del grupo (chip de C1): «Tecnología» = Celulares + Computadores y tecnología. */
  categoria?: Categoria | 'Todas';
  /** Código o nombre de un grupo de `catalogoCategorias` («tecnologia»). Gana sobre `categoria`. */
  grupo?: string;
  /** Códigos (o nombres) de categorías de la lista única: «celulares», «carros». */
  categorias?: string[];
  /** Tramo de cantidad de boletos, extremos incluidos. Ganan sobre `tamano`. */
  cantidadMin?: number;
  cantidadMax?: number;
  busqueda?: string;
  precioMinimo?: number;
  precioMaximo?: number;
  loteria?: Loteria;
  tamano?: TamanoRifa;
  /** Fecha de sorteo hasta (ISO). */
  sorteoAntesDe?: string;
  /** Fecha de sorteo desde (ISO): «Más adelante» de C1. */
  sorteoDespuesDe?: string;
  orden?: 'recomendadas' | 'sorteo_cercano' | 'precio_menor' | 'mas_vendidas' | 'recientes';
}

/** Opciones de `pagar`. */
export interface OpcionesPago {
  /** Ensayo: la pasarela simulada rechaza este pago (C8). */
  simularRechazo?: boolean;
  /** Ubicación al comprar (RQ-109). En ensayo es opcional; en producción será obligatoria. */
  ubicacion?: Ubicacion;
}

export interface OpcionesReserva {
  /** Ubicación al reservar (RQ-109). */
  ubicacion?: Ubicacion;
}

export interface OpcionesLectura {
  /** Solo en el repositorio de ejemplo: fuerza el resultado del lector simulado (la API decide el suyo). */
  simular?: 'completa' | 'parcial' | 'ilegible';
}

/** Opciones de `guardarDatosJugador`. Sin ellas, el repositorio usa la última lectura y lo que propuso. */
export interface OpcionesGuardarJugador {
  /** Lectura del documento que se está confirmando (`LecturaDocumento.lecturaId`). */
  lecturaId?: string;
  /**
   * Campos propuestos por Clover que la persona aceptó (el municipio de la ubicación, el correo de la cuenta).
   * Sin esta opción: el municipio si es el que dio `municipioPorUbicacion` y el correo si es el de la cuenta.
   */
  confirmados?: (keyof DatosJugador)[];
}

/** Opciones de `enviarVerificacion` (C13). */
export interface OpcionesVerificacion {
  /** Autorizó el uso de sus datos biométricos. Sin autorización (false): verificación en persona, sin fotos. */
  biometriaAutorizada?: boolean;
  /** Solo en ensayo: resultado del proveedor simulado. */
  simular?: 'aprobada' | 'en_revision' | 'rechazada' | 'no_coincide';
}

/** Opciones de `buscarMunicipios`. */
export interface OpcionesMunicipios {
  /** Código DANE del departamento (2 cifras). */
  departamento?: string;
}

export interface ElementoDescubrir {
  video: Video;
  rifa: Rifa;
  rifador: Rifador;
  siguiendo: boolean;
  guardada: boolean;
}

export interface DatosRegistro {
  contacto: string;
  nombre: string;
  apellido: string;
  tipoDocumento: string;
  documento: string;
  mayorDeEdad: boolean;
  aceptaTerminos: boolean;
}

export interface BoletoConRifa {
  boleto: Boleto;
  rifa: Rifa;
  rifador: Rifador;
  /**
   * Línea de tiempo del boleto (C10), cuando la respuesta ya la trae; si no, `lineaTiempo(rifa.id)`.
   * Un paso pendiente sin fecha conocida llega con `fecha: ''`.
   */
  linea?: EventoLinea[];
}

/** Rango de números, con los dos extremos incluidos: { desde: 0, hasta: 999 }. */
export interface RangoNumeros {
  desde: number;
  hasta: number;
}

/** Conteos de un bloque de la cuadrícula («00000 a 00999»). */
export interface BloqueNumeros {
  desde: string;
  hasta: string;
  disponibles: number;
  reservados: number;
  vendidos: number;
  /** Comprados o reservados por quien tiene la sesión. */
  tuyos: number;
}

/** Máximo de números por llamada a `numeros()`. */
export const MAXIMO_NUMEROS_POR_CONSULTA = 1000;

export interface FiltroPreguntas {
  filtro?: 'recientes' | 'respondidas' | 'sin_responder';
}

export interface RepositorioCompradores {
  /** Qué implementación es, para mostrar la banda de ensayo o avisos. */
  readonly modo: 'ejemplo' | 'api';

  // Sesión y cuenta
  sesion(): Promise<Comprador | null>;
  /**
   * `expiraEn`: hasta cuándo sirve el código; `reenviarDesde`: desde cuándo se puede pedir otro (los dice la API;
   * la app no escribe esos plazos a mano).
   */
  enviarCodigo(contacto: string): Promise<{ enviadoA: string; expiraEn?: FechaISO; reenviarDesde?: FechaISO }>;
  verificarCodigo(contacto: string, codigo: string): Promise<{ existe: boolean }>;
  registrar(datos: DatosRegistro): Promise<Comprador>;
  cerrarSesion(): Promise<void>;
  cuenta(): Promise<Cuenta>;
  /** `resultados` y `pasosPremio` siempre quedan activas. */
  guardarNotificaciones(prefs: PreferenciasNotificacion): Promise<void>;
  abrirReclamo(tema: string, detalle: string, rifaId?: Id): Promise<{ id: Id }>;
  /**
   * Cambia alias, nombre, apellido o ciudad (C16). Devuelve la persona actualizada.
   * Nombre y apellido no cambian si ya hay boletos a su nombre (`datos_nominativos`).
   * El correo y el celular se cambian con código: `pedirCambioContacto` y `confirmarCambioContacto`.
   */
  actualizarCuenta(datos: DatosCuenta): Promise<Comprador>;
  /** C16 · Cambiar correo o celular, paso 1: envía un código al dato NUEVO. */
  pedirCambioContacto(nuevo: string): Promise<{ enviadoA: string }>;
  /** C16 · Cambiar correo o celular, paso 2: confirma con el código. Devuelve la persona actualizada. */
  confirmarCambioContacto(nuevo: string, codigo: string): Promise<Comprador>;
  /**
   * Elimina la cuenta y cierra la sesión (C16). No se puede con boletos por sortear, un premio por
   * reclamar o una reserva activa (`cuenta_con_boletos`), ni con rifas en curso (`cuenta_con_rifas`).
   */
  eliminarCuenta(): Promise<void>;
  /** Reclamo de soporte con su detalle y mensajes (C16). */
  reclamoCuenta(id: Id): Promise<ReclamoCuentaDetalle>;

  // Descubrir e intereses (C17, C18)
  descubrir(): Promise<ElementoDescubrir[]>;
  guardarIntereses(categorias: Categoria[]): Promise<void>;
  guardarRifa(rifaId: Id, guardada: boolean): Promise<void>;

  // Catálogo y ficha (C1, C2, C3)
  /** Lista única de categorías y sus grupos (los chips de C1 son los grupos). */
  catalogoCategorias(): Promise<CatalogoCategorias>;
  rifas(filtro?: FiltroRifas): Promise<Rifa[]>;
  rifa(id: Id): Promise<{ rifa: Rifa; rifador: Rifador }>;
  comprobantes(rifaId: Id): Promise<Comprobante[]>;

  // Compra (C4 a C8). La cuadrícula nunca se trae entera: se navega por bloques.
  /**
   * Conteos por bloque. Sin rango, toda la rifa en bloques de 100 (hasta 10.000 números) o de 1.000 (más).
   * Con rango, baja de nivel: por defecto, bloques de la décima parte del rango (0 a 999 → bloques de 100).
   */
  bloques(rifaId: Id, rango?: RangoNumeros, tamano?: number): Promise<BloqueNumeros[]>;
  /** Celdas de un rango (máximo `MAXIMO_NUMEROS_POR_CONSULTA`; si piden más, `rango_invalido`). */
  numeros(rifaId: Id, rango: RangoNumeros): Promise<Numero[]>;
  /** Estado de un número («0427» o «00427»); `rango_invalido` si no existe en la rifa. */
  buscarNumero(rifaId: Id, numero: string): Promise<Numero>;
  /** Números disponibles elegidos al azar (entre 1 y `MAXIMO_NUMEROS`), sin los de `excluir`. No reserva. */
  alAzar(rifaId: Id, cantidad: number, excluir?: string[]): Promise<string[]>;
  /** Disponibilidad en vivo (C2, C4). En la API, con ETag: si nada cambió, reutiliza la última. */
  conteos(rifaId: Id): Promise<ConteosRifa>;
  /**
   * Avisa la disponibilidad al suscribirse y cada vez que cambia (C2, C4). En la API usa Server-Sent
   * Events y, si no hay `EventSource` o la conexión falla, consulta `conteos` cada 15 s (y reintenta los
   * eventos después). Devuelve la función que cancela la suscripción.
   */
  suscribirConteos(rifaId: Id, alCambiar: (c: ConteosRifa) => void, alError?: (e: unknown) => void): () => void;
  /** Reserva con o sin sesión (C4 → C5): la reserva sin sesión se asocia después con `asociarReserva`. */
  reservar(rifaId: Id, numeros: string[], opciones?: OpcionesReserva): Promise<Reserva>;
  /** Se lee con o sin sesión (la reserva sin sesión, desde el mismo dispositivo). */
  reserva(id: Id): Promise<Reserva>;
  /** Pasa a la cuenta una reserva hecha sin sesión (C5). Pide sesión. */
  asociarReserva(reservaId: Id): Promise<Reserva>;
  liberarReserva(id: Id): Promise<void>;
  /** Pasarela simulada en ejemplo; la app nunca ve datos de tarjeta. Pide sesión. */
  pagar(reservaId: Id, medio: MedioPago, opciones?: OpcionesPago): Promise<ResultadoPago>;

  // Boletos y premio (C9 a C14)
  boletos(): Promise<BoletoConRifa[]>;
  boleto(id: Id): Promise<BoletoConRifa>;
  lineaTiempo(rifaId: Id): Promise<EventoLinea[]>;
  resultado(rifaId: Id): Promise<ResultadoSorteo>;
  reclamo(boletoId: Id): Promise<Reclamo>;
  /** Premios del comprador, por reclamar o entregados (C12). */
  premios(): Promise<Reclamo[]>;
  /**
   * C13. Cada foto: referencia ya subida («ARC-…»), URI local (móvil), Blob/File (web) o, en ejemplo, un nombre.
   * La API sube lo que no sea referencia con el propósito `identidad`.
   */
  enviarVerificacion(
    boletoId: Id,
    archivos: { cedula: (string | ImagenDocumento)[]; selfie: string | ImagenDocumento },
    opciones?: OpcionesVerificacion,
  ): Promise<Reclamo>;
  aceptarEntrega(boletoId: Id, direccion: string): Promise<Reclamo>;
  /** `fecha`: AAAA-MM-DD (o ISO); `franja`: «Entre 09:00 y 12:00» o «09:00-12:00». */
  proponerEntrega(boletoId: Id, fecha: string, franja: string, comentario?: string): Promise<Reclamo>;
  /**
   * `archivo`: referencia «ARC-…», URI local (móvil), Blob/File (web) o nombre y tamaño. En la API hace falta
   * el contenido: `{ nombre, tamano, contenido }`, el Blob o la URI (propósito `declaracion_jurada`).
   */
  subirDeclaracion(boletoId: Id, archivo: string | ArchivoSubido | ImagenDocumento): Promise<Reclamo>;
  confirmarRecibido(boletoId: Id): Promise<Reclamo>;

  // Verificador público (C15), sin sesión
  verificarBoleto(codigo: string): Promise<VerificacionBoleto>;

  // Rifadores y preguntas (C19, C20)
  rifador(id: Id): Promise<Rifador>;
  rifasDeRifador(id: Id): Promise<{ activas: Rifa[]; pasadas: RifaPasada[] }>;
  videosDeRifador(id: Id): Promise<Video[]>;
  seguir(rifadorId: Id, seguir: boolean): Promise<void>;
  preguntas(rifaId: Id, filtro?: FiltroPreguntas): Promise<Pregunta[]>;
  preguntar(rifaId: Id, texto: string): Promise<Pregunta>;

  // Perfiles y privacidad (C21, C22, C23)
  perfilComprador(id: Id): Promise<PerfilComprador>;
  privacidad(): Promise<Privacidad>;
  guardarPrivacidad(p: Privacidad): Promise<void>;
  bloquear(id: Id): Promise<void>;
  desbloquear(id: Id): Promise<void>;

  // Mensajes (C24 a C29)
  conversaciones(): Promise<Conversacion[]>;
  conversacion(id: Id): Promise<Conversacion>;
  mensajes(conversacionId: Id): Promise<Mensaje[]>;
  /** En ejemplo: eco local, con la regla de ocultar teléfonos y enlaces. */
  enviarMensaje(conversacionId: Id, texto: string): Promise<Mensaje>;
  grupo(id: Id): Promise<Grupo>;
  crearGrupo(nombre: string, invitados: Id[]): Promise<Grupo>;
  reportar(reporte: Reporte): Promise<{ id: Id }>;

  // Asistente (C30, C31): siempre identificado como inteligencia artificial
  preguntarAsistente(texto: string): Promise<RespuestaAsistente>;

  // Parámetros (norma): plazos y reglas que la app muestra sin escribirlos a mano
  /** Reserva, plazo del premio, cierre de ventas, edad, medios de pago… (`GET /parametros`). */
  parametros(): Promise<ParametrosCompra>;

  // Registro del jugador (norma §3.3.2.1): una sola vez, antes de la primera compra
  /** Si ya completó los datos de la norma y si toca confirmarlos (cada 12 meses). */
  estadoRegistro(): Promise<EstadoRegistro>;
  /** Lee la cédula (frente y, si hay, reverso). No guarda nada: devuelve lo leído con su confianza. */
  leerDocumento(imagenes: { frente: ImagenDocumento; reverso?: ImagenDocumento }, opciones?: OpcionesLectura): Promise<LecturaDocumento>;
  /** Municipio (con código DANE) más cercano a unas coordenadas, o null si está fuera de Colombia. */
  municipioPorUbicacion(ubicacion: Ubicacion): Promise<Municipio | null>;
  /** Buscador de municipios por nombre (sin tildes ni mayúsculas), con su departamento. */
  buscarMunicipios(texto: string, opciones?: OpcionesMunicipios): Promise<Municipio[]>;
  /** Departamentos de Colombia (DIVIPOLA), para el selector. */
  departamentos?(): Promise<Departamento[]>;
  /**
   * Guarda los datos confirmados por la persona. Errores: `menor_de_edad`; `desconocido` con `detalle.campos`
   * (dato inválido o que falta); `documento_vencido`, `documento_en_uso`, `documento_distinto`.
   */
  guardarDatosJugador(datos: DatosJugador, opciones?: OpcionesGuardarJugador): Promise<EstadoRegistro>;
  /** Confirma que los datos siguen vigentes (recordatorio cada 12 meses). */
  confirmarDatosVigentes(): Promise<EstadoRegistro>;

  // Transparencia del sorteo (TC1–TC5; tipos en `transparencia.ts`)
  /**
   * TC1 · Sello público de un boleto de quien tiene la sesión: estado (`sellado`, `sellando`, `demorado`), huella,
   * lote («sellado junto con 1.284 boletos más»), prueba de inclusión, registro público y pasos. El boleto es válido
   * en los tres estados. Pide sesión; `no_encontrado` si el boleto no es suyo.
   */
  selloBoleto(boletoId: Id, opciones?: OpcionesSello): Promise<SelloBoleto>;
  /**
   * TC2 · Comprueba el sello de un boleto, sin cuenta, con el código escrito o con lo que trae el QR (`opciones.huella`;
   * ver `leerQrBoleto`). Recalcula la huella, la compara con la sellada y revisa la prueba de Merkle.
   * Un código inexistente o mal escrito no es error: llega `encontrado: false` con su motivo.
   */
  comprobarSello(codigo: string, opciones?: OpcionesComprobacion & { huella?: string }): Promise<VerificacionSello>;
  /**
   * TC2c/TC2d · Comprueba un boleto subiendo su PDF (se lee y no se guarda; máximo 5 MB). Si alguien cambió el
   * archivo, `resultado: 'no_coincide'` con la tabla de `diferencias` y el boleto real.
   */
  verificarBoletoPdf(archivo: ArchivoBoleto, opciones?: OpcionesComprobacion): Promise<VerificacionSello>;
  /** TC2c · «Reportar este archivo»: va al equipo de Clover y queda en la bitácora que revisa la autoridad. Sin cuenta. */
  reportarArchivo(reporte: ReporteArchivo): Promise<{ id: Id; mensaje: string }>;
  /**
   * TC3, TC4 · El sorteo de una rifa: cómo se elige al ganador, en qué momento va (antes, en vivo, resultado, sin
   * vender), los pasos, el número al azar con su prueba, el resultado, la transmisión y los boletos de quien mira.
   * Con lotería trae `conLoteria` (TC4f) y no hay transmisión. Sin sesión, `tusBoletos` llega vacío.
   */
  sorteo(rifaId: Id, opciones?: OpcionesSorteo): Promise<SorteoRifa>;
  /**
   * TC4, TC5 · Sorteo en vivo: avisa al suscribirse y cada vez que cambia (número pedido, número recibido, ganador,
   * señal caída). Como `suscribirConteos`: en la API, eventos del servidor con degradación a consultar `sorteo` cada
   * pocos segundos. Devuelve la función que cancela la suscripción.
   */
  suscribirSorteo(
    rifaId: Id,
    alCambiar: (s: SorteoRifa) => void,
    alError?: (e: unknown) => void,
    opciones?: OpcionesSorteo,
  ): () => void;
  /** TC5 · Página pública del sorteo (enlace único de la rifa, sin cuenta): el sorteo con su enlace y la nota del dominio. */
  paginaPublicaSorteo(rifaId: Id, opciones?: OpcionesSorteo): Promise<PaginaPublicaSorteo>;
  /** TC4a · «Avisarme 15 minutos antes»: activa o quita el recordatorio del sorteo. Pide sesión. */
  recordarSorteo(rifaId: Id, activar: boolean): Promise<RecordatorioSorteo>;
}
