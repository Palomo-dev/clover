/**
 * A7 Finanzas · lógica de presentación sin estado: qué hacer con cada acción del detalle
 * (botón, botón con candado y su razón, o nada), qué dice cada fila de la cola y los textos
 * por pestaña. Sirve en servidor y en cliente. `presentar` lo usa también TA3.
 */
import type { ClavePersona, Permiso, Persona } from "@/datos/tipos/comun";
import type {
  Bloqueo, EstadoDesembolso, EstadoDevolucion, FilaConciliacion, FilaContracargo, FilaDerechos, FilaDesembolso, FilaDevolucion,
  PestanaFinanzas, SegmentoDesembolsos,
} from "@/datos/tipos/dinero";
import { ETIQUETA_CONTRACARGO } from "@/datos/tipos/dinero";
import type { Parametros } from "@/locales/cola";
import { boleto, fechaHora, pesos } from "@/locales/formato";
import { diaCorto, nombrePersona } from "../piezas";

export const RUTA = "/finanzas";

/** «N.º 0427», o «N.º 0427, 0431 y 2 más» cuando la compra tuvo varios. */
export function boletosDe(f: Pick<FilaContracargo, "boleto" | "boletos" | "rifa">): string {
  const todos = (f.boletos ?? [f.boleto]).map((n) => boleto(n, f.rifa.boletos));
  if (todos.length <= 3) return todos.length === 1 ? (todos[0] as string) : `${todos.slice(0, -1).join(", ")} y ${todos.at(-1)}`;
  return `${todos.slice(0, 2).join(", ")} y ${todos.length - 2} más`;
}

/** Lo que cada detalle necesita saber de la sesión y de la URL. */
export interface ContextoA7 {
  yo: ClavePersona;
  equipo: Persona[];
  /** Parámetros de la URL con el `id` elegido (aunque haya llegado por omisión). */
  p: Parametros;
  /** Día de la historia, «2026-12-04». */
  hoy: string;
  permisos: Permiso[];
}

export const PESTANAS: { codigo: PestanaFinanzas; texto: string }[] = [
  { codigo: "desembolsos", texto: "Desembolsos" },
  { codigo: "conciliacion", texto: "Conciliación" },
  { codigo: "derechos", texto: "Derechos" },
  { codigo: "devoluciones", texto: "Devoluciones" },
  { codigo: "contracargos", texto: "Contracargos" },
  { codigo: "comisiones", texto: "Comisiones" },
];

export const SEGMENTOS: { codigo: SegmentoDesembolsos; texto: string }[] = [
  { codigo: "abiertos", texto: "Abiertos" },
  { codigo: "por_aprobar", texto: "Por aprobar" },
  { codigo: "solos", texto: "Solos" },
  { codigo: "retenidos", texto: "Retenidos" },
  { codigo: "pagados", texto: "Pagados" },
];

export function leerPestana(v: string | undefined): PestanaFinanzas {
  return PESTANAS.some((p) => p.codigo === v) ? (v as PestanaFinanzas) : "desembolsos";
}

export function leerSegmento(v: string | undefined): SegmentoDesembolsos {
  return SEGMENTOS.some((s) => s.codigo === v) ? (v as SegmentoDesembolsos) : "abiertos";
}

/** Una línea bajo la cola. */
export const AYUDA: Record<Exclude<PestanaFinanzas, "comisiones">, string> = {
  desembolsos: "Un desembolso se puede pedir cuando la entrega está cerrada. Quien lo pide no lo aprueba.",
  conciliacion: "Una rifa se concilia cuando cada pago de la pasarela tiene su boleto y cada diferencia tiene explicación.",
  derechos: "Los derechos de explotación son el 14 % del total emitido. El rifador los paga antes de radicar la rifa.",
  devoluciones: "Toda devolución pide dos aprobaciones. Quien la pide no la aprueba.",
  contracargos: "Un contracargo se responde con evidencia antes de la fecha límite del banco.",
};

