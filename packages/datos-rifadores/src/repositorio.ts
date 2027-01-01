/**
 * Interfaz del repositorio de datos del rifador. Las pantallas leen y escriben SOLO a través
 * de esta interfaz. Hay dos implementaciones: la de ejemplo (`./ejemplo`, en memoria) y la de
 * la API (en cada app, según el contrato `docs/api/openapi.json`). Se elige por variable de entorno.
 *
 * Todo lo que depende de servicios reales (identidad, pasarela, póliza, subida de archivos,
 * chat, asistente) está SIMULADO en la implementación de ejemplo y así se dice en pantalla.
 */
import type { PasoVida, PruebaVida } from '@clover/tokens/prueba-vida';
import type {
  ActaEntrega,
  ArchivoDescargado,
  ArchivoParaSubir,
  ArchivoSubido,
  AvanceIdentidad,
  InstanteISO,
  BorradorRifa,
  CompradorDeRifa,
  CanalCodigo,
  Categoria,
  CasoSoporte,
  CodigoEnviado,
  ConfiguracionAutomatica,
  Conversacion,
  CuentaBancaria,
  DatosPasoVivienda,
  Departamento,
  DescargaDisponible,
  Documento,
  Entrega,
  EstadoNumero,
  FechaDeLoteria,
  FechaISO,
  IdLoteria,
  FacturaLeida,
  SerialLeido,
  Grupo,
  Extracto,
  Liquidacion,
  Mensaje,
  Municipio,
  NuevaPolizaRespaldo,
  NuevoPremioCombo,
  NuevoVideo,
  PasoVivienda,
  PedidoDescarga,
  PlanPremios,
  Pregunta,
  PropositoArchivo,
  PropuestaEntrega,
  RecordatorioCuenta,
  RegistroAutomatico,
  ReglasRifa,
  Respaldo,
  ResultadoSorteo,
  ResumenInicio,
  ResumenVentas,
  RevisionRegistro,
  Rifa,
  RifaPasada,
  Rifador,
  Sesion,
  SolicitudGrupo,
  SugerenciaAsistente,
  TipoPersona,
  DatosPapel,
  TipoPruebaPremio,
  Venta,
  Verificacion,
  Video,
} from './tipos';
import type { ServiciosRifador } from './servicios';
import type { DiaSorteo, SelloBoletos } from './transparencia';

/** Error de dominio con un mensaje listo para mostrar. */
export class ErrorRepositorio extends Error {
  constructor(
    /** `no-disponible`: el servidor todavía no ofrece esa función. */
    public readonly codigo: 'no-encontrado' | 'invalido' | 'sin-cupo' | 'red' | 'no-autorizado' | 'no-disponible',
    mensaje: string,
    /** Código estable de la API (`docs/api/ERRORES.md`), p. ej. `TIPO_NO_PERMITIDO`. Vacío en el ejemplo. */
    public readonly codigoApi: string = '',
    /** Lo que acompaña al error: `segundos`, `quedan`, `campo`… */
    public readonly detalles: Readonly<Record<string, unknown>> = {},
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

/** Lo que se escribe de una cuenta bancaria (R5). */
/** `leida: false`: este servidor no lee documentos y no hay nada que llenar. `expedida`: `DD/MM/AAAA`. */
export interface CertificacionLeida {
  leida: boolean;
  banco?: string;
  tipo?: 'Ahorros' | 'Corriente';
  numero?: string;
  expedida?: string;
}

export type DatosCuenta = Omit<CuentaBancaria, 'verificada' | 'terminaEn'> & { numero: string; certificacion?: string };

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
  /** Nivel «Verificada por Clover»: se envió a revisión sin cobrar nada. No hay pago ni comprobante que mostrar. */
  sinPago?: true;
  /** El banco todavía no confirma: ni se aprobó ni se rechazó. No se ofrece pagar otra vez. */
  pendiente?: true;
  /** Lo que se cobró y con qué medio (`pse`, `tarjeta`, `nequi`, `daviplata`), según la pasarela. */
  monto?: number;
  medio?: string;
  /** Cuándo lo confirmó la pasarela. */
  pagadoEn?: string;
}

export interface RepositorioRifadores extends ServiciosRifador {
  /** Nombre de la implementación: `ejemplo` o `api`. */
  readonly origen: 'ejemplo' | 'api';
  /** Olvida lo que se recordaba de hace unos segundos: lo próximo que se pida llega fresco. */
  olvidar?(): void;

