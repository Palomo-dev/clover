/**
 * Interfaz del repositorio de datos del rifador. Las pantallas leen y escriben SOLO a través
 * de esta interfaz. Hay dos implementaciones: la de ejemplo (`./ejemplo`, en memoria) y la de
 * la API (en cada app, según el contrato `docs/api/openapi.json`). Se elige por variable de entorno.
 *
 * Todo lo que depende de servicios reales (identidad, pasarela, póliza, subida de archivos,
 * chat, asistente) está SIMULADO en la implementación de ejemplo y así se dice en pantalla.
 */
import type {
  ArchivoParaSubir,
  ArchivoSubido,
  BorradorRifa,
  Categoria,
  CasoSoporte,
  ConfiguracionAutomatica,
  Conversacion,
  CuentaBancaria,
  Documento,
  Entrega,
  EstadoNumero,
  Grupo,
  Liquidacion,
  Mensaje,
  NuevoVideo,
  Pregunta,
  PropositoArchivo,
  RegistroAutomatico,
  ReglasRifa,
  ResultadoSorteo,
  ResumenInicio,
  ResumenVentas,
  Rifa,
  RifaPasada,
  Rifador,
  Sesion,
  SugerenciaAsistente,
  TipoPersona,
  Venta,
  Verificacion,
  Video,
} from './tipos';
import type { DiaSorteo, SelloBoletos } from './transparencia';

/** Error de dominio con un mensaje listo para mostrar. */
export class ErrorRepositorio extends Error {
  constructor(
    public readonly codigo: 'no-encontrado' | 'invalido' | 'sin-cupo' | 'red' | 'no-autorizado',
    mensaje: string,
    /** Código estable de la API (`docs/api/ERRORES.md`), p. ej. `TIPO_NO_PERMITIDO`. Vacío en el ejemplo. */
    public readonly codigoApi: string = '',
  ) {
    super(mensaje);
    this.name = 'ErrorRepositorio';
  }
}

/** Datos de la persona o empresa que se registra (R2). */
export interface DatosPersona {
  /** Persona natural. */
  nombre?: string;
  cedula?: string;
  /** Persona jurídica. */
  razonSocial?: string;
  nit?: string;
  representante?: string;
  cedulaRepresentante?: string;
  /** Nombre del archivo del certificado de Cámara de Comercio (o su referencia `ARC-…`). */
  certificado?: string;
  /**
   * El certificado mismo. Se sube con `POST /archivos` en cuanto hay sesión (al verificar el código)
   * y se manda su referencia en el registro.
   */
  certificadoArchivo?: ArchivoParaSubir;
  ciudad?: string;
  mayorDeEdad: boolean;
  aceptaTerminos: boolean;
  autorizaDatos: boolean;
}

export interface DatosRegistro {
  tipoPersona: TipoPersona;
  /** Correo o celular, el que elija. */
  contacto: string;
  medio: 'correo' | 'celular';
  /** Se envían al verificar el código, cuando ya hay sesión. */
  persona?: DatosPersona;
}

export interface DocumentosIdentidad {
  frente: string;
  reverso: string;
  selfie: string;
  autorizaBiometricos: boolean;
  /** Solo en el entorno de ensayo: qué responde el proveedor simulado. */
  escenarioEnsayo?: 'aprobada' | 'revision_manual' | 'rechazada';
}

export interface MapaNumeros {
  rifaId: string;
  /** Total de boletos de la rifa. */
  total: number;
  /** Primer número del tramo pedido. */
  desde: number;
  /** Estado de cada número del tramo: `estados[i]` es el boleto `desde + i`. */
  estados: EstadoNumero[];
}

/** Conteo de un bloque de números, para rifas grandes que no se pintan número a número. */
export interface BloqueNumeros {
  desde: number;
  hasta: number;
  vendidos: number;
  reservados: number;
  disponibles: number;
}

export interface ResultadoPago {
  aprobado: boolean;
  referencia: string;
  /** Siempre true en la implementación de ejemplo: la pasarela es simulada. */
  simulado: boolean;
}

export interface RepositorioRifadores {
  /** Nombre de la implementación: `ejemplo` o `api`. */
  readonly origen: 'ejemplo' | 'api';

  // ---- Sesión y alta (R1 a R5)
  obtenerSesion(): Promise<Sesion | null>;
  obtenerReglas(): Promise<ReglasRifa>;
  /** Lista única de categorías (`GET /categorias/catalogo`). */
  obtenerCategorias(): Promise<Categoria[]>;
  /**
   * Sube un archivo y devuelve su referencia, que es lo que se guarda en la rifa, la cuenta o el perfil.
   * Errores con el mensaje de la API: tipo (`TIPO_NO_PERMITIDO`) y tamaño (`ARCHIVO_DEMASIADO_GRANDE`).
   */
  subirArchivo(proposito: PropositoArchivo, archivo: ArchivoParaSubir, nombre?: string): Promise<ArchivoSubido>;
  registrar(datos: DatosRegistro): Promise<{ codigoEnviadoA: string; segundosParaReenviar: number }>;
  verificarCodigo(codigo: string): Promise<{ valido: boolean }>;
  reenviarCodigo(): Promise<{ segundosParaReenviar: number }>;
  enviarIdentidad(documentos: DocumentosIdentidad): Promise<Verificacion>;
  obtenerVerificacion(): Promise<Verificacion | null>;
  guardarCuentaBancaria(cuenta: Omit<CuentaBancaria, 'verificada' | 'terminaEn'> & { numero: string; certificacion?: string }): Promise<CuentaBancaria>;
  obtenerRifador(): Promise<Rifador>;
  /** Perfil público (R19): descripción, ciudad y foto. El nombre no se edita en la API. */
  actualizarPerfil(cambios: Partial<Pick<Rifador, 'nombre' | 'descripcion' | 'ciudad' | 'fotoRef'>>): Promise<Rifador>;

