/**
 * Clover · Panel · grupo «Operación» (A1 a A6).
 *
 * Fuente: diseno/panel/g1.md y los fragmentos aprobados fuente/A01*.html … A06*.html
 * (manda COMUN §11). A1 (ingreso) vive en la parte común del repositorio; aquí están
 * A2 Tablero, A3 Perfiles, A4 Revisión de rifas, A5 Autorizaciones y A6 Sorteos.
 *
 * Reglas que esta interfaz deja ver:
 * - Lecturas: reciben `token` y devuelven datos ya pensados para la pantalla de la
 *   persona con la sesión (por ejemplo, las acciones que puede hacer y, si alguna está
 *   bloqueada, por qué). Sin sesión o sin permiso devuelven una página vacía o `null`.
 * - Escrituras: `token` primero, devuelven `Resultado` y dejan registro en la bitácora.
 * - Toda decisión negativa pide `Motivo`. Reabrir una rifa y corregir un resultado son
 *   doble aprobación, nunca la misma persona. En los sorteos hay separación de funciones.
 * - La inteligencia artificial solo sugiere: `Sugerencia` es un dato; ninguna operación
 *   la aplica sola.
 */
import type { CambioEnLista, DudaSorteo, FechaSorteo, LecturaSorteo } from "./lectura";
import type {
  Aprobacion, CantidadBoletos, ClavePersona, DobleAprobacion, EstadoRifa, EventoHistorial, Fecha,
  FechaHora, FiltroCola, IdMovimiento, IdRadicado, IdRifa, IdUsuario, Loteria, ModoOperador, Motivo,
  OpcionMotivo, Pagina, Pantalla, PantallaCola, Pesos, PremioMayor, Resultado, Riesgo, Sugerencia,
} from "./comun";
import type { RevisionAutomatica } from "./automatica";
import type { ArchivoSubido, LineaLeida, RifaServidor } from "./servidor";
import type { RazonBloqueo } from "../../reglas/aprobacion";

export type { CambioEnLista, DudaSorteo };

// ───────────────────────────── Piezas compartidas por A2–A6 ─────────────────────────────

/** Razón por la que una acción no se puede hacer (botón deshabilitado con su razón). */
export type RazonBloqueoOperacion =
  | RazonBloqueo
  | "rechazo_la_rifa"
  | "reglas_no_cumplen"
  | "fuentes_no_coinciden"
  | "faltan_fuentes"
  | "fuera_de_horario"
  | "faltan_documentos"
  | "lo_decide_otra_persona"
  /** A-16: el sorteo no da los días mínimos desde la solicitud o la radicación. */
  | "plazo_minimo_sorteo"
  /** El rol de la sesión no tiene ese permiso en el servidor. */
  | "sin_permiso"
  /** Todavía no toca: el servidor no ofrece la acción en este estado. */
  | "estado";

// ───────────────────────────── Coljuegos (bloque a de docs/coljuegos/PLAN.md) ─────────────────────────────

/**
 * A-01 y A-15: cuándo se vende una rifa. La venta empieza sola en la última de dos fechas
 * (la pedida por el rifador, `fecha_inicio_venta`, y el cargue del acto administrativo) y
 * cierra el día hábil anterior al sorteo, a las 23:00 (`cierreDeVentas`). El día
 * del sorteo no se vende.
 */
export interface CalendarioVenta {
  /** `fecha_inicio_venta`, registrada por el rifador. */
  inicioPedido: FechaHora;
  /** Cargue del acto administrativo (la autorización); vacío mientras no llegue. */
  acto?: FechaHora;
  /** La última de las dos; vacío mientras falte el acto. */
  inicio?: FechaHora;
  /** Día hábil anterior al sorteo, a las 23:00. */
  cierre: FechaHora;
}

/** A-16: «sorteo ≥ solicitud (o radicación) + días mínimos» (`dias_minimos_sorteo`). */
export interface PlazoMinimoSorteo {
  /** Fecha de la solicitud: el envío a revisión en A4; la radicación (o hoy, si aún no se radica) en A5. */
  solicitud: FechaHora;
  /** «solicitud» o «radicacion»: de dónde se cuenta. */
  desde: "solicitud" | "radicacion";
  sorteo: FechaHora;
  dias: number;
  minimo: number;
  cumple: boolean;
}

/**
 * A-10: estado de cada número de la rifa con el vocabulario de la norma (RQ-100).
 * Códigos de Coljuegos: A, D, R, V, N y G.
 */
export type EstadoNumero = "autorizado" | "disponible" | "reservado" | "vendido" | "no_vendido" | "ganador";

export const ESTADOS_NUMERO: { estado: EstadoNumero; codigo: "A" | "D" | "R" | "V" | "N" | "G"; texto: string }[] = [
  { estado: "autorizado", codigo: "A", texto: "Autorizada" },
  { estado: "disponible", codigo: "D", texto: "Disponible" },
  { estado: "reservado", codigo: "R", texto: "Reservada" },
  { estado: "vendido", codigo: "V", texto: "Vendida" },
  { estado: "no_vendido", codigo: "N", texto: "No vendida" },
  { estado: "ganador", codigo: "G", texto: "Ganadora" },
];

/** Cuántos números hay en cada estado (A4 y A6). Vacío en A4 mientras la rifa no está autorizada. */
export type ConteoNumeros = Partial<Record<EstadoNumero, number>>;

/** A-22: reporte de boletería al cierre de ventas (números con todas sus cifras). */
export interface ReporteBoleteria {
  generado: FechaHora;
  vendidas: string[];
  noVendidas: string[];
  anuladas: string[];
  /** Ruta del PDF, si la API lo ofrece; con datos de ejemplo solo hay CSV. */
  pdf?: string;
}

/** A-20: trámite `solicitar_reprogramacion` ante el operador cuando el ganador no se vendió. */
export interface Reprogramacion {
  solicitada: Aprobacion;
  /** Nueva fecha de sorteo pedida al operador. */
  nuevaFecha: FechaHora;
  loteria: Loteria;
  /** Respuesta del operador; vacía mientras espera. */
  respuesta?: { tipo: "aprobada" | "negada"; cuando: FechaHora; detalle?: string };
}

/**
 * Bloqueo de una acción para la persona de la sesión. `texto` es la frase que se
 * muestra bajo el botón y nombra a la persona y el porqué: «No puedes confirmar este
 * sorteo: aprobaste esta rifa el 28/10/2026. Lo confirma … Daniel Cárdenas.»
 */
export interface Bloqueo {
  razon: RazonBloqueoOperacion;
  texto: string;
}

/** Acción que la pantalla ofrece a la persona de la sesión; sin `bloqueo`, se puede hacer. */
export interface AccionOfrecida<A extends string> {
  accion: A;
  bloqueo?: Bloqueo;
}

/** Archivo adjunto (`cl-archivo`): «factura-FE-88213.pdf · 220 KB». */
export interface Archivo {
  nombre: string;
  /** Peso como se muestra: «220 KB», «38 MB». */
  peso: string;
  /** Dato extra al lado del peso: «minuto 00:14:32». */
  nota?: string;
  /** false cuando no se pudo leer (estado «No pudimos leer este PDF»). */
  legible?: boolean;
  /** El archivo mismo, cuando se acaba de elegir. Así llega al servidor y no solo su nombre. */
  subido?: ArchivoSubido;
}

/** Fila del bloque «Historial»: el evento de la bitácora con el nombre ya resuelto. */
export interface EventoDetalle extends EventoHistorial {
  /** Como se muestra: «Andrea Gómez», «Proveedor de identidad», «Pasarela», «Sistema». */
  quien: string;
}

/** Paso de una línea de tiempo (`cl-pasos`). */
export interface PasoLineaTiempo {
  titulo: string;
  estado: "hecho" | "actual" | "pendiente";
  /** Línea secundaria en Mono: «03/12/2026 20:41 · Julián Torres · …». */
  detalle?: string;
  archivo?: Archivo;
}

/** Rótulo y valor para listas cortas («Señales del caso»). */
export interface DatoRotulado {
  rotulo: string;
  valor: string;
}

/**
 * Página de una cola con los conteos de sus pestañas y el resumen del encabezado
 * («23 por revisar · 3 con riesgo alto · 4 vencen hoy · plazo de 24 horas»).
 */
export interface PaginaCola<F, P extends string, R> extends Pagina<F> {
  pestana: P;
  pestanas: Record<P, number>;
  resumen: R;
}

