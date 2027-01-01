/**
 * Clover · Panel · tipos comunes a las 16 pantallas.
 *
 * Fuente: diseno/panel/COMUN.md (manda la §11). Los tipos propios de cada grupo
 * viven en operacion.ts (A1–A6), dinero.ts (A7–A12) y moderacion.ts (A13–A16).
 *
 * Convenciones:
 * - Dinero en pesos colombianos, entero, sin decimales (`Pesos`).
 * - Fechas y horas en ISO 8601 con zona de Bogotá: "2026-12-04T10:42:00-05:00".
 * - Ids con su prefijo: RF-00142, US-100214, CS-0001, RAD-2026-00001, MV-000001,
 *   VD-00001, RP-00001. Se guardan como texto, tal cual se muestran.
 * - Los textos de interfaz no viven aquí: aquí solo hay datos y códigos.
 */

export type Pesos = number;
/** ISO 8601 con zona, por ejemplo "2026-12-04T10:42:00-05:00". */
export type FechaHora = string;
/** Solo fecha, "2026-12-04". */
export type Fecha = string;

export type IdRifa = `RF-${string}`;
export type IdUsuario = `US-${string}`;
export type IdCaso = `CS-${string}`;
export type IdRadicado = `RAD-${string}`;
export type IdMovimiento = `MV-${string}`;
export type IdVideo = `VD-${string}`;
export type IdReporte = `RP-${string}`;

/** Pantallas del panel. A1 es el ingreso y no está en el menú. */
export type Pantalla =
  | "A1" | "A2" | "A3" | "A4" | "A5" | "A6" | "A7" | "A8"
  | "A9" | "A10" | "A11" | "A12" | "A13" | "A14" | "A15" | "A16"
  /** Lo nuevo de 2026: revisión automática, respaldos, regalos, juego responsable y en vivo. */
  | "RV" | "RC" | "RG" | "JR" | "EV";

/** Pantallas que son una cola con pendientes (llevan número en el menú). */
export type PantallaCola = "A3" | "A4" | "A5" | "A6" | "A7" | "A8" | "A9" | "A13" | "A14" | "A15" | "A16";

// ───────────────────────────── Equipo, roles y sesión ─────────────────────────────

export type ClavePersona = "agomez" | "jtorres" | "crios" | "smejia" | "vortiz" | "dcardenas" | "fiscal.01";

export type Rol =
  | "operaciones"
  | "finanzas"
  | "moderacion"
  | "cumplimiento"
  | "superadministrador"
  | "fiscalizacion";

export interface Persona {
  clave: ClavePersona;
  nombre: string;
  iniciales: string;
  rol: Rol;
  /** Como se muestra al pie del menú: «Operaciones», «Fiscalización · solo lectura». */
  rolTexto: string;
}

/**
 * Permisos por acción. El rol de fiscalización solo tiene `fiscalizacion.ver` y
 * `fiscalizacion.exportar`; lo que no puede hacer no se le muestra.
 */
export type Permiso =
  | "tablero.ver"
  | "perfiles.ver" | "perfiles.decidir"
  | "rifas.ver" | "rifas.decidir" | "rifas.reabrir"
  | "autorizaciones.ver" | "autorizaciones.tramitar"
  | "sorteos.ver" | "sorteos.capturar" | "sorteos.confirmar" | "sorteos.corregir"
  /** Transparencia del sorteo (TA1–TA3): armar con doble control y firmar el acta; nunca pedir el número. */
  | "sorteos.armar" | "sorteos.firmar_acta"
  | "transmision.ver" | "transmision.operar"
  | "sellado.ver" | "sellado.reintentar"
  | "finanzas.ver" | "finanzas.pedir" | "finanzas.aprobar" | "finanzas.devolver"
  | "entregas.ver" | "entregas.cerrar"
  | "reclamos.ver" | "reclamos.resolver" | "reclamos.bloquear"
  | "bitacora.ver" | "bitacora.exportar"
  | "configuracion.ver" | "configuracion.proponer" | "configuracion.editar" | "configuracion.aprobar"
  | "fiscalizacion.ver" | "fiscalizacion.exportar"
  | "videos.ver" | "videos.decidir"
  | "reportes.ver" | "reportes.sancionar"
  | "sanciones.ver" | "sanciones.decidir" | "sanciones.expulsar"
  | "asistente.ver" | "asistente.corregir"
  /** Lo nuevo del servidor: quién lo tiene lo dice la API (con los datos de ejemplo nadie, y esas secciones no salen; salvo el orden de Descubrir). */
  | "revision.ver" | "revision.apagar" | "revision.encender" | "revision.muestrear"
  | "respaldos.ver" | "respaldos.gestionar" | "respaldos.aprobar" | "respaldos.pagar"
  | "regalos.ver" | "regalos.gestionar"
  | "juego.ver" | "juego.gestionar"
  | "en_vivo.ver" | "en_vivo.cortar"
  | "descubrir.ver" | "descubrir.proponer" | "descubrir.aprobar"
  | "piloto.ver" | "piloto.invitar"
  | "cuentas.confirmar" | "fotos.decidir"
  | "avisos.rebotes" | "ensayo.herramientas" | "ensayo.reloj";