/** Cola vacía sin búsqueda ni filtros. */
export const VACIO: Record<Exclude<PestanaFinanzas, "comisiones">, { titulo: string; texto: string }> = {
  desembolsos: { titulo: "No hay desembolsos", texto: "Llegan cuando se cierra la entrega de una rifa." },
  conciliacion: { titulo: "Todo está conciliado", texto: "Las diferencias se abren con el corte diario de la pasarela." },
  derechos: { titulo: "No hay derechos por verificar", texto: "Llegan cuando un rifador consigna los de su rifa." },
  devoluciones: { titulo: "No hay devoluciones", texto: "Llegan de la conciliación, de los reclamos o de una rifa suspendida." },
  contracargos: { titulo: "No hay contracargos", texto: "Llegan cuando un banco le avisa a la pasarela." },
};

export const VACIO_SEGMENTO: Record<SegmentoDesembolsos, { titulo: string; texto: string }> = {
  abiertos: VACIO.desembolsos,
  por_aprobar: { titulo: "No hay desembolsos por aprobar", texto: "Llegan cuando alguien del equipo los pide." },
  solos: { titulo: "Ningún pago sale solo", texto: "Aquí quedan los que cumplen todo y salen sin que nadie los pida." },
  retenidos: { titulo: "No hay desembolsos retenidos", texto: "Aquí quedan los que esperan la entrega o una revisión." },
  pagados: { titulo: "Todavía no hay pagados", texto: "Aparecen aquí con su comprobante." },
};

/** «No pudimos cargar los desembolsos.» */
export const QUE_SE_CARGA: Record<PestanaFinanzas, string> = {
  desembolsos: "los desembolsos",
  conciliacion: "la conciliación",
  derechos: "los derechos",
  comisiones: "las comisiones",
  devoluciones: "las devoluciones",
  contracargos: "los contracargos",
};

/** «10 desembolsos», al pie de los filtros. */
export const NOMBRE_FILAS: Record<Exclude<PestanaFinanzas, "comisiones">, [string, string]> = {
  desembolsos: ["desembolso", "desembolsos"],
  conciliacion: ["rifa", "rifas"],
  derechos: ["rifa", "rifas"],
  devoluciones: ["devolución", "devoluciones"],
  contracargos: ["contracargo", "contracargos"],
};

/** Qué hacer con una acción del detalle. */
export type Presentacion = { tipo: "boton" } | { tipo: "bloqueado"; razon: string } | { tipo: "nada" };

/**
 * Lo que el rol no puede hacer no se muestra (`sin_permiso`, `solo_lectura`) y lo que el
 * estado ya no permite tampoco (`estado`). Las demás razones se muestran con el botón bloqueado.
 */
export function presentar(accion: true | Bloqueo, yo: ClavePersona, equipo: Persona[]): Presentacion {
  if (accion === true) return { tipo: "boton" };
  if (accion.razon === "sin_permiso" || accion.razon === "solo_lectura" || accion.razon === "estado") return { tipo: "nada" };
  return { tipo: "bloqueado", razon: textoBloqueo(accion, yo, equipo) };
}

export function textoBloqueo(b: Bloqueo, yo: ClavePersona, equipo: Persona[]): string {
  const quien = nombrePersona(b.quien, equipo);
  const cuando = b.cuando ? fechaHora(b.cuando) : "";
  switch (b.razon) {
    case "pidio_el_desembolso":
      return !b.quien || b.quien === yo
        ? "No puedes aprobarlo: tú lo pediste. Lo aprueba otra persona de Finanzas o el superadministrador."
        : `Lo pidió ${quien}${cuando ? ` el ${cuando}` : ""}. Quien pide un desembolso no lo aprueba.`;
    case "pidio_la_devolucion":
      return !b.quien || b.quien === yo
        ? "No puedes aprobarla: tú la pediste. La aprueban otras dos personas."
        : `La pidió ${quien}${cuando ? ` el ${cuando}` : ""}. Quien pide una devolución no la aprueba.`;
    case "ya_aprobaste":
      return "Ya diste la primera aprobación. La segunda la da otra persona.";
    case "propusiste_el_cambio":
      return "Lo propusiste tú. Lo aprueba otra persona con permiso.";
    case "entrega_abierta":
      return "Los pagos al rifador solo salen con la entrega cerrada.";
    case "partidas_abiertas": {
      const n = b.cantidad ?? 0;
      return n === 1 ? "Falta 1 partida por resolver." : `Faltan ${n} partidas por resolver.`;
    }
    case "pago_incompleto":
      return `Faltan ${pesos(b.cantidad ?? 0)} para poder verificar.`;
    case "sin_permiso":
      return "Tu rol no tiene permiso para esto.";
    case "solo_lectura":
      return "Acceso de solo lectura.";
    case "estado":
      return "Ya no se puede hacer en este estado.";
  }
}