  // ---- Sesión y alta (R1 a R5)
  obtenerSesion(): Promise<Sesion | null>;
  /** Cierra la sesión: la anula en el servidor y borra el token del equipo, aunque no haya conexión. */
  cerrarSesion(): Promise<void>;
  /** A dónde mandar las notificaciones de esta cuenta. Al cerrar la sesión, este teléfono deja de recibirlas. */
  registrarTelefono(token: string, plataforma: 'ios' | 'android' | 'web'): Promise<void>;
  /** Con qué llave se suscribe el navegador a las notificaciones. null: el servidor no las manda a la web. */
  llaveNavegador(): Promise<string | null>;
  obtenerReglas(): Promise<ReglasRifa>;
  /** Los días en que juega esa lotería entre las dos fechas, con los festivos ya corridos. Los da el servidor. */
  fechasDeLoteria(loteria: IdLoteria, desde: FechaISO, hasta: FechaISO): Promise<FechaDeLoteria[]>;
  /** Lista única de categorías (`GET /categorias/catalogo`). */
  obtenerCategorias(): Promise<Categoria[]>;
  /** Bancos para recibir los pagos, por orden alfabético. La lista la cambia el equipo de Clover. */
  listarBancos(): Promise<string[]>;
  /**
   * Sube un archivo y devuelve su referencia, que es lo que se guarda en la rifa, la cuenta o el perfil.
   * Errores con el mensaje de la API: tipo (`TIPO_NO_PERMITIDO`) y tamaño (`ARCHIVO_DEMASIADO_GRANDE`).
   */
  subirArchivo(proposito: PropositoArchivo, archivo: ArchivoParaSubir, nombre?: string): Promise<ArchivoSubido>;
  /**
   * Lee la certificación bancaria ya subida (`referencia` de `subirArchivo`). Si no sirve o es de otra persona, falla con el
   * motivo; si sirve, lo que dice, para llenar el formulario. Lo que no se leyó con seguridad no viene.
   */
  leerCertificacion(referencia: string): Promise<CertificacionLeida>;
  /**
   * Lee la factura del premio ya subida, sin guardarla en la rifa. Si no es una factura o es de otra persona, falla con el
   * motivo (`invalido`). `null`: no se leyó y la revisa el equipo. En un combo va el premio.
   */
  leerFactura(rifaId: string, referencia: string, opciones?: { premioId?: string; serial?: string }): Promise<FacturaLeida | null>;
  /**
   * Lee el serial, el IMEI o el chasis de su foto, para no tener que escribirlo. Es una ayuda: `null` si nadie la leyó, y
   * nada depende de que salga. `factura` es la referencia de la factura ya subida, para comparar.
   */
  leerSerial(rifaId: string, referencia: string, opciones?: { premioId?: string; factura?: string }): Promise<SerialLeido | null>;
  /** Revisa los datos de R2 antes de pedir el código: así no se pierde lo escrito. */
  revisarRegistro(datos: DatosRegistro): Promise<RevisionRegistro>;
  /** Si se puede entrar con celular. Mientras no haya quien mande los SMS, solo se entra con correo. */
  ingresoCelular(): Promise<boolean>;
  registrar(datos: DatosRegistro): Promise<{ codigoEnviadoA: string; segundosParaReenviar: number }>;
  /** Si no vale, `codigoApi` y `mensaje` dicen por qué (no coincide, venció, no hay ninguno) e `intentosRestantes` cuántos quedan. */
  verificarCodigo(codigo: string): Promise<{ valido: boolean; codigoApi?: string; mensaje?: string; intentosRestantes?: number }>;
  reenviarCodigo(): Promise<{ segundosParaReenviar: number }>;
  /** `frente`, `reverso` y `selfie` son referencias: las de `revisarCedula` y la que entrega la prueba de vida. */
  enviarIdentidad(documentos: DocumentosIdentidad): Promise<Verificacion>;
  /** Revisa un lado de la cédula apenas se toma y devuelve su referencia. Si no sirve, `falloDeFoto` dice por qué. */
  revisarCedula(lado: 'frente' | 'respaldo', foto: ArchivoParaSubir): Promise<string>;
  /** Lo que ya sirvió y falta enviar (referencias): quien cerró la app sigue donde iba. */
  avanceIdentidad(): Promise<AvanceIdentidad>;
  /** Empieza la prueba de vida: la persona ya autorizó comparar su rostro. Los pasos cambian cada vez. */
  empezarPruebaVida(): Promise<PruebaVida>;
  /** La foto de un paso, sin espejo. */
  pasoPruebaVida(id: string, paso: PasoVida, foto: ArchivoParaSubir): Promise<PruebaVida>;
  obtenerVerificacion(): Promise<Verificacion | null>;
  /** `codigo`: el de `pedirCodigoCuenta`, atado a estos mismos datos. La API lo exige; el ejemplo, solo con `completo`. */
  guardarCuentaBancaria(cuenta: DatosCuenta & { codigo?: string }): Promise<CuentaBancaria>;
  /** Revisa los datos de la cuenta y manda el código que confirma el cambio. `null`: no hace falta código (ejemplo). */
  pedirCodigoCuenta(cuenta: DatosCuenta, canal?: CanalCodigo): Promise<CodigoEnviado | null>;
  /** «Lo hago después»: manda el enlace por correo y lo recuerda hasta que registre la cuenta. */
  recordarCuentaBancaria(): Promise<RecordatorioCuenta>;
  obtenerRifador(): Promise<Rifador>;
  /** Perfil público (R19): descripción, ciudad y foto. El nombre no se edita en la API. */
  actualizarPerfil(cambios: Partial<Pick<Rifador, 'nombre' | 'descripcion' | 'ciudad' | 'fotoRef'>>): Promise<Rifador>;

