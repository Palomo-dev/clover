/**
 * Clover · Panel · tipos del grupo «Dinero y control» (A7 a A12).
 *
 * Fuente: diseno/panel/g2.md y fuente/A07…A12*.html (manda COMUN.md §11).
 * Convenciones de comun.ts: pesos enteros, fechas ISO con -05:00, ids con prefijo.
 *
 * Reglas que se ven en estos tipos:
 * - Toda lectura recibe el `token` de la sesión y devuelve `Resultado` (para poder
 *   responder `sin_permiso` o `no_encontrado`).
 * - Toda escritura recibe el `token` primero y devuelve `Promise<Resultado<…>>`.
 * - La inteligencia artificial solo sugiere: `Sugerencia` es un dato y no hay
 *   ninguna operación que la aplique sola.
 * - La bitácora solo se lee y se exporta: no hay operación que la cambie.
 * - Fiscalización (A12) solo lee y exporta; cualquier escritura devuelve `solo_lectura`.
 */
import type {
  AccionDobleAprobacion, Actor, Aprobacion, CantidadBoletos, ClavePersona, DobleAprobacion, Etiqueta, EstadoRifa, EventoHistorial,
  Fecha, FechaHora, FiltroCola, IdCaso, IdMovimiento, IdRifa, IdUsuario, Loteria, Motivo, OpcionMotivo, Pagina,
  Pesos, Resultado, Riesgo, Rol, Sugerencia, TamanoRifa,
} from "./comun";
import type { FiltroBitacora } from "../repositorio";
import type { ImagenVerificacion } from "./operacion";

// ═════════════════════════════ Piezas comunes del grupo ═════════════════════════════

/** Lo que una fila o un detalle muestra de una rifa: «Televisor LG OLED 65"» · «RF-00144» · rifador. */
export interface RifaBreve {
  id: IdRifa;
  nombre: string;
  rifadorId: IdUsuario;
  rifador: string;
  loteria: Loteria;
  sorteo: FechaHora;
  /**
   * Tamaño de la rifa: con él se muestra todo número de boleto (`boleto(n, boletos)`).
   * Opcional para no romper adaptadores que aún no lo traen; sin él se muestran 4 cifras.
   */
  boletos?: CantidadBoletos;
  /** La de su país, si no son pesos colombianos. */
  moneda?: string;
}

/** Usuario de la app en una fila: alias siempre; nombre solo si lo dio. */
export interface UsuarioBreve {
  id: IdUsuario;
  alias: string;
  nombre?: string;
}

/** Por qué la persona de la sesión no puede hacer una acción del detalle. */
export type RazonBloqueoDinero =
  | "pidio_el_desembolso"   // A7: «Pediste este desembolso el …»
  | "pidio_la_devolucion"   // A7: quien pide una devolución no la aprueba
  | "ya_aprobaste"          // A7 y A11: «Ya diste la primera aprobación.»
  | "propusiste_el_cambio"  // A11: «Lo propusiste tú. Lo aprueba otra persona con permiso.»
  | "entrega_abierta"       // A7: los pagos al rifador solo salen con la entrega cerrada
  | "partidas_abiertas"     // A7: «Faltan 2 partidas por resolver.»
  | "pago_incompleto"       // A7: «Falta $ 50.000»
  | "sin_permiso"           // el rol no puede (la interfaz no muestra la acción)
  | "solo_lectura"          // fiscalización
  | "estado";               // el elemento ya no está en un estado que lo permita

export interface Bloqueo {
  razon: RazonBloqueoDinero;
  /** Para «Pediste este desembolso el 01/12/2026 11:30»: quién y cuándo. */
  quien?: ClavePersona;
  cuando?: FechaHora;
  /** Cantidad que acompaña la razón: partidas que faltan, pesos que faltan. */
  cantidad?: number;
}

/** Archivo que devuelve una exportación. Un PDF o un Excel viajan siempre en bytes: leídos como texto se dañan. */
export interface ArchivoExportado {
  /** «clover-reporte-rifas-2026-10-01-2026-12-04.pdf» (ver datos/archivos.ts). */
  nombre: string;
  /** El del formato pedido, o el tipo real de un archivo guardado (la factura puede ser una foto). */
  tipoContenido: string;
  contenido: string | Uint8Array<ArrayBuffer>;
  registros: number;
  generado: FechaHora;
  /** Quién lo pidió. */
  pidio: ClavePersona;
  /** Huella SHA-256 del archivo (64 caracteres hexadecimales). */
  huella: string;
  /** Código de la exportación en el servidor («X-Exportacion»). */
  exportacion?: string;
}

export type FormatoExportacion = "pdf" | "xlsx" | "csv";

/** Un dato con su etiqueta, para los bloques `cl-datos` que no tienen estructura fija. */
export interface DatoEtiquetado {
  etiqueta: string;
  valor: string;
  /** Enlace interno: «Ver en Finanzas» → /finanzas?pestana=conciliacion&id=RF-00151. */
  enlace?: { texto: string; ruta: string };
}

// ═════════════════════════════ A-05 · Datos del comprador (Coljuegos) ═════════════════════════════

export type TipoDocumento = "cc" | "ce" | "ppt" | "pep" | "pasaporte";
export const TEXTO_TIPO_DOCUMENTO: Record<TipoDocumento, string> = {
  cc: "Cédula de ciudadanía", ce: "Cédula de extranjería", ppt: "Permiso por protección temporal",
  pep: "Permiso especial de permanencia", pasaporte: "Pasaporte",
};

/** Género «el registrado en el documento» (lista cerrada). */
export type GeneroDocumento = "femenino" | "masculino" | "no_binario";
export const TEXTO_GENERO: Record<GeneroDocumento, string> = { femenino: "Femenino", masculino: "Masculino", no_binario: "No binario" };

/**
 * Registro del jugador con los campos de la norma (A-05, RQ-105, RQ-207, RQ-254), como
 * lo ve el panel: el documento solo con sus 4 últimos dígitos y la dirección nunca se
 * muestra (solo si está registrada). Los lugares van por nombre mientras llega el
 * catálogo DIVIPOLA del DANE.
 */
export interface DatosComprador {
  primerNombre: string;
  segundoNombre?: string;
  primerApellido: string;
  segundoApellido?: string;
  genero?: GeneroDocumento;
  fechaNacimiento?: Fecha;
  lugarNacimiento?: string;
  tipoDocumento: TipoDocumento;
  /** «•••• 4821»: nunca más de 4 dígitos. */
  documento: string;
  fechaExpedicion?: Fecha;
  lugarExpedicion?: string;
  /** Residencia (municipio y departamento). */
  municipio?: string;
  departamento?: string;
  /** La dirección es sensible: el panel solo sabe si está registrada. */
  direccionRegistrada: boolean;
  datosActualizados?: FechaHora;
}

// ═════════════════════════════ A-10 · Estados de los números (Coljuegos) ═════════════════════════════

/** Estados de los números con el vocabulario de la norma (RQ-100) y su código A, D, R, V, N, G. */
export type EstadoNumero = "autorizado" | "disponible" | "reservado" | "vendido" | "no_vendido" | "ganador";
export const ESTADO_NUMERO: Record<EstadoNumero, { codigo: "A" | "D" | "R" | "V" | "N" | "G"; texto: string }> = {
  autorizado: { codigo: "A", texto: "Autorizada" },
  disponible: { codigo: "D", texto: "Disponible" },
  reservado: { codigo: "R", texto: "Reservada" },
  vendido: { codigo: "V", texto: "Vendida" },
  no_vendido: { codigo: "N", texto: "No vendida" },
  ganador: { codigo: "G", texto: "Ganadora" },
};
export const ORDEN_ESTADO_NUMERO: EstadoNumero[] = ["autorizado", "disponible", "reservado", "vendido", "no_vendido", "ganador"];

// ═════════════════════════════ Motivos predefinidos (g2 §7 de cada pantalla) ═════════════════════════════

export type ListaMotivosDinero =
  | "aprobar_desembolso" | "retener_desembolso" | "liberar_desembolso" | "devolucion" | "anular_boleto"
  | "partida_explicada" | "pedir_saldo_derechos" | "aceptar_contracargo"
  | "pedir_correccion" | "caso_incumplimiento"
  | "abrir_caso" | "retener_devolucion"
  | "bloquear_cuenta" | "levantar_bloqueo_cuenta" | "descartar_alerta" | "cerrar_sin_accion" | "levantar_bloqueo_chat"
  | "configuracion" | "suspender_ventas" | "revision_lote";

/** Código de la opción «Otro motivo» en todas las listas. */
export const OTRO_MOTIVO = "otro";

