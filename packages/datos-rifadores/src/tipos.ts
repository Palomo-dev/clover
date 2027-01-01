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

/**
 * Nivel de garantías de una rifa. `verificada` («Verificada por Clover»): la revisa y la aprueba Clover, sin operador,
 * sin pago previo y sin póliza; nunca se le dice autorizada, legal ni oficial. `cinco_garantias`: con autorización del
 * operador, pago previo y póliza.
 */
export type NivelGarantias = 'verificada' | 'cinco_garantias';

/** Porcentajes que usa el simulador y la liquidación. Llegan del repositorio, nunca fijos. */
export interface Porcentajes {
  /**
   * Nivel `verificada`: no se paga nada por adelantado. El simulador deja el adelanto en cero y descuenta la comisión
   * de lo vendido, igual que la liquidación. Sin definir = se paga por adelantado.
   */
  sinPagoPrevio?: true;
  /** Derechos de explotación sobre el total emitido (ley: 14 %). */
  derechos: Porcentaje;
  /** Comisión de Clover sobre lo vendido, adelantada sobre el total emitido. */
  comision: Porcentaje;
  /** Póliza sobre el valor del premio, si se cotiza con la aseguradora aliada. */
  poliza: Porcentaje;
  /** Pasarela de pagos sobre lo vendido. */
  pasarela: Porcentaje;
  /** Valor mínimo del premio sobre el total emitido. */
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
  /** Plazo del rifador para entregar el premio, en días desde que Clover verifica a quien ganó. */
  plazoEntregaDias?: number;
  /** Días hábiles para subir la declaración jurada después del acta (A-19: 5). */
  plazoDeclaracionDiasHabiles?: number;
  /** Días hábiles que se toma Clover para revisar el acta y, después, para transferir. */
  revisionActaDiasHabiles?: number;
  pagoDiasHabiles?: number;
  /** Revisión manual de la identidad: días hábiles, por videollamada y hora límite («18:00»). */
  verificacionDiasHabiles?: number;
  verificacionVideollamadaDiasHabiles?: number;
  verificacionHoraLimite?: string;
  /** Edad mínima para comprar (ley: 18). */
  edadMinima?: number;
  /** Sorteo con número aleatorio en vivo (TR1). Sin definir: la API aún no lo ofrece y la opción se ve apagada. */
  sorteoAleatorio?: SorteoAleatorio;
  /** Nivel con el que se crean hoy las rifas (`GET /entorno`). Los porcentajes y topes de arriba son los de ese nivel. */
  nivelGarantias?: NivelGarantias;
  /** Topes de la compra mínima: el menor de los dos manda. */
  compraMinima?: { topeBoletos: number; topePesos: Pesos };
  /** Cuántos premios puede tener un combo. */
  combo?: { minimo: number; maximo: number };
}

/** De dónde sale un parámetro: la norma o un supuesto de Clover. */
export type OrigenParametro = 'ley' | 'supuesto';

// ---------------------------------------------------------------- Loterías

export type IdLoteria = 'medellin' | 'manizales' | 'bogota' | 'boyaca' | 'tolima' | 'huila';

export interface Loteria {
  id: IdLoteria;
  nombre: string;
  /** Día de sorteo: 0 domingo … 6 sábado. */
  diaSemana: number;
  /** Hora del sorteo, `HH:MM`. */
  hora: string;
}

/** Un día en que juega una lotería, ya corrido si el de siempre es festivo. */
export interface FechaDeLoteria {
  fecha: FechaISO;
  /** Hasta cuándo se venden boletos si la rifa se sortea ese día. */
  cierreVentas: InstanteISO;
  /** El día de siempre, si un festivo lo movió a `fecha`. */
  enVezDe?: FechaISO;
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

/** Referencias de las fotos que el servidor ya aceptó. Lo que no está, se toma. */
export interface AvanceIdentidad {
  frente?: string;
  reverso?: string;
  selfie?: string;
}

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
  /** Pidió que la verifiquen por videollamada. `enlace` solo llega mientras está agendada. */
  videollamada?: { estado: 'pedida' | 'agendada' | 'resuelta'; agendarAntesDe: InstanteISO; agendadaPara?: InstanteISO; enlace?: string };
}

