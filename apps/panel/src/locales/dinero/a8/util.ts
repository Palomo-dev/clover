/** A8 · lo que dice cada entrega: fechas, línea de estado de la cola y nombres de los documentos. Sin marcado: lo prueban a8 y coljuegos. */
import type { DocumentoEntrega, FilaEntrega } from "@/datos/tipos/dinero";
import { cuando, fecha, hora } from "@/locales/formato";
import { dia, diaCorto } from "../piezas";

export const RUTA = "/entregas";

export const NOMBRE_DOCUMENTO: Record<DocumentoEntrega["tipo"], { nombre: string; que: string }> = {
  acta: { nombre: "Acta de entrega", que: "el acta" },
  declaracion: { nombre: "Declaración juramentada", que: "la declaración" },
  foto: { nombre: "Foto de la entrega", que: "la foto" },
};

/** En un combo cada premio es una entrega: la rifa sola no la identifica. */
export const claveEntrega = (f: FilaEntrega): string => (f.cual ? `${f.rifa.id}~${f.cual.id}` : f.rifa.id);

/** «el acta, la declaración y la foto». */
export function enumerar(partes: string[]): string {
  return partes.length > 1 ? `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}` : (partes[0] ?? "");
}

const aLasDoce = (f: string) => (/^\d{4}-\d{2}-\d{2}$/.test(f) ? `${f}T12:00:00-05:00` : f);
const UN_DIA = 86_400_000;

/** Días completos que pasaron desde el vencimiento. `hoy` es el día de la historia, «2026-12-04». */
export function diasDeAtraso(vence: string, hoy: string): number {
  return Math.max(0, Math.round((Date.parse(aLasDoce(hoy)) - Date.parse(aLasDoce(vence))) / UN_DIA));
}

/** «hoy», «mañana» o «05/12/2026». */
export function queDia(cita: string, hoy: string): string {
  if (fecha(cita) === dia(hoy)) return "hoy";
  if (fecha(cita) === fecha(new Date(Date.parse(aLasDoce(hoy)) + UN_DIA).toISOString())) return "mañana";
  return fecha(cita);
}

/** «Mañana, 10:00», para la cifra grande. */
export function textoCita(cita: string, hoy: string): string {
  const d = queDia(cita, hoy);
  return `${d.charAt(0).toUpperCase()}${d.slice(1)}, ${hora(cita)}`;
}

/** Línea 2 de la fila: «RF-00146 · Andrés Muñoz» o «RF-00139 · por confirmar». */
export function lineaRifa(f: FilaEntrega): string {
  return `${f.rifa.id} · ${f.ganador ? (f.ganador.nombre ?? f.ganador.alias) : "por confirmar"}`;
}

/** «29/11», «hoy 10:42» para las cerradas y «—» mientras no haya resultado. */
export function fechaFila(f: FilaEntrega, hoy: string): string {
  if (f.cerrada) return fecha(f.cerrada) === dia(hoy) ? cuando(f.cerrada, `${hoy}T23:00:00-05:00`) : diaCorto(f.cerrada, hoy);
  return f.vence ? diaCorto(f.vence, hoy) : "—";
}

/** Bajo la fecha, lo más urgente de la entrega. */
export function lineaEstado(f: FilaEntrega, hoy: string): string {
  if (f.estado === "cerrada") return "Cerrada";
  if (f.estado === "esperando_resultado") return "Falta el resultado";
  // A-19 y A-17: van antes que el plazo de la entrega.
  if (f.declaracionVencida) return "Declaración vencida";
  if (f.estadoPremio === "prescrito" || f.estado === "prescrito") return "Premio prescrito";
  if (f.pausada) return "En pausa";
  if (f.estado === "vencida") return "Vencida";
  if (f.estado === "falta_declaracion") return "Falta declaración";
  if (f.estado === "acta_por_revisar") return "Acta por revisar";
  if (f.estado === "correccion_pedida") return "Corrección pedida";
  if (f.agendada) return `Agendada ${queDia(f.agendada, hoy).replace(/\/\d{4}$/, "")}`;
  return f.alerta ? `Alerta ${f.alerta}` : "Por agendar";
}
