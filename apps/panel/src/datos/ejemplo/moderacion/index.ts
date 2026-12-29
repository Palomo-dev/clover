/**
 * Repositorio de ejemplo del grupo 3: moderación e inteligencia artificial (A13–A16).
 * Historia del viernes 04/12/2026 10:42; Santiago Mejía (`smejia`) tiene la sesión.
 *
 * Archivos: base.ts (rifas, usuarios), util.ts, estado.ts (estado y piezas comunes),
 * videos.ts y contenidoVideos.ts (A13), reportes.ts (A14), sanciones.ts (A15) y asistente.ts (A16).
 */
import type { IdReporte, IdVideo, Permiso } from "../../tipos/comun";
import type {
  EventoModeracion, IdApelacion, IdConversacion, IdSancion, RepositorioModeracion, Responsable,
} from "../../tipos/moderacion";
import type { Pendientes, RegistroSemilla, Rifa, Usuario } from "../tipos";
import { AHORA_HISTORIA, type Contexto } from "../contexto";
import { persona } from "../equipo";
import { RIFAS_MODERACION as RIFAS, USUARIOS_BASE } from "./base";
import { aplicarEstadoCuenta, anotar, estadoCuenta, type EstadoModeracion } from "./estado";
import { APELACIONES_SEMILLA, BITACORA_SANCIONES, SANCIONES_SEMILLA, crearSanciones, pendientesSanciones } from "./sanciones";
import { BITACORA_REPORTES, CASOS_SEMILLA, GRUPOS_SEMILLA, crearReportes, pendientesReportes } from "./reportes";
import { crearContenidoVideos } from "./contenidoVideos";
import { BITACORA_VIDEOS, VIDEOS_SEMILLA, crearVideos, pendientesVideos } from "./videos";
import {
  BITACORA_ASISTENTE, CONSUMO_SEMILLA, CONVERSACIONES_SEMILLA, crearAsistente, pendientesAsistente,
} from "./asistente";
import { exito, exitoVacio, falla } from "./util";

/** Estado nuevo, copiado de las semillas (cada repositorio tiene el suyo). */
function nuevoEstado(): EstadoModeracion {
  return {
    videos: new Map(VIDEOS_SEMILLA.map((v) => [v.id, structuredClone(v)])),
    casos: new Map(CASOS_SEMILLA.map((c) => [c.id, structuredClone(c)])),
    sanciones: new Map(SANCIONES_SEMILLA.map((s) => [s.id, structuredClone(s)])),
    apelaciones: new Map(APELACIONES_SEMILLA.map((a) => [a.id, structuredClone(a)])),
    conversaciones: new Map(CONVERSACIONES_SEMILLA.map((c) => [c.id, structuredClone(c)])),
    consumo: new Map(CONSUMO_SEMILLA.map((c) => [c.usuarioId, structuredClone(c)])),
    grupos: new Map(GRUPOS_SEMILLA.map((g) => [g.id, structuredClone(g)])),
    siguiente: { caso: 204, reporte: 540, sancion: 91 },
    deshacer: new Map(),
  };
}

export const RIFAS_MODERACION: Rifa[] = RIFAS;

/** Usuarios nuevos del grupo, con el estado que les dan sus sanciones al 04/12/2026 10:42. */
export const USUARIOS_MODERACION: Usuario[] = (() => {
  const est = nuevoEstado();
  return USUARIOS_BASE.map((u) => ({ ...u, estado: estadoCuenta(est, u.id, AHORA_HISTORIA, u.estado) }));
})();

/** Eventos de los historiales de A13–A16, con su rifa, usuario y pantalla. */
export const BITACORA_MODERACION: RegistroSemilla[] = [
  ...BITACORA_VIDEOS, ...BITACORA_REPORTES, ...BITACORA_SANCIONES, ...BITACORA_ASISTENTE,
];

interface Tomable {
  responsable?: Responsable;
  historial: EventoModeracion[];
}

