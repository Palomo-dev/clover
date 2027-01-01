/** Los en vivos de los rifadores contra `/admin/en-vivos`. Cada escritura devuelve el en vivo como quedó. */
import type { IdRifa } from "../tipos/comun";
import type {
  ComentarioEnVivo, CorteEnVivo, DetalleEnVivo, EstadoEnVivo, EstadoGrabacion, FilaEnVivo, ReporteEnVivo, RepositorioEnVivo,
} from "../tipos/servidor";
import { falla, fechaHora, hecho, leido, lista, motivoApi, numero, obj, r, si, texto, type J, type Nucleo } from "./comun";

const SIN_PERMISO = falla("sin_permiso", "Tu rol no puede ver los en vivos.");
const RUTA = "/admin/en-vivos";
const ESTADOS: EstadoEnVivo[] = ["programado", "en_vivo", "reconectando", "terminado", "cortado"];
const GRABACIONES: EstadoGrabacion[] = ["procesando", "lista", "sin_grabacion", "borrada"];

/** `grabacion` llega como texto en la fila y como objeto en el resumen. */
const grabacion = (v: unknown) => GRABACIONES.find((g) => g === (texto(v) ?? texto(obj(v)?.estado)));

function fila(x: J): FilaEnVivo {
  const rifa = obj(x.rifa);
  return {
    id: texto(x.id) ?? "",
    rifa: (texto(rifa?.codigo) ?? "") as IdRifa,
    premio: texto(rifa?.nombre_premio) ?? "",
    rifador: texto(obj(x.rifador)?.nombre) ?? "",
    // Uno que no conocemos no se da por «al aire».
    estado: ESTADOS.find((e) => e === x.estado) ?? "terminado",
    ...si("programado", fechaHora(x.programado_para)),
    ...si("inicio", fechaHora(x.inicio)),
    ...si("fin", fechaHora(x.fin)),
    conectados: numero(x.conectados) ?? 0,
    reportes: numero(x.reportes_abiertos) ?? 0,
    ...si("reporte", texto(x.reporte_principal)),
    recordatorios: numero(x.recordatorios) ?? 0,
    ...si("grabacion", grabacion(x.grabacion)),
    ...si("video", texto(x.video)),
  };
}

const comentario = (x: J): ComentarioEnVivo => ({
  id: numero(x.id) ?? 0,
  autor: x.autor === "rifador" || x.autor === "clover" ? x.autor : "comprador",
  alias: texto(x.alias) ?? "",
  texto: texto(x.texto) ?? "",
  cuando: fechaHora(x.en) ?? "",
  quitado: x.quitado === true,
});

function reporte(x: J, comentarios: ComentarioEnVivo[]): ReporteEnVivo {
  const reportado = texto(x.comentario);
  // Hoy el servidor manda el texto del comentario y no su número: solo se empareja si no hay duda de cuál es.
  const iguales = comentarios.filter((c) => !c.quitado && c.autor !== "clover" && c.texto === reportado);
  const id = numero(x.comentario_id) ?? (iguales.length === 1 ? iguales[0]?.id : undefined);
  return {
    id: texto(x.id) ?? "",
    motivo: texto(x.motivo) ?? "",
    ...si("detalle", texto(x.detalle)),
    ...si("comentario", reportado),
    ...(reportado && comentarios.some((c) => c.id === id && !c.quitado) ? si("comentarioId", id) : {}),
    cuando: fechaHora(x.en) ?? "",
    estado: x.estado === "con_corte" || x.estado === "sin_falta" ? x.estado : "abierto",
  };
}

function corte(x: J | null): CorteEnVivo | undefined {
  if (!x) return undefined;
  return {
    motivo: texto(x.motivo) ?? "",
    ...si("detalle", texto(x.detalle)),
    ...si("por", texto(x.por) ?? texto(obj(x.por)?.nombre)),
    levantado: x.levantado === true,
  };
}

export function detalleEnVivo(x: J): DetalleEnVivo {
  const resumen = obj(x.resumen);
  const comentarios = lista(x.comentarios).map(comentario);
  return {
    ...fila(x),
    ...si("grabacion", grabacion(resumen?.grabacion) ?? grabacion(x.grabacion)),
    ...si("finMotivo", texto(resumen?.fin_motivo)),
    ...si("corte", corte(obj(resumen?.corte))),
    comentarios,
    reportesTodos: lista(x.reportes).map((q) => reporte(q, comentarios)),
    puedeCortar: x.se_puede_cortar === true,
    puedeLevantar: x.se_puede_levantar === true,
  };
}

export function operacionesEnVivo(n: Nucleo): RepositorioEnVivo {
  const mandar = (metodo: "POST" | "DELETE", token: string, ruta: string, mensaje: string, cuerpo?: unknown) =>
    n.escribir(token, async () => hecho(detalleEnVivo(await n.pedir(metodo, `${RUTA}/${ruta}`, token, cuerpo === undefined ? {} : { cuerpo })), undefined, mensaje));
  return {
    async enVivos(token, f) {
      if (!(await n.lectura(token, "en_vivo.ver"))) return SIN_PERMISO;
      return leido(async () => {
        const porPagina = f.porPagina ?? 100;
        const x = await n.get(token, RUTA, { filtro: f.filtro, pagina: f.pagina ?? 1, por_pagina: porPagina });
        return { elementos: lista(x.items).map(fila), total: numero(x.total) ?? 0, pagina: numero(x.pagina) ?? 1, porPagina };
      });
    },
    async enVivo(token, id) {
      if (!(await n.lectura(token, "en_vivo.ver"))) return SIN_PERMISO;
      return leido(async () => detalleEnVivo(await n.get(token, `${RUTA}/${r(id)}`)));
    },
    cortarEnVivo: (token, id, motivo) => mandar("POST", token, `${r(id)}/corte`, "En vivo cortado. El motivo le llega al rifador.", motivoApi(motivo)),
    comentarEnVivo: (token, id, t) => mandar("POST", token, `${r(id)}/comentarios`, "Comentario enviado como Clover.", { texto: t }),
    quitarComentarioEnVivo: (token, id, comentarioId) => mandar("DELETE", token, `${r(id)}/comentarios/${comentarioId}`, "Comentario quitado. Ya nadie lo ve."),
    sinFaltaEnVivo: (token, id) => mandar("POST", token, `${r(id)}/sin-falta`, "Reportes atendidos: no hay falta."),
    levantarCorteEnVivo: (token, id) => mandar("POST", token, `${r(id)}/levantar`, "Corte levantado. El rifador puede volver a salir en vivo."),
  };
}