export const MOTIVOS_DINERO: Record<ListaMotivosDinero, OpcionMotivo[]> = {
  aprobar_desembolso: [
    { codigo: "entrega_cerrada_conciliado", texto: "Entrega cerrada y conciliación sin diferencias" },
    { codigo: "aprobado_con_observacion", texto: "Aprobado con observación (explica abajo)" },
    { codigo: OTRO_MOTIVO, texto: "Otro motivo" },
  ],
  retener_desembolso: [
    { codigo: "contracargo_o_reclamo", texto: "Contracargo o reclamo abierto sobre la rifa" },
    { codigo: "diferencia_conciliacion", texto: "Diferencia de conciliación sin resolver" },
    { codigo: "cuenta_sin_verificar", texto: "Cuenta bancaria sin verificar" },
    { codigo: "acta_incompleta", texto: "Acta de entrega incompleta o dudosa" },
    { codigo: "investigacion_fraude", texto: "Investigación de fraude en curso" },
    { codigo: OTRO_MOTIVO, texto: "Otro motivo" },
  ],
  liberar_desembolso: [
    { codigo: "revision_terminada", texto: "Revisión terminada sin hallazgos" },
    { codigo: "reclamo_resuelto", texto: "Reclamo o contracargo resuelto" },
    { codigo: "cuenta_verificada", texto: "Cuenta bancaria verificada" },
    { codigo: OTRO_MOTIVO, texto: "Otro motivo" },
  ],
  devolucion: [
    { codigo: "rifa_suspendida", texto: "Rifa suspendida o cancelada" },
    { codigo: "cobro_duplicado", texto: "Cobro duplicado" },
    { codigo: "pago_sin_boleto", texto: "Pago sin boleto emitido" },
    { codigo: "boleto_anulado_fraude", texto: "Boleto anulado por fraude" },
    { codigo: "comprador_menor", texto: "Comprador menor de edad" },
    { codigo: "orden_autoridad", texto: "Orden de la autoridad" },
    { codigo: OTRO_MOTIVO, texto: "Otro motivo" },
  ],
  anular_boleto: [
    { codigo: "pasarela_rechazo", texto: "La pasarela rechazó el pago" },
    { codigo: "contracargo_aceptado", texto: "Contracargo aceptado" },
    { codigo: "fraude_comprobado", texto: "Fraude comprobado" },
    { codigo: OTRO_MOTIVO, texto: "Otro motivo" },
  ],
  partida_explicada: [
    { codigo: "devolucion_en_tramite", texto: "Devolución en trámite" },
    { codigo: "contracargo_registrado", texto: "Contracargo registrado" },
    { codigo: "ajuste_pasarela", texto: "Ajuste de la pasarela" },
    { codigo: OTRO_MOTIVO, texto: "Otro motivo" },
  ],
  pedir_saldo_derechos: [
    { codigo: "pago_incompleto", texto: "Pago incompleto" },
    { codigo: "otra_cuenta", texto: "Consignación a otra cuenta" },
    { codigo: "comprobante_ilegible", texto: "Comprobante ilegible" },
    { codigo: OTRO_MOTIVO, texto: "Otro motivo" },
  ],
  aceptar_contracargo: [
    { codigo: "sin_evidencia", texto: "No hay evidencia suficiente" },
    { codigo: "suplantacion_demostrada", texto: "El titular demostró suplantación" },
    { codigo: OTRO_MOTIVO, texto: "Otro motivo" },
  ],
  pedir_correccion: [
    { codigo: "acta_sin_firma", texto: "El acta no tiene la firma de quien ganó" },
    { codigo: "boleto_no_coincide", texto: "El número de boleto no coincide" },
    { codigo: "declaracion_incompleta", texto: "La declaración juramentada está incompleta" },
    { codigo: "foto_sin_serial", texto: "La foto no muestra el premio o su serial" },
    { codigo: "fecha_no_coincide", texto: "La fecha de entrega no coincide" },
    { codigo: OTRO_MOTIVO, texto: "Otro motivo" },
  ],
  caso_incumplimiento: [
    { codigo: "entrega_vencida", texto: "Entrega vencida" },
    { codigo: "cobro_al_ganador", texto: "El rifador le cobró a quien ganó" },
    { codigo: "premio_distinto", texto: "El premio entregado no es el ofrecido" },
    { codigo: OTRO_MOTIVO, texto: "Otro motivo" },
  ],
  bloquear_cuenta: [
    { codigo: "cuentas_duplicadas", texto: "Cuentas duplicadas con el mismo documento" },
    { codigo: "contracargos_repetidos", texto: "Contracargos repetidos" },
    { codigo: "suplantacion", texto: "Suplantación de identidad" },
    { codigo: "pagos_por_fuera", texto: "Pagos por fuera de Clover" },
    { codigo: "compra_masiva", texto: "Compra masiva sospechosa" },
    { codigo: OTRO_MOTIVO, texto: "Otro motivo" },
  ],
  abrir_caso: [
    { codigo: "pago_sin_boleto", texto: "Pago aprobado sin boleto" },
    { codigo: "boleto_sin_pago", texto: "Boleto emitido sin pago" },
    { codigo: "cobro_duplicado", texto: "Cobro duplicado" },
    { codigo: "contracargo", texto: "Contracargo del banco" },
    { codigo: OTRO_MOTIVO, texto: "Otro motivo" },
  ],
  retener_devolucion: [
    { codigo: "datos_bancarios", texto: "Datos del medio de pago por verificar" },
    { codigo: "investigacion_fraude", texto: "Investigación de fraude en curso" },
    { codigo: "orden_autoridad", texto: "Orden de la autoridad" },
    { codigo: "duplicada", texto: "Devolución duplicada" },
    { codigo: OTRO_MOTIVO, texto: "Otro motivo" },
  ],
  levantar_bloqueo_cuenta: [
    { codigo: "bloqueo_por_error", texto: "El bloqueo fue un error" },
    { codigo: "identidad_confirmada", texto: "La identidad quedó confirmada" },
    { codigo: "decision_apelacion", texto: "Decisión de una apelación en Sanciones" },
    { codigo: OTRO_MOTIVO, texto: "Otro motivo" },
  ],
  descartar_alerta: [
    { codigo: "falso_positivo_familia", texto: "Falso positivo: misma familia con documentos distintos" },
    { codigo: "falso_positivo_compra", texto: "Falso positivo: compra legítima verificada" },
    { codigo: "resuelto_en_otro_caso", texto: "Ya se resolvió en otro caso" },
    { codigo: OTRO_MOTIVO, texto: "Otro motivo" },
  ],
  cerrar_sin_accion: [
    { codigo: "sin_respuesta_48h", texto: "El usuario no respondió en 48 horas" },
    { codigo: "duplicado", texto: "Duplicado de otro caso" },
    { codigo: "no_corresponde", texto: "No corresponde a Clover" },
    { codigo: OTRO_MOTIVO, texto: "Otro motivo" },
  ],
  levantar_bloqueo_chat: [
    { codigo: "falso_positivo_dato", texto: "Falso positivo: no era un teléfono ni un enlace de pago" },
    { codigo: "dato_autorizado", texto: "Dato autorizado por Clover" },
    { codigo: OTRO_MOTIVO, texto: "Otro motivo" },
  ],
  revision_lote: [
    { codigo: "calendarios_caidos", texto: "Los calendarios no responden" },
    { codigo: "datos_lote", texto: "Revisar los datos del lote" },
    { codigo: "aviso_autoridad", texto: "Hay que avisar a la autoridad" },
    { codigo: OTRO_MOTIVO, texto: "Otro motivo" },
  ],
  suspender_ventas: [
    { codigo: "orden_autoridad", texto: "Orden de la autoridad" },
    { codigo: "falla_operador", texto: "Falla del sistema del operador" },
    { codigo: "falla_pasarela", texto: "Falla de la pasarela de pagos" },
    { codigo: "incidente_seguridad", texto: "Incidente de seguridad" },
    { codigo: OTRO_MOTIVO, texto: "Otro motivo" },
  ],
  configuracion: [
    { codigo: "norma_autoridad", texto: "Cambio de norma o instrucción de la autoridad" },
    { codigo: "tarifa_proveedor", texto: "Cambio de tarifa del proveedor" },
    { codigo: "comite_producto", texto: "Decisión del comité de producto" },
    { codigo: "corregir_error", texto: "Corrección de un error de configuración" },
    { codigo: "solicitud_cumplimiento", texto: "Solicitud de Cumplimiento" },
    { codigo: "ingreso_salida_equipo", texto: "Ingreso o salida de una persona del equipo" },
    { codigo: OTRO_MOTIVO, texto: "Otro motivo" },
  ],
};

/** Texto de un código de motivo (busca en todas las listas). */
export function textoMotivo(codigo: string): string {
  for (const lista of Object.values(MOTIVOS_DINERO)) {
    const o = lista.find((x) => x.codigo === codigo);
    if (o) return o.texto;
  }
  return codigo;
}

// ═════════════════════════════ A7 Finanzas ═════════════════════════════

export type PestanaFinanzas = "conciliacion" | "derechos" | "comisiones" | "desembolsos" | "devoluciones" | "contracargos";
/** `solos`: los que salen sin que nadie los pida (solo con el servidor). */
export type SegmentoDesembolsos = "abiertos" | "por_aprobar" | "solos" | "retenidos" | "pagados";

export interface FiltroFinanzas extends FiltroCola {
  /** Por omisión «desembolsos» (la mesa principal). */
  pestana?: PestanaFinanzas;
  /** Solo en «Desembolsos». Por omisión «abiertos». */
  segmento?: SegmentoDesembolsos;
  /** Chip «Más de $ 20.000.000». */
  masDelUmbral?: boolean;
  loteria?: Loteria;
  rifador?: IdUsuario;
  /** Solo en «Comisiones»: mes de los sorteos, «2026-11». Por omisión el mes anterior al de la historia. */
  periodo?: string;
}

/** Encabezado de A7: «18 pendientes · 3 partidas abiertas … · Corte de la pasarela 04/12/2026 06:00». */
export interface ResumenFinanzas {
  pendientes: number;
  partidasAbiertas: number;
  desembolsosPorAprobar: number;
  corte: CortePasarela;
  /** Conteo de cada pestaña; «Comisiones» no lleva conteo (null). */
  pestanas: Record<PestanaFinanzas, number | null>;
  /** Conteo de cada segmento de «Desembolsos» («Pagados» no lo muestra el diseño, pero se da). */
  segmentos: Record<Exclude<SegmentoDesembolsos, "solos">, number> & { solos?: number };
}

export interface CortePasarela {
  cuando: FechaHora;
  /** Si no se pudo leer el de hoy, se muestra el anterior (estado «Error del corte», ERR-502). */
  error?: { codigo: string; mostrado: FechaHora };
}

export interface DerechosPagados {
  porcentaje: number;
  valor: Pesos;
  pagados?: Fecha;
  movimiento?: IdMovimiento;
  girados?: Fecha;
  /** A-21: gastos de administración e impuesto de timbre sobre los derechos (opcional mientras la API no lo trae). */
  cargos?: CargosDerechos;
}

/**
 * A-21 (RQ-094, RQ-127): cargos que se liquidan sobre los derechos de explotación, con
 * los porcentajes de `repo.parametros()` (`gastos_administracion_pb`, `timbre_pb`,
 * `timbre_umbral_uvt`). El timbre aplica solo si los derechos superan el umbral en UVT;
 * el valor de la UVT lo da el contador (`uvt_valor`): si no está, el timbre queda pendiente.
 */
export interface CargosDerechos {
  gastosAdministracion: { pb: number; texto?: string; valor: Pesos };
  timbre: {
    pb: number;
    texto?: string;
    umbralUvt: number;
    /** Valor de la UVT del año, si el contador ya lo dio. */
    uvt?: Pesos;
    /** Umbral en pesos (umbralUvt × uvt), si hay UVT. */
    umbral?: Pesos;
    estado: "aplica" | "no_aplica" | "pendiente_uvt";
    /** Solo cuando aplica. */
    valor?: Pesos;
  };
  /** Derechos + gastos + timbre (sin timbre mientras esté pendiente). */
  total: Pesos;
}

/** Liquidación de una rifa (g2 §0.5): una sola fórmula para A7 y A12. */
export interface Liquidacion {
  boletos: CantidadBoletos;
  precio: Pesos;
  totalEmitido: Pesos;
  vendidos: number;
  vendido: Pesos;
  /** Lo que reportó la pasarela, sin contracargos. null si todavía no llega ningún corte. */
  recaudadoPasarela: Pesos | null;
  conciliado: boolean;
  /** Porcentajes con que se liquida (8 y 2,9). */
  comisionPorcentaje: number;
  comision: Pesos;
  pasarelaPorcentaje: number;
  pasarela: Pesos;
  contracargosYDevoluciones: Pesos;
  /** vendido − comisión − pasarela − contracargos y devoluciones. */
  neto: Pesos;
  derechos: DerechosPagados;
  /** `false`: rifa Verificada por Clover. No se pinta nada de derechos. */
  aplicaDerechos?: boolean;
  /** Lo que el rifador pagó por adelantado sobre lo emitido y no se causó: vuelve en este desembolso. */
  devolucionDerechos?: Pesos;
  devolucionComision?: Pesos;
  /** Lo que Clover pagó por el premio que el rifador no entregó. */
  premioComprado?: Pesos;
  /** Lo que el rifador debía de otras rifas y se descuenta de este pago. */
  saldosOtrasRifas?: Pesos;
}

// ── Desembolsos ──

/** `en_transferencia` y `devuelto_banco` los da la API (módulo «dinero y entrega»): orden al banco enviada y pago rechazado por el banco. */
export type EstadoDesembolso = "retenido" | "por_pedir" | "por_aprobar" | "aprobacion_1" | "pagado" | "en_transferencia" | "devuelto_banco";

export const ETIQUETA_DESEMBOLSO: Record<EstadoDesembolso, Etiqueta> = {
  retenido: { texto: "Retenido", tono: "neutra" },
  por_pedir: { texto: "Por pedir", tono: "neutra" },
  por_aprobar: { texto: "Por aprobar", tono: "pendiente" },
  aprobacion_1: { texto: "Aprobación 1 de 2", tono: "pendiente" },
  pagado: { texto: "Pagado", tono: "neutra" },
  en_transferencia: { texto: "En transferencia", tono: "pendiente" },
  devuelto_banco: { texto: "Devuelto por el banco", tono: "alerta" },
};

/** Por qué está retenido: la entrega no está cerrada, el sorteo no está confirmado, o lo retuvo una persona. */
export type Retencion =
  | { causa: "entrega"; venceEntrega: Fecha; vencida: boolean }
  | { causa: "sorteo" }
  | { causa: "manual"; motivo: Motivo; quien: ClavePersona; cuando: FechaHora };

export interface CuentaDestino {
  titular: string;
  nit: string;
  tipo: "ahorros" | "corriente";
  terminacion: string;
  verificada: Fecha;
}