  /** Una ciudad para proponer en el perfil: la del punto donde está o, sin él, la de su cédula. `null`: no se sabe. */
  sugerirCiudad(punto?: { latitud: number; longitud: number }): Promise<string | null>;

  // ---- Inicio (R6) e historial (R18)
  obtenerInicio(): Promise<ResumenInicio>;
  listarRifas(): Promise<Rifa[]>;
  listarHistorial(): Promise<RifaPasada[]>;
  listarCasosSoporte(): Promise<CasoSoporte[]>;
  /** Escribe a Soporte. `tema` es el que se eligió en pantalla; la descripción va de 20 a 1.000 caracteres. */
  abrirCasoSoporte(datos: { tema: string; texto: string; rifaId?: string }): Promise<CasoSoporte>;
  listarDocumentos(): Promise<Documento[]>;
  /** Manda un certificado de Cámara de Comercio nuevo. El vigente sigue sirviendo mientras se revisa. */
  renovarCertificado(archivo: ArchivoParaSubir, nombre: string): Promise<Documento[]>;

  // ---- Crear rifa (R7 a R13)
  obtenerBorrador(): Promise<BorradorRifa | null>;
  guardarBorrador(borrador: BorradorRifa): Promise<BorradorRifa>;
  descartarBorrador(): Promise<void>;
  /**
   * Envía la rifa a revisión. Según su nivel de garantías: `cinco_garantias` paga derechos, comisión y póliza en la
   * página de la pasarela; `verificada` se envía sin pagar nada (`pago.sinPago`).
   */
  pagarYEnviar(borradorId: string, medio?: string): Promise<{ rifa: Rifa; pago: ResultadoPago }>;
  /** Cómo quedó ese pago, al volver de la página de la pasarela. Espera unos segundos si el banco no ha respondido. */
  resultadoPagoPrevio(rifaId: string, referencia: string): Promise<{ rifa: Rifa; pago: ResultadoPago }>;
  obtenerRifa(id: string): Promise<Rifa>;
  /**
   * Corrige lo observado en la revisión y la reenvía. Sin `archivo` se conserva el que ya estaba y se cambian solo los
   * `datos` (chasis, motor, serial…).
   */
  corregirRifa(id: string, evidenciaId: string, archivo?: string, datos?: Record<string, string | number>): Promise<Rifa>;
  /** Pone en venta una rifa aprobada o autorizada. La API pide antes el respaldo firmado (`firmarRespaldo`). */
  publicarRifa(id: string): Promise<Rifa>;
  /** Respaldo de entrega Clover. `null` si esa rifa no lo lleva. */
  obtenerRespaldo(rifaId: string): Promise<Respaldo | null>;
  /** Manda el código de 4 dígitos con el que se firma el respaldo. */
  pedirCodigoRespaldo(rifaId: string): Promise<CodigoEnviado>;
  firmarRespaldo(rifaId: string, codigo: string): Promise<Respaldo>;
  /** La póliza de una aseguradora en vez del respaldo. Sirve cuando el equipo de Clover la acepta. */
  subirPolizaRespaldo(rifaId: string, poliza: NuevaPolizaRespaldo): Promise<Respaldo>;
  /** El premio pasa el tope: pide que una persona de Clover acompañe la rifa. */
  pedirTopeRespaldo(rifaId: string): Promise<Respaldo>;