/** Elemento de una cola que se puede «Pasar a otra persona». */
export type RefAsignable =
  | { pantalla: "A3"; id: IdUsuario }
  | { pantalla: "A4" | "A5"; id: IdRifa };

/**
 * Cifras del número ganador según el tamaño de la rifa (`cifrasDe` de reglas/tamano.ts).
 * El tamaño ya no es una lista fija: lo define el catálogo de A11.
 */
export type CifrasGanadoras = number;

/** Regla de sorteo del tamaño de la rifa, tal como está en el catálogo de A11. */
export interface ReglaTamano {
  boletos: CantidadBoletos;
  cifras: CifrasGanadoras;
  /** «Las 2 últimas cifras del premio mayor». */
  regla: string;
  /** true si el tamaño está «por validar» con la autoridad (punto de riesgo en A4). */
  porValidar: boolean;
}

// ───────────────────────────── A2 · Tablero ─────────────────────────────

export type GrupoCola = "operacion" | "dinero" | "moderacion";

/** Fila de la tabla «Pendientes por cola». */
export interface ResumenCola {
  cola: PantallaCola;
  grupo: GrupoCola;
  nombre: string;
  ruta: string;
  /** null = no se pudo contar (se muestra «—»). */
  pendientes: number | null;
  /** null = la cola no dice cuántos vencen hoy. */
  vencenHoy: number | null;
  /** «Recibido · más antiguo». */
  masAntiguo?: FechaHora;
  /** null = la cola no tiene puntaje del asistente (se muestra «—»). */
  riesgoAlto: number | null;
  /** false = el rol no ve la cola («Sin acceso», sin enlace). */
  conAcceso: boolean;
}

export type EstadoAlerta = "abierta" | "descartada";

export interface Alerta {
  id: string;
  cuando: FechaHora;
  /** Texto con sus ids tal cual: «Hoy cierran ventas a las 20:00 en la RF-00163 …». */
  texto: string;
  /** Pantalla de origen; se muestra como etiqueta («Sorteos», «Finanzas»). */
  origen: Pantalla;
  /** Solo si la detectó el asistente: «Detectado por el asistente · confianza 86 %». */
  sugerencia?: Sugerencia;
  enlace: { texto: string; ruta: string };
  rifa?: IdRifa;
  estado: EstadoAlerta;
  descarte?: Aprobacion & { motivo: Motivo };
  /** Se cierra sola cuando se resuelve: no se descarta a mano. */
  fija?: boolean;
}

export interface SorteoDelDia {
  rifa: IdRifa;
  nombre: string;
  rifador?: string;
  loteria: Loteria;
  sorteo: FechaHora;
  estado: EstadoRifa;
  boletos: CantidadBoletos;
  vendidos: number;
  tamano?: ReglaTamano;
  cierreVentas?: FechaHora;
  reportePrevioAntes?: FechaHora;
  /** El número sale al azar, sin lotería. */
  alAzar?: boolean;
  /** Asignación del sorteo: quiénes capturan y quién confirma. */
  capturan: ClavePersona[];
  confirma?: ClavePersona;
  /** Sorteo de anoche: fuentes capturadas (de 2) y si coinciden. */
  fuentesCapturadas: number;
  coinciden: boolean | null;
  confirmarAntes: FechaHora;
  /** Clover no pudo confirmarlo solo: decide una persona. */
  duda?: true;
  ruta: string;
}

export interface Tablero {
  ahora: FechaHora;
  cifras: {
    pendientes: number;
    colas: number;
    vencenHoy: number;
    /** «el primero a las 10:55, en Perfiles». */
    primeroQueVence?: { vence: FechaHora; cola: PantallaCola };
    sorteosHoy: number;
    loteriaHoy?: { loteria: Loteria; hora: FechaHora };
    alertasAbiertas: number;
    alertasDelAsistente: number;
  };
  colas: ResumenCola[];
  sorteosDelDia: {
    fecha: Fecha;
    hoy: SorteoDelDia[];
    anoche: SorteoDelDia[];
    /** Pie: «Mañana · 05/12/2026 · Lotería de Boyacá · 22:40 · 2 sorteos». */
    manana?: { fecha: Fecha; loteria: Loteria; hora: FechaHora; cantidad: number };
  };
  /** Solo las abiertas, de la más urgente (más reciente) a la menos. */
  alertas: Alerta[];
}

export const MOTIVOS_DESCARTE_ALERTA: OpcionMotivo[] = [
  { codigo: "ya_atendida", texto: "Ya se atendió" },
  { codigo: "falsa_alarma", texto: "Falsa alarma" },
  { codigo: "repetida", texto: "Está repetida" },
  { codigo: "otro", texto: "Otro motivo (descríbelo)" },
];

// ───────────────────────────── A3 · Perfiles ─────────────────────────────

export type TipoVerificacion = "rifador" | "comprador";
export type EstadoPerfil = "por_revisar" | "aprobado" | "rechazado";
export type PestanaPerfiles = "por_revisar" | "aprobados" | "rechazados" | "todos";

export interface FiltroPerfiles extends FiltroCola {
  pestana?: PestanaPerfiles;
  tipo?: TipoVerificacion;
  riesgo?: Riesgo;
  responsable?: ClavePersona;
}

export interface FilaPerfil {
  id: IdUsuario;
  nombre: string;
  tipo: TipoVerificacion;
  /** Empresa que representa, si es rifador persona jurídica: «Climas del Caribe S.A.S.». */
  empresa?: string;
  riesgo: Riesgo;
  recibido: FechaHora;
  /** Plazo de 24 horas desde que llegó. */
  vence: FechaHora;
  estado: EstadoPerfil;
  /** Cuándo se aprobó o se rechazó. */
  decidido?: FechaHora;
  /** Por qué está en la cola (tercera línea de la fila elegida). */
  motivoCola: string;
  responsable?: ClavePersona;
  /** Lo que dijo la revisión automática (solo con el servidor). */
  revision?: RevisionAutomatica;
}

export interface ResumenPerfiles {
  porRevisar: number;
  riesgoAlto: number;
  vencenHoy: number;
  plazoHoras: 24;
}

export type CodigoPrueba = "rostro" | "vida" | "documento" | "datos" | "edad" | "listas";
export type EstadoPrueba = "bajo_umbral" | "supera_umbral" | "coinciden" | "no_coinciden" | "cumple" | "no_cumple";

/** Fila de «Resultado del proveedor de identidad». */
export interface PruebaIdentidad {
  codigo: CodigoPrueba;
  /** Puntaje de 0 a 100 cuando lleva medidor; null en las pruebas sin puntaje. */
  valor: number | null;
  /** Umbral de 0 a 100 (marca del medidor); null si no tiene. */
  umbral: number | null;
  /** Lo que se muestra cuando no es un porcentaje: «3 de 3», «34 años», «Sin coincidencias». */
  resultadoTexto?: string;
  /** «3 de 3», «18 años», «—». */
  umbralTexto?: string;
  estado: EstadoPrueba;
}

export interface ImagenVerificacion {
  codigo: "cedula_frente" | "cedula_reverso" | "selfie";
  tomada?: FechaHora;
  /** Etiqueta superpuesta en la selfie: prueba de vida (0 a 100). */
  pruebaDeVida?: number;
  disponible: boolean;
  /** Referencia de la foto en el servidor; sin ella (datos de ejemplo) se pinta un dibujo de muestra. */
  archivo?: string;
  /** Por qué no está disponible. */
  falta?: "borrada" | "sin_foto" | "reservada";
}

/** ¿Hay alguna foto que abrir? */
export const sePuedeComparar = (imagenes: ImagenVerificacion[]): boolean => imagenes.some((x) => x.disponible);

export interface DatosPerfil {
  nombreCompleto: string;
  alias: string;
  /** Enmascarado: «C.C. terminada en 4821». El completo se pide con `verDocumento`. */
  documentoTipo: "C.C." | "C.E.";
  documentoFinal: string;
  nacimiento: Fecha;
  ciudad: string;
  celularVerificado?: Fecha;
  correoVerificado?: Fecha;
  cuentaCreada: Fecha;
  /** «Rifador · persona natural», «Rifador · representante legal de …», «Comprador». */
  pideSer: string;
  /** Con el servidor, `rifas` cuenta las compras y llega el `valor`. */
  compras: { boletos: number; rifas: number; valor?: number };
  reportes: number;
}

export type AccionPerfil = "aprobar" | "rechazar" | "asignar" | "ver_documento";