export type Entorno = "produccion" | "ensayo";

export interface Sesion {
  persona: Persona;
  permisos: Permiso[];
  entorno: Entorno;
  /** Instante de la historia: viernes 04/12/2026 10:42 en los datos de ejemplo. */
  ahora: FechaHora;
  /** Con la API, quién radica hoy según el servidor; `null` si no se pudo saber. Con los datos de ejemplo no viene. */
  operador?: ModoOperador | "sin_operador" | null;
}

// ───────────────────────────── Vocabulario común ─────────────────────────────

/** Tono de una etiqueta; se pinta con `cl-etiqueta--{tono}` (CONSTRUIR §4). */
export type TonoEtiqueta = "alerta" | "pendiente" | "neutra" | "activa" | "exito" | "ganador";

export interface Etiqueta {
  texto: string;
  tono: TonoEtiqueta;
}

export type EstadoRifa =
  | "borrador"
  | "en_revision"
  | "devuelta"
  | "rechazada"
  | "aprobada"
  | "radicada"
  | "autorizada"
  | "en_venta"
  | "ventas_cerradas"
  | "sorteo_por_confirmar"
  | "sorteada"
  | "premio_entregado"
  | "liquidada"
  | "suspendida"
  /** Cancelada con devolución a los compradores (en venta, con ventas cerradas o con ganador no vendido). */
  | "cancelada";

export const LOTERIAS = ["medellin", "manizales", "bogota", "boyaca", "tolima", "huila"] as const;
export type Loteria = (typeof LOTERIAS)[number];
export type ModoOperador = "simulado" | "aliado" | "propio";
export type Riesgo = "alto" | "medio" | "bajo";
/**
 * Cantidad de boletos de una rifa. Ya no es una lista fija: sale del catálogo de
 * tamaños de A11 (`TamanoRifa`). Ver reglas/tamano.ts.
 */
export type CantidadBoletos = number;

export type EstadoTamano = "habilitado" | "por_validar";

/** Un tamaño del catálogo de A11. Pasar a «habilitado» pide motivo y segunda aprobación. */
export interface TamanoRifa {
  boletos: CantidadBoletos;
  /** Cifras del número de boleto (2 para 100, 5 para 100.000). */
  cifras: number;
  /** Regla de sorteo en una frase: «Las 3 últimas cifras del premio mayor». */
  regla: string;
  estado: EstadoTamano;
  /** De dónde sale la regla: «Reglamento de rifas», «Propuesta de Clover, por validar con la autoridad». */
  fuente: string;
}

/** Resultado de un premio mayor tal como se captura en A6: número de 4 cifras y serie de 3. */
export interface PremioMayor {
  numero: string;
  serie: string;
}

// ───────────────────────────── Entidades compartidas ─────────────────────────────

/** Lo mínimo de una rifa que cualquier pantalla puede mostrar. */
export interface Rifa {
  id: IdRifa;
  nombre: string;
  rifadorId: IdUsuario;
  rifador: string;
  boletos: CantidadBoletos;
  precio: Pesos;
  premio: Pesos;
  loteria: Loteria;
  sorteo: FechaHora;
  estado: EstadoRifa;
  vendidos: number;
  /** «Res. 0000 de 2026» cuando ya está autorizada. */
  autorizacion?: string;
  /** Cómo se elige al ganador: con la lotería (`loteria`) o con número aleatorio (transparencia, TA1). */
  tipoSorteo?: "loteria" | "aleatorio";
  creada?: FechaHora;
  /**
   * Resultado confirmado del sorteo. Lo escribe A6 (operación) al confirmar; lo leen
   * A8 (entregas), A12 (resultados) y el tablero.
   */
  resultado?: ResultadoSorteo;
}

export interface ResultadoSorteo {
  premioMayor: PremioMayor;
  /** Número ganador con todas sus cifras (regla del tamaño). */
  numero: string;
  confirmado: FechaHora;
  confirmadoPor: ClavePersona;
  /** Comprador dueño del boleto ganador; vacío si el número no se vendió. */
  ganadorId?: IdUsuario;
}

export type TipoUsuario = "comprador" | "rifador" | "comprador_y_rifador";
export type EstadoUsuario = "activo" | "en_verificacion" | "advertido" | "suspendido" | "expulsado";

export interface Usuario {
  id: IdUsuario;
  alias: string;
  /** Vacío cuando el usuario no ha dado su nombre (compras.ya, rifas.rapidas). */
  nombre?: string;
  tipo: TipoUsuario;
  estado: EstadoUsuario;
  ciudad?: string;
  desde?: Fecha;
  verificado?: boolean;
}

// ───────────────────────────── Reglas visibles del panel ─────────────────────────────

/** Bloque «Sugerencia del asistente». Nunca es una decisión tomada. */
export interface Sugerencia {
  /** Acción sugerida, en infinitivo: «Rechazar», «Devolver al rifador». */
  accion: string;
  motivo: string;
  /** 0 a 100; se muestra en Mono con «%». */
  confianza: number;
  senales?: string[];
  /** Modelo que la produjo y cuándo, si la pantalla lo muestra. */
  modelo?: string;
  cuando?: FechaHora;
}