export interface FilaDesembolso {
  rifa: RifaBreve;
  /** Sin movimiento mientras no se pida («Sin solicitud»). */
  movimiento?: IdMovimiento;
  estado: EstadoDesembolso;
  valor: Pesos;
  /** Plazo de pago (3 días hábiles desde la solicitud). */
  vence?: Fecha;
  retencion?: Retencion;
  pagado?: FechaHora;
  masDelUmbral: boolean;
}

export type CodigoChequeoDesembolso =
  | "sorteo_confirmado" | "ganador_verificado" | "acta_firmada" | "conciliacion" | "sin_reclamos" | "cuenta_verificada";

/** Lista «Antes de aprobar». */
export interface ChequeoDesembolso {
  codigo: CodigoChequeoDesembolso;
  cumplido: boolean;
  /** Fecha que acompaña la línea: «28/11/2026 09:30», «Corte 04/12/2026 06:00», «Certificado del 12/09/2026». */
  fecha?: FechaHora;
  boleto?: number;
}

export interface DetalleDesembolso extends FilaDesembolso {
  liquidacion: Liquidacion;
  cuenta: CuentaDestino;
  chequeos: ChequeoDesembolso[];
  pidio?: Aprobacion;
  doble?: DobleAprobacion;
  /** 1 si es de $ 20.000.000 o menos; 2 si es de más. */
  aprobacionesRequeridas: 1 | 2;
  sugerencia?: Sugerencia;
  historial: EventoHistorial[];
  /** Qué puede hacer la persona de la sesión, con la razón cuando no puede. */
  acciones: {
    pedir: true | Bloqueo;
    aprobar: true | Bloqueo;
    retener: true | Bloqueo;
    liberar: true | Bloqueo;
  };
}

export interface EntradaAprobarDesembolso {
  /** Obligatorio en los desembolsos de más de $ 20.000.000 (lista «aprobar_desembolso»; el texto es opcional salvo con «Otro motivo»). */
  motivo?: Motivo;
  /** Casilla obligatoria «Revisé el desglose y la cuenta de destino.» */
  revisado: true;
}

// ── Conciliación ──

export type EstadoConciliacion = "con_diferencia" | "conciliado";
export type EstadoPartida = "abierta" | "explicada" | "resuelta";
export type TipoPartida = "pago_sin_boleto" | "boleto_sin_pago" | "cobro_duplicado" | "contracargo" | "valor_distinto";
export type AccionPartida = "anular_boleto" | "marcar_explicada" | "pedir_devolucion" | "abrir_caso";

export const ETIQUETA_CONCILIACION: Record<EstadoConciliacion, Etiqueta> = {
  con_diferencia: { texto: "Con diferencia", tono: "alerta" },
  conciliado: { texto: "Conciliado", tono: "exito" },
};
export const ETIQUETA_PARTIDA: Record<EstadoPartida, Etiqueta> = {
  abierta: { texto: "Abierta", tono: "pendiente" },
  explicada: { texto: "Explicada", tono: "neutra" },
  resuelta: { texto: "Resuelta", tono: "neutra" },
};

export interface Partida {
  /** El primer movimiento de la partida («MV-004795 y MV-004796» → MV-004795). */
  id: IdMovimiento;
  movimientos: IdMovimiento[];
  usuario: UsuarioBreve;
  tipo: TipoPartida;
  boleto?: number;
  /** Texto de la fila: «Pago aprobado el 03/12/2026 21:14 sin boleto: la reserva del N.º 0093 venció a las 21:13». */
  detalle: string;
  /** Con signo: positivo si la pasarela tiene más que Clover. */
  valor: Pesos;
  estado: EstadoPartida;
  /** Línea 2 de una partida explicada: «Devolución MV-004819 en trámite». */
  nota?: string;
  caso?: IdCaso;
  /** Acciones que se ofrecen como enlaces en la fila (vacío si no está abierta). */
  acciones: AccionPartida[];
}

export interface FilaConciliacion {
  rifa: RifaBreve;
  estado: EstadoConciliacion;
  diferencia: Pesos;
  boletos: number;
  pagos: number;
  partidas: number;
  partidasAbiertas: number;
}

export interface DetalleConciliacion extends FilaConciliacion {
  corte: FechaHora;
  clover: { boletos: number; valor: Pesos };
  pasarela: { pagos: number; valor: Pesos; contracargos: { cantidad: number; valor: Pesos }; neto: Pesos };
  lista: Partida[];
  sugerencia?: Sugerencia;
  historial: EventoHistorial[];
  /** «Conciliar rifa»: solo cuando no quedan partidas abiertas. */
  acciones: { conciliar: true | Bloqueo };
}

// ── Derechos ──

export type EstadoDerechos = "pago_incompleto" | "por_verificar" | "verificado" | "girado";

export const ETIQUETA_DERECHOS: Record<EstadoDerechos, Etiqueta> = {
  pago_incompleto: { texto: "Pago incompleto", tono: "alerta" },
  por_verificar: { texto: "Por verificar", tono: "pendiente" },
  verificado: { texto: "Verificado", tono: "neutra" },
  girado: { texto: "Girado", tono: "neutra" },
};

export interface PagoDerechos {
  movimiento: IdMovimiento;
  valor: Pesos;
  cuando: FechaHora;
  comprobante: { nombre: string; formato: "PDF" | "JPG"; fecha: Fecha };
}

export interface FilaDerechos {
  rifa: RifaBreve;
  estado: EstadoDerechos;
  /** 14 % del total emitido. */
  valor: Pesos;
  /** Último pago recibido (línea 2: «Recibido 03/12/2026 09:48» o «Consignó $ 300.000 · 02/12/2026 19:30»). */
  recibido?: FechaHora;
  consignado: Pesos;
  girado?: Fecha;
}

export interface DetalleDerechos extends FilaDerechos {
  boletos: CantidadBoletos;
  precio: Pesos;
  totalEmitido: Pesos;
  porcentaje: number;
  pagos: PagoDerechos[];
  falta: Pesos;
  proximoGiro: Fecha;
  saldoPedido?: { quien: ClavePersona; cuando: FechaHora; motivo: Motivo };
  verificado?: Aprobacion;
  historial: EventoHistorial[];
  acciones: { pedirSaldo: true | Bloqueo; verificar: true | Bloqueo };
}

// ── Comisiones (informe, sin cola) ──

export interface FilaComision {
  rifa: RifaBreve;
  vendido: Pesos;
  comision: Pesos;
  pasarela: Pesos;
  neto: Pesos;
  estadoDesembolso: EstadoDesembolso;
}

export interface InformeComisiones {
  /** «2026-11» → «Sorteos de noviembre de 2026». */
  periodo: string;
  periodos: string[];
  comisionPorcentaje: number;
  pasarelaPorcentaje: number;
  filas: FilaComision[];
  totales: { rifas: number; vendido: Pesos; comision: Pesos; pasarela: Pesos; neto: Pesos };
}

// ── Devoluciones ──

/** `en_pago`, `fallida` y `anulada` los da la API (módulo «dinero y entrega»). */
export type EstadoDevolucion = "por_aprobar" | "aprobacion_1" | "retenida" | "devuelta" | "en_pago" | "fallida" | "anulada";

export const ETIQUETA_DEVOLUCION: Record<EstadoDevolucion, Etiqueta> = {
  por_aprobar: { texto: "Por aprobar", tono: "pendiente" },
  aprobacion_1: { texto: "Aprobación 1 de 2", tono: "pendiente" },
  retenida: { texto: "Retenida", tono: "neutra" },
  devuelta: { texto: "Devuelta", tono: "neutra" },
  en_pago: { texto: "En pago", tono: "pendiente" },
  fallida: { texto: "Falló el pago", tono: "alerta" },
  anulada: { texto: "Anulada", tono: "neutra" },
};

export interface DestinatarioDevolucion {
  usuario: UsuarioBreve;
  boleto?: number;
  valor: Pesos;
}

export interface FilaDevolucion {
  id: IdMovimiento;
  rifa: RifaBreve;
  estado: EstadoDevolucion;
  valor: Pesos;
  /** Un destinatario («diana.s») o varios («37 compradores»). */
  destinatarios: number;
  primerDestinatario: UsuarioBreve;
  vence?: Fecha;
  pagada?: Fecha;
}

export interface DetalleDevolucion extends FilaDevolucion {
  lista: DestinatarioDevolucion[];
  boletos: number;
  precio: Pesos;
  /** En una rifa suspendida Clover no cobra comisión: 0. */
  comision: Pesos;
  motivo: Motivo;
  /** Contexto del motivo: «suspendida por Valentina Ortiz el 01/12/2026 15:30». */
  contexto?: string;
  pidio: { actor: Actor; cuando: FechaHora };
  doble?: DobleAprobacion;
  retencion?: { motivo: Motivo; quien: ClavePersona; cuando: FechaHora };
  caso?: IdCaso;
  partida?: IdMovimiento;
  historial: EventoHistorial[];
  acciones: { aprobar: true | Bloqueo; retener: true | Bloqueo };
}

export interface EntradaPedirDevolucion {
  rifa: IdRifa;
  destinatarios: { usuario: IdUsuario; boleto?: number; valor: Pesos }[];
  motivo: Motivo;
  /** Si nace de una partida de la conciliación o de un caso de A9. */
  partida?: IdMovimiento;
  caso?: IdCaso;
}

// ── Contracargos ──

/** `ganado` y `perdido` los da la API cuando el banco resuelve el contracargo. */
export type EstadoContracargo = "por_responder" | "respondido" | "aceptado" | "ganado" | "perdido";

export const ETIQUETA_CONTRACARGO: Record<EstadoContracargo, Etiqueta> = {
  por_responder: { texto: "Por responder", tono: "pendiente" },
  respondido: { texto: "Respondido", tono: "neutra" },
  aceptado: { texto: "Aceptado", tono: "neutra" },
  ganado: { texto: "Ganado", tono: "neutra" },
  perdido: { texto: "Perdido", tono: "neutra" },
};

export type CodigoEvidencia = "boleto_nominativo" | "identidad_verificada" | "segundo_paso" | "boleto_visto";

export interface Evidencia {
  codigo: CodigoEvidencia;
  /** «Identidad verificada el 14/09/2026». */
  texto: string;
  disponible: boolean;
}

/** Por qué un contracargo quedó para que lo mire una persona. */
export type RevisionContracargo = "ya_devuelto" | "parcial_sin_numero" | "devolucion_incompleta" | "respuesta_sin_enviar";

/** En qué va la respuesta: «guardada» es que no hay pasarela conectada y no salió para ninguna parte. */
export type EnvioRespuesta = "guardada" | "por_enviar" | "enviada" | "rechazada";

export const TEXTO_REVISION: Record<RevisionContracargo, string> = {
  ya_devuelto: "Este pago ya se había devuelto. El banco lo cobró otra vez.",
  parcial_sin_numero: "El banco reclamó una parte de la compra y no dijo cuál boleto. No se anula ninguno.",
  devolucion_incompleta: "El banco devolvió menos de lo que había retenido.",
  respuesta_sin_enviar: "La respuesta no le ha llegado al banco. Envíala desde la pasarela antes de que venza.",
};

export interface FilaContracargo {
  id: IdMovimiento;
  rifa: RifaBreve;
  usuario: UsuarioBreve;
  boleto: number;
  /** Los boletos de la compra que reclama el banco, cuando es más de uno. */
  boletos?: number[];
  revision?: RevisionContracargo;
  valor: Pesos;
  estado: EstadoContracargo;
  recibido: FechaHora;
  vence: Fecha;
}