  // ---- Dónde se vende
  /** Busca por nombre, sin tildes ni mayúsculas. `departamento`: código de 2 cifras. */
  buscarMunicipios(texto: string, departamento?: string): Promise<Municipio[]>;
  listarDepartamentos(): Promise<Departamento[]>;
  /** Con la rifa en venta el mínimo solo baja. `1` lo quita. */
  bajarCompraMinima(rifaId: string, cantidad: number): Promise<Rifa>;

  // ---- Combos: varios premios en una rifa. Cada cambio devuelve el plan completo.
  cambiarModoPremio(rifaId: string, esCombo: boolean): Promise<PlanPremios>;
  agregarPremio(rifaId: string, premio: NuevoPremioCombo): Promise<PlanPremios>;
  guardarPremio(rifaId: string, premioId: string, cambios: NuevoPremioCombo): Promise<PlanPremios>;
  quitarPremio(rifaId: string, premioId: string): Promise<PlanPremios>;
  /** `ids` en el orden nuevo; el primero es la portada. */
  ordenarPremios(rifaId: string, ids: string[]): Promise<PlanPremios>;
  guardarPruebaPremio(rifaId: string, premioId: string, prueba: { tipo: TipoPruebaPremio; archivo: string; datos?: DatosPapel }): Promise<PlanPremios>;
  /** Quién paga el impuesto, la escritura y los traspasos. */
  guardarGastos(rifaId: string, quienPaga: 'rifador' | 'ganador'): Promise<PlanPremios>;

  // ---- Vender y cerrar (R14 a R17)
  obtenerVentas(rifaId: string): Promise<ResumenVentas>;
  listarVentasRecientes(rifaId: string, limite?: number): Promise<Venta[]>;
  /** Una fila por persona con todos sus boletos vigentes; `total`, cuántas personas hay con ese filtro. */
  listarCompradores(rifaId: string, filtro?: { orden?: 'recientes' | 'boletos'; alias?: string; cuantos?: number }): Promise<{ items: CompradorDeRifa[]; total: number }>;
  /** Las ventas de cada rifa en venta con sus tres últimas compras, de una vez (R6). */
  ventasDeTodas(): Promise<{ rifaId: string; ventas: ResumenVentas; recientes: Venta[] }[]>;
  /** Estados número a número; con `rango` solo ese tramo (rifas grandes: nunca pedir todo). */
  obtenerMapa(rifaId: string, rango?: { desde: number; hasta: number }): Promise<MapaNumeros>;
  /** Conteo por bloques de `tamanoBloque` números (por defecto, el total entre 10). */
  obtenerBloques(rifaId: string, tamanoBloque?: number): Promise<BloqueNumeros[]>;
  /** Estado de un número (buscar en el mapa). */
  obtenerNumero(rifaId: string, numero: number): Promise<{ numero: number; estado: EstadoNumero; comprador?: string; comprado?: InstanteISO }>;
  obtenerResultado(rifaId: string): Promise<ResultadoSorteo | null>;
  /** En un combo hay una entrega por premio: sin `premioId`, la del que sigue. */
  obtenerEntrega(rifaId: string, premioId?: string): Promise<Entrega>;
  registrarEntrega(rifaId: string, datos: { fecha: string; lugar: string; acta: string; declaracion: string }): Promise<Entrega>;
  /** Le propone a quien ganó una fecha y un lugar. */
  proponerEntrega(rifaId: string, propuesta: PropuestaEntrega, premioId?: string): Promise<Entrega>;
  /** Acepta la contrapropuesta de quien ganó. */
  aceptarEntrega(rifaId: string, premioId?: string, datos?: { lugar: string; quienEntrega: string; telefono: string }): Promise<Entrega>;
  /** Registra el acta con las fotos, las firmas y el código de quien ganó. */
  registrarActa(rifaId: string, acta: ActaEntrega, premioId?: string): Promise<Entrega>;
  /** La declaración que quien ganó firmó en papel, por su referencia de `subirArchivo('declaracion_jurada')`. */
  guardarDeclaracionGanador(rifaId: string, archivoRef: string, premioId?: string): Promise<void>;
  /** Certificado de tradición, cita, escritura, registro y certificado nuevo de una vivienda, en ese orden. */
  guardarPasoVivienda(rifaId: string, paso: PasoVivienda, datos: DatosPasoVivienda, premioId?: string): Promise<Entrega>;
  obtenerLiquidacion(rifaId: string): Promise<Liquidacion | null>;
  /** Las mismas cifras del extracto en PDF y Excel. Máximo un año. */
  obtenerExtracto(desde: string, hasta: string): Promise<Extracto>;