/** Otra cuenta con el mismo documento, una cara parecida o la misma cuenta bancaria. */
export interface CuentaRepetida {
  id: IdUsuario;
  nombre: string;
  tipo: "rifador" | "empresa" | "comprador";
  /** «terminada en 4821». */
  documento?: string;
  ciudad?: string;
  creada: FechaHora;
  /** Ya mandó una verificación: se puede abrir su perfil. */
  conPerfil: boolean;
  /** «Verificada», «En revisión», «Rechazada», «Sin verificar», «No es rifador». */
  estado: string;
  rifas: number;
  bloqueada: boolean;
  sancionada: boolean;
  coincide: ("documento" | "cara" | "cuenta_bancaria")[];
  cara: "misma" | "otra" | "sin_comparar";
  /** Una persona ya dijo que se parecen y no son la misma. */
  distintas?: { por?: string; en: FechaHora };
  imagenes: ImagenVerificacion[];
}

/** Las que hay que comparar antes de aprobar: cara parecida con otra cédula y nadie las ha mirado. */
export const porComparar = (cuentas: CuentaRepetida[] | undefined): CuentaRepetida[] =>
  (cuentas ?? []).filter((c) => c.coincide.includes("cara") && !c.coincide.includes("documento") && !c.distintas);

export interface DetallePerfil extends FilaPerfil {
  repetidas?: CuentaRepetida[];
  alias: string;
  sugerencia?: Sugerencia;
  imagenes: ImagenVerificacion[];
  /** Solo empresas: referencia del certificado de Cámara de Comercio y lo que se leyó de él. */
  certificado?: string;
  lecturaCertificado?: LineaLeida[];
  consulta: { id: string; cuando: FechaHora; proveedor: string };
  pruebas: PruebaIdentidad[];
  /** true si algún puntaje está bajo el umbral: aprobar pide casilla y nota (≥ 20 caracteres). */
  bajoUmbral: boolean;
  datos: DatosPerfil;
  intento: { numero: number; maximo: number };
  senales: DatoRotulado[];
  /** «Julián Torres está revisando este perfil desde las 10:30.» */
  revisandoAhora?: { quien: ClavePersona; desde: FechaHora };
  decision?: Aprobacion & { motivo?: Motivo; nota?: string; permitirNuevoIntento?: boolean };
  historial: EventoDetalle[];
  acciones: AccionOfrecida<AccionPerfil>[];
}

export interface OpcionesAprobarPerfil {
  /** Casilla «Revisé la cédula y la selfie…», obligatoria si hay puntajes bajo el umbral. */
  revisionConfirmada?: boolean;
  /** «Por qué apruebas aunque haya puntajes bajo el umbral» (mínimo 20 caracteres). */
  nota?: string;
  /** «Comparé las fotos: se parecen, pero son dos personas». */
  personasDistintas?: boolean;
}

export interface OpcionesRechazarPerfil {
  /** «Permitir un nuevo intento»; los motivos de `MOTIVOS_SIN_NUEVO_INTENTO` lo bloquean. */
  permitirNuevoIntento: boolean;
}

/** Mínimo de caracteres de la nota de A3 (rechazo y aprobación bajo el umbral). */
export const MINIMO_NOTA_PERFIL = 20;
/** Umbrales de aprobación automática (se cambian en A11 con doble aprobación). */
export const UMBRALES_IDENTIDAD = { rostro: 80, vida: 85, documento: 85 } as const;

export const MOTIVOS_RECHAZO_PERFIL: OpcionMotivo[] = [
  { codigo: "selfie_no_en_vivo", texto: "La selfie no se tomó en vivo" },
  { codigo: "rostro_no_coincide", texto: "El rostro no coincide con el de la cédula" },
  { codigo: "cedula_borrosa", texto: "La cédula no se lee completa o está borrosa" },
  { codigo: "cedula_alterada", texto: "La cédula parece alterada" },
  { codigo: "datos_no_coinciden", texto: "Los datos no coinciden con los de la cédula" },
  { codigo: "menor_de_edad", texto: "Es menor de 18 años" },
  { codigo: "cedula_registrada", texto: "La cédula ya está registrada en otra cuenta" },
  { codigo: "persona_con_otra_cuenta", texto: "Es la misma persona de otra cuenta" },
  { codigo: "suplantacion", texto: "Usa la identidad de otra persona" },
  { codigo: "empresa_no_coincide", texto: "La empresa no coincide con su representante legal" },
  { codigo: "otro", texto: "Otro motivo (descríbelo)" },
];

/** Motivos que desmarcan y bloquean «Permitir un nuevo intento». */
export const MOTIVOS_SIN_NUEVO_INTENTO: readonly string[] = ["cedula_alterada", "menor_de_edad", "cedula_registrada", "persona_con_otra_cuenta", "suplantacion"];

// ───────────────────────────── A4 · Revisión de rifas ─────────────────────────────

/** «borrador»: el rifador la está armando y no la ha enviado. */
export type EstadoRevision = "borrador" | "por_revisar" | "devuelta" | "aprobada" | "rechazada";
/** «en_venta»: lo que se ve en la app. También están en «aprobadas». */
export type PestanaRifas = "borradores" | "en_venta" | "por_revisar" | "devueltas" | "aprobadas" | "rechazadas";

export type CodigoRegla =
  | "tamano"
  | "premio_minimo"
  | "maximo_rifas_mes"
  | "sorteo_30_dias"
  | "poliza"
  | "factura_rifador"
  | "derechos";

/**
 * Nivel de la rifa. «autorizada»: las 5 garantías, con derechos, póliza y permiso de la autoridad.
 * «verificada»: Verificada por Clover, sin derechos ni permiso; la publica el rifador al aprobarla.
 * Sin dato (la API todavía no lo entrega) es «autorizada».
 */
export type NivelRifa = "autorizada" | "verificada";

/** Premio mínimo frente al total emitido, el mismo para todas las rifas: parámetro y texto de respaldo. */
export const PISO_PREMIO = { parametro: "premio_minimo_pb", pb: 3000, texto: "30 %" };

export interface FiltroRifas extends FiltroCola {
  pestana?: PestanaRifas;
  riesgo?: Riesgo;
  loteria?: Loteria;
  /** «Regla que no cumple». */
  regla?: CodigoRegla;
  responsable?: ClavePersona;
  nivel?: NivelRifa;
}

/** «Devolver»: uno o más motivos de la lista + mensaje obligatorio para el rifador. */
export interface Devolucion {
  motivos: string[];
  mensaje: string;
  /** true si la persona partió de la redacción del asistente (queda marcado). */
  partioDelAsistente?: boolean;
}

export interface FilaRevision {
  id: IdRifa;
  nombre: string;
  rifadorId: IdUsuario;
  rifador: string;
  riesgo: Riesgo;
  /** Valor del premio y su porcentaje del total emitido (28,8 → «28,8 % del total»). */
  premio: Pesos;
  porcentajePremio: number;
  nivel?: NivelRifa;
  loteria: Loteria;
  recibido: FechaHora;
  /** Plazo de 72 horas desde que llegó. */
  vence: FechaHora;
  estado: EstadoRevision;
  /** En qué va la rifa después de aprobada. */
  estadoRifa?: EstadoRifa;
  reglasQueFallan: CodigoRegla[];
  responsable?: ClavePersona;
  aprobacion?: Aprobacion;
  /** Pestaña «Rechazadas»: motivo, quién y cuándo. */
  rechazo?: Aprobacion & { motivo: Motivo };
  /** Pestaña «Rechazadas»: reapertura en doble aprobación («Reapertura 1 de 2»). */
  reapertura?: DobleAprobacion;
  /** Pestaña «Devueltas». */
  devolucion?: Aprobacion & Devolucion;
}

export interface ResumenRifas {
  porRevisar: number;
  riesgoAlto: number;
  vencenHoy: number;
  plazoHoras: 72;
}

/**
 * Fila del «Chequeo de reglas». Lo calcula el sistema: no es una sugerencia.
 * `tipo: "riesgo"` es un punto de riesgo que se muestra pero no bloquea «Aprobar»
 * (por ejemplo, un tamaño de rifa «por validar»).
 */
export interface ChequeoRegla {
  codigo: CodigoRegla;
  tipo: "regla" | "riesgo";
  /** «$ 3.450.000 de $ 12.000.000 = 28,8 % · mínimo $ 3.600.000». */
  dato: string;
  cumple: boolean;
  /** No se alcanzó a leer en el papel: lo confirma quien revisa. */
  porConfirmar?: boolean;
}