export interface DetalleContracargo extends FilaContracargo {
  pago: { cuando: FechaHora; nominativoA: string; /** Solo si la pasarela lo dice: sin el dato va «—». */ verificacionBanco?: "aprobada" | "sin_verificacion" };
  motivoBanco: string;
  evidencias: Evidencia[];
  /** «Los cinco contracargos llegaron en 48 horas y están ligados a la alerta CS-0424». */
  alerta?: IdCaso;
  respuesta?: { quien: ClavePersona; cuando: FechaHora; evidencias: CodigoEvidencia[]; envio: EnvioRespuesta; enviadaEn?: FechaHora };
  /** Falso mientras no haya una pasarela conectada: responder solo la guarda. */
  respuestaLlegaAlBanco: boolean;
  aceptado?: { quien: ClavePersona; cuando: FechaHora; motivo: Motivo };
  historial: EventoHistorial[];
  acciones: { responder: true | Bloqueo; aceptar: true | Bloqueo };
}

/** Lo que devuelve `colaFinanzas`: el resumen del encabezado y la cola de la pestaña pedida. */
export type ColaFinanzas = { resumen: ResumenFinanzas } & (
  | { pestana: "desembolsos"; segmento: SegmentoDesembolsos; filas: Pagina<FilaDesembolso> }
  | { pestana: "conciliacion"; filas: Pagina<FilaConciliacion> }
  | { pestana: "derechos"; filas: Pagina<FilaDerechos> }
  | { pestana: "comisiones"; informe: InformeComisiones }
  | { pestana: "devoluciones"; filas: Pagina<FilaDevolucion> }
  | { pestana: "contracargos"; filas: Pagina<FilaContracargo>; alerta?: IdCaso }
  /** Con el servidor, «Derechos» y «Comisiones» son una tabla completa (`libroFinanzas`): aquí solo va el resumen. */
  | { pestana: "libro"; cual: "derechos" | "comisiones" }
);

// ═════════════════════════════ A8 Entregas ═════════════════════════════

export type PestanaEntregas = "pendientes" | "cerradas" | "todas";

export type EstadoEntrega =
  | "esperando_resultado" | "por_agendar" | "agendada" | "falta_declaracion" | "acta_por_revisar"
  | "correccion_pedida" | "vencida" | "cerrada"
  /** A-17: el ganador no reclamó a tiempo (lo da la API). */
  | "prescrito";

export const ETIQUETA_ENTREGA: Record<EstadoEntrega, Etiqueta> = {
  esperando_resultado: { texto: "Esperando resultado", tono: "neutra" },
  por_agendar: { texto: "Por agendar", tono: "pendiente" },
  agendada: { texto: "Entrega agendada", tono: "neutra" },
  falta_declaracion: { texto: "Falta la declaración", tono: "pendiente" },
  acta_por_revisar: { texto: "Acta por revisar", tono: "pendiente" },
  correccion_pedida: { texto: "Corrección pedida", tono: "pendiente" },
  vencida: { texto: "Vencida", tono: "alerta" },
  cerrada: { texto: "Premio entregado", tono: "exito" },
  prescrito: { texto: "Prescrito", tono: "alerta" },
};

export interface FiltroEntregas extends FiltroCola {
  pestana?: PestanaEntregas;
  /** Chip «Vencidas». */
  vencidas?: boolean;
  loteria?: Loteria;
  rifador?: IdUsuario;
}

export interface FilaEntrega {
  rifa: RifaBreve;
  estado: EstadoEntrega;
  ganador?: UsuarioBreve;
  boleto?: number;
  /** 30 días desde la confirmación del sorteo; sin fecha mientras se espera el resultado. */
  vence?: Fecha;
  agendada?: FechaHora;
  /** Alerta o caso abierto que la toca (línea 2: «Alerta abierta CS-0423»). */
  alerta?: IdCaso;
  /** Entrega pausada por una decisión de fraude (A9). */
  pausada: boolean;
  cerrada?: FechaHora;
  /** A-17: estado del premio para el reporte «Pagado / Por pagar / Prescrito». Sin resultado, no hay. */
  estadoPremio?: EstadoPremio;
  /** A-17: fecha en que prescribe el premio (confirmación + `plazo_reclamo_premio_meses`). */
  prescribe?: Fecha;
  /** A-19: la declaración jurada se venció sin subirse (alerta en el panel). */
  declaracionVencida?: boolean;
  /** En un combo hay una entrega por premio: cuál es esta y de cuántos. */
  cual?: PremioDeEntrega;
}

export interface PremioDeEntrega {
  id: string;
  orden: number;
  de: number;
  nombre: string;
}

/** Los premios de un combo, cada uno con su plazo y su acta. */
export interface ComboEntrega {
  texto: string;
  ayuda: string;
  entregados: number;
  total: number;
  premios: { id: string; orden: number; nombre: string; valor: Pesos; estado: string; validado: boolean; vence?: Fecha; vencida: boolean }[];
}

/** Una vivienda se entrega con escritura y registro. */
export interface ViviendaEntrega {
  pasos: { texto: string; estado: "hecho" | "ahora" | "falta"; detalle?: string }[];
  prorroga?: { sePuede: boolean; razon?: string; dias: number; venceNuevo?: Fecha };
  prorrogas: { dias: number; motivo?: string; por?: string }[];
}

/** A-17 (RQ-137, RQ-140, RQ-269). */
export type EstadoPremio = "pendiente_por_reclamar" | "prescrito" | "entregado";
export const ETIQUETA_PREMIO: Record<EstadoPremio, Etiqueta> = {
  pendiente_por_reclamar: { texto: "Pendiente por reclamar", tono: "pendiente" },
  prescrito: { texto: "Prescrito", tono: "alerta" },
  entregado: { texto: "Entregado", tono: "exito" },
};

/**
 * A-18 (RQ-138, RQ-143): código de verificación del ganador. Se genera al confirmar el
 * sorteo, se guarda como huella y vale lo que diga `plazo_reclamo_premio_meses`. El panel
 * lo muestra enmascarado salvo a quien tenga permiso (`entregas.cerrar`).
 */
export interface CodigoGanador {
  /** «••••-Q9TD» o, con permiso, «7K2M-Q9TD». */
  visible: string;
  completo: boolean;
  generado: FechaHora;
  vigenteHasta: Fecha;
  vencido: boolean;
  /** Cuando el rifador lo digitó al entregar. */
  usado?: FechaHora;
}

/** A-19 (RQ-144, RQ-145): plazo de la declaración jurada, en días hábiles desde el acta. */
export interface PlazoDeclaracion {
  dias: number;
  textoPlazo?: string;
  desde: FechaHora;
  vence: Fecha;
  subida?: FechaHora;
  vencida: boolean;
  /** Si se venció, la rifa queda marcada (el rifador no puede tramitar rifas nuevas: lo aplica el núcleo). */
  rifaMarcada: boolean;
}

/** Resultado como lo muestran A8 y A12 (sale de `Rifa.resultado`, que escribe A6). */
export interface ResultadoVisible {
  /** Premio mayor de 4 cifras y su serie. */
  premioMayor: string;
  serie: string;
  /** Cifras que usa la rifa según su tamaño (2 para 100 boletos, 5 para 100.000). */
  cifras: number;
  /** Número ganador con todas sus cifras («85», «381»). */
  numero: string;
  confirmado: FechaHora;
  confirmadoPor: ClavePersona;
  fuentes: 1 | 2;
}

export type TipoDocumentoEntrega = "acta" | "declaracion" | "foto";

export interface DocumentoEntrega {
  tipo: TipoDocumentoEntrega;
  formato: "PDF" | "JPG";
  paginas?: number;
  /** Sin fecha: «Falta el acta». */
  subido?: FechaHora;
  /** Con qué se abre: la referencia del archivo que subieron o, en el acta (la arma Clover), la clave del documento. */
  archivo?: string;
  /** Estado «Error al abrir un documento» (ERR-415). */
  error?: string;
}

export type CodigoRevisionEntrega = "acta_nombre_boleto" | "acta_firmas" | "declaracion_firmada" | "fecha_entrega" | "serial_factura";

export interface RevisionEntrega {
  codigo: CodigoRevisionEntrega;
  texto: string;
  marcado: boolean;
}

export interface PasoSeguimiento {
  texto: string;
  cuando?: FechaHora;
  detalle?: string;
  hecho: boolean;
}

export interface DetalleEntrega extends FilaEntrega {
  ganadorDatos?: {
    usuario: UsuarioBreve;
    /** Sin `quien`, la verificó el proveedor. */
    verificado: { cuando: FechaHora; quien?: ClavePersona };
    /** Con el servidor, cuando todavía no está verificada: «En revisión», «Rechazada»… */
    sinVerificar?: string;
    /** Sin el dato, todavía no se ha comparado. */
    documentoCoincide?: boolean;
    mayorDeEdad?: boolean;
    /** La cédula y la selfie que mandó para reclamar. */
    imagenes?: ImagenVerificacion[];
    /** A-05: registro del jugador (documento con 4 dígitos, sin dirección). */
    datos?: DatosComprador;
  };
  /** A-18: código de verificación del ganador. */
  codigo?: CodigoGanador;
  /** A-19: plazo de la declaración jurada (desde el acta). */
  plazoDeclaracion?: PlazoDeclaracion;
  resultado?: ResultadoVisible;
  premio: {
    valor: Pesos;
    /** Vacíos cuando la rifa no los tiene. */
    factura: string;
    serial?: { etiqueta: string; valor: string };
    polizaHasta: Fecha | "";
    lugar: string;
  };
  documentos: DocumentoEntrega[];
  revision: RevisionEntrega[];
  declaracion?: string;
  sugerencia?: Sugerencia;
  seguimiento: PasoSeguimiento[];
  /** Reclamo ligado (A8-1: «CS-0421 · andres.m · Ganó la freidora …»). */
  reclamo?: { id: IdCaso; usuario: UsuarioBreve; asunto: string };
  desembolso: { estado: EstadoDesembolso; valor: Pesos };
  correccion?: { quien: ClavePersona; cuando: FechaHora; motivo: Motivo };
  combo?: ComboEntrega;
  vivienda?: ViviendaEntrega;
  /** Lo que el equipo le escribió al rifador por esta entrega. */
  mensajes?: { texto: string; quien: string; cuando: FechaHora }[];
  /** Caso de incumplimiento abierto en Reclamos. */
  incumplimiento?: { caso: IdCaso; cuando?: FechaHora };
  /** Lo que el sistema leyó en el acta. Es una ayuda: decide una persona. */
  comprobaciones?: { texto: string; cumple: boolean }[];
  pausa?: { desde?: FechaHora; motivo: string };
  historial: EventoHistorial[];
  acciones: {
    /** La identidad de quien ganó quedó para revisión de una persona. */
    decidirGanador?: true | Bloqueo;
    /** Detener y reanudar la entrega (solo con el servidor). */
    pausar?: true;
    reanudar?: true;
    darPlazo?: true;
    cerrar: true | Bloqueo;
    pedirCorreccion: true | Bloqueo;
    abrirCasoIncumplimiento: true | Bloqueo;
    escribirAlRifador: true | Bloqueo;
  };
}

export interface EntradaCerrarEntrega {
  /** Casilla obligatoria «Revisé el acta, la declaración juramentada y la foto.» */
  revisado: true;
  /** Casillas de la lista de revisión tal como las dejó la persona. */
  revision: Partial<Record<CodigoRevisionEntrega, boolean>>;
}

export interface ColaEntregas {
  resumen: { pendientes: number; vencidas: number; plazoDias: number; pestanas: Record<PestanaEntregas, number> };
  filas: Pagina<FilaEntrega>;
}

// ═════════════════════════════ A9 Reclamos y fraude ═════════════════════════════

export type PestanaReclamos = "casos" | "alertas" | "bloqueos";
export type SegmentoReclamos = "abiertos" | "cerrados";
export type TipoCaso = "soporte" | "alerta" | "bloqueo";
export type EstadoCaso = "abierto" | "esperando_finanzas" | "escalado_cumplimiento" | "cerrado";
export type OrigenCaso = "usuario" | "asistente" | "regla" | "persona" | "sistema";