// ───────────────────────────── Qué dice cada fila ─────────────────────────────

const ESTADO_DESEMBOLSO: Partial<Record<EstadoDesembolso, string>> = {
  por_pedir: "Por pedir",
  en_transferencia: "En transferencia",
  devuelto_banco: "Devuelto por el banco",
};

/** «Vence hoy», «1 de 2 · 07/12», «Retenido», «Falta el sorteo», «Pagado 04/12». */
export function lineaDesembolso(f: FilaDesembolso, hoy: string): string {
  if (f.estado === "retenido") return f.retencion?.causa === "sorteo" ? "Falta el sorteo" : "Retenido";
  if (f.estado === "pagado") return f.pagado ? `Pagado ${diaCorto(f.pagado, hoy)}` : "Pagado";
  const fijo = ESTADO_DESEMBOLSO[f.estado];
  if (fijo) return fijo;
  if (f.estado === "aprobacion_1") return f.vence ? `1 de 2 · ${diaCorto(f.vence, hoy)}` : "1 de 2";
  return f.vence ? `Vence ${diaCorto(f.vence, hoy)}` : "Por aprobar";
}

export function lineaConciliacion(f: FilaConciliacion): string {
  if (f.estado === "conciliado") return "Conciliada";
  return f.partidasAbiertas > 0 ? plural(f.partidasAbiertas, "abierta", "abiertas") : "Por conciliar";
}

export function lineaDerechos(f: FilaDerechos, hoy: string): string {
  if (f.estado === "girado") return f.girado ? `Girado ${diaCorto(f.girado, hoy)}` : "Girado";
  if (f.estado === "pago_incompleto") return `Faltan ${pesos(f.valor - f.consignado, f.rifa.moneda)}`;
  return f.estado === "verificado" ? "Verificado" : "Por verificar";
}

const ESTADO_DEVOLUCION: Record<Exclude<EstadoDevolucion, "aprobacion_1">, string> = {
  por_aprobar: "Por aprobar",
  retenida: "Retenida",
  devuelta: "Devuelta",
  en_pago: "En pago",
  fallida: "Falló el pago",
  anulada: "Anulada",
};

export function lineaDevolucion(f: FilaDevolucion, hoy: string): string {
  if (f.estado === "aprobacion_1") return f.vence ? `1 de 2 · ${diaCorto(f.vence, hoy)}` : "1 de 2";
  return ESTADO_DEVOLUCION[f.estado];
}

export function lineaContracargo(f: FilaContracargo, hoy: string): string {
  return f.estado === "por_responder" ? `Vence ${diaCorto(f.vence, hoy)}` : ETIQUETA_CONTRACARGO[f.estado].texto;
}

/** «2026-11» → «Sorteos de noviembre de 2026». */
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export function textoPeriodo(periodo: string): string {
  const [anio, mes] = periodo.split("-");
  const m = MESES[Number(mes) - 1];
  return m ? `Sorteos de ${m} de ${anio}` : periodo;
}

/** «Noviembre de 2026», en el selector del mes. */
export function nombreMes(periodo: string): string {
  const t = textoPeriodo(periodo).replace("Sorteos de ", "");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Plural sencillo: «1 partida», «3 partidas», «1 abierta», «2 abiertas». */
export function plural(n: number, uno: string, varios: string): string {
  return `${n.toLocaleString("es-CO")} ${n === 1 ? uno : varios}`;
}

/** Una devolución que la pasarela no pudo entregar se vuelve a enviar; no pide otra aprobación. */
export const puedeReintentar = (d: { estado: string }, c: ContextoA7) => d.estado === "fallida" && c.permisos.includes("finanzas.devolver");
