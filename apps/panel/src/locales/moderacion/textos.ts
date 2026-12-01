/**
 * Textos de interfaz de A13–A16 que salen de códigos del repositorio
 * (motivos, tipos, orígenes, estados). Fuente: diseno/panel/g3.md.
 */
import type { OpcionMotivo, Riesgo, TipoUsuario } from "@/datos/tipos/comun";
import type {
  DiasSuspension, EstadoFilaSancion, OrigenConversacion, PedidoPendiente, TipoObjetivoReporte, TipoSancion,
} from "@/datos/tipos/moderacion";
import {
  FALLAS_ASISTENTE, MOTIVOS_APROBAR_CON_FALLA, MOTIVOS_CAMBIAR_LIMITE, MOTIVOS_CONFIRMAR_SANCION, MOTIVOS_DESCARTE,
  MOTIVOS_ESCALAR, MOTIVOS_LEVANTAR_SANCION, MOTIVOS_RECHAZAR_EXPULSION, MOTIVOS_RECHAZO_VIDEO, MOTIVOS_REPORTE,
  MOTIVOS_SANCION, MOTIVOS_SIN_CAMBIOS,
} from "@/datos/tipos/moderacion";
import type { NombreIcono } from "../Icono";

export function textoDe(lista: OpcionMotivo[], codigo: string | undefined): string {
  return lista.find((o) => o.codigo === codigo)?.texto ?? codigo ?? "";
}

export const motivoReporte = (c: string) => textoDe(MOTIVOS_REPORTE, c);
export const motivoSancion = (c: string) => textoDe(MOTIVOS_SANCION, c);
export const textoFalla = (c: string) => textoDe(FALLAS_ASISTENTE, c);
export const motivoRechazoVideo = (c: string) => textoDe(MOTIVOS_RECHAZO_VIDEO, c);

/** Cualquier motivo de moderación por su código (para historiales y resoluciones). */
export function textoMotivo(codigo: string): string {
  for (const lista of [
    MOTIVOS_SANCION, MOTIVOS_RECHAZO_VIDEO, MOTIVOS_APROBAR_CON_FALLA, MOTIVOS_DESCARTE, MOTIVOS_CONFIRMAR_SANCION,
    MOTIVOS_LEVANTAR_SANCION, MOTIVOS_RECHAZAR_EXPULSION, MOTIVOS_ESCALAR, MOTIVOS_SIN_CAMBIOS, MOTIVOS_CAMBIAR_LIMITE,
    FALLAS_ASISTENTE, MOTIVOS_REPORTE,
  ]) {
    const o = lista.find((x) => x.codigo === codigo);
    if (o) return o.texto;
  }
  return codigo;
}

export const RIESGO_CORTO: Record<Riesgo, string> = { alto: "Alto", medio: "Medio", bajo: "Bajo" };
export const RIESGO_LARGO: Record<Riesgo, string> = { alto: "Riesgo alto", medio: "Riesgo medio", bajo: "Riesgo bajo" };

export const TIPO_OBJETIVO: Record<TipoObjetivoReporte, { texto: string; plural: string; icono: NombreIcono }> = {
  video: { texto: "Video", plural: "Videos", icono: "video" },
  perfil: { texto: "Perfil", plural: "Perfiles", icono: "perfil" },
  mensaje: { texto: "Mensaje", plural: "Mensajes", icono: "mensajes" },
  grupo: { texto: "Grupo", plural: "Grupos", icono: "usuarios" },
};

export const TIPO_USUARIO: Record<TipoUsuario, string> = {
  comprador: "Comprador",
  rifador: "Rifador",
  comprador_y_rifador: "Comprador y rifador",
};

export const ORIGEN_CORTO: Record<OrigenConversacion, string> = {
  queja: "Queja",
  duda: "Duda",
  deteccion: "Detección",
  respuesta_automatica: "Respuesta automática reportada",
};
export const ORIGEN_LARGO: Record<OrigenConversacion, string> = {
  queja: "queja del usuario",
  duda: "duda del usuario",
  deteccion: "detección automática",
  respuesta_automatica: "respuesta automática reportada",
};
export const ORIGEN_FILTRO: Record<OrigenConversacion, string> = {
  queja: "Queja del usuario",
  duda: "Duda del usuario",
  deteccion: "Detección automática",
  respuesta_automatica: "Respuesta automática reportada",
};

/** «Advertencia», «Suspensión 30 días», «Expulsión». */
export function nombreSancion(tipo: TipoSancion, dias?: DiasSuspension): string {
  if (tipo === "suspension") return `Suspensión ${dias ?? 0} días`;
  return tipo === "advertencia" ? "Advertencia" : "Expulsión";
}

/** «advertencia», «suspensión», «expulsión» (dentro de una frase). */
export const SANCION_MINUSCULA: Record<TipoSancion, string> = { advertencia: "advertencia", suspension: "suspensión", expulsion: "expulsión" };

export const ESTADO_FILA_SANCION: Record<EstadoFilaSancion, string> = {
  aprobacion_1_de_2: "Aprobación 1 de 2",
  por_resolver: "Por resolver",
  advertido: "Advertido",
  suspendido: "Suspendido",
  apelada: "Apelada",
  expulsado: "Expulsado",
  levantada: "Levantada",
};

/** Línea 2 de una fila de A15. */
export function textoPedido(p: PedidoPendiente): string {
  switch (p.clase) {
    case "expulsion":
      return "Expulsión";
    case "levantar_expulsion":
      return "Levantar expulsión";
    case "apelacion":
      return `Apelación · ${nombreSancion(p.tipo, p.dias)}`;
    case "sancion":
      return p.tipo === "suspension" ? `${p.dias ?? 0} días · ${motivoSancion(p.motivo)}` : motivoSancion(p.motivo);
  }
}

/** Segundos → «00:07». */
export function mmss(segundos: number): string {
  const s = Math.max(0, Math.round(segundos));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