export const ETIQUETA_CASO: Record<EstadoCaso, Etiqueta> = {
  abierto: { texto: "Abierto", tono: "pendiente" },
  esperando_finanzas: { texto: "Esperando a Finanzas", tono: "neutra" },
  escalado_cumplimiento: { texto: "Escalado a Cumplimiento", tono: "neutra" },
  cerrado: { texto: "Cerrado", tono: "neutra" },
};

export interface FiltroReclamos extends FiltroCola {
  pestana?: PestanaReclamos;
  segmento?: SegmentoReclamos;
  /** Chip «Asignados a mí». */
  asignadosAMi?: boolean;
  rifa?: IdRifa;
  responsable?: ClavePersona;
}

export interface ParticipanteCaso {
  usuario: UsuarioBreve;
  /** A-05: registro del jugador, solo en el detalle (documento con 4 dígitos, sin dirección). */
  datos?: DatosComprador;
  /** «Electro Antioquia S.A.S. → juanca88»: el primero escribe al segundo. */
  papel?: "rifador" | "ganador" | "comprador";
}

/** A-07: las alertas de A9 son de fraude o de ingreso bloqueado (las crea soporte al bloquear un ingreso). */
export type ClaseAlerta = "fraude" | "ingreso_bloqueado";

export interface FilaCaso {
  id: IdCaso;
  tipo: TipoCaso;
  /** Solo en alertas. */
  clase?: ClaseAlerta;
  /** A-07: canal y motivo del ingreso bloqueado, para la línea 2 de la cola. */
  ingreso?: { canal: "app" | "panel"; motivo: string; intentos?: number; cuando: FechaHora };
  asunto: string;
  estado: EstadoCaso;
  participantes: ParticipanteCaso[];
  rifa?: RifaBreve;
  recibido: FechaHora;
  /** La meta del equipo. */
  vence: FechaHora;
  /** El plazo que ve quien escribió. */
  respuestaAntes?: FechaHora;
  responsable?: ClavePersona;
  riesgo?: Riesgo;
  /** Confianza del asistente o de la regla (0 a 100). */
  confianza?: number;
  origen: OrigenCaso;
  cerrado?: FechaHora;
}

/**
 * «Emitir el boleto», «Devolver a su medio de pago» (pide doble aprobación en Finanzas),
 * «Responder y cerrar» (casos de información, como CS-0416) y «Cerrar sin acción» (pide motivo).
 */
export type ResolucionSoporte = "emitir_boleto" | "devolver" | "responder" | "cerrar_sin_accion";
export type DecisionAlerta = "bloquear_todas" | "bloquear_una" | "descartar";

export interface CuentaAlerta {
  usuario: UsuarioBreve;
  /** Siempre enmascarado: «•••• 4821». */
  documento: string;
  creada: Fecha;
  identidadVerificada?: Fecha;
  boletos: number;
  contracargos: number;
  bloqueada: boolean;
}

/** Partes de un mensaje: el dato bloqueado nunca viaja, solo su marcador. */
export type ParteMensaje =
  | { tipo: "texto"; texto: string }
  | { tipo: "bloqueado"; dato: "enlace_pago" | "telefono" };

export interface MensajeChat {
  autor: { tipo: "usuario"; usuario: UsuarioBreve; papel: "rifador" | "ganador" | "comprador" } | { tipo: "sistema" };
  cuando: FechaHora;
  partes: ParteMensaje[];
}

export interface DetalleCasoBase extends FilaCaso {
  canal?: string;
  sugerencia?: Sugerencia;
  historial: EventoHistorial[];
  cierre?: { quien: ClavePersona; cuando: FechaHora; resultado: string; motivo?: Motivo; respuesta?: string };
  acciones: { resolver: true | Bloqueo; escalar: true | Bloqueo; reasignar: true | Bloqueo };
}

export interface DetalleCasoSoporte extends DetalleCasoBase {
  tipo: "soporte";
  mensaje: { texto: string; cuando: FechaHora };
  /** Lo que se han escrito después, y las notas que solo ve el equipo. */
  conversacion?: { id: string; autor: string; delEquipo: boolean; interna: boolean; texto: string; cuando: FechaHora }[];
  /** Se le puede escribir sin cerrar el caso. */
  puedeEscribir?: boolean;
  hallazgos: DatoEtiquetado[];
  /** Boleto que se emitiría; si ya no está libre, `libre` es false y se ofrecen otros. */
  boleto?: { rifa: IdRifa; numero: number; libre: boolean; alternativas: number[] };
  pago?: { movimiento: IdMovimiento; valor: Pesos; aprobado: FechaHora };
  resoluciones: { codigo: ResolucionSoporte; disponible: boolean }[];
  resolucionSugerida?: ResolucionSoporte;
  respuestaSugerida: string;
}

export interface DetalleCasoAlerta extends DetalleCasoBase {
  tipo: "alerta";
  /** A-07: alerta de ingreso bloqueado (canal y motivo del bloqueo). */
  ingreso?: { canal: "app" | "panel"; motivo: string; intentos?: number; cuando: FechaHora };
  cuentas: CuentaAlerta[];
  relacionados: DatoEtiquetado[];
  /** Entrega que se puede pausar con la decisión (RF-00153). */
  entregaPausable?: IdRifa;
  /** Lo que sugiere el asistente, preseleccionado en la interfaz; nunca se aplica solo. */
  decisionSugerida?: { decision: DecisionAlerta; cuenta?: IdUsuario; pausarEntrega?: IdRifa };
}

export interface DetalleCasoBloqueo extends DetalleCasoBase {
  tipo: "bloqueo";
  dato: "enlace_pago" | "telefono";
  conversacion: MensajeChat[];
  /** Mensaje precargado para el ganador o comprador. */
  mensajeSugerido: string;
  bloqueoVigente: boolean;
}

export type DetalleCaso = DetalleCasoSoporte | DetalleCasoAlerta | DetalleCasoBloqueo;

export interface ColaReclamos {
  resumen: {
    pendientes: number;
    pestanas: Record<PestanaReclamos, number>;
    asignadosAMi: number;
  };
  filas: Pagina<FilaCaso>;
}

export interface EntradaResolverCaso {
  resolucion: ResolucionSoporte;
  /** Para «emitir_boleto»: el número (por omisión el de la reserva). */
  boleto?: number;
  /** «Respuesta para el usuario». */
  respuesta: string;
  /** Obligatorio para «cerrar_sin_accion» (lista «cerrar_sin_accion») y «devolver» (lista «devolucion»). */
  motivo?: Motivo;
}

export interface EntradaDecidirAlerta {
  decision: DecisionAlerta;
  /** Para «bloquear_una». */
  cuenta?: IdUsuario;
  /** Casilla «Además, pausar la entrega de RF-00153». */
  pausarEntrega?: IdRifa;
  /** Obligatorio: lista «bloquear_cuenta» o «descartar_alerta». */
  motivo: Motivo;
}

export interface EntradaResolverBloqueo {
  /** Por omisión se mantiene; levantarlo pide motivo (lista «levantar_bloqueo_chat»). */
  levantar: boolean;
  motivo?: Motivo;
  /** «Escribir al ganador» con el texto (si se marca). */
  mensajeGanador?: string;
  /** «Proponer advertencia al rifador»: queda en Sanciones, Pendientes (A15); la aprueba otra persona. */
  proponerAdvertencia: boolean;
}

export interface EntradaAbrirCaso {
  asunto: string;
  usuario: IdUsuario;
  rifa?: IdRifa;
  motivo: Motivo;
  /** Partida de la conciliación que lo origina. */
  partida?: IdMovimiento;
}

// ═════════════════════════════ A10 Bitácora ═════════════════════════════

export type OrigenBitacora = "persona" | "rifador" | "comprador" | "asistente" | "regla" | "sistema";

export const TEXTO_ORIGEN: Record<OrigenBitacora, string> = {
  persona: "Persona",
  rifador: "Rifador",
  comprador: "Comprador",
  asistente: "Asistente",
  regla: "Regla",
  sistema: "Sistema",
};

export type TipoAccionBitacora =
  | "aprobacion" | "rechazo_rifa" | "desembolso" | "devolucion" | "bloqueo_sancion" | "configuracion"
  | "sorteo" | "entrega" | "caso_alerta" | "ingreso" | "exportacion" | "consulta" | "compra" | "otro";

/** Opciones del filtro «Tipo de acción» (las tres últimas no están en el diseño de A10, pero existen). */
export const TEXTO_TIPO_ACCION: Record<TipoAccionBitacora, string> = {
  aprobacion: "Aprobación",
  rechazo_rifa: "Rechazo o devolución de rifa",
  desembolso: "Desembolso",
  devolucion: "Devolución de dinero",
  bloqueo_sancion: "Bloqueo o sanción",
  configuracion: "Cambio de configuración",
  sorteo: "Sorteo y resultado",
  entrega: "Entrega",
  caso_alerta: "Caso o alerta",
  ingreso: "Inicio de sesión",
  exportacion: "Exportación",
  consulta: "Consulta",
  compra: "Compra o pago",
  otro: "Otra",
};

/** A-25 (RQ-208, RQ-255): catálogo de códigos estables de eventos por usuario. */
export type CodigoEventoUsuario = "ingreso" | "cierre" | "bloqueo" | "cambio_datos" | "reserva" | "compra" | "anulacion" | "premio";
export const EVENTO_USUARIO: Record<CodigoEventoUsuario, { codigo: string; texto: string }> = {
  ingreso: { codigo: "EV-01", texto: "Ingreso" },
  cierre: { codigo: "EV-02", texto: "Cierre de sesión" },
  bloqueo: { codigo: "EV-03", texto: "Bloqueo" },
  cambio_datos: { codigo: "EV-04", texto: "Cambio de datos" },
  reserva: { codigo: "EV-05", texto: "Reserva" },
  compra: { codigo: "EV-06", texto: "Compra" },
  anulacion: { codigo: "EV-07", texto: "Anulación" },
  premio: { codigo: "EV-08", texto: "Premio" },
};

export interface FiltroBitacoraTabla extends FiltroBitacora {
  /** A-25: código de usuario (US-100552); filtra lo que hizo o lo que le pasó. */
  codigoUsuario?: IdUsuario;
  /** A-25: códigos de evento por usuario. */
  eventos?: CodigoEventoUsuario[];
  /** «Usuario»: nombre, usuario del panel (agomez) o alias de la app (laura.r). */
  quien?: string;
  tipos?: TipoAccionBitacora[];
  origenes?: OrigenBitacora[];
}

/** Una fila de la tabla de A10 (y de la pestaña Bitácora de A12). */
export interface FilaBitacora {
  id: string;
  cuando: FechaHora;
  /** Línea 1 de «Responsable»: «Andrea Gómez», «Regla automática», «Ruedas de Boyacá S.A.S.». */
  responsable: string;
  /** Línea 2: rol o tipo («Operaciones», «Compras», «Rifador»). */
  responsableDetalle: string;
  accion: string;
  rifa?: { id: IdRifa; nombre: string };
  detalle?: string;
  motivo?: string;
  origen: OrigenBitacora;
  tipo: TipoAccionBitacora;
  /** A-25: evento por usuario con su código, cuando el registro toca a un usuario de la app. */
  evento?: { usuario: IdUsuario; codigo: CodigoEventoUsuario };
}

export interface DetalleRegistroBitacora extends FilaBitacora {
  actor: Actor;
  /** «Daniel Cárdenas · dcardenas · Superadministrador». */
  responsableCompleto: string;
  sesion?: string;
  ip?: string;
  objeto?: string;
  antes?: string;
  despues?: string;
  usuario?: IdUsuario;
  pantalla?: string;
  anterior?: string;
  siguiente?: string;
  huella: string;
  /** Enlaces del pie («Ver la rifa», «Ver el desembolso»); vacíos para la autoridad. */
  enlaces: { texto: string; ruta: string }[];
}

export interface TablaBitacora {
  resumen: { total: number; desde?: FechaHora; hasta?: FechaHora; ultimo?: FechaHora };
  filas: Pagina<FilaBitacora>;
}