  // ---- Inicio (R6) e historial (R18)
  obtenerInicio(): Promise<ResumenInicio>;
  listarRifas(): Promise<Rifa[]>;
  listarHistorial(): Promise<RifaPasada[]>;
  listarCasosSoporte(): Promise<CasoSoporte[]>;
  listarDocumentos(): Promise<Documento[]>;

  // ---- Crear rifa (R7 a R13)
  obtenerBorrador(): Promise<BorradorRifa | null>;
  guardarBorrador(borrador: BorradorRifa): Promise<BorradorRifa>;
  descartarBorrador(): Promise<void>;
  /** Paga derechos, comisión y póliza (pasarela simulada) y envía la rifa a revisión. */
  pagarYEnviar(borradorId: string, medio?: string): Promise<{ rifa: Rifa; pago: ResultadoPago }>;
  obtenerRifa(id: string): Promise<Rifa>;
  /** Corrige lo observado en la revisión y la reenvía. */
  corregirRifa(id: string, evidenciaId: string, archivo: string): Promise<Rifa>;
  publicarRifa(id: string): Promise<Rifa>;

  // ---- Vender y cerrar (R14 a R17)
  obtenerVentas(rifaId: string): Promise<ResumenVentas>;
  listarVentasRecientes(rifaId: string, limite?: number): Promise<Venta[]>;
  /** Estados número a número; con `rango` solo ese tramo (rifas grandes: nunca pedir todo). */
  obtenerMapa(rifaId: string, rango?: { desde: number; hasta: number }): Promise<MapaNumeros>;
  /** Conteo por bloques de `tamanoBloque` números (por defecto, el total entre 10). */
  obtenerBloques(rifaId: string, tamanoBloque?: number): Promise<BloqueNumeros[]>;
  /** Estado de un número (buscar en el mapa). */
  obtenerNumero(rifaId: string, numero: number): Promise<{ numero: number; estado: EstadoNumero; comprador?: string }>;
  obtenerResultado(rifaId: string): Promise<ResultadoSorteo | null>;
  obtenerEntrega(rifaId: string): Promise<Entrega>;
  registrarEntrega(rifaId: string, datos: { fecha: string; lugar: string; acta: string; declaracion: string }): Promise<Entrega>;
  obtenerLiquidacion(rifaId: string): Promise<Liquidacion | null>;

  // ---- Transparencia del sorteo (TR1 a TR3, diseno/sorteo)
  /** Día del sorteo con número aleatorio (TR2). `null` si la rifa es con lotería o aún no hay datos. */
  obtenerDiaSorteo(rifaId: string): Promise<DiaSorteo | null>;
  /** Pide a la autoridad una nueva fecha cuando el número cayó en un boleto sin vender (TR2e). */
  pedirReprogramacion(rifaId: string, propuesta: { fecha: string; hora: string }): Promise<DiaSorteo>;
  /** Sello público de los boletos vendidos de la rifa (TR3). `null` si aún no hay. */
  obtenerSello(rifaId: string): Promise<SelloBoletos | null>;
  /** Reporte de sellos en CSV (número, huella, estado, registro, fecha). */
  reporteSellos(rifaId: string): Promise<string>;
  /** «Avisarme cuando esté» el sorteo con número aleatorio (TR1c). */
  avisarSorteoAleatorio(): Promise<void>;

  // ---- Videos (R20, R21)
  listarVideos(): Promise<Video[]>;
  /** Subida simulada: el archivo queda local y el video pasa a «En revisión». */
  subirVideo(video: NuevoVideo): Promise<Video>;
  retirarVideo(id: string): Promise<Video>;

  // ---- Mensajes (R22 a R26)
  listarConversaciones(): Promise<Conversacion[]>;
  listarMensajes(conversacionId: string): Promise<Mensaje[]>;
  /** Oculta teléfonos y enlaces de pago antes de guardar; devuelve el mensaje tal como quedó. */
  enviarMensaje(conversacionId: string, texto: string): Promise<Mensaje>;
  reportarConversacion(conversacionId: string, motivo: string): Promise<void>;
  bloquearConversacion(conversacionId: string): Promise<Conversacion>;
  listarGrupos(): Promise<Grupo[]>;
  crearGrupo(datos: { nombre: string; descripcion: string }): Promise<Grupo>;
  listarPreguntas(): Promise<Pregunta[]>;
  responderPregunta(id: string, respuesta: string): Promise<Pregunta>;

  // ---- Asistente y respuestas automáticas (R27, R28). Guionizados en el ejemplo.
  sugerenciasAsistente(contexto: 'crear-rifa' | 'video' | 'chat' | 'pregunta', referencia?: string): Promise<SugerenciaAsistente[]>;
  preguntarAsistente(texto: string): Promise<Mensaje>;
  obtenerAutomaticas(rifaId: string): Promise<ConfiguracionAutomatica>;
  guardarAutomaticas(config: ConfiguracionAutomatica): Promise<ConfiguracionAutomatica>;
  listarRegistroAutomatico(rifaId: string): Promise<RegistroAutomatico[]>;
}