export interface PagoPrevio {
  concepto: string;
  movimiento: IdMovimiento;
  cuando: FechaHora;
  valor: Pesos;
  estado: "conciliado" | "por_verificar" | "incompleto";
}

export type AccionRevision =
  | "aprobar"
  | "devolver"
  | "rechazar"
  | "asignar"
  | "pedir_reapertura"
  | "aprobar_reapertura"
  | "rechazar_reapertura";

export interface DetalleRevision extends FilaRevision {
  sugerencia?: Sugerencia;
  chequeo: ChequeoRegla[];
  rifa: {
    /** La de su país, si no son pesos colombianos. */
    moneda?: string;
    boletos: CantidadBoletos;
    precio: Pesos;
    total: Pesos;
    premio: Pesos;
    porcentaje: number;
    loteria: Loteria;
    sorteo: FechaHora;
    tamano: ReglaTamano;
    creada: FechaHora;
    /** A-01 y A-15: sin acto todavía (la rifa está en revisión). */
    venta?: CalendarioVenta;
  };
  premioDetalle: {
    /** Rótulos de los marcadores: «Foto 1 de 3 · caja sellada». */
    fotos: string[];
    descripcion: string;
    categoria: string;
    /** Vacío si nadie lo declaró. */
  estadoDeclarado: "Nuevo" | "";
    /** Precio de referencia del asistente: solo informativo. */
    precioReferencia?: { valor: Pesos; nota: string };
  };
  propiedad: {
    archivo: Archivo;
    numero: string;
    emisor: string;
    aNombreDe: string;
    nit?: string;
    aNombreDelRifador: boolean;
    fecha: Fecha;
    valor: Pesos;
    serial: string;
    serialEnFoto: boolean;
  };
  /** Solo las autorizadas. */
  poliza?: {
    archivo: Archivo;
    numero: string;
    tomador: string;
    valorAsegurado: Pesos;
    vigenciaDesde: Fecha;
    vigenciaHasta: Fecha;
  };
  pagos: PagoPrevio[];
  rifadorDetalle: {
    id: IdUsuario;
    nombre: string;
    tipoPersona: "persona natural" | "persona jurídica";
    ciudad: string;
    verificado?: Fecha;
    rifasRealizadas: number;
    rifasEnElMes: number;
    sanciones: string;
  };
  /** Redacción propuesta por el asistente para «Devolver»; la persona la revisa antes de enviar. */
  redaccionSugerida?: string;
  /** Motivos de devolución que vienen del chequeo («Del chequeo de reglas»). */
  motivosDelChequeo: string[];
  /** Pestaña «Rechazadas»: apelación del rifador. */
  apelacion?: { archivo: Archivo; cuando: FechaHora };
  derechosPagados?: Pesos;
  /** Con la API: reglas con las palabras del servidor, semáforo, premios, compra mínima y lugar de venta. */
  servidor?: RifaServidor;
  /** Con la API: cómo se radica esta rifa, tal como quedó guardado en ella. */
  modo?: ModoOperador;
  /** Personas que no pueden decidir esta revisión (quien la rechazó, tras una reapertura). */
  excluidos: ClavePersona[];
  historial: EventoDetalle[];
  acciones: AccionOfrecida<AccionRevision>[];
}

/** El código `premio_menor_40` es el de la API; el porcentaje sale del parámetro. */
export const MOTIVOS_DEVOLVER_RIFA: OpcionMotivo[] = [
  { codigo: "premio_menor_40", texto: `El premio vale menos del ${PISO_PREMIO.texto} del total emitido` },
  { codigo: "factura_no_rifador", texto: "La factura no está a nombre del rifador" },
  { codigo: "falta_factura", texto: "Falta la factura o no se lee" },
  { codigo: "serial_no_coincide", texto: "El serial no coincide con la factura o las fotos" },
  { codigo: "poliza_no_cubre", texto: "La póliza no cubre el valor del premio" },
  { codigo: "poliza_vence", texto: "La póliza vence antes de la entrega del premio" },
  { codigo: "sorteo_30_dias", texto: "El sorteo no da los días mínimos desde la solicitud" },
  { codigo: "faltan_derechos", texto: "Faltan los derechos de explotación o no están conciliados" },
  { codigo: "fotos_insuficientes", texto: "Las fotos o la descripción del premio no alcanzan" },
  { codigo: "otro", texto: "Otro motivo (descríbelo)" },
];

/** Los motivos que aplican al nivel: una Verificada por Clover no lleva póliza ni derechos. */
export function motivosDevolverRifa(nivel: NivelRifa = "autorizada", piso = PISO_PREMIO.texto): OpcionMotivo[] {
  return MOTIVOS_DEVOLVER_RIFA.filter((m) => nivel === "autorizada" || !["poliza_no_cubre", "poliza_vence", "faltan_derechos"].includes(m.codigo)).map((m) =>
    m.codigo === "premio_menor_40" ? { ...m, texto: `El premio vale menos del ${piso} del total emitido` } : m,
  );
}

/** Qué motivo de devolución corresponde a cada regla que no se cumple. */
export const MOTIVO_POR_REGLA: Record<CodigoRegla, string> = {
  premio_minimo: "premio_menor_40",
  factura_rifador: "factura_no_rifador",
  poliza: "poliza_no_cubre",
  sorteo_30_dias: "sorteo_30_dias",
  derechos: "faltan_derechos",
  maximo_rifas_mes: "otro",
  tamano: "otro",
};

export const MOTIVOS_RECHAZO_RIFA: OpcionMotivo[] = [
  { codigo: "premio_dinero_o_usado", texto: "El premio es dinero o un bien usado" },
  { codigo: "premio_ajeno", texto: "El premio no le pertenece al rifador" },
  { codigo: "maximo_rifas_mes", texto: "Supera el máximo de rifas al mes" },
  { codigo: "documentos_falsos", texto: "Documentos falsos o alterados" },
  { codigo: "categoria_no_permitida", texto: "La categoría del premio no está permitida" },
  { codigo: "sancion_vigente", texto: "El rifador tiene una sanción vigente" },
  { codigo: "otro", texto: "Otro motivo (descríbelo)" },
];

export const MOTIVOS_REABRIR_RIFA: OpcionMotivo[] = [
  { codigo: "rechazo_por_error", texto: "Se rechazó por error" },
  { codigo: "apelacion_valida", texto: "El rifador presentó una apelación válida" },
  { codigo: "orden_autoridad", texto: "Orden de la autoridad" },
  { codigo: "otro", texto: "Otro motivo (descríbelo)" },
];

/** Decisión propia: el diseño pide motivo al rechazar una reapertura pero no trae la lista. */
export const MOTIVOS_RECHAZO_REAPERTURA: OpcionMotivo[] = [
  { codigo: "apelacion_no_prueba", texto: "La apelación no prueba lo que dice" },
  { codigo: "rechazo_correcto", texto: "El rechazo original sigue siendo correcto" },
  { codigo: "otro", texto: "Otro motivo (descríbelo)" },
];

// ───────────────────────────── A5 · Autorizaciones ─────────────────────────────

/** Modo en producción según la lotería (COMUN §11.4). En ensayo, todo es «simulado». */
export const MODO_POR_LOTERIA: Record<Loteria, Exclude<ModoOperador, "simulado">> = {
  medellin: "propio",
  manizales: "aliado",
  bogota: "aliado",
  boyaca: "aliado",
  tolima: "aliado",
  huila: "aliado",
};

export const CONVENIO_ALIADO = "CV-2026-003";
/** Días hábiles para radicar desde la aprobación, y para que el operador responda. */
export const DIAS_PARA_RADICAR = 2;
export const DIAS_DE_RESPUESTA = 15;

export type PasoTramite =
  | "por_radicar"
  | "esperando"
  | "respuesta_por_simular"
  | "respuesta_por_registrar"
  | "observaciones_por_registrar"
  | "negacion_por_registrar"
  | "autorizada"
  | "devuelta"
  | "negada"
  | "desistida";

export type PestanaAutorizaciones = "pendientes" | "por_registrar" | "por_radicar" | "esperando" | "autorizadas" | "negadas";

export interface FiltroAutorizaciones extends FiltroCola {
  pestana?: PestanaAutorizaciones;
  modo?: ModoOperador;
  loteria?: Loteria;
  responsable?: ClavePersona;
}