export interface EntradaExportarBitacora {
  formato: FormatoExportacion;
  desde: Fecha;
  hasta: Fecha;
  /** Casilla «Aplicar los filtros de la tabla». */
  filtros?: Omit<FiltroBitacoraTabla, "desde" | "hasta" | "pagina" | "porPagina">;
}

/** Máximo de meses por exportación (A10 y A12). */
export const MAXIMO_MESES_EXPORTACION = 12;

// ═════════════════════════════ A11 Configuración ═════════════════════════════

export type DiaSemana = "lunes" | "martes" | "miercoles" | "jueves" | "viernes" | "sabado" | "domingo";

/** `CF-…` en el ejemplo; `DA-…` (doble aprobación) o el id del cambio en el servidor. */
export type IdCambioConfiguracion = `CF-${string}` | `DA-${string}`;

export interface LoteriaConfigurada {
  loteria: Loteria;
  dia: DiaSemana;
  /** «23:00». */
  hora: string;
  cifras: (2 | 3 | 4)[];
  rifasAbiertas: { id: IdRifa; estado: EstadoRifa }[];
  /** Cuántas hay, cuando el servidor no dice cuáles. */
  cuantasAbiertas?: number;
  habilitada: boolean;
  /** Dónde publica la lotería sus resultados (solo el servidor). */
  paginaResultados?: string;
  /** Lo que solo sabe el servidor: qué hace en festivo, cuándo juega y qué páginas lee Clover. */
  juego?: {
    proximo: { fecha: Fecha; /** El día de siempre, si un festivo lo movió. */ enVezDe?: Fecha };
    siguienteHabil: boolean;
    fuentes: { fuente: 1 | 2; nombre?: string; pagina?: string; /** Clover sabe leerla. */ tieneLector: boolean; leeSola: boolean; falla?: string }[];
  };
  pendiente?: IdCambioConfiguracion;
}

/** Un festivo que cae el día de una lotería. */
export interface FestivoDeLoteria {
  festivo: Fecha;
  nombre: string;
  loteria: Loteria;
  /** Sin fecha: no se sabe qué hace esa lotería en festivo. */
  juegaEl?: Fecha;
  /** La lotería ya lo anunció en su página. */
  loAnuncia: boolean;
  rifasPorMover: number;
}

/**
 * Ajustes de «Porcentajes y límites». El premio mínimo es uno solo para todas las rifas. Las cantidades de boletos ya no son un ajuste
 * de lista fija: viven en el catálogo «Tamaños de rifa» (`TamanoConfigurado`).
 */
export type ClaveAjuste =
  | "derechos" | "premio_minimo" | "comision" | "pasarela" | "rifas_mes" | "dias_sorteo" | "plazo_entrega"
  | "umbral_desembolso" | "rifas_mes_verificada" | "dias_sorteo_verificada" | "compra_minima_pesos" | "compra_minima_boletos" | "pago_solo_tope" | "combo_tope" | "regalo_dinero" | "archivos_cupo";

export type UnidadAjuste = "porcentaje" | "rifas" | "dias" | "pesos" | "boletos" | "mb" | "si_no";

export interface Ajuste {
  clave: ClaveAjuste;
  nombre: string;
  ayuda: string;
  unidad: UnidadAjuste;
  /** 14, 2.9, 20000000. En «si_no», 1 es encendido y 0 es apagado. */
  valor: number;
  /** Cambio aprobado que entra a regir más adelante. */
  programado?: { valor: number; desde: Fecha };
  pendiente?: IdCambioConfiguracion;
}

/**
 * Un tamaño del catálogo «Tamaños de rifa» (A11): cantidad de boletos, cifras,
 * regla de sorteo, estado («Habilitado» o «Por validar») y fuente. Pasar un tamaño
 * a «Habilitado» pide motivo y segunda aprobación (`habilitar_tamano`).
 */
export interface TamanoConfigurado extends TamanoRifa {
  pendiente?: IdCambioConfiguracion;
  /** Rifas abiertas con este tamaño (para avisar antes de deshabilitarlo). */
  rifasAbiertas: number;
}

export interface CategoriaPremio {
  codigo: string;
  nombre: string;
  habilitada: boolean;
}

export type ValorMatriz = "si" | "proponer" | "ver" | "no";

export interface FilaMatrizPermisos {
  codigo: string;
  permiso: string;
  valores: Record<Rol, ValorMatriz>;
}

export interface PersonaConfigurada {
  clave: ClavePersona;
  nombre: string;
  rol: Rol;
  rolTexto: string;
  ultimoIngreso?: FechaHora;
  segundoPaso: "activo" | "inactivo";
}

export type ObjetoCambio =
  | { tipo: "ajuste"; clave: ClaveAjuste }
  | { tipo: "loteria"; loteria: Loteria; campo: "habilitada" | "dia" | "hora" }
  /** Habilitar (o volver a «Por validar») un tamaño de rifa: `habilitar_tamano`. */
  | { tipo: "tamano"; boletos: CantidadBoletos }
  /** A-14: reanudar las ventas (`nuevo` = false) pasa por doble aprobación; suspender es inmediato. */
  | { tipo: "ventas" };
/** En el servidor también piden dos personas: categorías, permisos, roles y los demás parámetros. */
export type ObjetoServidor = { tipo: "categoria" | "permiso" | "rol_persona" | "parametro" | "cambio_loteria" | "pais"; codigo: string };

export type EstadoCambio = "pendiente" | "aprobado" | "rechazado";

/**
 * Acciones con doble aprobación de A11: las comunes más «reanudar_ventas» (A-14).
 * Pedido a la sesión: sumar «reanudar_ventas» a `AccionDobleAprobacion` de comun.ts.
 */
export type AccionDobleDinero = AccionDobleAprobacion | "reanudar_ventas";
export type DobleAprobacionDinero = Omit<DobleAprobacion, "accion"> & { accion: AccionDobleDinero };
/** Número (porcentaje, límite), booleano (lotería habilitada), texto (día u hora, estado de un tamaño). */
export type ValorCambio = number | boolean | string;

export interface CambioConfiguracion {
  id: IdCambioConfiguracion;
  objeto: ObjetoCambio | ObjetoServidor;
  /** «Costo de la pasarela», «Lotería de Boyacá · Habilitada». */
  nombre: string;
  anterior: ValorCambio;
  nuevo: ValorCambio;
  vigenteDesde: Fecha;
  doble: DobleAprobacionDinero;
  /** «La pasarela nos avisó la nueva tarifa el 01/12/2026 (comunicado adjunto).» */
  comunicado?: { nombre: string; fecha: Fecha };
  /** Solo para comisión y pasarela: ejemplo con un rifador que vende $ 25.000.000. */
  efecto?: { vendido: Pesos; netoActual: Pesos; netoNuevo: Pesos };
  estado: EstadoCambio;
  comentario?: string;
}

export interface Configuracion {
  /** Sin fecha si nadie ha cambiado nada todavía. */
  vigenteDesde?: Fecha;
  loterias: LoteriaConfigurada[];
  /** Solo el servidor. */
  festivos?: FestivoDeLoteria[];
  ajustes: Ajuste[];
  /**
   * A-14 (RQ-125, RQ-064): interruptor general de ventas. Sale del parámetro
   * `ventas_suspendidas`; `pendiente` es la reanudación que espera la segunda aprobación.
   */
  ventas: {
    suspendidas: boolean;
    /** El servidor todavía no tiene cómo suspender todas las ventas a la vez. */
    sinInterruptor?: true;
    texto?: string;
    referencia?: string;
    cambio?: { quien: ClavePersona; cuando: FechaHora; motivo?: Motivo };
    pendiente?: IdCambioConfiguracion;
    /** Nadie más puede aprobar la reanudación. */
    aviso?: string;
  };
  /** Solo hay una persona que pueda aprobar cambios: lo que ella proponga no lo aprueba nadie. */
  faltaSegunda?: string;
  /** Sección «Tamaños de rifa» (cambio posterior al diseño aprobado). */
  tamanos: TamanoConfigurado[];
  categorias: { permitidas: CategoriaPremio[]; prohibidas: string[] };
  matriz: FilaMatrizPermisos[];
  roles: { rol: Rol; texto: string }[];
  equipo: PersonaConfigurada[];
  /** Cambios con doble aprobación: los que esperan la segunda y los ya decididos. */
  cambios: CambioConfiguracion[];
  /** «Quien aprobó una rifa no confirma su sorteo. Quien pide un desembolso no lo aprueba.» */
  reglasFijas: string[];
  /** Qué puede hacer la persona de la sesión en esta pantalla. */
  acciones: {
    proponer: true | Bloqueo;
    guardar: true | Bloqueo;
    /** Lo que se guarda (categorías, roles) también espera a otra persona. */
    guardarPideDos?: true;
    /** A-14: suspender ya (con motivo) y pedir la reanudación (doble aprobación). Opcionales mientras la API no los trae. */
    suspender?: true | Bloqueo;
    reanudar?: true | Bloqueo;
    /** Por cambio pendiente: aprobar o rechazar. */
    cambios: Record<IdCambioConfiguracion, { aprobar: true | Bloqueo; rechazar: true | Bloqueo }>;
  };
}

export interface EntradaProponerCambio {
  objeto: ObjetoCambio;
  nuevo: ValorCambio;
  vigenteDesde: Fecha;
  motivo: Motivo;
  comunicado?: { nombre: string; fecha: Fecha };
}

export interface EntradaAprobarCambio {
  /** Casilla obligatoria «Leí el comunicado de la pasarela.» */
  leido: true;
  comentario?: string;
}

/** Cambios que se guardan sin doble aprobación (categorías, permisos y personas), con motivo. */
export interface EntradaGuardarConfiguracion {
  categorias?: { codigo: string; habilitada: boolean }[];
  matriz?: { codigo: string; rol: Rol; valor: ValorMatriz }[];
  roles?: { clave: ClavePersona; rol: Rol }[];
  motivo: Motivo;
}

// ═════════════════════════════ A12 Fiscalización ═════════════════════════════

export type PestanaFiscalizacion = "rifas" | "ventas" | "resultados" | "derechos" | "bitacora";

export interface FiltroFiscalizacion {
  /** El periodo de la rifa (creación a sorteo) se cruza con el rango. Por omisión 01/10/2026 – 04/12/2026. */
  desde?: Fecha;
  hasta?: Fecha;
  loteria?: Loteria;
  estado?: EstadoRifa;
  rifador?: IdUsuario;
  /** «Buscar por id, rifa o número de autorización». */
  busqueda?: string;
  pagina?: number;
  porPagina?: number;
}

export interface ResumenFiscalizacion {
  al: FechaHora;
  rifasAutorizadas: number;
  ventas: Pesos;
  derechosPagados: Pesos;
  /** Rifas con resultado confirmado; cada una tiene su acta. */
  sorteosRealizados?: number;
}

export interface FilaFiscalRifa {
  rifa: RifaBreve;
  autorizacion: string;
  boletos: CantidadBoletos;
  vendidos: number;
  totalEmitido: Pesos;
  estado: EstadoRifa;
  /** A-10: cuántos números hay en cada estado de la norma. */
  numeros?: Record<EstadoNumero, number>;
}

export interface FilaFiscalVenta {
  rifa: RifaBreve;
  boletos: CantidadBoletos;
  vendidos: number;
  /** Recaudado en Clover. */
  valor: Pesos;
  /** Neto de la pasarela. */
  pasarela: Pesos;
  diferencia: Pesos;
  estado: EstadoConciliacion;
  /** «5 contracargos», «en revisión», «devolución en trámite». */
  nota?: string;
}

export interface FilaFiscalResultado {
  rifa: RifaBreve;
  premioMayor?: string;
  cifras: number;
  boletoGanador?: number;
  fuentes: 0 | 1 | 2;
  estado: EstadoRifa;
  actaDisponible: boolean;
}