/** Opción de una lista de motivos. Se completa siempre con texto libre. */
export interface OpcionMotivo {
  codigo: string;
  texto: string;
}

export interface Motivo {
  codigo: string;
  /** Texto libre obligatorio (mínimo 10 caracteres, ver reglas/motivo.ts). */
  detalle: string;
}

/** Quién hizo algo en el historial o la bitácora. */
export type Actor =
  | { tipo: "persona"; clave: ClavePersona }
  | { tipo: "usuario"; id: IdUsuario }
  | { tipo: "asistente" }
  | { tipo: "sistema" }
  /** Una regla automática del sistema («Regla: premio ≥ 30 %»). */
  | { tipo: "regla"; nombre: string }
  /** Alguien de fuera: «Proveedor de identidad», «Pasarela», «Operador aliado», «La autoridad». */
  | { tipo: "externo"; nombre: string };

export interface EventoHistorial {
  cuando: FechaHora;
  actor: Actor;
  /** Frase corta en pasado: «Aprobó el perfil», «Pidió el desembolso». */
  accion: string;
  detalle?: string;
}

export interface Aprobacion {
  quien: ClavePersona;
  cuando: FechaHora;
}

/**
 * Doble aprobación: la primera persona pide con motivo; una segunda persona,
 * distinta y con permiso, confirma. «Aprobación 1 de 2 · Camila Ríos ·
 * 04/12/2026 09:15 · Falta la segunda aprobación».
 */
export interface DobleAprobacion {
  accion: AccionDobleAprobacion;
  motivo: Motivo;
  primera: Aprobacion;
  segunda?: Aprobacion;
  /** Si la segunda persona la rechaza, queda aquí con su motivo. */
  rechazo?: Aprobacion & { motivo: Motivo };
}

export type AccionDobleAprobacion =
  | "devolver_dinero"
  | "reabrir_rifa"
  | "corregir_resultado"
  | "desembolso_mayor"
  | "cambiar_porcentajes"
  | "cambiar_loterias"
  | "habilitar_tamano"
  | "levantar_expulsion"
  | "reanudar_ventas"
  | "expulsar_usuario"
  | "advertir_usuario";

/** Umbral de los desembolsos que piden doble aprobación (COMUN §8.3). */
export const UMBRAL_DESEMBOLSO_DOBLE: Pesos = 20_000_000;

// ───────────────────────────── Colas y resultados ─────────────────────────────

export interface FiltroCola {
  busqueda?: string;
  /** Pestaña de estado de la cola, con el código que defina cada pantalla. */
  pestana?: string;
  /** Chips activos, con los códigos que defina cada pantalla. */
  chips?: string[];
  pagina?: number;
  porPagina?: number;
}

export interface Pagina<T> {
  elementos: T[];
  total: number;
  pagina: number;
  porPagina: number;
}

export type CodigoError =
  | "motivo_requerido"
  | "misma_persona"
  | "separacion_funciones"
  | "sin_permiso"
  | "solo_lectura"
  | "estado_invalido"
  | "no_encontrado"
  | "codigo_invalido"
  | "cuenta_bloqueada"
  | "credenciales"
  /** Un dato mal escrito: premio mayor con mal formato, radicado incompleto. */
  | "dato_invalido"
  | "red";

export type Resultado<T = undefined> =
  | { ok: true; valor: T; /** Texto del aviso de éxito: «Perfil aprobado. Queda en la bitácora.» */ mensaje: string }
  | { ok: false; error: CodigoError; mensaje: string; /** El campo que el servidor señaló: el mensaje va junto a él. */ campo?: string };

/** Pendientes por cola, para el menú lateral y el tablero. */
export type Pendientes = Record<PantallaCola, number> & {
  /** En vivo: cuántos están al aire. No es una cola: sale en el menú y no en el tablero. */
  EV?: number;
};

// ───────────────────────────── Parámetros (plazos y porcentajes) ─────────────────────────────

/**
 * Un parámetro de la operación, igual que `GET /parametros` de la API: ningún plazo ni
 * porcentaje se escribe a mano en las pantallas; se leen de aquí con `repo.parametros()`.
 * Porcentajes en puntos básicos (`_pb`: 100 = 1 %).
 */
export interface Parametro {
  clave: string;
  valor: number | string | boolean | string[];
  fuente: "ley" | "supuesto";
  /** Cómo se muestra: «1 día hábil antes», «1 %». */
  texto?: string;
  /** Norma que lo respalda: «Coljuegos 2025 §2, pp. 20–21». */
  referencia?: string;
  /** Último cambio (por ejemplo, quién suspendió las ventas, cuándo y por qué). */
  cambio?: { quien: ClavePersona; cuando: FechaHora; motivo?: Motivo };
}

export type Parametros = Record<string, Parametro>;

/** Festivo de Colombia (`GET /calendario/festivos`). */
export interface Festivo {
  fecha: Fecha;
  nombre: string;
}