export interface FilaTramite {
  id: IdRifa;
  nombre: string;
  rifadorId: IdUsuario;
  rifador: string;
  estado: EstadoRifa;
  paso: PasoTramite;
  modo: ModoOperador;
  loteria: Loteria;
  radicado?: IdRadicado;
  recibido: FechaHora;
  /** Plazo del paso actual. En «esperando», la respuesta del operador (se muestra solo la fecha). */
  vence: FechaHora;
  /** «Esperando · 11 de 15 días hábiles». */
  diasHabiles?: { transcurridos: number; total: number };
  responsable?: ClavePersona;
  /** A quién le corresponde autorizarla según dónde se vende: «Alcaldía de Medellín». */
  autoriza?: { clave: "alcaldia" | "loteria_bogota" | "sociedad_departamental" | "coljuegos"; nombre: string };
}

export interface ResumenAutorizaciones {
  pendientes: number;
  porRegistrar: number;
  porRadicar: number;
  esperando: number;
  /** De los pendientes. La API todavía no lo entrega. */
  vencenHoy?: number;
}

export type TipoRespuesta = "autorizada" | "con_observaciones" | "negada";

export interface Radicado {
  numero: IdRadicado;
  fecha: FechaHora;
  /** «Radicó»: quien lo radicó (en Aliado, quien envió el paquete). */
  quien: ClavePersona;
  ante: "operador_aliado" | "autoridad" | "simulado";
  convenio?: string;
  /** Aliado: hora en que volvió el radicado («RAD-2026-00429 recibido a las 09:34»). */
  recibido?: FechaHora;
  /** Propio: comprobante de radicación. */
  comprobante?: Archivo;
  simulado: boolean;
  /** Vence la respuesta del operador (15 días hábiles). */
  venceRespuesta: FechaHora;
}

export interface RespuestaOperador {
  tipo: TipoRespuesta;
  cuando: FechaHora;
  /** Días hábiles desde el radicado: «8 de 15 días hábiles». */
  diasHabiles: number;
  numero?: string;
  fechaResolucion?: Fecha;
  vigenteHasta?: Fecha;
  observacion?: string;
  documento?: Archivo;
  simulada: boolean;
}

export type CodigoDocumentoTramite = "solicitud" | "reglamento" | "factura" | "poliza" | "derechos" | "certificado";

export interface DocumentoTramite {
  codigo: CodigoDocumentoTramite;
  /** Referencia del documento: «FE-41077», «21-45-101873320», «MV-103402», el rifador del certificado. */
  referencia?: string;
  valor?: Pesos;
  listo: boolean;
  /** Referencia del archivo guardado (ARC-…). Sin ella no hay nada que abrir. */
  archivo?: string;
}

export type RespuestaARegistrar =
  | {
      tipo: "autorizada";
      numero: string;
      fechaResolucion: Fecha;
      vigenteHasta: Fecha;
      documento?: Archivo;
      nota?: string;
    }
  | { tipo: "con_observaciones"; observacion: string; motivo: Motivo }
  | { tipo: "negada"; motivo: Motivo };

export type AccionTramite = "radicar" | "registrar_respuesta" | "simular_respuesta" | "desistir" | "asignar" | "ver_radicado";

export interface DetalleTramite extends FilaTramite {
  aprobacion: Aprobacion;
  rifa: {
    /** La de su país, si no son pesos colombianos. */
    moneda?: string;
    boletos: CantidadBoletos;
    precio: Pesos;
    total: Pesos;
    premio: Pesos;
    porcentaje: number;
    loteria: Loteria;
    sorteo: FechaHora;
  };
  /** Ante quién se radica en el modo actual (lo que se ve antes de radicar). */
  radicarAnte: Radicado["ante"];
  convenio?: string;
  radicadoDatos?: Radicado;
  respuesta?: RespuestaOperador;
  documentos: DocumentoTramite[];
  pasos: PasoLineaTiempo[];
  sugerencia?: Sugerencia;
  /** Lo registrado al cerrar el trámite. */
  registro?: Aprobacion & { respuesta: RespuestaARegistrar };
  /** A-01 y A-15: el acto es el cargue de la autorización registrada. */
  venta?: CalendarioVenta;
  /** A-16: si no se cumple, radicar queda bloqueado (`plazo_minimo_sorteo`). */
  plazoMinimo?: PlazoMinimoSorteo;
  historial: EventoDetalle[];
  acciones: AccionOfrecida<AccionTramite>[];
}

/** Modo Propio: lo que escribe a mano quien radicó. */
export interface DatosRadicacionPropia {
  radicado: IdRadicado;
  fecha: FechaHora;
  comprobante: Archivo;
}

/** Solo en ensayo («Simular la respuesta del operador»). 16 días = vence el plazo. */
export interface RespuestaSimulada {
  tipo: TipoRespuesta | "sin_respuesta";
  demoraDias: 0 | 5 | 15 | 16;
}

export const MOTIVOS_OBSERVACIONES: OpcionMotivo[] = [
  { codigo: "falta_documento", texto: "Falta un documento" },
  { codigo: "poliza_plazo", texto: "La póliza no cubre el plazo exigido" },
  { codigo: "reglamento", texto: "El reglamento no cumple" },
  { codigo: "datos_premio", texto: "Los datos del premio están incompletos" },
  { codigo: "otro", texto: "Otro (copia la observación del operador)" },
];

export const MOTIVOS_NEGACION: OpcionMotivo[] = [
  { codigo: "no_cumple_requisitos", texto: "El rifador no cumple los requisitos" },
  { codigo: "premio_no_permitido", texto: "El premio no está permitido" },
  { codigo: "documentos_no_validos", texto: "Documentos no válidos" },
  { codigo: "loteria_fecha", texto: "La lotería o la fecha no están permitidas" },
  { codigo: "otro", texto: "Otro (copia el motivo de la autoridad)" },
];

export const MOTIVOS_DESISTIR: OpcionMotivo[] = [
  { codigo: "rifador_retiro", texto: "El rifador retiró la rifa" },
  { codigo: "radicado_por_error", texto: "Se radicó por error" },
  { codigo: "otro", texto: "Otro motivo (descríbelo)" },
];

// ───────────────────────────── A6 · Sorteos ─────────────────────────────

export type PestanaSorteos = "pendientes" | "hoy" | "proximos" | "confirmados";

export interface FiltroSorteos extends FiltroCola {
  pestana?: PestanaSorteos;
  loteria?: Loteria;
  /** «2026-12». */
  mes?: string;
}

/** Lo que le falta al sorteo (segunda línea de la columna «Estado»). */
export type FaltaSorteo =
  | { tipo: "cierre_ventas"; a: FechaHora }
  | { tipo: "reporte_previo"; antes: FechaHora }
  | { tipo: "sorteo"; a: FechaHora }
  | { tipo: "capturar_fuentes"; faltan: (1 | 2)[] }
  | { tipo: "confirmar"; antes: FechaHora }
  /** Ya jugó y Clover todavía está leyendo las páginas de la lotería. */
  | { tipo: "leyendo" }
  /** Clover no pudo confirmar solo: decide una persona. */
  | { tipo: "decidir"; duda: DudaSorteo; antes?: FechaHora }
  | { tipo: "correccion"; aprobacion: 1 | 2 }
  /** A-20: el número ganador no se vendió: «Próximo a reprogramar». */
  | { tipo: "reprogramar"; respuesta: "esperando" | "aprobada" | "negada" }
  | { tipo: "nada" };

export interface FilaSorteo {
  id: IdRifa;
  nombre: string;
  boletos: CantidadBoletos;
  loteria: Loteria;
  sorteo: FechaHora;
  estado: EstadoRifa;
  falta: FaltaSorteo;
  /** Plazo de lo que falta (para «Vencen hoy» del tablero). */
  vence?: FechaHora;
  /** Desde cuándo está en la cola («Recibido · más antiguo» del tablero). */
  recibido: FechaHora;
  enCorreccion: boolean;
  /** Boletos vendidos, si el servidor los cuenta en la lista. */
  vendidos?: number;
  cambioFecha?: CambioEnLista;
  /** El resultado confirmado y quién lo confirmó («Clover» o una persona). */
  confirmado?: { numero: string; quien: string; deClover: boolean };
}