export interface FilaFiscalDerechos {
  rifa: RifaBreve;
  totalEmitido: Pesos;
  derechos: Pesos;
  pagado?: Fecha;
  girado?: Fecha;
  comprobante: boolean;
}

export interface TotalesFiscales {
  rifas: number;
  valor?: Pesos;
  pasarela?: Pesos;
  diferencia?: Pesos;
  totalEmitido?: Pesos;
  derechos?: Pesos;
}

export interface TablaFiscal<T> {
  resumen: ResumenFiscalizacion;
  filas: Pagina<T>;
  /** Fila «Total de esta página» (Ventas y Derechos). */
  totalesPagina?: TotalesFiscales;
}

export type TipoComprobante =
  | "resolucion" | "poliza" | "factura" | "pago_derechos" | "giro_operador" | "reporte_previo"
  | "acta_resultado" | "acta_entrega" | "declaracion";

export const TEXTO_COMPROBANTE: Record<TipoComprobante, string> = {
  resolucion: "Resolución de autorización",
  poliza: "Póliza del premio",
  factura: "Factura del premio",
  pago_derechos: "Comprobante de pago de derechos",
  giro_operador: "Comprobante de giro al operador",
  reporte_previo: "Reporte previo al sorteo",
  acta_resultado: "Acta del resultado",
  acta_entrega: "Acta de entrega",
  declaracion: "Declaración juramentada del ganador",
};

export interface ComprobanteFiscal {
  rifa: IdRifa;
  tipo: TipoComprobante;
  /** Sin fecha ni disponible: «Este comprobante todavía no existe. Aparece cuando se complete el paso.» */
  fecha?: Fecha;
  disponible: boolean;
  /** Hay constancia (fecha, número) pero ningún archivo que bajar. */
  sinArchivo?: true;
  paginas?: number;
  /** Línea Mono del visor: «Lotería de Medellín · 27/11/2026 23:00 · Premio mayor 5381 · Boleto ganador N.º 0381». */
  descripcion?: string;
  /** Pie del visor: «Fuentes: publicación oficial de la Lotería de Medellín y segunda fuente registrada el …». */
  fuentes?: string;
}

export interface FichaFiscal {
  rifa: RifaBreve;
  nit: string;
  estado: EstadoRifa;
  /** «Verificada por Clover»: la rifa no tiene autorización de una entidad. */
  verificada?: boolean;
  /** Los premios de un combo, con su entrega. */
  premios?: { orden: number; nombre: string; valor: Pesos; entrega?: string }[];
  legales: {
    autorizacion: string;
    precio: Pesos;
    boletos: CantidadBoletos;
    totalEmitido: Pesos;
    premio: Pesos;
    /** 43.96 → «43,96 % del total emitido». */
    premioPorcentaje: number;
    polizaHasta?: Fecha;
  };
  ventas: { vendidos: number; recaudado: Pesos; pasarela: Pesos; estado: EstadoConciliacion };
  resultado?: ResultadoVisible & { boleto: number };
  entrega?: { acta?: Fecha; declaracion?: Fecha; cerrada?: FechaHora };
  derechos: DerechosPagados;
  liquidacion?: { vendido: Pesos; comisionPorcentaje: number; comision: Pesos; pasarelaPorcentaje: number; pasarela: Pesos; neto: Pesos };
  desembolso?: { estado: EstadoDesembolso; aprobaciones: 0 | 1 | 2 };
  comprobantes: ComprobanteFiscal[];
  /** A-10: cuántos números hay en cada estado de la norma. */
  numeros?: Record<EstadoNumero, number>;
  /** A-05: ganador con su registro (documento con 4 dígitos, sin dirección). */
  ganador?: { usuario: UsuarioBreve; datos?: DatosComprador };
}

export type ReporteFiscal = PestanaFiscalizacion | "ficha" | "sorteos" | "sellos" | "transmisiones";

export interface EntradaExportarFiscal {
  reporte: ReporteFiscal;
  formato: FormatoExportacion;
  desde: Fecha;
  hasta: Fecha;
  /** Casilla «Aplicar los filtros actuales». */
  filtros?: Omit<FiltroFiscalizacion, "desde" | "hasta" | "pagina" | "porPagina">;
  /** Reporte «bitacora»: los filtros de la pestaña Bitácora (código de usuario, eventos, tipos…). */
  filtrosBitacora?: Omit<FiltroBitacoraTabla, "desde" | "hasta" | "pagina" | "porPagina">;
  /** Para «ficha». */
  rifa?: IdRifa;
}

// ═════════════════════════════ Interfaz del repositorio ═════════════════════════════

// ═════════════════════════════ Transparencia del sorteo (TA3 y TA4) ═════════════════════════════
//
// Fuente: diseno/sorteo (mesas TA3a–b y TA4a–c) y docs/coljuegos/PLAN-transparencia.md §1 y §4.
// Por decisión del usuario rige UNA sola ancla: OpenTimestamps sobre Bitcoin (el diseño dibuja
// dos). La segunda no se modela hasta que exista.

/** Ancla del sello. Solo una por ahora (decisión del usuario). */
export type AnclaSello = "opentimestamps";
export const TEXTO_ANCLA: Record<AnclaSello, string> = { opentimestamps: "Bitcoin (OpenTimestamps)" };

/** Estado de un lote de sellado (lotes de 5 minutos con árbol de Merkle). */
export type EstadoLote = "en_cola" | "esperando_bloque" | "sellado" | "falla";
export const ETIQUETA_LOTE: Record<EstadoLote, Etiqueta> = {
  en_cola: { texto: "En cola", tono: "neutra" },
  esperando_bloque: { texto: "Esperando bloque", tono: "pendiente" },
  sellado: { texto: "Sellado", tono: "exito" },
  falla: { texto: "Falla", tono: "alerta" },
};

export type PestanaSellado = "lotes" | "falla" | "sellados";

export interface FiltroSellado {
  pestana?: PestanaSellado;
  busqueda?: string;
  pagina?: number;
  porPagina?: number;
}

export interface FilaLote {
  /** «L-0951». */
  id: string;
  desde: FechaHora;
  hasta: FechaHora;
  boletos: number;
  rifas: number;
  estado: EstadoLote;
  ancla: AnclaSello;
  /** Altura del bloque de Bitcoin, cuando la prueba .ots está completa. */
  bloque?: number;
  intentos: number;
  maxIntentos: number;
  /** Próximo reintento automático (lotes con falla). */
  proximo?: FechaHora;
  /** Último error (lotes con falla). */
  error?: string;
  /** Lote marcado para revisión por una persona. */
  enRevision?: boolean;
}

export interface IntentoLote {
  numero: number;
  cuando: FechaHora;
  resultado: string;
  ok: boolean;
  /** Persona que lo pidió a mano (los automáticos no la tienen). */
  quien?: ClavePersona;
}

export interface PasoLote {
  texto: string;
  cuando?: FechaHora;
  detalle?: string;
  hecho: boolean;
}

export interface DetalleLote extends FilaLote {
  /** Raíz del árbol de Merkle (64 hexadecimales). */
  raiz: string;
  pasos: PasoLote[];
  calendarios: { respondieron: number; total: number };
  /** Cuántos boletos trae el lote y cuántos pasaron la comprobación al abrirlo. Sin ella no se dice que son válidos. */
  comprobados?: { boletos: number; validos: number };
  proximaRevision?: FechaHora;
  listaIntentos: IntentoLote[];
  /** Boletos del lote agrupados por rifa (solo en lotes pequeños o con falla). */
  boletosPorRifa: { rifa: { id: IdRifa; nombre: string; boletos?: CantidadBoletos }; numeros: number[] }[];
  /** Espera entre reintentos automáticos, en minutos, y aviso si pasan N horas sin sello. */
  esperaMinutos: number[];
  avisoHoras: number;
  revision?: { quien: ClavePersona; cuando: FechaHora; motivo: Motivo };
  acciones: { reintentar: true | Bloqueo; marcarRevision: true | Bloqueo };
}

export interface ColaSellado {
  resumen: {
    /** Hoy (día de la historia). */
    hoySellados: number;
    enCamino: number;
    conFalla: number;
    pestanas: Record<PestanaSellado, number | null>;
  };
  ancla: AnclaSello;
  filas: Pagina<FilaLote>;
}

// ── TA4 · autoridad, solo lectura ──

export type TipoSorteoFiscal = "aleatorio" | "loteria";
export type PestanaSorteosFiscal = "aleatorio" | "loteria" | "reprogramados";
export type ResultadoSorteoFiscal = "ganador_vendido" | "sin_vender" | "por_confirmar";
export const TEXTO_RESULTADO_SORTEO: Record<ResultadoSorteoFiscal, string> = {
  ganador_vendido: "Ganador vendido",
  sin_vender: "Sin vender · reprogramar",
  por_confirmar: "Por confirmar",
};

export interface RifaSorteo {
  id: IdRifa;
  nombre: string;
  rifador: string;
  boletos: CantidadBoletos;
  autorizacion?: string;
}

export interface FilaSorteoFiscal {
  rifa: RifaSorteo;
  tipo: TipoSorteoFiscal;
  fecha: FechaHora;
  /** Número ganador con todas sus cifras. */
  numero?: string;
  /** Hash de la transacción (número aleatorio) o premio mayor (lotería). */
  transaccion?: string;
  premioMayor?: string;
  resultado: ResultadoSorteoFiscal;
  reprogramado: boolean;
  /** Momento del sorteo cuando no ha terminado («Programado», «En curso», «Resultado recibido»). */
  momento?: string;
  /** Cuándo se juega otra vez, si salió un número sin vender. */
  nuevaFecha?: FechaHora;
}

export interface DetalleSorteoFiscal extends FilaSorteoFiscal {
  /** Comprobación hecha en el momento (queda en la bitácora como consulta). */
  comprobacion: { cuando: FechaHora; coincide: boolean; texto: string };
  fechaHora?: FechaHora;
  /** «…127 31508»: el número aleatorio completo abreviado y las cifras que usa la rifa. */
  numeroCompleto?: string;
  horaAutorizada: FechaHora;
  solicitud?: FechaHora;
  vendidos: { cantidad: number; huella: string };
  contrato?: string;
  auditoria?: string;
  fuentes?: string;
  acta: { firmadaPor: ClavePersona[]; fecha?: FechaHora };
  /** Solo con lotería: cuál, y cuándo se registró la segunda publicación. */
  loteria?: Loteria;
  segundaFuente?: FechaHora;
  /** Cuándo se cerró la lista de vendidos y cuándo se vendió el boleto ganador (número aleatorio). */
  listaCerrada?: FechaHora;
  ganadorVendido?: Fecha;
  /** Aviso a los compradores de que el sorteo se repite. */
  avisado?: FechaHora;
  enlaces: { texto: string; ruta: string }[];
}

export type EstadoSelloFiscal = "confirmado" | "pendiente" | "demorado";
export const ETIQUETA_SELLO: Record<EstadoSelloFiscal, Etiqueta> = {
  confirmado: { texto: "Confirmado", tono: "exito" },
  pendiente: { texto: "Pendiente", tono: "pendiente" },
  demorado: { texto: "Demorado", tono: "alerta" },
};

export interface FilaSelloFiscal {
  boleto: number;
  rifa: { id: IdRifa; nombre: string; boletos: CantidadBoletos };
  /** SHA-256 del boleto (64 hexadecimales; la tabla muestra «a3f9…5e2b»). */
  huella: string;
  bloque?: number;
  sellado?: FechaHora;
  estado: EstadoSelloFiscal;
  lote: string;
}

/** Tabla «boletos en blockchain» de §15.2.11 (todos sus campos). */
export interface RegistroBlockchain {
  idBlockchain: string;
  fechaFirmaBlockchain?: FechaHora;
  registroAnchor: string;
  idAnchor?: string;
  estadoAnchor: "confirmado" | "pendiente" | "fallido";
  rutaPdf?: string;
  hashPdf: string;
  alturaBlock?: number;
  rutaOts?: string;
  hashOts?: string;
  firma: string;
}