export interface CuentaBancaria {
  banco: string;
  tipo: 'Ahorros' | 'Corriente';
  /** Solo los últimos cuatro dígitos; la app nunca guarda el número completo a la vista. */
  terminaEn: string;
  titular: string;
  documentoTitular: string;
  verificada: boolean;
  /** Una cuenta nueva: desde cuándo le salen los pagos sin que los mire una persona. */
  pagosSolosDesde?: InstanteISO;
  /** «Por seguridad, los pagos automáticos a esta cuenta empiezan el 07/12/2026. Antes, los aprueba una persona.» */
  esperaTexto?: string;
  /** Clover o el banco la devolvió: qué hay que corregir. Hasta entonces no se le puede pagar. */
  devuelta?: { motivo: string; en?: InstanteISO };
}

/** Lo que se revisa de R2 antes de mandar el código. No dice si ya existe una cuenta. */
export interface RevisionRegistro {
  puedeSeguir: boolean;
  /** `datos`: no es de un solo campo. */
  campos: { campo: 'nit' | 'cedula' | 'destino' | 'datos'; codigo: string; mensaje: string }[];
  /** «Si ya tienes cuenta, el código te lleva a ella.» */
  aviso: string;
}

/** «Lo hago después»: el enlace para registrar la cuenta bancaria. */
export interface RecordatorioCuenta {
  /** Correo tapado. Sin definir: no hay correo y se recuerda en Clover. */
  enviadoA?: string;
  proximo?: InstanteISO;
  texto: string;
}

