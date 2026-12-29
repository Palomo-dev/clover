/**
 * Piezas de las pantallas del grupo «Operación» (A2–A6), sin estado: sirven en
 * componentes de servidor y de cliente. El marcado es el de diseno/panel/fuente/A0*.html.
 */
import type { ReactNode } from "react";
import type { ClavePersona, EstadoRifa, FechaHora, Pantalla, Riesgo, TonoEtiqueta } from "@/datos/tipos/comun";
import { Icono, type NombreIcono } from "@/locales/Icono";
import { fecha } from "@/locales/formato";

// ───────────────────────────── Nombres ─────────────────────────────

const NOMBRES: Record<string, string> = {
  agomez: "Andrea Gómez",
  jtorres: "Julián Torres",
  crios: "Camila Ríos",
  smejia: "Santiago Mejía",
  vortiz: "Valentina Ortiz",
  dcardenas: "Daniel Cárdenas",
  "fiscal.01": "fiscal.01",
};
/** Nombre de cada persona del equipo. Quien no está en la lista sale tal como lo manda el servidor. */
export const NOMBRE_PERSONA = new Proxy(NOMBRES, { get: (t, k) => (typeof k === "string" ? (t[k] ?? k) : undefined) }) as Record<ClavePersona, string>;

export const NOMBRE_PANTALLA: Partial<Record<Pantalla, string>> = {
  A2: "Tablero", A3: "Perfiles", A4: "Revisión de rifas", A5: "Autorizaciones", A6: "Sorteos", A7: "Finanzas", A8: "Entregas",
  A9: "Reclamos y fraude", A13: "Videos", A14: "Reportes", A15: "Sanciones", A16: "Calidad del asistente",
};

export const minuscula = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

// ───────────────────────────── Texto con datos en Mono ─────────────────────────────

/** Ids, fechas, horas, montos y porcentajes que van en Geist Mono dentro de un texto. */
import { ConMono } from "../ConMono";
export { ConMono };

// ───────────────────────────── Etiquetas ─────────────────────────────

export const ESTADO_RIFA: Record<EstadoRifa, { texto: string; tono: TonoEtiqueta | "base"; icono?: NombreIcono }> = {
  borrador: { texto: "Borrador", tono: "neutra" },
  en_revision: { texto: "En revisión", tono: "pendiente" },
  devuelta: { texto: "Devuelta", tono: "pendiente" },
  rechazada: { texto: "Rechazada", tono: "alerta", icono: "error-circulo" },
  aprobada: { texto: "Aprobada", tono: "exito", icono: "check" },
  radicada: { texto: "Radicada", tono: "pendiente" },
  autorizada: { texto: "Autorizada", tono: "ganador" },
  en_venta: { texto: "En venta", tono: "activa" },
  ventas_cerradas: { texto: "Ventas cerradas", tono: "neutra" },
  sorteo_por_confirmar: { texto: "Sorteo por confirmar", tono: "pendiente" },
  sorteada: { texto: "Sorteada", tono: "base" },
  premio_entregado: { texto: "Premio entregado", tono: "ganador" },
  liquidada: { texto: "Liquidada", tono: "neutra" },
  suspendida: { texto: "Suspendida", tono: "alerta" },
  cancelada: { texto: "Cancelada", tono: "alerta" },
};

export function Etiq({ texto, tono = "neutra", icono }: { texto: ReactNode; tono?: TonoEtiqueta | "base"; icono?: NombreIcono }) {
  return (
    <span className={tono === "base" ? "cl-etiqueta" : `cl-etiqueta cl-etiqueta--${tono}`}>
      {icono && <Icono nombre={icono} />}
      {texto}
    </span>
  );
}

export function EtiquetaEstado({ estado }: { estado: EstadoRifa }) {
  const e = ESTADO_RIFA[estado];
  return <Etiq texto={e.texto} tono={e.tono} {...(e.icono ? { icono: e.icono } : {})} />;
}

/** «Alto» en la cola, «Riesgo alto» en el detalle. Siempre con palabra. */
export function EtiquetaRiesgo({ riesgo, largo = false }: { riesgo: Riesgo; largo?: boolean }) {
  return <Etiq texto={largo ? `Riesgo ${riesgo}` : riesgo.charAt(0).toUpperCase() + riesgo.slice(1)} />;
}

// ───────────────────────────── Fechas de la cola ─────────────────────────────

export const esHoy = (x: FechaHora, ahora: FechaHora) => fecha(x) === fecha(ahora);
