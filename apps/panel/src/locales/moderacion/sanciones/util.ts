/** A15 · textos y cuentas de Sanciones, sin estado. */
import type { DiasSuspension, EstadoSancion, FilaSancion, PestanaSanciones, ResumenSancion, TipoSancion } from "@/datos/tipos/moderacion";
import { cuando, fecha } from "@/locales/formato";
import { ESTADO_FILA_SANCION, motivoSancion, SANCION_MINUSCULA } from "../textos";

export const RUTA = "/sanciones";
export const PESTANAS: PestanaSanciones[] = ["pendientes", "advertidos", "suspendidos", "expulsados", "levantadas"];

const DIA = 24 * 3600_000;
/** Lo que dura una advertencia en el historial. */
export const DIAS_ADVERTENCIA = 180;

export const masDias = (iso: string, dias: number) => new Date(new Date(iso).getTime() + dias * DIA).toISOString();

/** «Suspensión de 30 días», «Advertencia». */
export function nombreLargo(tipo: TipoSancion, dias?: DiasSuspension): string {
  const nombre = SANCION_MINUSCULA[tipo];
  return `${nombre.charAt(0).toUpperCase()}${nombre.slice(1)}${tipo === "suspension" && dias ? ` de ${dias} días` : ""}`;
}

export const nombreEnFrase = (tipo: TipoSancion, dias?: DiasSuspension) => nombreLargo(tipo, dias).replace(/^./, (c) => c.toLowerCase());

/** Debajo del alias: qué se pide, o la sanción y su motivo. */
export function lineaFila(f: FilaSancion): string {
  const p = f.pedido;
  switch (p.clase) {
    case "expulsion":
      return `${f.id} · Expulsión`;
    case "levantar_expulsion":
      return `${f.id} · Levantar expulsión`;
    case "advertencia":
      return `${f.id} · Advertencia`;
    case "apelacion":
      return `${f.id} · Apela una ${SANCION_MINUSCULA[p.tipo]}`;
    case "sancion": {
      const cual = p.tipo === "suspension" ? `${p.dias ?? 0} días` : f.estado === "levantada" ? nombreLargo(p.tipo) : undefined;
      return [cual, motivoSancion(p.motivo)].filter(Boolean).join(" · ");
    }
  }
}

/** A la derecha, bajo la fecha. */
export function estadoFila(f: FilaSancion, tuya = false): string {
  if (tuya) return "La pusiste tú";
  if (f.estado === "aprobacion_1_de_2") return "1 de 2";
  if (f.estado === "advertido") return "Advertencia";
  return ESTADO_FILA_SANCION[f.estado];
}

/** Lo pendiente vence a una hora; lo demás se lee por día: «13/01». */
export function fechaFila(f: FilaSancion, ahora: string): string {
  if (f.pedido.clase !== "sancion") return cuando(f.vence, ahora);
  return fecha(f.vence) === fecha(ahora) ? cuando(f.vence, ahora) : fecha(f.vence).slice(0, 5);
}

export const ROTULO: Record<PestanaSanciones, string> = {
  pendientes: "Vence",
  advertidos: "Deja de contar",
  suspendidos: "Termina",
  expulsados: "Expulsión",
  levantadas: "Se levantó",
};

/** «5 pendientes: 3 apelaciones y 2 segundas aprobaciones». */
export function resumenPendientes(r: { pendientes: number; apelaciones: number; segundaAprobacion: number }): string {
  if (r.pendientes === 0) return "Nada pendiente";
  const partes = [
    ...(r.apelaciones ? [`${r.apelaciones} ${r.apelaciones === 1 ? "apelación" : "apelaciones"}`] : []),
    ...(r.segundaAprobacion ? [`${r.segundaAprobacion} ${r.segundaAprobacion === 1 ? "segunda aprobación" : "segundas aprobaciones"}`] : []),
  ];
  return `${r.pendientes} ${r.pendientes === 1 ? "pendiente" : "pendientes"}: ${partes.join(" y ")}`;
}

/** Las sanciones de antes como datos: «Advertencias: 1, por lo mismo», «Suspensiones: 1, de 7 días». */
export function anterioresComoDatos(antes: ResumenSancion[], motivos: string[]): { etiqueta: string; valor: string }[] {
  const de = (t: TipoSancion) => antes.filter((x) => x.tipo === t);
  const porLoMismo = (x: ResumenSancion[]) => (x.every((s) => motivos.includes(s.motivo)) ? ", por lo mismo" : "");
  const [sus, adv, exp] = [de("suspension"), de("advertencia"), de("expulsion")];
  if (antes.length === 0) return [{ etiqueta: "Otras sanciones", valor: "Ninguna" }];
  return [
    ...(sus.length ? [{ etiqueta: "Suspensiones", valor: sus.length === 1 ? `1, de ${sus[0]?.dias ?? 0} días` : String(sus.length) }] : []),
    ...(adv.length ? [{ etiqueta: "Advertencias", valor: `${adv.length}${porLoMismo(adv)}` }] : []),
    ...(exp.length ? [{ etiqueta: "Expulsiones", valor: `${exp.length}${exp.every((x) => x.estado === "pendiente_segunda") ? ", por confirmar" : ""}` }] : []),
  ];
}

const VIGENTE: Record<TipoSancion, string> = { advertencia: "Advertido", suspension: "Suspendido", expulsion: "Expulsado" };

/** La etiqueta del detalle. */
export function estadoSancion(estado: EstadoSancion, tipo: TipoSancion): string {
  const otros: Record<Exclude<EstadoSancion, "vigente">, string> = {
    apelada: VIGENTE[tipo],
    levantada: "Levantada",
    cumplida: "Cumplida",
    reemplazada: "Reemplazada",
    rechazada: "Rechazada",
    pendiente_segunda: "Aprobación 1 de 2",
  };
  return estado === "vigente" ? VIGENTE[tipo] : otros[estado];
}