export function crearModeracion(ctx: Contexto): { repo: RepositorioModeracion & ReturnType<typeof crearContenidoVideos>; pendientes(): Partial<Pendientes> } {
  const est = nuevoEstado();
  // Usuarios del registro común con sanciones (rifas.rapidas está suspendido hasta el 13/01/2027).
  for (const s of est.sanciones.values()) aplicarEstadoCuenta(ctx, est, s.usuarioId);

  /** Elemento de cualquier cola, con el permiso para decidirlo y los textos del historial. */
  function elemento(id: string): { item: Tomable; permiso: Permiso; pantalla: string; tomo: string; solto: string; abierto: boolean } | null {
    if (id.startsWith("VD-")) {
      const v = est.videos.get(id as IdVideo);
      return v ? { item: v, permiso: "videos.decidir", pantalla: "A13", tomo: "Tomó el video para revisión", solto: "Soltó el video", abierto: v.estado === "por_revisar" } : null;
    }
    if (id.startsWith("RP-")) {
      const c = est.casos.get(id as IdReporte);
      return c ? { item: c, permiso: "reportes.sancionar", pantalla: "A14", tomo: "Tomó el caso", solto: "Soltó el caso", abierto: c.estado === "por_revisar" } : null;
    }
    if (id.startsWith("AP-")) {
      const a = est.apelaciones.get(id as IdApelacion);
      return a ? { item: a, permiso: "sanciones.decidir", pantalla: "A15", tomo: "Tomó la apelación", solto: "Soltó la apelación", abierto: a.estado === "por_resolver" } : null;
    }
    if (id.startsWith("SN-")) {
      const s = est.sanciones.get(id as IdSancion);
      const abierto = Boolean(s && ((s.estado === "pendiente_segunda") || (s.levantamiento && !s.levantamiento.segunda && !s.levantamiento.rechazo)));
      return s ? { item: s, permiso: "sanciones.expulsar", pantalla: "A15", tomo: "Abrió la segunda aprobación", solto: "Soltó la segunda aprobación", abierto } : null;
    }
    if (id.startsWith("AS-")) {
      const c = est.conversaciones.get(id as IdConversacion);
      return c ? { item: c, permiso: "asistente.corregir", pantalla: "A16", tomo: "Tomó la conversación", solto: "Soltó la conversación", abierto: c.estado === "por_revisar" } : null;
    }
    return null;
  }

  const repo: RepositorioModeracion & ReturnType<typeof crearContenidoVideos> = {
    ...crearVideos(ctx, est),
    ...crearContenidoVideos(ctx, est),
    ...crearReportes(ctx, est),
    ...crearSanciones(ctx, est),
    ...crearAsistente(ctx, est),

    async tomarEnModeracion(token, id) {
      const e = elemento(id);
      if (!e) return falla("no_encontrado", "No encontramos ese elemento.");
      const s = ctx.exigir(token, e.permiso);
      if (!s.ok) return s;
      if (!e.abierto) return falla("estado_invalido", "Este elemento ya no está pendiente.");
      const clave = s.sesion.persona.clave;
      const actual = e.item.responsable;
      if (actual && actual.clave !== clave) {
        return falla("estado_invalido", `${persona(actual.clave).nombre} lo está revisando desde las ${actual.desde.slice(11, 16)}. Puedes verlo, pero no decidir.`);
      }
      if (actual) return exito({ ...actual }, "Ya lo tienes tomado.");
      const r = anotar(ctx, e.item.historial, {
        actor: { tipo: "persona", clave }, accion: e.tomo, objeto: id, pantalla: e.pantalla,
      });
      e.item.responsable = { clave, desde: r.cuando };
      return exito({ ...e.item.responsable }, "Ahora eres responsable. Queda en la bitácora.");
    },

    async soltarEnModeracion(token, id) {
      const e = elemento(id);
      if (!e) return falla("no_encontrado", "No encontramos ese elemento.");
      const s = ctx.exigir(token, e.permiso);
      if (!s.ok) return s;
      const clave = s.sesion.persona.clave;
      if (e.item.responsable?.clave !== clave) return falla("estado_invalido", "Solo puede soltarlo quien lo tiene tomado.");
      delete e.item.responsable;
      anotar(ctx, e.item.historial, { actor: { tipo: "persona", clave }, accion: e.solto, objeto: id, pantalla: e.pantalla });
      return exitoVacio("Lo soltaste: vuelve a la cola sin responsable.");
    },
  };

  return {
    repo,
    pendientes: () => ({
      A13: pendientesVideos(est),
      A14: pendientesReportes(est),
      A15: pendientesSanciones(est),
      A16: pendientesAsistente(est),
    }),
  };
}
