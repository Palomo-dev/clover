/**
 * A9 · filas de la cola. Arriba el asunto y cuándo vence; debajo «CS-0418 · Juan Carlos Pineda»
 * y, según la pestaña, quién lo tiene, el riesgo o cómo terminó.
 */
import type { ClavePersona } from "@/datos/tipos/comun";
import type { FilaCaso } from "@/datos/tipos/dinero";
import { cuando } from "@/locales/formato";
import { Fila } from "@/locales/marco";
import { textoCanal } from "../a8/coljuegos";
import { sinSigla } from "../piezas";
import { nombreDe } from "./util";

/** Canal y motivo de una alerta de ingreso bloqueado (A-07), para su segunda línea. */
export type IngresoFila = { canal: "app" | "panel"; motivo: string };

/** Quiénes: la persona del caso, las cuentas de la alerta o quien escribió el mensaje bloqueado. */
export function participantesTexto(f: FilaCaso): string {
  if (f.tipo === "alerta") return f.participantes.map((p) => (p.papel === "rifador" ? sinSigla(nombreDe(p.usuario)) : p.usuario.alias)).join(" y ");
  const p = f.tipo === "bloqueo" ? (f.participantes.find((x) => x.papel === "rifador") ?? f.participantes[0]) : f.participantes[0];
  return p ? sinSigla(nombreDe(p.usuario)) : "";
}

export function lineaCaso(f: FilaCaso, ingreso?: IngresoFila): string {
  if (f.clase === "ingreso_bloqueado") {
    return [f.id, ingreso ? textoCanal(ingreso.canal) : undefined, ingreso?.motivo ?? participantesTexto(f)].filter(Boolean).join(" · ");
  }
  return [f.id, participantesTexto(f)].filter(Boolean).join(" · ");
}

/** A la derecha, bajo la fecha: «Tuyo», «Sin asignar», «En Finanzas», «Riesgo alto». */
export function situacion(f: FilaCaso, yo: ClavePersona, nombres: Partial<Record<ClavePersona, string>> = {}): string {
  if (f.estado === "esperando_finanzas") return "En Finanzas";
  if (f.estado === "escalado_cumplimiento") return "En Cumplimiento";
  if (f.tipo !== "soporte" && f.riesgo) return `Riesgo ${f.riesgo}`;
  if (!f.responsable) return "Sin asignar";
  return f.responsable === yo ? "Tuyo" : (nombres[f.responsable] ?? f.responsable);
}

export function FilasReclamos({
  filas,
  elegida,
  href,
  ahora,
  yo,
  nombres,
  resultados,
  ingresos = {},
}: {
  filas: FilaCaso[];
  elegida?: string;
  href: (id: string) => string;
  ahora: string;
  yo: ClavePersona;
  nombres: Partial<Record<ClavePersona, string>>;
  /** Solo en «Cerrados»: cómo terminó cada caso, por id. */
  resultados?: Record<string, string>;
  ingresos?: Record<string, IngresoFila>;
}) {
  return filas.map((f) => (
    <Fila
      key={f.id}
      titulo={f.asunto}
      detalle={lineaCaso(f, f.ingreso ?? ingresos[f.id])}
      dato={cuando(resultados ? (f.cerrado ?? f.vence) : f.vence, ahora)}
      datoDetalle={resultados ? (resultados[f.id] ?? "Cerrado") : situacion(f, yo, nombres)}
      vencida={!resultados && f.vence < ahora}
      elegida={f.id === elegida}
      href={href(f.id)}
    />
  ));
}