/** «5 de 6». */
export interface Cumplimiento {
  cuantos: number;
  total: number;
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
  /** Premios entregados dentro del plazo. Falta si aún no ha entregado ninguno. */
  entregasATiempo?: Cumplimiento;
  /** Reclamos de quienes compraron que ya tienen respuesta. Falta si no ha tenido. */
  reclamosResueltos?: Cumplimiento;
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
  /** La aprobó Clover (nivel `verificada`): se puede publicar. No es una autorización del operador. */
  | 'Aprobada'
  | 'Autorizada'
  | 'En venta'
  | 'Ventas cerradas'
  | 'Sorteada'
  /** Salió un boleto que nadie compró: falta decidir la fecha del nuevo sorteo. */
  | 'Ganador no vendido'
  | 'Premio entregado'
  | 'Liquidada'
  /** Clover no la aprobó. */
  | 'Rechazada'
  | 'Cancelada';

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
  | 'foto_regalo'
  /** Imagen, video o PDF de que se entregó un regalo. */
  | 'prueba_regalo'
  | 'video_premio'
  | 'evidencia'
  | 'poliza'
  | 'certificado_camara'
  | 'certificacion_bancaria'
  | 'identidad'
  | 'foto_perfil'
  | 'acta_entrega'
  | 'foto_entrega'
  | 'declaracion_jurada'
  /** Foto que sirve de prueba (chasis, serial). En la API va con el propósito `evidencia`. */
  | 'evidencia_foto'
  | 'video_contenido'
  | 'portada_video'
  | 'adjunto_reclamo'
  /** Foto de un chat o de una novedad del canal. */
  | 'adjunto_mensaje'
  | 'foto_grupo';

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
  /** Solo en la factura, si se leyó. */
  leida?: FacturaLeida;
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

// ---- Combos, compra mínima y lugar de venta

/** Prueba de un premio del combo. Vivienda: `tradicion`, `avaluo` y `paz_y_salvo`. */
export type TipoPruebaPremio = 'factura' | 'serial' | 'propiedad' | 'tradicion' | 'avaluo' | 'paz_y_salvo';

/** Lo que se escribe de cada papel: fecha, valor, chasis, qué cubre, si tiene limitaciones. */
export type DatosPapel = Record<string, string | number | boolean | string[]>;

/** Lo que dice la factura del premio. Lo que no se leyó con seguridad no viene. */
export interface FacturaLeida {
  numero?: string;
  fecha?: FechaISO;
  vendedor?: string;
  total?: Pesos;
  serial?: string;
  motor?: string;
  revisiones: { clave: 'comprador' | 'valor' | 'producto' | 'serial'; estado: 'coincide' | 'no_coincide' | 'sin_leer' }[];
}

/** Lo que se leyó en la foto del serial, el IMEI o el chasis. Sin `serial`: no se alcanzó a leer. */
export interface SerialLeido {
  serial?: string;
  /** Solo en motos y carros. */
  motor?: string;
  /** Frente a la factura. Sin definir: no hay factura o no trae serial, que es lo normal. */
  enFactura?: 'coincide' | 'no_coincide' | 'sin_leer';
}

export interface PruebaPremio {
  tipo: TipoPruebaPremio;
  nombre: string;
  lista: boolean;
  archivo?: string;
  datos?: DatosPapel;
  /** Solo en la factura, si se leyó. */
  leida?: FacturaLeida;
}

/** Lo propio de cada tipo de premio, con las claves del contrato. */
export interface DatosPremio {
  area_m2?: number;
  habitaciones?: number;
  barrio?: string;
  ciudad?: string;
  /** No la ven los compradores. */
  matricula_inmobiliaria?: string;
  /** «No tiene hipoteca, embargos ni deudas». */
  sin_deudas?: boolean;
  /** No paga administración: el paz y salvo es solo del predial. */
  sin_administracion?: boolean;
  color?: string;
  nuevo?: boolean;
  incluye?: ('matricula' | 'soat' | 'impuesto_rodamiento')[];
}

/** Uno de los premios de la rifa. `id` lo da el servidor. */
export interface PremioCombo {
  id: string;
  /** 1 es la portada. */
  orden: number;
  nombre: string;
  /** «Nuevo, con matrícula y SOAT». */
  detalle?: string;
  /** Con las claves del contrato: `color`, `area_m2`, `incluye`… */
  datos?: DatosPremio;
  categoria: CategoriaPremio;
  valor: Pesos;
  descripcion?: string;
  tipo: 'vivienda' | 'vehiculo' | 'articulo';
  fotosRef: string[];
  pruebas: PruebaPremio[];
  /** «Listo», «Falta el paz y salvo» o «2 de 3». */
  pruebasTexto: string;
  listo: boolean;
  estado: 'por revisar' | 'aprobado' | 'devuelto';
  /** Qué corregir en este premio. */
  observacion?: string;
  puedeEditar: boolean;
  plazoDias?: number;
}

/** Lo que se escribe de un premio. Se puede guardar a medias. */
export interface NuevoPremioCombo {
  nombre?: string;
  categoria?: CategoriaPremio;
  descripcion?: string;
  valor?: Pesos;
  /** Referencias de `POST /archivos` (3 a 8). */
  fotosRef?: string[];
  datos?: DatosPremio;
}

/** Todos los premios de la rifa: uno, o de 2 a 5 en un combo. Quien gana se los lleva todos. */
export interface PlanPremios {
  esCombo: boolean;
  nombre?: string;
  minimo: number;
  maximo: number;
  suma: Pesos;
  /** «3 premios por $ 10.200.000». */
  sumaTexto?: string;
  /** «2 de 3 premios con todo listo». */
  listosTexto?: string;
  premios: PremioCombo[];
  /** Impuesto, escritura y traspasos: quién los paga. */
  gastos?: { quienPaga?: 'rifador' | 'ganador'; impuesto: Pesos; texto?: string; nota?: string };
  /** Qué cambiar si los premios no llegan al mínimo. */
  arreglos: { clave: 'bajar_precio' | 'agregar_premio' | 'menos_boletos'; texto: string; valor: number }[];
}

/** Boletos que hay que llevar como mínimo en una compra. `cantidad: 1` = sin mínimo. */
export interface CompraMinima {
  cantidad: number;
  /** Hasta cuántos boletos se puede pedir con el precio de hoy. */
  maximo?: number;
  pagoMinimo?: Pesos;
  /** «Desde 5 boletos: $ 10.000» o «Sin compra mínima». */
  texto?: string;
  /** Por qué no cumple. */
  mensaje?: string;
}

/** Dónde se vende la rifa. Sin definir = todo el país. */
export interface LugarVenta {
  tipo: 'municipio' | 'departamento' | 'pais';
  /** Códigos DANE: 5 cifras por municipio, 2 por departamento. Vacío en todo el país. */
  codigos: string[];
  /** «Medellín y Envigado (Antioquia)». */
  texto?: string;
  /** Los nombres de `codigos`. En un departamento completo, `nombre` y `departamento` son el mismo. */
  lugares?: { codigo: string; nombre: string; departamento: string }[];
  /** Quién la autoriza, como lo dejó escrito el servidor: «la Alcaldía de Medellín». Vacío en una verificada. */
  autoriza?: string;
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
  /** Lo que se pagó de derechos por adelantado; solo en rifas autorizadas. */
  derechosPagados?: Pesos;
  evidencias: Evidencia[];
  linea: HitoRevision[];
  creada: FechaISO;
  enviada?: FechaISO;
  vendidos: number;
  reservados: number;
  /** Los que quedan a la venta, según el servidor: el número de un boleto devuelto ya no se vende. Ver `disponiblesDe`. */
  disponibles?: number;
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
  /** Nivel de garantías. Sin definir (ejemplo): `cinco_garantias` si hay `autorizacion`. */
  nivelGarantias?: NivelGarantias;
  /** Nombre del nivel para mostrar: «Verificada por Clover». */
  nivelNombre?: string;
  compraMinima?: CompraMinima;
  lugar?: LugarVenta;
  /** Los premios de la rifa, si es un combo. */
  combo?: PlanPremios;
  /** Qué pidió corregir el equipo de Clover. */
  queCorregir?: { titulo: string; texto: string; nota: string };
  /** La API permite publicarla ya. */
  puedePublicar?: boolean;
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
  /** Nivel de garantías que rige para este borrador. Con `verificada` no hay póliza ni pago previo. */
  nivelGarantias?: NivelGarantias;
  nivelNombre?: string;
  /** Se guarda solo `cantidad`; lo demás lo calcula el servidor. */
  compraMinima?: CompraMinima;
  lugar?: LugarVenta;
  /** Solo lectura: los premios del combo se cambian con `agregarPremio`, `guardarPremio`… */
  combo?: PlanPremios;
}

/**
 * Respaldo de entrega Clover: la firma del compromiso que hace falta para publicar. Nunca se le dice seguro ni póliza.
 */
export interface Respaldo {
  rifaId: string;
  /** «Respaldo de entrega Clover». */
  nombre: string;
  codigo: string;
  estado: string;
  estadoTexto: string;
  aviso: string;
  costoTexto: string;
  cubreHasta: Pesos;
  diasEntrega: number;
  compromiso: { texto: string; firmante?: string; firmado?: InstanteISO };
  puedeFirmar: boolean;
  /** El premio supera el tope y hay que hablar con Clover. */
  topeSuperado: boolean;
  topeTexto?: string;
  /** Hasta cuánto responde Clover hoy. */
  tope?: Pesos;
  /** Ya se pidió que una persona de Clover acompañe un premio que pasa el tope. */
  topePedido?: InstanteISO;
  /** Con qué se puede publicar ya. Sin definir: falta la firma o que el equipo acepte la póliza. */
  cumple?: 'poliza' | 'respaldo';
  /** La póliza de una aseguradora que subió el rifador en vez del respaldo. */
  poliza?: PolizaRespaldo;
  puedeSubirPoliza?: boolean;
  puedePedirTope?: boolean;
  /** Página pública que comprueba el respaldo. */
  enlace?: string;
}

export interface NuevaPolizaRespaldo {
  aseguradora: string;
  numero: string;
  valorAsegurado: Pesos;
  vigenteHasta: FechaISO;
  /** Referencia de `subirArchivo('poliza')`. */
  documentoRef: string;
}

export interface PolizaRespaldo extends NuevaPolizaRespaldo {
  /** «En revisión», «Aceptada»… tal como lo dice la API. */
  estado: string;
}

/** El código que se manda para guardar la cuenta bancaria o firmar el respaldo. */
export interface CodigoEnviado {
  /** Correo o celular, tapado. */
  enviadoA: string;
  canal?: CanalCodigo;
  /** Por dónde más se puede pedir. */
  otrosCanales?: CanalCodigo[];
  cifras?: number;
  segundosParaReenviar?: number;
  vence?: InstanteISO;
}

export type CanalCodigo = 'correo' | 'celular';

/** Municipio de la división política del DANE. */
export interface Municipio {
  /** 5 cifras. */
  codigo: string;
  nombre: string;
  /** 2 cifras. */
  departamentoCodigo: string;
  departamento: string;
}

export interface Departamento {
  /** 2 cifras. */
  codigo: string;
  nombre: string;
  municipios: number;
}

// ---------------------------------------------------------------- Ventas

export type EstadoNumero = 'Disponible' | 'Reservado' | 'Vendido';

export interface Comprador {
  alias: string;
  /** Dirección de su foto, si tiene y la muestra. Cambia cuando la persona cambia la foto. */
  foto?: string;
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

/** Una persona que compró en la rifa, con todos sus boletos vigentes. Nunca trae su nombre. */
export interface CompradorDeRifa {
  /** Distingue las filas: varias personas pueden no tener alias. */
  clave: string;
  /** «Comprador» si no tiene alias. */
  alias: string;
  foto?: string;
  boletos: number;
  /** Solo si tiene un boleto. */
  numero?: number;
  ultimaCompra: InstanteISO;
}

export type ClaveExtracto = 'vendido' | 'transferido' | 'guardadas' | 'te_queda';

/** Las cifras del extracto en PDF y en Excel, con sus mismos nombres. */
export interface Extracto {
  desde: FechaISO;
  hasta: FechaISO;
  /** Siempre en este orden: vendido, transferido, ventas guardadas y lo que queda. */
  resumen: { clave: ClaveExtracto; texto: string; valor: Pesos }[];
  porRifa: { rifaId: string; titulo: string; vendido: Pesos; transferido: Pesos; guardadas: Pesos; teQueda: Pesos; estado: string }[];
}

export interface ResumenVentas {
  rifaId: string;
  /** El de la rifa en ese momento: cambia al confirmarse el sorteo. */
  estado?: EstadoRifa;
  vendidos: number;
  reservados: number;
  disponibles: number;
  recaudo: Pesos;
  hoy: { boletos: number; recaudo: Pesos };
  compradoresDistintos: number;
  /** Compras pagadas, cada una con su pago. Sin definir: un servidor anterior no las cuenta. */
  compras?: number;
  /** Boletos vendidos por día de los últimos 7 días, del más viejo al más nuevo. */
  ultimosDias: { fecha: FechaISO; boletos: number }[];
  /** Boletos por departamento, sin la ubicación de nadie. Sin definir: aún hay muy pocos compradores para nombrar un lugar. */
  porDepartamento?: { nombre: string; boletos: number }[];
  /** En un combo, por qué premio llegaron quienes compraron (%). Sin definir: el servidor todavía no lo cuenta. */
  porPremio?: { premioId: string; porcentaje: number }[];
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
  /** Si salió un número sin vender: cuándo se sortea otra vez. Sin fecha, Clover todavía no la define. */
  siguienteSorteo?: FechaISO;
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
  // ---- Lo que agrega la API
  /** El servidor permite proponer fecha y lugar, o registrar el acta, ahora. */
  puedeProponer?: boolean;
  puedeRegistrarActa?: boolean;
  /** «09:00-12:00» y las franjas que se pueden elegir. */
  franja?: string;
  franjas?: string[];
  /** Quien ganó aceptó la fecha y el lugar. */
  acordada?: boolean;
  propuestaPor?: 'rifador' | 'ganador';
  quienEntrega?: string;
  /** El que diste al proponer. */
  telefonoEntrega?: string;
  /** La que quien ganó te dejó ver, solo para esta entrega. */
  direccionGanador?: string;
  /** Lo que escribió al proponerte otra cita. */
  comentarioGanador?: string;
  /** Quien ganó propuso primero: para aceptar hay que decirle dónde, quién entrega y su teléfono. */
  faltaParaAceptar?: boolean;
  /** Hay que pedirle a quien ganó el código que le llega al recibir. */
  pideCodigo?: boolean;
  exigeTarjetaPropiedad?: boolean;
  /** Fecha límite para entregar. */
  vence?: InstanteISO;
  /** Qué falta o qué corregir, tal como lo dice la API. */
  ayuda?: string;
  correccion?: string;
  ganador?: { nombre: string; numero: string };
  /** De qué premio es esta entrega. */
  premio?: { id: string; orden: number; nombre: string; valor: Pesos };
  /** En un combo, cómo va la entrega de cada premio. */
  combo?: EntregaCombo;
  /** Los papeles de una vivienda: escritura, registro y certificado. */
  vivienda?: TramiteVivienda;
}

export type EstadoEntregaPremio =
  | 'espera_identidad'
  | 'por_coordinar'
  | 'cita_acordada'
  | 'en_escritura'
  | 'en_registro'
  | 'acta_en_revision'
  | 'por_corregir'
  | 'validada'
  | 'atrasado'
  /** Pasó un año sin que lo reclamaran. */
  | 'prescrito';

export interface EntregaPremio {
  id: string;
  orden: number;
  nombre: string;
  tipo: PremioCombo['tipo'];
  categoria: string;
  valor: Pesos;
  estado: EstadoEntregaPremio;
  /** «Cita acordada», tal como lo dice la API. */
  estadoTexto: string;
  vence?: InstanteISO;
  cita?: { fecha: FechaISO; franja?: string; lugar?: string };
  citaNotaria?: { notaria: string; fecha: FechaISO; hora: string };
  /** Cuándo validó Clover el acta. */
  validada?: InstanteISO;
  acta?: InstanteISO;
}

export interface EntregaCombo {
  total: number;
  entregados: number;
  /** «Ya entregaste 1 de 3». */
  texto: string;
  ayuda: string;
  premios: EntregaPremio[];
}

export type PasoVivienda = 'tradicion' | 'cita' | 'escritura' | 'registro' | 'certificado';

export interface TramiteVivienda {
  pasos: { codigo: string; texto: string; estado: 'hecho' | 'actual' | 'pendiente'; fecha?: FechaISO; detalle?: string }[];
  cita?: { notaria: string; fecha: FechaISO; hora: string };
  documentos: { tipo: PasoVivienda; texto: string; referencia?: string; subido?: InstanteISO; falta: boolean }[];
  queLlevar: { titulo: string; detalle: string }[];
  /** «Los pagas tú, así lo declaraste». */
  gastos?: string;
  puedeEditar: boolean;
}

/** Lo que se guarda en cada paso. `archivoRef` es de `subirArchivo('acta_entrega')`; `cita` no lleva. */
export interface DatosPasoVivienda {
  fecha: FechaISO;
  archivoRef?: string;
  notaria?: string;
  /** `HH:MM`, solo en `cita`. */
  hora?: string;
  /** Número de la escritura o del radicado. */
  numero?: string;
  /** Obligatorio en `certificado`. */
  aNombreDeQuienGano?: boolean;
}

/** Fecha y lugar que el rifador le propone a quien ganó. */
export interface PropuestaEntrega {
  fecha: FechaISO;
  /** Una de `Entrega.franjas`. */
  franja?: string;
  hora?: string;
  lugar: string;
  quienEntrega: string;
  telefono: string;
  comentario?: string;
}

/** El acta de la entrega. Los archivos van por su referencia de `subirArchivo('foto_entrega' | 'acta_entrega')`. */
export interface ActaEntrega {
  /** El código que le llega a quien ganó. */
  codigo?: string;
  lugar?: string;
  serial?: string;
  fotoPremioRef?: string;
  fotoConGanadorRef?: string;
  tarjetaPropiedadRef?: string;
  autorizaFotos?: boolean;
  autorizaPublicar?: boolean;
  firmaEntregaRef?: string;
  firmaRecibeRef?: string;
  aceptaDeclaracion: boolean;
  cedulaVistaEnPersona?: boolean;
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
  /** Nivel `verificada`: comisión que se descontó de las ventas (no hubo pago previo ni devoluciones). */
  comisionDescontada?: Pesos;
  /** El pago sale solo, sin que nadie lo apruebe, en `programadoPara`. */
  saleSolo?: boolean;
  programadoPara?: InstanteISO;
  /** «Hasta $ 20.000.000 sale solo si todo está en orden…» */
  textoPagoSolo?: string;
  /** El banco devolvió la transferencia: la plata sigue en Clover hasta que se corrija la cuenta. */
  devuelto?: { motivo?: string };
  comprobante?: { referencia?: string; terminaEn?: string };
  /** En un combo, la plata sale completa con la última acta: nunca por partes. */
  combo?: { total: number; entregados: number; texto: string; ayuda: string };
}

// ---------------------------------------------------------------- Descargas

/** Documentos que arma el servidor con la marca. */
export type ClaveDescarga =
  | 'reglamento'
  | 'afiche'
  | 'numeros_disponibles'
  | 'comprobante_publicacion'
  | 'reporte_ventas'
  | 'reporte_previo'
  | 'liquidacion'
  | 'transferencia'
  | 'acta_resultado'
  | 'acta_entrega'
  | 'prueba_sorteo'
  | 'sellos'
  | 'extracto'
  | 'respuesta_soporte'
  | 'terminos'
  | 'terminos_rifadores'
  | 'politica_datos'
  /** Lo que subió el rifador: su certificado, la certificación del banco, la póliza. */
  | 'archivo';

export type FormatoDescarga = 'pdf' | 'xlsx' | 'csv' | 'zip';

export interface PedidoDescarga {
  clave: ClaveDescarga;
  /** La rifa. No aplica en `extracto`, `respuesta_soporte` ni los textos legales. */
  rifaId?: string;
  formato?: FormatoDescarga;
  /** `extracto`: periodo. */
  desde?: FechaISO;
  hasta?: FechaISO;
  /** `respuesta_soporte`: número del caso (`SP-…`). */
  caso?: string;
  /** `acta_entrega` de un combo: el premio. */
  premioId?: string;
  /** `archivo`: su referencia, de `Documento.archivo`. */
  archivo?: string;
}

export interface ArchivoDescargado {
  nombre: string;
  tipo: string;
  contenido: Blob;
}

/** Documento de una rifa y si ya se puede bajar. */
export interface DescargaDisponible {
  clave: ClaveDescarga;
  titulo: string;
  /** Qué es, o por qué todavía no está. */
  detalle: string;
  formatos: FormatoDescarga[];
  disponible: boolean;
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
  /** Las fotos del premio (`ARC-…`), la primera es la portada. */
  fotosRef?: string[];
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
  /** Fecha límite de la respuesta. */
  respuestaAntesDe?: InstanteISO;
  /** Respuesta final del equipo. */
  respuesta?: string;
  rifaId?: string;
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
  /** El archivo guardado, si lo hay: se baja con la clave `archivo`. */
  archivo?: string;
  /** Lo último que se mandó para reemplazarlo: en revisión, o devuelto con lo que hay que corregir. */
  renovacion?: { estado: 'en revisión' | 'devuelto'; enviada: FechaISO; motivo?: string };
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
  /** Tiene portada guardada: se abre con `leerPortadaVideo`. */
  conPortada?: boolean;
  texto?: string;
}

export interface NuevoVideo {
  rifaId: string;
  titulo: string;
  texto: string;
  /** Nombre del archivo local elegido; la subida es simulada. */
  archivo: string;
  portadaSegundo: number;
  /** Una imagen en vez de un cuadro del video. */
  portadaImagen?: ArchivoParaSubir;
  /** El video mismo y sus medidas. La API los exige; en el ejemplo no se usan. */
  archivoVideo?: ArchivoParaSubir;
  duracionSegundos?: number;
  ancho?: number;
  alto?: number;
  /** En un combo, los premios que salen (`PremioCombo.id`). Vacía: muestra otra cosa de la rifa. */
  premios?: string[];
}

// ---------------------------------------------------------------- Mensajes

export type TipoConversacion = 'comprador' | 'grupo' | 'canal';

export interface Conversacion {
  id: string;
  /** Con este la nombran los avisos. Para pedirla se usa `id`. */
  idAviso?: string;
  tipo: TipoConversacion;
  titulo: string;
  /** De una persona, la dirección de su foto (si la muestra). De un grupo, la ruta para `leerFotoGrupo`. */
  foto?: string;
  rifaId?: string;
  ultimo: string;
  instante: InstanteISO;
  sinLeer: number;
  bloqueada?: boolean;
  miembros?: number;
  /** Alguien que aún no conoces te escribió: es una solicitud hasta que la aceptes. */
  solicitud?: boolean;
  silenciada?: boolean;
  archivada?: boolean;
}

export type AutorMensaje = 'rifador' | 'comprador' | 'sistema' | 'automatica';

export interface Mensaje {
  id: string;
  /** Lo tuyo: con qué nombre salió de tu app. La burbuja que ya se ve se reconoce por este. */
  idCliente?: string;
  conversacionId: string;
  autor: AutorMensaje;
  texto: string;
  instante: InstanteISO;
  /** Avisos de lo que se ocultó (teléfono o enlace de pago). */
  avisos?: AvisoOcultado[];
  fotos?: FotoMensaje[];
  /** Mensaje con una rifa: su código. */
  rifaId?: string;
  /** Novedad del canal: cuántas personas la vieron. */
  vistas?: number;
  /** Quién lo escribió, si no eres tú. */
  alias?: string;
  /** Dirección de la foto de quien lo escribió (lo que mandó va en `fotos`). */
  fotoAutor?: string;
  /** Lo tuyo: la otra persona ya lo leyó. */
  leido?: boolean;
}

export interface FotoMensaje {
  /** Se abre con `leerFotoMensaje`. */
  referencia: string;
  /** Mientras Clover la revisa, solo la ve quien la envió. */
  estado: 'publicada' | 'en_revision' | 'rechazada';
  nota?: string;
}

export type AvisoOcultado = 'telefono' | 'enlace-pago';

export interface Grupo {
  id: string;
  nombre: string;
  descripcion: string;
  miembros: number;
  rol: 'Creador' | 'Administrador' | 'Miembro';
  /** Enlace para invitar. Entrar por él es una solicitud que aprueba quien administra. */
  enlace?: string;
  publico?: boolean;
  solicitudesPendientes?: number;
  creado?: InstanteISO;
  /** Tiene foto publicada: se abre con `leerFotoGrupo`. */
  conFoto?: boolean;
  /** Su ruta, que cambia con la foto. */
  foto?: string;
  /** Se lee, pero ya nadie escribe ni entra. */
  cerrado?: boolean;
}

/** Alguien que pidió entrar a un grupo. */
export interface SolicitudGrupo {
  /** Código de la persona (`US-…`). */
  persona: string;
  nombre: string;
  /** Dirección de su foto, si tiene y la muestra. Cambia cuando la persona cambia la foto. */
  foto?: string;
  instante: InstanteISO;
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

export type TemaAutomatico = 'fecha' | 'precio' | 'premio' | 'entrega' | 'pago' | 'autorizacion' | 'ganador';

export interface ConfiguracionAutomatica {
  rifaId: string;
  activa: boolean;
  /** `ganador` solo lo trae la API; `premio` y `pago` solo el ejemplo. */
  temas: Record<Exclude<TemaAutomatico, 'ganador'>, boolean> & { ganador?: boolean };
  /** Temas que el servidor sabe contestar. Sin definir = todos. */
  temasDisponibles?: TemaAutomatico[];
  /** Lo que contestaría hoy en cada tema, con los datos de la rifa. Lo da el servidor. */
  ejemplos?: Partial<Record<TemaAutomatico, string>>;
  /** Contesta apenas preguntan o espera unos minutos por si respondes tú. */
  modo?: 'espera' | 'al_instante';
  esperaMinutos?: number;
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