export interface DetalleSelloFiscal extends FilaSelloFiscal {
  /** «Laura R.»: nombre y la inicial del apellido. */
  titular: string;
  /** La huella recalculada con los datos del boleto coincide con la sellada. */
  coincide: boolean;
  comprobado: FechaHora;
  registro: RegistroBlockchain;
}

export interface FiltroTransparencia {
  busqueda?: string;
  pagina?: number;
  porPagina?: number;
}

export interface FilaTransmision {
  rifa: RifaSorteo;
  horaAutorizada: FechaHora;
  alAire: { desde: FechaHora; hasta: FechaHora };
  /** Faltan si nadie contó a quienes la vieron. */
  unicos?: number;
  fallas: { cantidad: number; segundos?: number };
}

export interface DetalleTransmision extends FilaTransmision {
  grabacion: { duracion: string; huella: string };
  destinos: string[];
  pico?: number;
  dispositivos: { nombre: string; porcentaje: number }[];
  ubicaciones: { nombre: string; porcentaje: number }[];
  fallasLista: { cuando: FechaHora; texto: string }[];
  nota: string;
}

export interface TablaTransparencia<T> {
  resumen: { boletos?: number; sellados?: number; enCamino?: number; aleatorio?: number; loteria?: number; reprogramados?: number; periodo?: string };
  filas: Pagina<T>;
}

type R<T> = Promise<Resultado<T>>;

export interface RepositorioDinero {
  // ── A7 Finanzas · lecturas (permiso finanzas.ver)
  colaFinanzas(token: string, filtro: FiltroFinanzas): R<ColaFinanzas>;
  /** Por movimiento (MV-004812) o, si aún no se pidió, por rifa (RF-00146). */
  detalleDesembolso(token: string, id: IdMovimiento | IdRifa): R<DetalleDesembolso>;
  detalleConciliacion(token: string, rifa: IdRifa): R<DetalleConciliacion>;
  detalleDerechos(token: string, rifa: IdRifa): R<DetalleDerechos>;
  detalleDevolucion(token: string, id: IdMovimiento): R<DetalleDevolucion>;
  detalleContracargo(token: string, id: IdMovimiento): R<DetalleContracargo>;
  /** «Descargar corte de la pasarela» (CSV). Queda en la bitácora. */
  descargarCortePasarela(token: string): R<ArchivoExportado>;
  /** «Exportar partidas» de una conciliación (CSV). Queda en la bitácora. */
  exportarPartidas(token: string, rifa: IdRifa): R<ArchivoExportado>;

  // ── A7 Finanzas · escrituras
  /** Solo con la entrega cerrada (permiso finanzas.pedir). */
  pedirDesembolso(token: string, rifa: IdRifa): R<FilaDesembolso>;
  /** Quien lo pidió no lo aprueba; más de $ 20.000.000 pide dos personas distintas. */
  aprobarDesembolso(token: string, id: IdMovimiento, entrada: EntradaAprobarDesembolso): R<FilaDesembolso>;
  retenerDesembolso(token: string, id: IdMovimiento, motivo: Motivo): R<FilaDesembolso>;
  liberarDesembolso(token: string, id: IdMovimiento, motivo: Motivo): R<FilaDesembolso>;
  pedirDevolucion(token: string, entrada: EntradaPedirDevolucion): R<FilaDevolucion>;
  /** Toda devolución pide doble aprobación; quien la pidió no la aprueba. */
  aprobarDevolucion(token: string, id: IdMovimiento, motivo: Motivo): R<FilaDevolucion>;
  retenerDevolucion(token: string, id: IdMovimiento, motivo: Motivo): R<FilaDevolucion>;
  anularBoleto(token: string, rifa: IdRifa, partida: IdMovimiento, motivo: Motivo): R<Partida>;
  marcarPartidaExplicada(token: string, rifa: IdRifa, partida: IdMovimiento, motivo: Motivo): R<Partida>;
  conciliarRifa(token: string, rifa: IdRifa): R<FilaConciliacion>;
  pedirSaldoDerechos(token: string, rifa: IdRifa, motivo: Motivo): R<FilaDerechos>;
  verificarPagoDerechos(token: string, rifa: IdRifa): R<FilaDerechos>;
  responderContracargo(token: string, id: IdMovimiento, evidencias: CodigoEvidencia[]): R<FilaContracargo>;
  aceptarContracargo(token: string, id: IdMovimiento, motivo: Motivo): R<FilaContracargo>;

  // ── A8 Entregas (entregas.ver · entregas.cerrar)
  colaEntregas(token: string, filtro: FiltroEntregas): R<ColaEntregas>;
  /** `premio`: cuál de los premios de un combo; sin él, el más urgente. */
  detalleEntrega(token: string, rifa: IdRifa, premio?: string): R<DetalleEntrega>;
  /** La rifa pasa a «Premio entregado» y el desembolso queda listo para pedirse en A7. */
  cerrarEntrega(token: string, rifa: IdRifa, entrada: EntradaCerrarEntrega, premio?: string): R<{ fila: FilaEntrega; sinMarcar: CodigoRevisionEntrega[] }>;
  pedirCorreccion(token: string, rifa: IdRifa, motivo: Motivo, premio?: string): R<FilaEntrega>;
  abrirCasoIncumplimiento(token: string, rifa: IdRifa, motivo: Motivo, premio?: string): R<FilaCaso>;
  escribirAlRifador(token: string, rifa: IdRifa, mensaje: string, premio?: string): R<undefined>;

  // ── A9 Reclamos y fraude (reclamos.ver · reclamos.resolver · reclamos.bloquear)
  colaReclamos(token: string, filtro: FiltroReclamos): R<ColaReclamos>;
  detalleCaso(token: string, id: IdCaso): R<DetalleCaso>;
  resolverCaso(token: string, id: IdCaso, entrada: EntradaResolverCaso): R<FilaCaso>;
  escalarCaso(token: string, id: IdCaso, a: "finanzas" | "cumplimiento", nota?: string): R<FilaCaso>;
  reasignarCaso(token: string, id: IdCaso, a: ClavePersona): R<FilaCaso>;
  /** Decide sobre una alerta de fraude. La sugerencia del asistente nunca se aplica sola. */
  decidirAlerta(token: string, id: IdCaso, entrada: EntradaDecidirAlerta): R<FilaCaso>;
  resolverBloqueoChat(token: string, id: IdCaso, entrada: EntradaResolverBloqueo): R<FilaCaso>;
  /** «Deshacer» de «Cuenta bloqueada»: levanta el bloqueo con motivo. */
  levantarBloqueoCuenta(token: string, usuario: IdUsuario, motivo: Motivo): R<undefined>;
  abrirCaso(token: string, entrada: EntradaAbrirCaso): R<FilaCaso>;

  // ── A10 Bitácora (bitacora.ver o fiscalizacion.ver · bitacora.exportar). Solo lectura.
  bitacoraTabla(token: string, filtro: FiltroBitacoraTabla): R<TablaBitacora>;
  registroBitacora(token: string, id: string): R<DetalleRegistroBitacora>;
  /** Devuelve el archivo y deja «Exportó la bitácora» con rango y filtros. */
  exportarBitacora(token: string, entrada: EntradaExportarBitacora): R<ArchivoExportado>;

  // ── A11 Configuración (configuracion.ver · configuracion.editar · configuracion.aprobar)
  configuracion(token: string): R<Configuracion>;
  /**
   * Catálogo de tamaños de rifa (lo leen también A4 y A6). Permiso: configuracion.ver,
   * rifas.ver o sorteos.ver; la autoridad también puede leerlo (fiscalizacion.ver).
   */
  tamanosRifa(token: string): R<TamanoConfigurado[]>;
  /** Porcentajes, límites, loterías y tamaños de rifa: queda pendiente de segunda aprobación. */
  proponerCambioConfiguracion(token: string, entrada: EntradaProponerCambio): R<CambioConfiguracion>;
  aprobarCambioConfiguracion(token: string, id: IdCambioConfiguracion, entrada: EntradaAprobarCambio): R<CambioConfiguracion>;
  rechazarCambioConfiguracion(token: string, id: IdCambioConfiguracion, motivo: Motivo): R<CambioConfiguracion>;
  /**
   * A-14: suspende ya todas las ventas (con motivo; queda en la bitácora). Reanudar se pide
   * con `proponerCambioConfiguracion({ objeto: { tipo: "ventas" }, nuevo: false, … })` y
   * lo aprueba otra persona con `aprobarCambioConfiguracion`.
   */
  suspenderVentas(token: string, motivo: Motivo): R<undefined>;
  /** Categorías, permisos y personas: con motivo, sin doble aprobación. */
  guardarConfiguracion(token: string, entrada: EntradaGuardarConfiguracion): R<{ cambios: number }>;

  // ── A12 Fiscalización (fiscalizacion.ver · fiscalizacion.exportar). Solo lectura.
  resumenFiscalizacion(token: string): R<ResumenFiscalizacion>;
  fiscalRifas(token: string, filtro: FiltroFiscalizacion): R<TablaFiscal<FilaFiscalRifa>>;
  fiscalVentas(token: string, filtro: FiltroFiscalizacion): R<TablaFiscal<FilaFiscalVenta>>;
  fiscalResultados(token: string, filtro: FiltroFiscalizacion): R<TablaFiscal<FilaFiscalResultado>>;
  fiscalDerechos(token: string, filtro: FiltroFiscalizacion): R<TablaFiscal<FilaFiscalDerechos>>;
  /** Ficha de una rifa (panel lateral). Queda en la bitácora como consulta. */
  fichaFiscal(token: string, rifa: IdRifa): R<FichaFiscal>;
  /** Abre un comprobante. Queda en la bitácora como consulta. */
  comprobanteFiscal(token: string, rifa: IdRifa, tipo: TipoComprobante): R<ComprobanteFiscal>;
  /** «Descargar PDF» del visor. También queda en la bitácora como consulta. */
  descargarComprobante(token: string, rifa: IdRifa, tipo: TipoComprobante): R<ArchivoExportado>;
  exportarFiscalizacion(token: string, entrada: EntradaExportarFiscal): R<ArchivoExportado>;

  // ── TA3 · Cola de sellado (sellado.ver · sellado.reintentar)
  colaSellado(token: string, filtro: FiltroSellado): R<ColaSellado>;
  detalleLote(token: string, id: string): R<DetalleLote>;
  /** Reintenta ya un lote con falla (o atascado). Queda en la bitácora. */
  reintentarLote(token: string, id: string): R<FilaLote>;
  /** «Marcar para revisión», con motivo. Queda en la bitácora. */
  marcarLoteRevision(token: string, id: string, motivo: Motivo): R<FilaLote>;

  // ── TA4 · Autoridad, solo lectura (fiscalizacion.ver; exporta con exportarFiscalizacion)
  fiscalSorteos(token: string, filtro: FiltroTransparencia & { pestana?: PestanaSorteosFiscal }): R<TablaTransparencia<FilaSorteoFiscal>>;
  /** Comprueba el sorteo contra la cadena en el momento; queda en la bitácora como consulta. */
  detalleSorteoFiscal(token: string, rifa: IdRifa): R<DetalleSorteoFiscal>;
  fiscalSellos(token: string, filtro: FiltroTransparencia): R<TablaTransparencia<FilaSelloFiscal>>;
  /** Registro §15.2.11 de un boleto con la comprobación de su huella; queda en la bitácora como consulta. */
  detalleSelloFiscal(token: string, rifa: IdRifa, boleto: number): R<DetalleSelloFiscal>;
  fiscalTransmisiones(token: string, filtro: FiltroTransparencia): R<TablaTransparencia<FilaTransmision>>;
  detalleTransmision(token: string, rifa: IdRifa): R<DetalleTransmision>;
}