  // ---- Descargas con la marca
  /** Documentos de la rifa y cuáles ya se pueden bajar. Vacío en el ejemplo. */
  listarDescargas(rifaId: string): Promise<DescargaDisponible[]>;
  /** El archivo que arma el servidor. `null` en el ejemplo: la app genera el suyo en el dispositivo. */
  descargarDocumento(pedido: PedidoDescarga): Promise<ArchivoDescargado | null>;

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
  marcarLeida(conversacionId: string): Promise<void>;
  listarMensajes(conversacionId: string): Promise<Mensaje[]>;
  /**
   * Oculta teléfonos y enlaces de pago antes de guardar; devuelve el mensaje tal como quedó. `idCliente`: con qué nombre
   * sale; vuelve en el mensaje, y repetirlo no lo manda dos veces.
   */
  enviarMensaje(conversacionId: string, texto: string, con?: { foto?: ArchivoParaSubir; rifaId?: string; idCliente?: string }): Promise<Mensaje>;
  reportarConversacion(conversacionId: string, motivo: string): Promise<void>;
  bloquearConversacion(conversacionId: string): Promise<Conversacion>;
  desbloquearConversacion(conversacionId: string): Promise<Conversacion>;
  listarGrupos(): Promise<Grupo[]>;
  /** `entrada`: con invitación (lo normal) o que quienes te siguen puedan pedir entrar. */
  crearGrupo(datos: { nombre: string; descripcion: string; entrada?: 'invitacion' | 'seguidores'; foto?: ArchivoParaSubir }): Promise<Grupo>;
  /** Entrar por un enlace es una solicitud: queda `pendiente` hasta que la apruebe quien administra. */
  unirseAGrupo(enlace: string): Promise<{ grupo: string; estado: 'pendiente' | 'adentro' }>;
  listarSolicitudesGrupo(grupoId: string): Promise<SolicitudGrupo[]>;
  resolverSolicitudGrupo(grupoId: string, persona: string, aceptar: boolean): Promise<void>;
  listarPreguntas(): Promise<Pregunta[]>;
  responderPregunta(id: string, respuesta: string): Promise<Pregunta>;

  // ---- Asistente y respuestas automáticas (R27, R28). Guionizados en el ejemplo.
  sugerenciasAsistente(contexto: 'crear-rifa' | 'video' | 'chat' | 'pregunta', referencia?: string): Promise<SugerenciaAsistente[]>;
  preguntarAsistente(texto: string): Promise<Mensaje>;
  obtenerAutomaticas(rifaId: string): Promise<ConfiguracionAutomatica>;
  guardarAutomaticas(config: ConfiguracionAutomatica): Promise<ConfiguracionAutomatica>;
  listarRegistroAutomatico(rifaId: string): Promise<RegistroAutomatico[]>;
}
