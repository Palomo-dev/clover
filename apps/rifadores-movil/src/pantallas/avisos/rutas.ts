/** Las direcciones que manda el servidor en un aviso, llevadas a las pantallas de esta app, y cómo se dice cuándo llegó. */
import { formatearFecha, formatearHora, type AvisoRecibido, type IconoAviso } from "@clover/datos-rifadores";
import type { NombreIcono } from "@clover/tokens/iconos";

export const ICONO_AVISO: Record<IconoAviso, NombreIcono> = {
  boleto: "boleto",
  alerta: "alerta",
  reloj: "reloj",
  campana: "notificaciones",
  corona: "ganador",
  regalo: "regalo",
  plata: "finanzas",
  cadena: "enlace",
  chat: "mensajes",
  video: "video",
  persona: "perfil",
  escudo: "autorizacion",
};

const parte = (x: string): string => encodeURIComponent(x);
const DE_RIFA = ["revision", "sorteo", "entrega", "liquidacion", "sello", "respaldo"];

/** Ruta de la web → pantalla de la app; `null` si aquí no existe o si no es una ruta. */
export function rutaDeWeb(ruta: string): string | null {
  if (!/^\/(?![/\\])/.test(ruta)) return null;
  let p: string[];
  try {
    p = (ruta.split(/[?#]/)[0] ?? "").split("/").filter(Boolean).map(decodeURIComponent);
  } catch {
    return null;
  }
  const [a, b, c, d] = p;
  switch (a) {
    case undefined:
    case "inicio":
      return "/inicio";
    case "rifas":
      if (!b) return "/mis-rifas";
      if (c === "regalos") return `/rifa/${parte(b)}/regalos${d ? `/${parte(d)}` : ""}`;
      return `/rifa/${parte(b)}/${c && DE_RIFA.includes(c) ? c : "panel"}`;
    case "preguntas":
      return "/mensajes/preguntas";
    case "mensajes":
      return b ? `/mensajes/${parte(b)}` : "/mensajes";
    case "videos":
      return b ? `/videos/${parte(b)}` : "/videos";
    case "identidad":
      return "/alta/estado";
    case "cuenta":
      return b === "banco" ? "/cuenta/datos-bancarios" : "/perfil";
    case "historial":
      return /[?&]seccion=documentos\b/.test(ruta) ? "/cuenta/historial?segmento=documentos" : "/cuenta/historial";
    case "perfil":
      return b === "notificaciones" ? "/cuenta/notificaciones" : b === "publico" ? "/cuenta/perfil-publico" : "/perfil";
    default:
      return null;
  }
}

/** A dónde lleva un aviso. Los casos de Soporte tienen aquí su pantalla. */
export function rutaDeAviso(a: AvisoRecibido): string | null {
  if (!a.enlace) return null;
  if (a.enlace.pantalla === "reclamo") return a.enlace.datos.reclamo ? `/cuenta/historial?vista=caso&caso=${parte(a.enlace.datos.reclamo)}` : "/cuenta/historial?segmento=soporte";
  return rutaDeWeb(a.enlace.ruta);
}

/** Día en Colombia de un momento. */
export const diaBogota = (ms: number): string => new Date(ms - 5 * 3_600_000).toISOString().slice(0, 10);

/** «hace 3 min», «Hoy, 08:10», «Ayer» o la fecha. */
export function haceCuanto(instante: string, ahora = Date.now()): string {
  const min = Math.floor((ahora - Date.parse(instante)) / 60_000);
  if (min < 1) return "ahora mismo";
  if (min < 60) return `hace ${min} min`;
  if (instante.slice(0, 10) === diaBogota(ahora)) return `Hoy, ${formatearHora(instante)}`;
  return instante.slice(0, 10) === diaBogota(ahora - 86_400_000) ? "Ayer" : formatearFecha(instante);
}

export type GrupoAviso = "hoy" | "ayer" | "antes";
export function grupoDeAviso(instante: string, ahora = Date.now()): GrupoAviso {
  const dia = instante.slice(0, 10);
  return dia >= diaBogota(ahora) ? "hoy" : dia === diaBogota(ahora - 86_400_000) ? "ayer" : "antes";
}