export interface ResumenSorteos {
  /** Rifas cuya fecha cae en festivo y todavía nadie decide. */
  cambianDeDia?: number;
  esperanFirma?: number;
  /** Los días con una duda o con una fecha por mover. */
  diasPorDecidir?: Fecha[];
  /** Los que espera una persona. */
  esperanPersona?: number;
  /** Cuántos de hoy confirmó Clover solo. */
  confirmoClover?: number;
  pendientes: number;
  porConfirmar: number;
  hoy: number;
  correcciones: number;
}

export interface DiaCalendario {
  fecha: Fecha;
  sorteos: number;
  porConfirmar: boolean;
  esHoy: boolean;
  festivo?: boolean;
  /** false para los días del mes anterior o siguiente (gris 400, sin datos). */
  delMes: boolean;
}

export interface CalendarioSorteos {
  /** «2026-12». */
  mes: string;
  /** Semanas de lunes a domingo. */
  semanas: DiaCalendario[][];
}

export interface CapturaFuente {
  fuente: 1 | 2;
  /** «Publicación oficial de la Lotería de Bogotá», «Grabación de la transmisión en vivo del sorteo». */
  tipo: string;
  /** Número de 4 cifras y serie de 3 (`validarPremioMayor`). */
  premio: PremioMayor;
  numeroSorteo: string;
  fechaSorteo: Fecha;
  quien: ClavePersona;
  cuando: FechaHora;
  evidencia: Archivo;
  /** La leyó Clover en la página de la lotería: `quien` dice «Clover». */
  deClover?: true;
  /** Para abrir la copia guardada de la página. */
  lectura?: string;
  /** Si se reemplazó con una nueva captura (la anterior queda en el historial). */
  reemplazada?: FechaHora;
}

/** Las fuentes coinciden si coinciden número y serie; sorteo y fecha se muestran como apoyo. */
export interface FilaComparacion {
  campo: "numero" | "serie" | "sorteo" | "fecha";
  fuente1: string;
  fuente2: string;
  coinciden: boolean;
}

export interface ResultadoSorteo {
  premio: PremioMayor;
  cifras: CifrasGanadoras;
  /** Número ganador con todas sus cifras (`numeroGanador`): «41»; se muestra con `boleto(n, boletos)`. */
  numero: string;
}

export interface CompradorBoleto {
  id: IdUsuario;
  nombre?: string;
  alias: string;
}

export interface BoletoGanador {
  numero: string;
  comprador?: CompradorBoleto;
  comprado?: FechaHora;
  movimiento?: IdMovimiento;
  valor?: Pesos;
  /** false → «Ganadora por confirmar»; true → «Ganador». */
  confirmado: boolean;
  /** A-20: false si el número no se vendió (la rifa queda «Próxima a reprogramar» al confirmar). */
  vendido?: boolean;
}

/** «Separación de funciones»: quién aprobó, quién capturó y quién puede confirmar. */
export interface SeparacionSorteo {
  aprobo: Aprobacion;
  fuente1?: ClavePersona;
  fuente2?: ClavePersona;
  confirmo?: Aprobacion;
  /** Asignación prevista antes del sorteo (A2 y sorteo de hoy). */
  asignados: { fuente1?: ClavePersona; fuente2?: ClavePersona; confirma?: ClavePersona };
  /** Personas del equipo que pueden confirmar ahora (ni aprobaron ni capturaron). */
  puedenConfirmar: ClavePersona[];
}

export interface CorreccionResultado {
  doble: DobleAprobacion;
  antes: { premio: PremioMayor; numero: string; ganador?: CompradorBoleto; confirmo?: Aprobacion };
  despues: { premio: PremioMayor; numero: string; ganador?: CompradorBoleto };
  fuentes: [CapturaFuente, CapturaFuente];
  coinciden: boolean;
  /** La entrega del premio queda en pausa mientras se decide. */
  pausaEntregaDesde: FechaHora;
  /** Quiénes no pueden dar la segunda aprobación: quien pidió, quien aprobó la rifa y quien capturó. */
  excluidos: ClavePersona[];
}

export type AccionSorteo =
  | "capturar_fuente_1"
  | "capturar_fuente_2"
  | "confirmar"
  | "pedir_confirmacion"
  | "pedir_nueva_captura"
  | "enviar_reporte_previo"
  | "pedir_correccion"
  | "aprobar_correccion"
  | "rechazar_correccion";

export interface DetalleSorteo extends FilaSorteo {
  rifadorId: IdUsuario;
  rifador: string;
  vendidos: number;
  tamano: ReglaTamano;
  numeroSorteo?: string;
  cierreVentas: FechaHora;
  reportePrevioAntes: FechaHora;
  /** Confirmar antes de las 12:00 del día siguiente al sorteo. */
  confirmarAntes: FechaHora;
  pasos: PasoLineaTiempo[];
  fuentes: { 1?: CapturaFuente; 2?: CapturaFuente };
  /** Capturas reemplazadas (quedan en el historial). */
  anteriores: CapturaFuente[];
  comparacion: FilaComparacion[];
  /** null mientras falte alguna fuente. */
  coinciden: boolean | null;
  resultado: ResultadoSorteo | null;
  ganador: BoletoGanador | null;
  separacion: SeparacionSorteo;
  correccion?: CorreccionResultado;
  pedidoNuevaCaptura?: Aprobacion & { fuente: 1 | 2; nota: string };
  /** A quiénes se les puede pedir que confirmen ahora, según el servidor. */
  aQuienPedir?: { id: string; nombre: string }[];
  /** El pedido que sigue en pie. No confirma nada: cualquiera que pueda confirma antes. */
  pedidoConfirmacion?: { a?: string; pidio?: string; cuando: FechaHora; nota?: string };
  /** A-01 y A-15. */
  venta?: CalendarioVenta;
  /** A-10. */
  numeros?: ConteoNumeros;
  /** A-22: existe desde el cierre de ventas. */
  boleteria?: ReporteBoleteria;
  /** A-20: solo si el ganador no se vendió. */
  reprogramacion?: Reprogramacion;
  /** Lo que leyó Clover y la duda que espera a una persona. */
  lectura?: LecturaSorteo;
  /** La fecha: lo que propone Clover, lo pedido y lo que ya cambió. */
  fecha?: FechaSorteo;
  confirmadoEn?: FechaHora;
  historial: EventoDetalle[];
  acciones: AccionOfrecida<AccionSorteo>[];
}

/** Datos de una captura (la persona que captura es la de la sesión). */
export interface DatosCaptura {
  tipo: string;
  premio: PremioMayor;
  numeroSorteo: string;
  fechaSorteo: Fecha;
  evidencia: Archivo;
}

/** Nueva fuente de una corrección: la capturó `quien` (dos personas distintas). */
export interface NuevaFuente extends DatosCaptura {
  quien: ClavePersona;
  cuando?: FechaHora;
}

export const MOTIVOS_CORRECCION: OpcionMotivo[] = [
  { codigo: "fe_de_erratas", texto: "La lotería corrigió el resultado publicado (fe de erratas)" },
  { codigo: "error_transcripcion", texto: "Error al transcribir el número en las dos fuentes" },
  { codigo: "otra_loteria_fecha", texto: "Se confirmó con otra lotería u otra fecha" },
  { codigo: "sorteo_anulado", texto: "La lotería anuló o repitió el sorteo" },
  { codigo: "orden_autoridad", texto: "Orden de la autoridad" },
  { codigo: "otro", texto: "Otro motivo (descríbelo)" },
];

export const MOTIVOS_RECHAZO_CORRECCION: OpcionMotivo[] = [
  { codigo: "evidencia_no_muestra", texto: "La evidencia no muestra el cambio" },
  { codigo: "fuentes_no_independientes", texto: "Las nuevas fuentes no son independientes" },
  { codigo: "numero_no_coincide", texto: "El número capturado no coincide con la evidencia" },
  { codigo: "otro", texto: "Otro motivo (descríbelo)" },
];

// ───────────────────────────── TA1 · Sorteo con número aleatorio · TA2 · Transmisión ─────────────────────────────

/**
 * Tipo de sorteo de una rifa (docs/coljuegos/PLAN-transparencia.md §2). Con `numero_aleatorio`
 * el número lo pide el SISTEMA a la hora autorizada (nunca una persona) a un servicio de azar
 * verificable; el ganador son las últimas cifras del número (`cifrasDe(boletos)`).
 */
export type TipoSorteo = "loteria" | "numero_aleatorio";

