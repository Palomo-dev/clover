/**
 * Revisión automática: el sistema mira identidades, papeles de los premios, videos, rifas y fotos antes
 * que una persona. Aprueba lo que cumple todo; lo que no, lo decide una persona. Nunca rechaza.
 */
import type { FechaHora, FiltroCola, OpcionMotivo, Pagina, Resultado } from "./comun";

export type ColorRevision = "verde" | "amarillo" | "rojo";
export type AreaRevision = "identidad" | "papeles" | "videos" | "rifas" | "fotos";
export type ModoRevision = "encendida" | "observacion" | "apagada";
export const AREAS_REVISION: AreaRevision[] = ["identidad", "papeles", "videos", "rifas", "fotos"];

/** Con lo que el sistema frenó, aprobar pide explicar por qué con al menos estos caracteres. */
export const MINIMO_EXPLICACION = 20;

export interface CondicionRevision {
  clave: string;
  titulo: string;
  color: ColorRevision;
  detalle: string;
  /** En puntos básicos: 9500 = 95 %. */
  valorPb?: number;
  minimoPb?: number;
}

/** Lo que ve en su cola quien decide: el color y por qué. */
export interface RevisionAutomatica {
  codigo: string;
  color: ColorRevision | null;
  /** «Todo claro», «Hay una duda», «Se frenó», «Sin revisar todavía». */
  texto: string;
  accion: string;
  /** El área solo anota lo que habría hecho. */
  enObservacion: boolean;
  razones: Pick<CondicionRevision, "clave" | "titulo" | "color" | "detalle">[];
  /** Lo que se midió, de 0 a 100, con su mínimo. */
  puntajes?: { clave: string; valor: number; minimo: number; cumple: boolean }[];
  version?: string;
  revisada?: FechaHora;
}

export const frenada = (x: RevisionAutomatica | undefined): boolean => x?.accion === "frenada";

export interface CambioArea {
  desde: ModoRevision;
  hacia: ModoRevision;
  /** Quién lo hizo; sin nombre, se apagó sola. */
  quien?: string;
  aprobo?: string;
  cuando: FechaHora;
  explicacion?: string;
}

export interface ResumenArea {
  area: AreaRevision;
  nombre: string;
  /** Estado que se ve: puede ser `sin_respuesta` aunque el modo siga encendido. */
  estado: ModoRevision | "sin_respuesta";
  modo: ModoRevision;
  texto: string;
  enEspera: number;
  llegaron: number;
  sistema: number;
  listas: number;
  persona: number;
  frenadas: number;
  soloAnotadas: number;
  porRevisar: number;
  ultimoCambio?: CambioArea;
  /** Código del pedido de encender (AP-…): espera a otra persona. */
  pedidoEncender?: string;
}

export interface FilaRevisionAutomatica {
  codigo: string;
  area: AreaRevision;
  areaNombre: string;
  /** RF-, VD- o US-: a dónde se va a decidir. */
  objeto: string;
  nombre: string;
  color: ColorRevision | null;
  colorTexto?: string;
  accion: string;
  accionTexto: string;
  razon?: string;
  creada: FechaHora;
  revisada?: FechaHora;
  decisionPersona?: "aprobo" | "no_aprobo";
  decididaPor?: string;
}

export interface ResumenRevision {
  dia: string;
  porElSistema: number;
  total: number;
  porcentaje?: number;
  areas: ResumenArea[];
  pasaronAUnaPersona: FilaRevisionAutomatica[];
  muestraPendiente: number;
}

export interface MinimoArea {
  clave: string;
  valor: number | boolean | string | string[];
  unidad: string;
  descripcion: string;
  /** Se puede probar qué habría pasado con otro valor. */
  simulable: boolean;
}

export interface DetalleArea extends ResumenArea {
  version: string;
  minimos: MinimoArea[];
  siempreUnaPersona: string[];
  ultimos30: {
    comparadas: number;
    coinciden: number;
    coincidenPorcentaje?: number;
    aprobadasDeMas: number;
    muestraBien: number;
    muestraErrores: number;
    muestraPendiente: number;
    aciertosPorcentaje?: number;
  };
  cambios: CambioArea[];
}

export interface SimulacionArea {
  clave: string;
  vigente: number;
  valor: number;
  dias: number;
  revisadas: number;
  masAUnaPersona: number;
  menosAUnaPersona: number;
}

export interface CasoRevision extends FilaRevisionAutomatica {
  condiciones: CondicionRevision[];
  version?: string;
  sinAnalisis: boolean;
  intentos: number;
  proximoIntento?: FechaHora;
  muestra?: FilaMuestra;
  anteriores: FilaRevisionAutomatica[];
}

export interface FilaMuestra {
  /** RV-: el mismo código de la revisión. */
  codigo: string;
  area: AreaRevision;
  objeto: string;
  nombre: string;
  /** `azar` o `reportes`. */
  origen: string;
  estado: "pendiente" | "bien" | "error";
  elegida: FechaHora;
  miradaPor?: string;
  mirada?: FechaHora;
  condicion?: string;
  explicacion?: string;
}

export interface FiltroRevision extends FiltroCola {
  area?: AreaRevision;
  color?: ColorRevision;
  accion?: string;
}

/** Las mismas listas `revision_apagar` y `revision_encender` del servidor. */
export const MOTIVOS_APAGAR_REVISION: OpcionMotivo[] = [
  { codigo: "deja_pasar_errores", texto: "Está dejando pasar errores" },
  { codigo: "frena_de_mas", texto: "Está frenando cosas que están bien" },
  { codigo: "cambio_de_reglas", texto: "Van a cambiar las reglas" },
  { codigo: "mantenimiento", texto: "Mantenimiento del análisis" },
  { codigo: "otro", texto: "Otro" },
];
export const MOTIVOS_ENCENDER_REVISION: OpcionMotivo[] = [
  { codigo: "minimos_corregidos", texto: "Se corrigieron los mínimos" },
  { codigo: "reglas_corregidas", texto: "Se corrigieron las reglas" },
  { codigo: "coincide_con_el_equipo", texto: "Ya coincide con lo que decide el equipo" },
  { codigo: "mantenimiento_terminado", texto: "Terminó el mantenimiento" },
  { codigo: "otro", texto: "Otro" },
];

export interface RepositorioAutomatica {
  resumenRevision(token: string): Promise<Resultado<ResumenRevision>>;
  areaRevision(token: string, area: AreaRevision): Promise<Resultado<DetalleArea>>;
  simularMinimo(token: string, area: AreaRevision, clave: string, valor: number): Promise<Resultado<SimulacionArea>>;
  casosRevision(token: string, filtro: FiltroRevision): Promise<Resultado<Pagina<FilaRevisionAutomatica>>>;
  casoRevision(token: string, codigo: string): Promise<Resultado<CasoRevision>>;
  muestraRevision(token: string, filtro: FiltroCola): Promise<Resultado<Pagina<FilaMuestra>>>;
  apagarRevision(token: string, area: AreaRevision, motivo: { codigo: string; explicacion: string }): Promise<Resultado>;
  pedirEncenderRevision(
    token: string, area: AreaRevision, modo: "encendida" | "observacion", motivo: { codigo: string; explicacion: string },
  ): Promise<Resultado>;
  reintentarRevision(token: string, area: AreaRevision): Promise<Resultado>;
  responderMuestra(token: string, codigo: string, respuesta: { deAcuerdo: boolean; condicion?: string; explicacion?: string }): Promise<Resultado>;
}
