/** Las direcciones de la web (avisos, notificaciones y enlaces de goclover.app) llevadas a las pantallas de esta app. */
import type { AvisoBandeja } from "@clover/datos-compradores";

const parte = (x: string | undefined): string => encodeURIComponent(x ?? "");

/** Ruta web → pantalla de la app; `null` si aquí no existe. Acepta la dirección completa o solo la ruta. */
export function rutaDeWeb(direccion: string): string | null {
  const sinOrigen = direccion.replace(/^[a-z][a-z0-9+.-]*:\/\/(?:www\.)?goclover\.app(?=\/|\?|$)/i, "");
  const [camino = "", busca = ""] = sinOrigen.split("#")[0]?.split("?") ?? [];
  let p: string[];
  try {
    p = camino.split("/").filter(Boolean).map(decodeURIComponent);
  } catch {
    return null;
  }
  const [a, b, c, d] = p;
  switch (a) {
    case "g":
      return b ? `/g/${parte(b)}` : "/comunidad";
    case "v":
      return b ? `/verificar/${parte(b)}` : "/verificar";
    case "rc":
      return b ? `/rc/${parte(b)}` : "/verificar";
    case "respaldos":
      return b ? `/respaldo/${parte(b)}${c === "documento" ? "/documento" : ""}` : "/verificar";
    case "avisos":
    case "comunidad":
      return `/${a}`;
    case "descubrir":
      return "/descubrir";
    case "pais":
      return b ? `/pais/${parte(b)}` : "/idioma-pais";
    case "rifas":
      if (!b) return "/rifas";
      if (c === "preguntas") return `/rifa/${parte(b)}/preguntas`;
      if (c === "en-vivo") return `/rifa/${parte(b)}/en-vivo`;
      if (c === "garantias") return `/rifa/${parte(b)}/garantias`;
      if (c === "sorteo" && d === "prueba") return `/rifa/${parte(b)}/prueba`;
      if (c === "resultado" || c === "sorteo") return `/rifa/${parte(b)}/${c}`;
      return `/rifa/${parte(b)}`;
    case "boletos":
      if (!b) return "/boletos";
      if (c === "premio") return d === "entrega" || d === "respaldo" ? `/premio/${parte(b)}/${d}` : `/premio/${parte(b)}`;
      return `/boleto/${parte(b)}`;
    case "compra":
      if (!b) return null;
      return c === "fallido" ? `/compra/${parte(b)}/fallo` : `/compra/${parte(b)}`;
    case "compradores":
      return b ? `/comprador/${parte(b)}` : null;
    case "rifadores":
      return b ? `/rifador/${parte(b)}` : null;
    case "mensajes":
      if (new URLSearchParams(busca).get("ver") === "solicitudes") return "/solicitudes";
      if (!b) return "/mensajes";
      return b === "nuevo-grupo" ? "/grupo/nuevo" : `/conversacion/${parte(b)}`;
    case "perfil":
      if (!b) return "/perfil";
      if (b === "regalos") {
        if (!c) return "/regalos";
        return d === "datos" || d === "prueba" ? `/regalos/${parte(c)}/${d}` : `/regalos/${parte(c)}`;
      }
      if (b === "gustos") return "/gustos";
      if (b === "idioma-pais" || b === "idioma") return "/idioma-pais";
      if (b === "privacidad" || b === "editar" || b === "intereses") return `/perfil/${b}`;
      if (b === "control") {
        if (!c) return "/perfil/control";
        if (c === "limite") return ["dia", "semana", "mes"].includes(d ?? "") ? `/perfil/control/limite/${d}` : "/perfil/control/limite";
        return ["actividad", "pausa", "autoexclusion", "volver", "ayuda", "ayuda-otra"].includes(c) ? `/perfil/control/${c}` : "/perfil/control";
      }
      if (b === "registro") return "/registro";
      if (b === "cuenta" && c === "reclamos") return d ? `/reclamo/${parte(d)}` : "/reclamo";
      if (b === "cuenta" && c === "reclamo") return "/reclamo/nuevo";
      return "/perfil/cuenta";
    default:
      return null;
  }
}

/** A dónde lleva un aviso. Con una pantalla que no conocemos, a ninguna parte: el aviso solo queda leído. */
export function rutaDeAviso(enlace: AvisoBandeja["enlace"] | null): string | null {
  if (!enlace) return null;
  const { pantalla, ruta, datos } = enlace;
  if (pantalla === "solicitudes") return "/solicitudes";
  if (pantalla === "invitaciones") return "/comunidad";
  if (pantalla === "grupo_solicitudes" && datos.conversacion) return `/grupo/${parte(datos.conversacion)}/miembros`;
  if (pantalla === "resultado" && datos.rifa) return `/rifa/${parte(datos.rifa)}/resultado`;
  return rutaDeWeb(ruta);
}

/** Lo que abre un enlace del teléfono. Lo que ya es una ruta de la app pasa igual. */
export function rutaDeEnlace(path: string): string {
  const conEsquema = /^clover:\/\//i.test(path) ? `/${path.replace(/^clover:\/\/+/i, "")}` : path;
  if (/^https?:\/\//i.test(conEsquema) && !/^https?:\/\/(www\.)?goclover\.app(\/|\?|$)/i.test(conEsquema)) return conEsquema;
  return rutaDeWeb(conEsquema) ?? conEsquema;
}