/**
 * Momento del sorteo con número aleatorio:
 * - `por_armar`: nadie lo ha armado (TA1a sin persona 1);
 * - `armado_1`: lo armó la persona 1, falta la 2 (TA1a);
 * - `armado`: armado por las dos (TA1b); a la hora, el sistema envía la solicitud;
 * - `esperando`: solicitud enviada, sin respuesta todavía (TA1c);
 * - `resultado`: llegó el número con su prueba; falta o está el acta (TA1d);
 * - `falla`: sin respuesta en el tiempo máximo (TA1e);
 * - `suspendido`: se suspendió con doble control y se pidió reprogramar;
 * - `detenido`: se detuvo antes de la hora con doble control.
 */
export type MomentoSorteoAleatorio = "por_armar" | "armado_1" | "armado" | "esperando" | "resultado" | "falla" | "suspendido" | "detenido";

/** Fila de «Revisión antes de armar». Si alguna no está en orden, el sorteo no se arma. */
export interface RevisionArmado {
  codigo: "ventas" | "boleteria" | "lista" | "contrato" | "saldo" | "transmision" | "reloj";
  que: string;
  enOrden: boolean;
  detalle: string;
}

/** Solicitud del número en la cadena de bloques (la envía el sistema). */
export interface SolicitudAzar {
  transaccion: string;
  enviada: FechaHora;
  bloque?: string;
  confirmaciones: number;
  confirmacionesRequeridas?: number;
  contrato: string;
  servicio: string;
  /** Enlace al explorador de bloques. */
  explorador: string;
  /** Segundos de espera antes de abrir el procedimiento de falla. */
  tiempoMaximoSegundos: number;
}

/** Respuesta del servicio de azar con la prueba verificada por el contrato. */
export interface RespuestaAzar {
  /** Número completo (decenas de cifras). */
  numero: string;
  transaccion: string;
  llego: FechaHora;
  pruebaVerificada: boolean;
}

export interface GanadorAleatorio {
  /** Últimas `cifras` del número, con ceros a la izquierda. */
  numero: string;
  cifras: number;
  vendido: boolean;
  /** «Ana P.»: nombre corto público; vacío si no se vendió. */
  comprador?: string;
  marcado: FechaHora;
}

/** Opción del procedimiento de falla. «Reenviar la misma solicitud» es pregunta abierta (D-xx): no se ofrece. */
export type OpcionFalla = "seguir_esperando" | "suspender_reprogramar";

export interface DecisionFalla {
  opcion: OpcionFalla;
  motivo: Motivo;
  primera: Aprobacion;
  segunda?: Aprobacion;
  /** Hasta cuándo se espera con «Seguir esperando». */
  hasta?: FechaHora;
}

export type AccionSorteoAleatorio = "armar" | "aprobar_armado" | "detener" | "firmar_acta" | "proponer_falla" | "aprobar_falla";

/** TA1 · detalle de un sorteo con número aleatorio. No hay acción para pedir, repetir ni elegir un número. */
export interface SorteoAleatorio {
  id: IdRifa;
  nombre: string;
  rifador: string;
  autorizacion: string;
  sorteo: FechaHora;
  boletos: CantidadBoletos;
  vendidos: number;
  /** Cifras del ganador (`cifrasDe(boletos)`). */
  cifras: number;
  momento: MomentoSorteoAleatorio;
  /** Límite para armar (5 minutos antes del sorteo). */
  limiteArmado: FechaHora;
  revision: RevisionArmado[];
  listaSellada: { boletos: number; huella: string };
  armo?: Aprobacion;
  aprobo?: Aprobacion;
  /** Quién aprobó la rifa en A4: no arma ni firma. */
  aproboLaRifa?: Aprobacion;
  /** Personas que pueden ser la persona 2 (tienen `sorteos.armar`, no armaron ni aprobaron la rifa). */
  puedenAprobar: ClavePersona[];
  solicitud?: SolicitudAzar;
  respuesta?: RespuestaAzar;
  ganador?: GanadorAleatorio;
  publicaciones: { donde: string; hora: FechaHora }[];
  acta: { firmas: Aprobacion[]; requeridas: 2 };
  falla?: {
    desde: FechaHora;
    yaPaso: { que: string; hora?: FechaHora; texto?: string }[];
    decision?: DecisionFalla;
  };
  detencion?: { motivo: Motivo; primera: Aprobacion; segunda?: Aprobacion };
  /** Monitor de la transmisión (lo que ven los compradores). */
  transmision: { alAire: boolean; conectados?: number; senalesTexto: string; empieza: FechaHora };
  pasos: PasoLineaTiempo[];
  historial: EventoDetalle[];
  acciones: AccionOfrecida<AccionSorteoAleatorio>[];
}

/** Fila corta para llegar a TA1 desde A6. */
export interface FilaSorteoAleatorio {
  id: IdRifa;
  nombre: string;
  sorteo: FechaHora;
  momento: MomentoSorteoAleatorio;
}

/** «sin_crear» y «sin_video» solo pasan con video de verdad, antes de salir al aire. */
export type EstadoSenal = "al_aire" | "en_espera" | "caida" | "lista" | "sin_crear" | "sin_video";

export interface SenalTransmision {
  tipo: "principal" | "alterna";
  nombre: string;
  detalle: string;
  estado: EstadoSenal;
}

/** Momento de la transmisión: prueba en el canal alterno, en vivo, o en vivo por la alterna. */
export type MomentoTransmision = "prueba" | "en_vivo" | "alterna";

export type AccionTransmision = "pasar_alterna" | "volver_principal" | "mostrar_aviso" | "guardar_prueba" | "empezar" | "terminar" | "crear_senales" | "ver_claves";

/** Lo que se pega en el programa que transmite. No se guarda en ninguna parte del panel. */
export type ClavesSenales = Record<"principal" | "alterna", { servidor: string; clave: string }>;

/** TA2 · transmisión del sorteo. Desde aquí no se puede escribir un número. */
/** Lo que se manda para dejar la pantalla sin aviso. */
export const QUITAR_AVISO = "quitar";

export interface Transmision {
  id: IdRifa;
  nombre: string;
  autorizacion: string;
  sorteo: FechaHora;
  momento: MomentoTransmision;
  alAireDesde?: FechaHora;
  /** Ya se terminó: cuándo salió del aire. */
  terminada?: FechaHora;
  senales: SenalTransmision[];
  datos: { audioVideo: string; retraso: string; portada: string; grabacion: string };
  destinos: { destino: string; estado: "al_aire" | "caido" | "privado" | "sin_conectar"; /** Falta si la red no lo dice. */ ahora?: number }[];
  /** Solo con video de verdad. */
  conexion?: { creadas: boolean; minutosMaximo?: number };
  /** Falta mientras no haya video que alguien esté viendo: se muestra «—», nunca una cifra. */
  audiencia?: {
    /** En la página y la app. */
    conectados: number;
    /** Con lo que cuenta cada red. */
    total: number;
    unicos: number;
    pico: number;
    dispositivos: { nombre: string; porcentaje: number }[];
    ubicaciones: { nombre: string; porcentaje: number }[];
  };
  /** Lo que muestra el monitor: «Esperando el número», el número recibido o la portada. */
  monitor: { rotulo: string; texto: string; numero?: string };
  /** Los únicos avisos que se pueden mostrar: nadie escribe en pantalla. */
  avisos: string[];
  avisoPuesto?: string;
  /** Suspendido o ya hecho: no hay nada que transmitir hasta que tenga otra fecha. */
  sinHora?: boolean;
  fallas: { hora: FechaHora; que: string }[];
  prueba?: {
    cuando: FechaHora;
    lista: { codigo: string; texto: string; ok: boolean }[];
    notas?: string;
    guardada?: Aprobacion;
  };
  acciones: AccionOfrecida<AccionTransmision>[];
}

export const MOTIVOS_FALLA_SORTEO: OpcionMotivo[] = [
  { codigo: "sin_respuesta_red", texto: "Sin respuesta: red congestionada" },
  { codigo: "servicio_caido", texto: "El servicio de azar reporta un incidente" },
  { codigo: "saldo", texto: "La suscripción no tiene saldo" },
  { codigo: "otro", texto: "Otro motivo (descríbelo)" },
];

export const MOTIVOS_DETENER_SORTEO: OpcionMotivo[] = [
  { codigo: "orden_autoridad", texto: "Orden de la autoridad" },
  { codigo: "lista_con_error", texto: "La lista de vendidos tiene un error" },
  { codigo: "transmision", texto: "No hay transmisión posible" },
  { codigo: "otro", texto: "Otro motivo (descríbelo)" },
];

/** Lo que se guarda de la prueba del canal alterno (TA2c). */
export interface DatosPruebaTransmision {
  ok: string[];
  notas: string;
}

// ───────────────────────────── Repositorio del grupo ─────────────────────────────

export interface RepositorioOperacion {
  // A2 · Tablero
  tablero(token: string): Promise<Tablero | null>;
  /** Descartar pide un motivo de la lista; el detalle es opcional salvo con «Otro motivo». */
  descartarAlerta(token: string, id: string, motivo: Motivo): Promise<Resultado<Alerta>>;
  /** «Deshacer» del descarte: la alerta vuelve a estar abierta. */
  reabrirAlerta(token: string, id: string): Promise<Resultado<Alerta>>;

  /** Común a A3–A5: «Pasar a otra persona». */
  /** El servidor pide el motivo (lista `pasar_caso`). */
  pasarAOtraPersona(token: string, ref: RefAsignable, a: ClavePersona, motivo?: Motivo): Promise<Resultado>;

  // A3 · Perfiles
  colaPerfiles(token: string, filtro: FiltroPerfiles): Promise<PaginaCola<FilaPerfil, PestanaPerfiles, ResumenPerfiles>>;
  detallePerfil(token: string, id: IdUsuario): Promise<DetallePerfil | null>;
  aprobarPerfil(token: string, id: IdUsuario, opciones?: OpcionesAprobarPerfil): Promise<Resultado<FilaPerfil>>;
  rechazarPerfil(token: string, id: IdUsuario, motivo: Motivo, opciones: OpcionesRechazarPerfil): Promise<Resultado<FilaPerfil>>;
  /** «Ver completo»: devuelve el documento sin enmascarar y deja el registro en la bitácora. */
  verDocumento(token: string, id: IdUsuario, para?: string, motivo?: Motivo): Promise<Resultado<{ documento: string }>>;

  // A4 · Revisión de rifas
  colaRevision(token: string, filtro: FiltroRifas): Promise<PaginaCola<FilaRevision, PestanaRifas, ResumenRifas>>;
  detalleRevision(token: string, id: IdRifa): Promise<DetalleRevision | null>;
  /** Solo si todas las reglas se cumplen. Quien aprueba queda fuera del sorteo de la rifa (A6). `nota` es interna. */
  aprobarRifa(token: string, id: IdRifa, nota?: string): Promise<Resultado<FilaRevision>>;
  devolverRifa(token: string, id: IdRifa, devolucion: Devolucion): Promise<Resultado<FilaRevision>>;
  rechazarRifa(token: string, id: IdRifa, motivo: Motivo): Promise<Resultado<FilaRevision>>;
  /** Aprobación 1 de 2 de la reapertura de una rifa rechazada. */
  pedirReapertura(token: string, id: IdRifa, motivo: Motivo): Promise<Resultado<DobleAprobacion>>;
  /** Aprobación 2 de 2: otra persona, que tampoco rechazó la rifa; pide su nota. */
  aprobarReapertura(token: string, id: IdRifa, nota: string): Promise<Resultado<DobleAprobacion>>;
  rechazarReapertura(token: string, id: IdRifa, motivo: Motivo): Promise<Resultado<DobleAprobacion>>;

  // A5 · Autorizaciones
  colaAutorizaciones(
    token: string,
    filtro: FiltroAutorizaciones,
  ): Promise<PaginaCola<FilaTramite, PestanaAutorizaciones, ResumenAutorizaciones>>;
  detalleTramite(token: string, id: IdRifa): Promise<DetalleTramite | null>;
  /** Aliado y Simulado: el radicado vuelve solo. Propio: se escribe a mano (`datos`). */
  radicar(token: string, id: IdRifa, datos?: DatosRadicacionPropia): Promise<Resultado<Radicado>>;
  registrarRespuesta(token: string, id: IdRifa, respuesta: RespuestaARegistrar): Promise<Resultado<FilaTramite>>;
  /** Solo en el entorno de ensayo (modo Simulado). */
  simularRespuesta(token: string, id: IdRifa, simulada: RespuestaSimulada): Promise<Resultado<FilaTramite>>;
  desistirTramite(token: string, id: IdRifa, motivo: Motivo): Promise<Resultado<FilaTramite>>;

  // A6 · Sorteos
  colaSorteos(token: string, filtro: FiltroSorteos): Promise<PaginaCola<FilaSorteo, PestanaSorteos, ResumenSorteos>>;
  calendarioSorteos(token: string, mes: string): Promise<CalendarioSorteos | null>;
  detalleSorteo(token: string, id: IdRifa): Promise<DetalleSorteo | null>;
  /** Fuente 1 o 2, por personas distintas que no aprobaron la rifa. Reemplaza solo si hay pedido de nueva captura. */
  capturarFuente(token: string, id: IdRifa, fuente: 1 | 2, datos: DatosCaptura): Promise<Resultado<CapturaFuente>>;
  /** Una tercera persona; bloqueado si las fuentes no coinciden. Pide la casilla «Revisé las dos evidencias». */
  confirmarResultado(token: string, id: IdRifa, opciones: { revisoEvidencias: boolean }): Promise<Resultado<BoletoGanador>>;
  /** Le avisa a esa persona. No confirma nada. `a` es una clave del equipo o un `id` de `aQuienPedir`. */
  pedirConfirmacion(token: string, id: IdRifa, a: string, nota?: string): Promise<Resultado>;
  /** «Qué debe revisar» es obligatorio. */
  pedirNuevaCaptura(token: string, id: IdRifa, fuente: 1 | 2, nota: string): Promise<Resultado>;
  enviarReportePrevio(token: string, id: IdRifa): Promise<Resultado>;
  /** Aprobación 1 de 2 de la corrección de un resultado confirmado; la entrega queda en pausa. */
  pedirCorreccionResultado(
    token: string,
    id: IdRifa,
    motivo: Motivo,
    fuentes: [NuevaFuente, NuevaFuente],
  ): Promise<Resultado<DobleAprobacion>>;
  aprobarCorreccionResultado(
    token: string,
    id: IdRifa,
    opciones: { nota: string; revisoEvidencias: boolean },
  ): Promise<Resultado<DobleAprobacion>>;
  rechazarCorreccionResultado(token: string, id: IdRifa, motivo: Motivo): Promise<Resultado<DobleAprobacion>>;

  // TA1 · Sorteo con número aleatorio (sorteos.armar · sorteos.firmar_acta). Nadie pide, repite ni elige el número.
  sorteosAleatorios(token: string): Promise<FilaSorteoAleatorio[]>;
  detalleSorteoAleatorio(token: string, id: IdRifa): Promise<SorteoAleatorio | null>;
  /** Persona 1: revisó la lista y arma. */
  armarSorteo(token: string, id: IdRifa): Promise<Resultado<SorteoAleatorio>>;
  /** Persona 2: otra persona, que no armó ni aprobó la rifa. */
  aprobarArmado(token: string, id: IdRifa): Promise<Resultado<SorteoAleatorio>>;
  /** Detener antes de la hora: dos personas y un motivo (la primera propone, la segunda confirma). */
  detenerSorteo(token: string, id: IdRifa, motivo: Motivo): Promise<Resultado<SorteoAleatorio>>;
  /** Firma del acta; dos firmas distintas, con la casilla «Vi el sorteo…». */
  firmarActa(token: string, id: IdRifa, opciones: { vioElSorteo: boolean }): Promise<Resultado<SorteoAleatorio>>;
  /** Procedimiento de falla (TA1e): propone la persona 1 con motivo; la persona 2 confirma. */
  proponerFalla(token: string, id: IdRifa, opcion: OpcionFalla, motivo: Motivo): Promise<Resultado<SorteoAleatorio>>;
  aprobarFalla(token: string, id: IdRifa): Promise<Resultado<SorteoAleatorio>>;

  // TA2 · Transmisión (transmision.ver · transmision.operar)
  transmision(token: string, id: IdRifa): Promise<Transmision | null>;
  pasarSenalAlterna(token: string, id: IdRifa): Promise<Resultado<Transmision>>;
  mostrarAvisoEnPantalla(token: string, id: IdRifa, texto: string): Promise<Resultado<Transmision>>;
  guardarPruebaTransmision(token: string, id: IdRifa, datos: DatosPruebaTransmision): Promise<Resultado<Transmision>>;
}
