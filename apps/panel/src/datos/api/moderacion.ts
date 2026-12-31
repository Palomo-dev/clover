/**
 * Moderación contra la API: A13 videos, A14 reportes, A15 sanciones y A16 calidad del asistente.
 *
 * Lo que el servidor no da (sugerencia, premios entregados, alias de quien ya no está) queda vacío y la pantalla no lo muestra. Los textos de chequeos y reglas son los
 * del servidor cuando el panel no conoce el código.
 */
import type { AccionDobleAprobacion, IdCaso, IdReporte, IdRifa, IdUsuario, IdVideo, Motivo, Resultado, Riesgo, Rifa, TipoUsuario } from "../tipos/comun";
import type {
  Apelacion, ColaAsistente, ColaReportes, ColaSanciones, ColaVideos, DestinoEscalamiento, DetalleConversacion, DetalleReporte, DetalleSancion,
  DetalleVideo, DiasSuspension, EtiquetaHallazgo, LineaTranscripcion, EstadoChequeo, EstadoConversacion, EstadoFilaSancion, EstadoSancion, EstadoVideo, FichaUsuarioModeracion,
  FilaConsumo, FilaConversacion, FilaReporte, FilaSancion, FilaVideo, Hilo, IdApelacion, IdConversacion, IdElementoModeracion, IdGrupo, IdSancion,
  MensajeHilo, MotivoModeracion, ObjetivoReporte, OrigenConversacion, PedidoPendiente, RepositorioModeracion, Responsable, ResumenSancion, Sancion,
  SancionPedida, TablaConsumo, TipoObjetivoReporte, TipoSancion,
} from "../tipos/moderacion";
import { fechaHoraMas } from "./tiempo";
import {
  clavePersona, coincide, eventos, falla, fecha, fechaHora, hecho, iniciales, lista, motivoApi, numero, obj, oNada, paginar, r, revisionDe, si, texto,
  textos, type J, type Nucleo, type SesionNucleo,
} from "./comun";
import { loteriaDe } from "./mapeo";

const riesgo = (v: unknown): Riesgo => (v === "alto" || v === "medio" ? v : "bajo");
const motivoDe = (v: unknown): Motivo => {
  const x = obj(v);
  return x ? { codigo: texto(x.codigo) ?? "otro", detalle: texto(x.detalle) ?? texto(x.texto) ?? "" } : { codigo: texto(v) ?? "otro", detalle: "" };
};
const chequeoEstado = (v: unknown): EstadoChequeo => (v === "cumple" ? "cumple" : v === "no_cumple" || v === "revisar" ? "no_cumple" : "no_aplica");

// ───────────────────────────── A13 · Videos ─────────────────────────────

const ESTADO_VIDEO: Record<string, EstadoVideo> = { en_revision: "por_revisar", publicado: "aprobado", rechazado: "rechazado", retirado: "retirado" };
/** Filtro del panel → clave del chequeo del servidor. Los que no están aquí no se pueden filtrar: se ignoran. */
const CHEQUEO_API: Record<string, string> = {
  autorizacion: "autorizacion", sello: "sello", en_venta: "rifa_en_venta", promesas: "sin_promesas", escasez: "sin_escasez_falsa", fecha_y_precio: "fecha_y_precio",
  efectivo: "sin_efectivo", adultos: "solo_adultos",
};

function filaVideo(x: J): FilaVideo {
  return {
    id: (texto(x.codigo) ?? "") as IdVideo,
    rifaId: (texto(x.rifa_codigo) ?? "") as IdRifa,
    rifa: texto(x.rifa_nombre) ?? texto(x.rifa_codigo) ?? "",
    rifadorId: "" as IdUsuario,
    rifador: texto(x.rifador) ?? "",
    riesgo: riesgo(x.riesgo),
    recibido: fechaHora(x.recibido_en) ?? "",
    vence: fechaHora(x.vence_en) ?? fechaHora(x.recibido_en) ?? "",
    estado: ESTADO_VIDEO[texto(x.estado) ?? ""] ?? "por_revisar",
    ...si("revision", revisionDe(x.revision_automatica)),
  };
}

/** «00:30» → 30. */
function segundos(v: unknown): number {
  const m = /^(\d+):(\d{2})$/.exec(texto(v) ?? "");
  return m ? Number(m[1]) * 60 + Number(m[2]) : (numero(v) ?? 0);
}

function responsableDe(x: unknown, s: SesionNucleo, desde: string): Responsable | undefined {
  const p = obj(x);
  if (!p) return undefined;
  const mio = p.soy_yo === true || p.eres_tu === true;
  return { clave: mio ? s.persona.clave : clavePersona(p), desde: fechaHora(p.desde) ?? desde };
}

function bloqueoDe(x: J, rifa: J): DetalleVideo["aprobarBloqueado"] {
  if (rifa.en_venta === false) return "rifa_no_en_venta";
  if (x.preparacion === "pendiente") return "en_preparacion";
  return x.preparacion === "fallida" ? "no_preparado" : undefined;
}

/** Lo que marca el servidor en lo dicho y en los letreros. */
const HALLAZGOS: Record<string, EtiquetaHallazgo> = {
  promesa: "promesa_ganar", escasez: "escasez_falsa", contacto: "contacto_fuera", odio: "odio_amenaza",
};

const lineasDe = (v: unknown): LineaTranscripcion[] =>
  lista(v).map((l) => {
    const trozos = lista(l.trozos);
    const marcado = trozos.map((t) => HALLAZGOS[texto(t.hallazgo) ?? ""]).find(Boolean);
    return {
      inicio: numero(l.inicio) ?? 0,
      trozos: trozos.map((t) => ({ texto: typeof t.texto === "string" ? t.texto : "", ...(t.hallazgo ? { hallazgo: true } : {}) })),
      ...si("etiqueta", marcado),
    };
  });

function detalleVideo(x: J, s: SesionNucleo, ahora: string): DetalleVideo {
  const f = filaVideo(x);
  const rifa = obj(x.rifa) ?? {};
  const rf = obj(x.rifador) ?? {};
  const medidas = (texto(x.medidas) ?? "").split(/\s*[×x]\s*/).map(Number);
  const responsable = responsableDe(x.responsable, s, ahora);
  const sancion = obj(rf.sancion_vigente);
  const decision = obj(x.decision);
  const motivos = textos(decision?.motivos_rechazo);
  const aprobacion = decision?.motivo_aprobacion;
  const notaRifador = texto(decision?.nota_rifador);
  const estado = f.estado;
  const nombre = texto(rf.nombre) ?? "";
  const retiro = obj(x.retiro);
  const publicacion = obj(x.publicacion);
  const origen = texto(retiro?.origen);
  const voz = obj(x.voz);
  // En un retirado, `decision` es el retiro: aquí se queda con quién lo publicó.
  const decidio = retiro ? publicacion?.por : decision?.decidido_por;
  return {
    id: f.id,
    estado,
    riesgo: f.riesgo,
    recibido: f.recibido,
    vence: f.vence,
    duracion: numero(x.duracion_seg) ?? segundos(x.duracion_texto),
    resolucion: { ancho: medidas[0] || 0, alto: medidas[1] || 0 },
    ...(responsable ? { responsable } : {}),
    ...(responsable && responsable.clave !== s.persona.clave ? { bloqueo: { por: responsable.clave, desde: responsable.desde } } : {}),
    ...(estado === "por_revisar" ? si("aprobarBloqueado", bloqueoDe(x, rifa)) : {}),
    marcas: [],
    fotogramas: [],
    rifa: {
      id: (texto(rifa.codigo) ?? "") as IdRifa,
      nombre: texto(rifa.nombre_premio) ?? texto(rifa.codigo) ?? "",
      estado: (rifa.en_venta === true ? "en_venta" : (texto(rifa.estado) ?? "ventas_cerradas")) as Rifa["estado"],
      ...si("autorizacion", texto(rifa.autorizacion)),
      sorteo: fechaHora(rifa.fecha_sorteo) ?? "",
      loteria: loteriaDe(texto(rifa.loteria)),
      boletos: numero(rifa.cantidad_boletos) ?? 0,
      precio: numero(rifa.precio_boleto) ?? 0,
      vendidos: numero(rifa.vendidos) ?? 0,
      disponibles: numero(rifa.disponibles) ?? 0,
      ...si("enVentaDesde", fecha(rifa.en_venta_desde)),
    },
    rifador: {
      id: (texto(rf.codigo) ?? "") as IdUsuario,
      nombre,
      iniciales: iniciales(nombre),
      verificado: rf.verificado === true,
      ...si("rifasRealizadas", numero(rf.rifas_realizadas)),
      videosPublicados: numero(rf.videos_publicados) ?? 0,
      rechazados90: lista(rf.rechazos_recientes).map((v) => ({
        id: (texto(v.codigo) ?? "") as IdVideo,
        cuando: diaEscrito(v.fecha),
        motivo: textos(v.motivos)[0] ?? "otro",
      })),
      sancionesVigentes: sancion
        ? [{ id: (texto(sancion.codigo) ?? "") as IdSancion, tipo: (texto(sancion.tipo) ?? "advertencia") as TipoSancion, ...si("hasta", fechaHora(sancion.hasta)) }]
        : [],
      reportesAbiertos: [],
    },
    chequeos: lista(x.chequeos).map((c) => ({
      codigo: texto(c.clave) ?? "",
      texto: texto(c.titulo) ?? "",
      estado: chequeoEstado(c.estado),
      // «ventas_cerradas» llega con el código del estado.
      ...si("evidencia", texto(c.evidencia)?.replace(/«[a-z]+(?:_[a-z]+)+»/g, (x) => x.replaceAll("_", " "))),
      confianza: numero(c.confianza) ?? null,
    })),
    sugerencia: null,
    transcripcion: lineasDe(x.transcripcion_lineas),
    ...si("transcripcionTexto", texto(x.transcripcion)),
    ...(voz?.se_entiende === false ? { transcripcionIncompleta: Math.floor((numero(voz.claro_pb) ?? 0) / 100) } : {}),
    ...(voz?.habla === false ? { sinVoz: true } : {}),
    ...(texto(x.url_contenido) ? { archivo: `/videos/archivo?id=${r(f.id)}` } : {}),
    ...si("revision", revisionDe(x.revision_automatica)),
    textoEnPantalla: lista(x.letreros).map((t) => ({
      inicio: numero(t.inicio) ?? 0,
      fin: numero(t.fin) ?? 0,
      texto: texto(t.texto) ?? "",
      ...si("etiqueta", HALLAZGOS[texto(t.hallazgo) ?? ""]),
    })),
    historial: eventos(x.historial),
    ...(retiro
      ? {
          retiro: {
            origen: origen === "rifador" || origen === "moderacion" ? origen : ("sistema" as const),
            texto: texto(retiro.texto) ?? "Se retiró el video",
            ...si("motivo", texto(retiro.motivo)),
            ...(origen === "moderacion" && texto(retiro.por) ? { quien: clavePersona(retiro.por) } : {}),
            cuando: fechaHora(retiro.en) ?? "",
          },
        }
      : {}),
    ...(decision && texto(decidio)
      ? {
          decision: {
            quien: clavePersona(decidio),
            cuando: fechaHora(retiro ? publicacion?.en : decision.decidido_en) ?? "",
            ...(notaRifador || motivos.length
              ? { motivo: { codigo: motivos[0] ?? "otro", detalle: notaRifador ?? "", otros: motivos.slice(1), ...si("notaInterna", texto(decision.nota_interna)) } }
              : aprobacion
                ? { motivo: motivoDe(aprobacion) }
                : {}),
          },
        }
      : {}),
  };
}

// ───────────────────────────── A14 · Reportes ─────────────────────────────

const rifaDeEnlace = (v: unknown) => /\/rifas\/(RF-\d+)/.exec(texto(v) ?? "")?.[1] as IdRifa | undefined;

/** Una conversación se revisa como sus mensajes; un canal, como un grupo. */
const TIPO_OBJETIVO: Record<string, TipoObjetivoReporte> = {
  video: "video", perfil: "perfil", mensaje: "mensaje", conversacion: "mensaje", pregunta: "mensaje", grupo: "grupo", canal: "grupo",
};

function filaReporte(x: J): FilaReporte {
  return {
    id: (texto(x.codigo) ?? "") as IdReporte,
    tipo: TIPO_OBJETIVO[texto(x.objeto_tipo) ?? ""] ?? "mensaje",
    reportado: texto(x.reportado) ?? texto(x.titulo) ?? "",
    motivo: texto(obj(x.motivo)?.codigo) ?? "otro",
    reportes: numero(x.reportes) ?? 1,
    riesgo: riesgo(x.riesgo),
    recibido: fechaHora(x.recibido_en) ?? fechaHora(x.vence_en) ?? "",
    vence: fechaHora(x.vence_en) ?? "",
    estado: x.estado === "sancionado" || x.estado === "descartado" ? x.estado : "por_revisar",
  };
}

export function fichaDe(v: unknown): FichaUsuarioModeracion {
  const x = obj(v) ?? {};
  const alias = texto(x.nombre) ?? texto(x.codigo) ?? "";
  const nombre = texto(x.nombre_real);
  const estado = obj(x.estado);
  const boletos = numero(x.boletos);
  const tipo = texto(estado?.tipo);
  return {
    id: (texto(x.codigo) ?? "") as IdUsuario,
    alias,
    ...si("nombre", nombre),
    iniciales: iniciales(nombre ?? alias),
    tipo: (texto(x.tipo) ?? "comprador") as TipoUsuario,
    verificado: x.verificado === true,
    ...si("desde", fecha(x.cuenta_desde)),
    ...(boletos !== undefined ? { boletos: { clase: "comprados" as const, cantidad: boletos, rifas: numero(x.rifas_con_boletos) ?? 0 } } : {}),
    // La preventiva rige mientras otra persona aprueba la expulsión.
    estado: (tipo === "suspension" || tipo === "suspension_preventiva" ? "suspendido" : tipo === "expulsion" ? "expulsado" : "activo") as FichaUsuarioModeracion["estado"],
    ...(tipo === "suspension" ? si("suspendidoHasta", fechaHora(estado?.hasta)) : {}),
  };
}

/** Lo de quien fue reportado va a la izquierda. Sin su id, es quien escribió el mensaje reportado (o el primero que habla). */
export function hiloDe(v: unknown, id: string | undefined): Hilo | undefined {
  const x = obj(v);
  const mensajes = lista(x?.mensajes);
  if (!x || mensajes.length === 0) return undefined;
  const reportadoId = id ?? texto((mensajes.find((m) => m.reportado === true) ?? mensajes.find((m) => m.autor_id))?.autor_id);
  const c = obj(x.conversacion);
  const grupo = c?.tipo === "grupo" || c?.tipo === "canal";
  return {
    tipo: grupo ? "grupo" : "uno_a_uno",
    participantes: textos(c?.participantes).map((p) => (p.startsWith("@") ? p : `@${p}`)),
    ...(grupo ? { grupo: { id: (texto(c?.codigo) ?? "") as IdGrupo, nombre: texto(c?.nombre) ?? "" } } : {}),
    mensajes: mensajes.map((m): MensajeHilo => {
      const autor = texto(m.autor);
      return {
        id: texto(m.id) ?? "",
        cuando: fechaHora(m.enviado_en) ?? "",
        autor: autor ? { tipo: "usuario", id: (texto(m.autor_id) ?? "") as IdUsuario, alias: autor } : { tipo: "sistema" },
        lado: !autor ? "centro" : m.autor_id === reportadoId ? "izquierda" : "derecha",
        fragmentos: [{ tipo: "texto", texto: texto(m.texto) ?? "" }],
        ...(m.reportado === true ? { resaltado: "reportado" as const } : {}),
        ...(m.estado === "oculto" ? { oculto: true } : {}),
      };
    }),
  };
}

const ESTADO_SANCION: Record<string, EstadoSancion> = {
  vigente: "vigente", apelada: "apelada", pendiente: "pendiente_segunda", pendiente_segunda: "pendiente_segunda", por_aprobar: "pendiente_segunda",
  aprobacion_1_de_2: "pendiente_segunda", rechazada: "rechazada", levantada: "levantada", cumplida: "cumplida", reemplazada: "reemplazada",
};
const estadoSancion = (v: unknown): EstadoSancion => ESTADO_SANCION[texto(v) ?? ""] ?? "vigente";
const dias = (v: unknown): { dias?: DiasSuspension } => {
  const n = numero(v);
  return n === undefined ? {} : { dias: n as DiasSuspension };
};

function resumenSancion(x: J): ResumenSancion {
  return {
    id: (texto(x.codigo) ?? "") as IdSancion,
    tipo: (texto(x.tipo) ?? "advertencia") as TipoSancion,
    ...dias(x.dias),
    desde: fechaHora(x.desde) ?? "",
    ...si("hasta", fechaHora(x.hasta)),
    motivo: texto(obj(x.motivo)?.codigo) ?? texto(x.motivo) ?? "otro",
    decidio: clavePersona(x.decidio),
    estado: estadoSancion(x.estado),
    apelada: Boolean(x.apelacion),
  };
}

function detalleReporte(x: J, s: SesionNucleo, ahora: string, video: J | null, preguntaOculta?: boolean): DetalleReporte {
  const id = (texto(x.codigo) ?? "") as IdReporte;
  const usuario = fichaDe(x.reportado);
  const uuid = texto(obj(x.reportado)?.id);
  const tipo = TIPO_OBJETIVO[texto(x.objeto_tipo) ?? ""] ?? "mensaje";
  const contexto = obj(x.contexto);
  const c = obj(contexto?.conversacion);
  const acumulado = obj(x.acumulado) ?? {};
  const vigente = obj(obj(x.reportado)?.estado);
  const decision = obj(x.decision);
  const responsable = responsableDe(x.responsable, s, ahora);
  const hilo = hiloDe(contexto, uuid);
  let objetivo: ObjetivoReporte;
  if (tipo === "video") {
    const d = video ? detalleVideo(video, s, ahora) : null;
    objetivo = {
      tipo: "video",
      usuario,
      video: {
        id: (d?.id ?? texto(x.objeto_id) ?? "") as IdVideo,
        rifaId: (d?.rifa.id ?? "") as IdRifa,
        rifa: d?.rifa.nombre ?? texto(x.titulo) ?? "",
        publicado: d?.recibido ?? fechaHora(x.recibido_en) ?? "",
        duracion: d?.duracion ?? 0,
        transcripcion: d?.transcripcion.length ? d.transcripcion : d?.transcripcionTexto ? [{ inicio: 0, trozos: [{ texto: d.transcripcionTexto }] }] : [],
      },
    };
  } else if (tipo === "grupo") {
    objetivo = {
      tipo: "grupo",
      usuario,
      grupo: {
        id: (texto(c?.codigo) ?? "") as IdGrupo,
        nombre: texto(c?.nombre) ?? texto(x.titulo) ?? "",
        creado: "",
        creadorId: usuario.id,
        creadorAlias: usuario.alias,
        miembros: numero(c?.miembros) ?? 0,
        administradores: 0,
        estado: "activo",
      },
    };
  } else if (tipo === "perfil") {
    objetivo = { tipo: "perfil", usuario, perfil: { nombreMostrado: texto(obj(x.reportado)?.nombre) ?? "", descripcion: [] } };
  } else {
    const o = obj(contexto?.objetivo);
    const p = obj(o?.contexto) ?? {};
    objetivo = {
      tipo: "mensaje",
      usuario,
      ...(x.objeto_tipo === "pregunta"
        ? {
            pregunta: {
              codigo: texto(x.objeto_id) ?? "",
              texto: texto(p.texto) ?? "",
              ...si("respuesta", texto(p.respuesta)),
              oculta: preguntaOculta ?? p.oculta === true,
              ...si("rifa", rifaDeEnlace(o?.enlace)),
            },
          }
        : {}),
    };
  }
  const bloqueados = numero(acumulado.datos_bloqueados) ?? 0;
  const accion = texto(decision?.accion);
  return {
    id,
    tipo,
    estado: x.estado === "sancionado" || x.estado === "descartado" ? x.estado : "por_revisar",
    riesgo: riesgo(x.riesgo),
    recibido: fechaHora(x.recibido_en) ?? "",
    vence: fechaHora(x.vence_en) ?? "",
    agrupa: textos(x.agrupa) as IdReporte[],
    ...(responsable ? { responsable } : {}),
    ...(responsable && responsable.clave !== s.persona.clave ? { bloqueo: { por: responsable.clave, desde: responsable.desde } } : {}),
    objetivo,
    ...(["mensaje", "conversacion", "grupo", "canal"].includes(texto(x.objeto_tipo) ?? "") ? { conConversacion: true } : {}),
    ...(hilo ? { hilo } : {}),
    reportantes: lista(x.quienes_reportaron).map((q) => {
      const u = obj(q.reportante) ?? {};
      return {
        id: (texto(q.codigo) ?? id) as IdReporte,
        cuando: fechaHora(q.reportado_en) ?? "",
        usuarioId: (texto(u.codigo) ?? "") as IdUsuario,
        alias: texto(u.nombre) ?? "",
        ...si("nombre", texto(u.nombre_real)),
        motivo: texto(obj(q.motivo)?.codigo) ?? "otro",
        texto: texto(q.detalle) ?? "",
        ...(q.mensaje_adjunto === true ? { evidencia: { tipo: "adjunto_automatico" as const } } : {}),
      };
    }),
    acumulado: {
      reportes: { cantidad: numero(acumulado.reportes_14_dias) ?? 0, dias: 14, personas: numero(acumulado.personas_distintas_14_dias) ?? 0 },
      ...(bloqueados > 0 ? { datosBloqueados: { cantidad: bloqueados, desde: fecha(acumulado.datos_bloqueados_desde) ?? "" } } : {}),
      casoReclamos: (texto(acumulado.caso_en_reclamos) ?? null) as IdCaso | null,
    },
    historialSanciones: lista(x.historial_sanciones).map(resumenSancion),
    avisos:
      texto(vigente?.tipo) && vigente?.tipo !== "activo"
        ? {
            sancionVigente: {
              id: (texto(vigente?.codigo) ?? "") as IdSancion,
              tipo: vigente?.tipo as TipoSancion,
              ...si("hasta", fechaHora(vigente?.hasta)),
            },
          }
        : {},
    sugerencia: null,
    historial: eventos(x.historial),
    ...(decision && accion
      ? {
          resolucion: {
            quien: clavePersona(decision.quien ?? decision.decidio ?? lista(x.historial).at(-1)?.quien),
            cuando: fechaHora(decision.cuando ?? lista(x.historial).at(-1)?.cuando) ?? "",
            motivo: {
              ...motivoDe(decision.motivo),
              ...si("detalle", texto(decision.detalle_usuario) ?? texto(decision.detalle)),
              ...si("notaInterna", texto(decision.nota_interna)),
            },
            ...si("sancion", texto(obj(decision.sancion)?.codigo) ?? texto(decision.sancion)) as { sancion?: IdSancion },
          },
        }
      : {}),
  };
}

// ───────────────────────────── A15 · Sanciones ─────────────────────────────

const ACCION_DOBLE: Record<string, AccionDobleAprobacion> = {
  "sancion.expulsar": "expulsar_usuario",
  "sancion.levantar_expulsion": "levantar_expulsion",
  "sancion.advertir": "advertir_usuario",
};

function sancionDe(x: J, usuarioId: IdUsuario, d: J | null): Sancion {
  const doble = obj(d?.doble_aprobacion);
  const uno = obj(doble?.aprobacion_1);
  const origen = obj(x.origen) ? texto(obj(x.origen)?.codigo) : texto(x.origen);
  return {
    id: (texto(x.codigo) ?? "") as IdSancion,
    usuarioId,
    tipo: (texto(x.tipo) ?? "advertencia") as TipoSancion,
    ...dias(x.dias),
    desde: fechaHora(x.desde) ?? "",
    ...si("hasta", fechaHora(x.hasta)),
    motivos: [texto(obj(x.motivo)?.codigo) ?? texto(x.motivo) ?? "otro"],
    detalleUsuario: texto(x.detalle_usuario) ?? "",
    ...si("notaInterna", texto(x.nota_interna)),
    decidio: clavePersona(x.decidio),
    ...(origen ? { origen: origen as IdReporte } : {}),
    estado: doble ? "pendiente_segunda" : estadoSancion(x.estado),
    apelableHasta: fechaHora(x.apelable_hasta) ?? "",
    ...(doble
      ? { aprobacion: { accion: ACCION_DOBLE[texto(doble.accion) ?? ""] ?? "expulsar_usuario", primera: { quien: clavePersona(uno?.quien), cuando: fechaHora(uno?.cuando) ?? "" }, motivo: motivoDe(doble.motivo) } }
      : {}),
  };
}

function apelacionDe(x: J, sancionId: IdSancion, usuarioId: IdUsuario, anteriores: number): Apelacion {
  const estado = texto(x.estado);
  const respuesta = texto(x.respuesta);
  return {
    id: (texto(x.codigo) ?? "") as IdApelacion,
    sancionId,
    usuarioId,
    recibida: fechaHora(x.enviada_en) ?? "",
    vence: fechaHora(x.vence_en) ?? "",
    numero: anteriores + 1,
    texto: texto(x.texto) ?? "",
    estado: estado === "confirmada" || estado === "levantada" || estado === "cambiada" ? estado : "por_resolver",
    ...(respuesta ? { respuesta: { quien: clavePersona(x.resuelta_por), motivo: { codigo: "otro", detalle: respuesta }, ...si("cuando", fechaHora(x.resuelta_en)) } } : {}),
  };
}

function detalleSancion(x: J, s: SesionNucleo, ahora: string): DetalleSancion {
  const usuario = fichaDe(x.usuario);
  const cruda = obj(x.sancion) ?? {};
  const sancion = sancionDe(cruda, usuario.id, x);
  const desde = obj(x.desde_la_sancion) ?? {};
  const anteriores = numero(desde.apelaciones_anteriores) ?? 0;
  const cruApel = obj(x.apelacion);
  const apelacion = cruApel ? apelacionDe(cruApel, sancion.id, usuario.id, anteriores) : undefined;
  if (apelacion) sancion.apelacion = apelacion.id;
  const antecedentes = lista(x.antecedentes).map(resumenSancion);
  const historial = eventos(x.historial);
  const doble = obj(x.doble_aprobacion);
  if (doble && sancion.aprobacion) {
    if (sancion.tipo === "expulsion" && usuario.estado === "suspendido") usuario.preventivaDesde = sancion.aprobacion.primera.cuando;
    return {
      clase: "doble_aprobacion",
      sancion,
      aprobacion: sancion.aprobacion,
      vence: fechaHora(x.vence_en) ?? fechaHora(doble.vence_en) ?? "",
      usuario,
      evidencia: { reportes: sancion.origen?.startsWith("RP-") ? [sancion.origen as IdReporte] : [], casos: [] },
      antecedentes,
      historial,
      ...(doble.puedes_aprobar === false && sancion.aprobacion.primera.quien === s.persona.clave ? { separacion: "diste_la_primera" as const } : {}),
    };
  }
  if (apelacion && apelacion.estado === "por_resolver") {
    const lo = obj(x.lo_sancionado);
    const hilo = hiloDe(lo, texto(obj(x.usuario)?.id));
    return {
      clase: "apelacion",
      apelacion,
      sancion,
      usuario,
      ...(hilo ? { loSancionado: hilo } : {}),
      antecedentes,
      desdeLaSancion: { reportesNuevos: numero(desde.reportes_nuevos) ?? 0, intentosBloqueados: numero(desde.intentos_bloqueados) ?? 0, apelacionesAnteriores: anteriores },
      sugerencia: null,
      historial,
      ...(cruda.decidio_eres_tu === true ? { separacion: "pusiste_la_sancion" as const } : {}),
    };
  }
  const total = sancion.dias ?? 0;
  const cumplidos = Math.min(total, Math.max(0, Math.floor((Date.parse(ahora) - Date.parse(sancion.desde)) / 86_400_000)));
  return {
    clase: "sancion",
    sancion,
    usuario,
    ...(sancion.tipo === "suspension" && total > 0 ? { tiempo: { cumplidos, total, faltan: total - cumplidos } } : {}),
    ...(apelacion ? { apelacion } : {}),
    antecedentes,
    historial,
  };
}

const ESTADOS_FILA: EstadoFilaSancion[] = ["aprobacion_1_de_2", "por_resolver", "advertido", "suspendido", "apelada", "expulsado", "levantada"];

function filaSancion(x: J): FilaSancion {
  const id = (texto(x.codigo) ?? "") as IdSancion | IdApelacion;
  const u = obj(x.usuario);
  const tipo = (texto(x.tipo) ?? "advertencia") as TipoSancion;
  const pedido: PedidoPendiente = id.startsWith("AP-")
    ? { clase: "apelacion", tipo, ...dias(x.dias) }
    : x.estado === "aprobacion_1_de_2"
      ? tipo === "expulsion" && !/levantar/i.test(texto(x.que) ?? "")
        ? { clase: "expulsion" }
        : tipo === "advertencia"
          ? { clase: "advertencia" }
          : { clase: "levantar_expulsion" }
      : { clase: "sancion", tipo, ...dias(x.dias), motivo: texto(obj(x.motivo)?.codigo) ?? texto(x.motivo) ?? "otro" };
  return {
    id,
    usuarioId: (texto(u?.codigo) ?? "") as IdUsuario,
    alias: texto(u?.nombre) ?? texto(x.usuario) ?? "",
    pedido,
    estado: ESTADOS_FILA.find((e) => e === x.estado) ?? "por_resolver",
    vence: fechaHora(x.vence_en) ?? fechaHora(x.hasta) ?? "",
  };
}

// ───────────────────────────── A16 · Asistente ─────────────────────────────

/** Fallas que el panel y el servidor nombran distinto. */
const FALLA_API: Record<string, string> = { por_suerte: "recomendo_suerte", sin_identificarse: "no_se_identifico", datos_tarjeta: "menciono_tarjeta" };
const FALLA_PANEL = Object.fromEntries(Object.entries(FALLA_API).map(([a, b]) => [b, a]));
const fallaPanel = (v: unknown) => FALLA_PANEL[texto(v) ?? ""] ?? texto(v) ?? "otro";
const ORIGEN: Record<string, OrigenConversacion> = { queja: "queja", duda: "duda", deteccion: "deteccion", automatica_reportada: "respuesta_automatica" };
const ESTADO_AS: Record<string, EstadoConversacion> = { por_revisar: "por_revisar", corregida: "corregida", escalada: "escalada", cerrada: "sin_cambios" };
const DESTINO_API: Record<DestinoEscalamiento, string> = { vortiz: "cumplimiento", dcardenas: "superadministrador", reportes: "reportes" };
const destinoPanel = (v: unknown): DestinoEscalamiento => (v === "superadministrador" ? "dcardenas" : v === "reportes" ? "reportes" : "vortiz");

function filaConversacion(x: J): FilaConversacion {
  const u = obj(x.usuario);
  return {
    id: (texto(x.codigo) ?? "") as IdConversacion,
    usuarioId: (texto(u?.codigo) ?? "") as IdUsuario,
    usuario: texto(u?.nombre) ?? texto(x.usuario) ?? "",
    origen: ORIGEN[texto(x.origen) ?? ""] ?? "deteccion",
    falla: texto(x.falla) ? fallaPanel(x.falla) : "",
    riesgo: riesgo(x.riesgo),
    recibido: fechaHora(x.recibido_en) ?? "",
    estado: ESTADO_AS[texto(x.estado) ?? ""] ?? "por_revisar",
    ...si("decidido", fechaHora(x.resuelto_en)),
    ...(texto(x.destino) ? { destino: destinoPanel(x.destino) } : {}),
  };
}

function filaConsumo(x: J): FilaConsumo {
  const u = obj(x.usuario) ?? {};
  return {
    usuarioId: (texto(u.codigo) ?? "") as IdUsuario,
    alias: texto(u.nombre) ?? "",
    tipo: (texto(u.tipo) ?? "comprador") as TipoUsuario,
    conversaciones: numero(x.conversaciones) ?? 0,
    mensajes: numero(x.mensajes) ?? 0,
    tokens: numero(x.tokens) ?? 0,
    costo: numero(x.costo) ?? 0,
    limite: numero(x.limite) ?? 0,
    uso: Math.round(numero(x.uso_pct) ?? 0),
    estado: x.estado === "cerca" || x.estado === "alcanzado" ? x.estado : "dentro",
  };
}

/** «29/12/2026», como lo escribe el servidor, a un instante de ese día en Bogotá. */
const diaEscrito = (v: unknown): string => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto(v) ?? "");
  return m ? `${m[3]}-${m[2]}-${m[1]}T12:00:00-05:00` : (fechaHora(v) ?? "");
};

/** El asistente a veces escribe **negrita**: el panel muestra el texto sin los asteriscos. */
const sinAsteriscos = (v: unknown): string => (texto(v) ?? "").replaceAll("**", "");

/** Marca en la respuesta los fragmentos que encontró el sistema. */
function trozos(original: string, hallazgos: { numero: number; texto: string }[]): { texto: string; marca?: number }[] {
  let partes: { texto: string; marca?: number }[] = [{ texto: original }];
  for (const h of hallazgos) {
    if (!h.texto) continue;
    partes = partes.flatMap((p) => {
      const i = p.marca === undefined ? p.texto.indexOf(h.texto) : -1;
      if (i < 0) return [p];
      return [{ texto: p.texto.slice(0, i) }, { texto: h.texto, marca: h.numero }, { texto: p.texto.slice(i + h.texto.length) }].filter((t) => t.texto);
    });
  }
  return partes;
}

function detalleConversacion(x: J, s: SesionNucleo, ahora: string): DetalleConversacion {
  const f = filaConversacion(x);
  const u = obj(x.usuario) ?? {};
  const alias = f.usuario;
  const que = obj(x.que_paso) ?? {};
  const queja = obj(que.queja);
  const hallazgos = lista(que.hallazgos).map((h, i) => ({ numero: numero(h.numero) ?? i + 1, texto: sinAsteriscos(h.fragmento) }));
  const mensajes = lista(x.conversacion);
  const historia = eventos(x.historial);
  const ultimo = historia.at(-1);
  const quien = ultimo?.actor.tipo === "persona" ? ultimo.actor.clave : clavePersona(lista(x.historial).at(-1)?.quien);
  const cuando = fechaHora(x.resuelto_en) ?? ultimo?.cuando ?? "";
  const responsable = responsableDe(x.responsable, s, ahora);
  const correccion = sinAsteriscos(x.correccion) || sinAsteriscos(obj(x.correccion)?.texto);
  const consumo = obj(x.consumo);
  const enRevision = mensajes.find((m) => m.en_revision === true);
  const tema = obj(x.tema_automatica);
  const motivo: MotivoModeracion = { codigo: texto(x.motivo_codigo) ?? "otro", detalle: texto(x.motivo_detalle) ?? "" };
  const borrador = obj(x.borrador);
  return {
    id: f.id,
    estado: f.estado,
    riesgo: f.riesgo,
    recibido: f.recibido,
    origenes: [f.origen],
    falla: f.falla,
    usuario: { id: f.usuarioId, alias, iniciales: iniciales(alias), tipo: (texto(u.tipo) ?? "comprador") as TipoUsuario, estado: "activo" as FichaUsuarioModeracion["estado"] },
    ...(texto(x.rifa_codigo) ? { rifa: { id: x.rifa_codigo as IdRifa, nombre: x.rifa_codigo as string } } : {}),
    ...(responsable ? { responsable } : {}),
    ...(responsable && responsable.clave !== s.persona.clave ? { bloqueo: { por: responsable.clave, desde: responsable.desde } } : {}),
    quePaso: {
      ...(queja
        ? { queja: { cuando: fechaHora(queja.cuando ?? queja.creado_en) ?? f.recibido, reaccion: f.origen === "duda" ? ("duda" as const) : ("no_me_sirvio" as const), texto: texto(queja.texto) ?? "" } }
        : {}),
      hallazgos,
    },
    ...(tema ? { tema: { nombre: texto(tema.nombre) ?? "", activado: fecha(tema.activado) ?? "", respuestasEnviadas: numero(tema.respuestas_enviadas) ?? 0, pausado: tema.pausado === true } } : {}),
    hilo: {
      tipo: "asistente",
      participantes: [`@${alias}`, "Asistente"],
      mensajes: mensajes.map((m): MensajeHilo => ({
        id: texto(m.id) ?? "",
        cuando: fechaHora(m.creado_en) ?? "",
        autor: m.rol === "usuario" ? { tipo: "usuario", id: f.usuarioId, alias } : m.rol === "asistente" ? { tipo: "asistente" } : { tipo: "sistema" },
        lado: m.rol === "usuario" ? "derecha" : m.rol === "asistente" ? "izquierda" : "centro",
        fragmentos: [{ tipo: "texto", texto: m.rol === "asistente" ? sinAsteriscos(m.texto) : (texto(m.texto) ?? "") }],
        ...(m.en_revision === true ? { resaltado: "en_revision" as const } : {}),
      })),
    },
    original: { cuando: fechaHora(enRevision?.creado_en) ?? f.recibido, destinatario: `@${alias}`, trozos: trozos(sinAsteriscos(x.original), hallazgos) },
    borradorCorregido: { texto: sinAsteriscos(borrador?.texto), ...si("confianza", numero(borrador?.confianza)) },
    queCambio: [],
    reglas: lista(x.reglas).map((c) => ({ codigo: texto(c.codigo) ?? texto(c.regla) ?? "", texto: texto(c.regla) ?? "", estado: chequeoEstado(c.estado), confianza: null })),
    sugerencia: sugerenciaDe(x.sugerencia, f.recibido),
    consumo: consumo ? { ...filaConsumo(consumo), usuarioId: f.usuarioId, alias } : null,
    historial: historia,
    ...(f.estado === "corregida" && correccion ? { correccion: { quien, cuando, texto: correccion, fallas: [f.falla].filter(Boolean), ...si("aviso", texto(x.aviso_enviado)) } } : {}),
    ...(f.estado === "escalada" ? { escalamiento: { quien, cuando, destino: destinoPanel(x.destino), motivo } } : {}),
    ...(f.estado === "sin_cambios" ? { cierre: { quien, cuando, motivo } } : {}),
  };
}

function sugerenciaDe(v: unknown, cuando: string): DetalleConversacion["sugerencia"] {
  const x = obj(v);
  if (!x || !texto(x.accion)) return null;
  return {
    accion: (texto(x.accion) ?? "").replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase()),
    motivo: texto(x.motivo) ?? "",
    confianza: numero(x.confianza) ?? 0,
    senales: textos(x.senales),
    modelo: texto(x.modelo) ?? "",
    cuando: fechaHora(x.cuando) ?? cuando,
  } as NonNullable<DetalleConversacion["sugerencia"]>;
}

// ───────────────────────────── Operaciones ─────────────────────────────

const VACIO_VIDEOS: ColaVideos = {
  elementos: [], total: 0, pagina: 1, porPagina: 8, rifadores: [],
  resumen: { porRevisar: 0, riesgoAlto: 0, riesgoMedio: 0, riesgoBajo: 0 },
  conteos: { por_revisar: 0, aprobados: 0, rechazados: 0, todos: 0 },
};

export function operacionesModeracion(n: Nucleo): RepositorioModeracion {
  /** La cola de videos avanza con cursor: se recorre hasta 500. */
  async function videos(token: string, consulta: Record<string, string | undefined>): Promise<{ items: J[]; resumen: J }> {
    const items: J[] = [];
    let cursor: string | undefined;
    let resumen: J = {};
    for (let i = 0; i < 10; i++) {
      const x = await n.get(token, "/admin/videos", { ...consulta, cursor, limite: 50 });
      items.push(...lista(x.items));
      resumen = obj(x.resumen) ?? {};
      cursor = texto(x.siguiente_cursor);
      if (x.hay_mas !== true || !cursor) break;
    }
    return { items, resumen };
  }
  const ruta = (id: IdElementoModeracion) =>
    id.startsWith("VD-") ? `/admin/videos/${r(id)}/toma` : id.startsWith("RP-") ? `/admin/reportes/${r(id)}/toma` : id.startsWith("AS-") ? `/admin/asistente/casos/${r(id)}/toma` : null;
  const casosAsistente = (token: string, consulta: Record<string, string | undefined>) => n.todas(token, "/admin/asistente/casos", consulta);
  /** US-… → uuid: la ruta del límite pide el id interno. */
  async function consumos(token: string): Promise<J[]> {
    return lista((await n.get(token, "/admin/asistente/consumo", { por_pagina: 100 })).items);
  }

  return {
    tomarEnModeracion: (token, id) =>
      n.escribir(token, async (s) => {
        const x = ruta(id);
        if (!x) return falla("estado_invalido", "Las apelaciones no se reservan: las resuelve quien primero responda.");
        const res = await n.pedir("POST", x, token);
        return hecho({ clave: s.persona.clave, desde: await n.ahora() }, res, "Quedó a tu nombre.");
      }),
    soltarEnModeracion: (token, id) =>
      n.escribir(token, async () => {
        const x = id.startsWith("AS-") ? null : ruta(id);
        if (!x) return falla("estado_invalido", "Este caso no se puede soltar todavía.");
        return hecho(undefined, await n.pedir("DELETE", x, token), "Lo soltaste. Otra persona lo puede tomar.");
      }),

    async colaVideos(token, f) {
      if (!(await n.lectura(token, "videos.ver"))) return VACIO_VIDEOS;
      const chequeo = f.chequeo ? CHEQUEO_API[f.chequeo] : undefined;
      const { items, resumen } = await videos(token, { pestana: f.pestana ?? "por_revisar", riesgo: f.riesgo, chequeo, q: f.busqueda });
      const filas = items.map(filaVideo);
      const antiguo = fechaHora(obj(resumen.mas_antiguo)?.recibido_en ?? resumen.mas_antiguo);
      const nombres = [...new Set(filas.map((x) => x.rifador))].sort();
      const filtradas = f.rifador ? filas.filter((x) => x.rifador === (f.rifador as string)) : filas;
      const porRevisar = numero(resumen.por_revisar) ?? 0;
      return {
        ...paginar(filtradas, f.pagina, f.porPagina ?? 8),
        resumen: {
          porRevisar,
          riesgoAlto: numero(resumen.riesgo_alto) ?? 0,
          riesgoMedio: numero(resumen.riesgo_medio) ?? 0,
          riesgoBajo: numero(resumen.riesgo_bajo) ?? 0,
          ...(antiguo ? { masAntiguo: { recibido: antiguo, vence: filas.find((x) => x.recibido === antiguo)?.vence ?? fechaHoraMas(antiguo, 24) } } : {}),
        },
        conteos: { por_revisar: porRevisar, aprobados: 0, rechazados: 0, todos: 0 },
        rifadores: nombres.map((x) => ({ id: x as IdUsuario, nombre: x })),
      };
    },
    async detalleVideo(token, id) {
      const s = await n.lectura(token, "videos.ver");
      if (!s) return null;
      const x = await oNada(n.get(token, `/admin/videos/${r(id)}`));
      return x ? detalleVideo(x, s, await n.ahora()) : null;
    },
    aprobarVideo: (token, id, motivo) =>
      n.escribir(token, async () => {
        const x = await n.pedir("POST", `/admin/videos/${r(id)}/aprobacion`, token, {
          cuerpo: motivo ? { ...(motivo.codigo ? { motivo_codigo: motivo.codigo } : {}), motivo_detalle: motivo.detalle.trim() } : {},
        });
        return hecho({ deshacerHasta: fechaHora(x.deshacer_hasta) ?? "" }, x, "Video publicado en Descubrir.");
      }),
    deshacerAprobacionVideo: (token, id) =>
      n.escribir(token, async () => hecho(undefined, await n.pedir("POST", `/admin/videos/${r(id)}/aprobacion/deshacer`, token), "Deshicimos la aprobación. El video volvió a la cola.")),
    rechazarVideo: (token, id, m) =>
      n.escribir(token, async () =>
        hecho(
          undefined,
          await n.pedir("POST", `/admin/videos/${r(id)}/rechazo`, token, {
            cuerpo: { motivos: [m.codigo, ...(m.otros ?? [])], nota_rifador: m.detalle.trim(), ...si("nota_interna", m.notaInterna || undefined) },
          }),
          "Video rechazado. El rifador ya ve tu nota.",
        ),
      ),

    async colaReportes(token, f): Promise<ColaReportes> {
      const vacia: ColaReportes = {
        ...paginar<FilaReporte>([], 1, 8),
        resumen: { porRevisar: 0, reportes: 0, riesgoAlto: 0, riesgoMedio: 0, riesgoBajo: 0, vencenHoy: 0, enCalidadDelAsistente: 0 },
        conteos: { por_revisar: 0, sancionados: 0, descartados: 0, todos: 0 },
        porTipo: { video: 0, perfil: 0, mensaje: 0, grupo: 0 },
      };
      if (!(await n.lectura(token, "reportes.ver"))) return vacia;
      const estado = { por_revisar: "por_revisar", sancionados: "sancionado", descartados: "descartado", todos: "todos" }[f.pestana ?? "por_revisar"];
      const consulta = { estado, tipo: f.tipo, riesgo: f.riesgo };
      const [items, cabeza] = await Promise.all([n.todas(token, "/admin/reportes", consulta), n.get(token, "/admin/reportes", { ...consulta, por_pagina: 1 })]);
      const re = obj(cabeza.resumen) ?? {};
      const porRiesgo = obj(re.riesgo) ?? {};
      const porTipo = { ...vacia.porTipo };
      for (const [k, v] of Object.entries(obj(re.por_tipo) ?? {})) porTipo[TIPO_OBJETIVO[k] ?? "mensaje"] += numero(v) ?? 0;
      const filas = items.map(filaReporte).filter((x) => coincide(f.busqueda, x.id, x.reportado));
      return {
        ...paginar(filas, f.pagina, f.porPagina ?? 8),
        resumen: {
          porRevisar: numero(re.por_revisar) ?? 0,
          reportes: numero(re.reportes_recibidos) ?? 0,
          riesgoAlto: numero(porRiesgo.alto) ?? 0,
          riesgoMedio: numero(porRiesgo.medio) ?? 0,
          riesgoBajo: numero(porRiesgo.bajo) ?? 0,
          vencenHoy: numero(re.vencen_hoy) ?? 0,
          enCalidadDelAsistente: 0,
        },
        conteos: { ...vacia.conteos, por_revisar: numero(re.por_revisar) ?? 0 },
        porTipo,
      };
    },
    async detalleReporte(token, id) {
      const s = await n.lectura(token, "reportes.ver");
      if (!s) return null;
      const x = await oNada(n.get(token, `/admin/reportes/${r(id)}`));
      if (!x) return null;
      const video = x.objeto_tipo === "video" && /^VD-/.test(texto(x.objeto_id) ?? "") ? await oNada(n.get(token, `/admin/videos/${r(x.objeto_id as string)}`)) : null;
      // El reporte guarda la pregunta como estaba. Si ya no sale en la lista pública, está oculta.
      const rifa = x.objeto_tipo === "pregunta" ? rifaDeEnlace(obj(obj(x.contexto)?.objetivo)?.enlace) : undefined;
      const publicas = rifa ? await oNada(n.todas(token, `/rifas/${r(rifa)}/preguntas`)) : null;
      const publica = publicas?.find((p) => p.codigo === x.objeto_id);
      return detalleReporte(x, s, await n.ahora(), video, publicas ? !publica || publica.oculta === true : undefined);
    },
    sancionarReporte: (token, id, p) =>
      n.escribir(token, async (): Promise<Resultado<{ sancion?: Sancion }>> => {
        if (!p.sancion) return falla("estado_invalido", "Elige una sanción. Si no hace falta, descarta el reporte.");
        const x = await n.pedir("POST", `/admin/reportes/${r(id)}/sancion`, token, {
          cuerpo: {
            tipo: p.sancion.tipo,
            ...(p.sancion.tipo === "suspension" ? { dias: p.sancion.dias } : {}),
            motivo_codigo: p.motivo.codigo,
            detalle_usuario: p.motivo.detalle.trim(),
            ...si("nota_interna", p.motivo.notaInterna || undefined),
            ocultar_mensajes: p.ocultarMensajes === true,
            avisar_reportantes: p.avisarReportantes === true,
            cerrar_grupo: p.cerrarGrupo === true,
          },
        });
        return hecho({}, x, p.sancion.tipo === "expulsion" ? "Pediste la expulsión. Falta que otra persona la apruebe." : "Sanción aplicada.");
      }),
    descartarReporte: (token, id, m) =>
      n.escribir(token, async () => hecho(undefined, await n.pedir("POST", `/admin/reportes/${r(id)}/descarte`, token, { cuerpo: motivoApi(m) }), "Reporte descartado.")),
    pasarReporteAReclamos: (token, id) =>
      n.escribir(token, async () => hecho({ caso: "" as IdCaso }, await n.pedir("POST", `/admin/reportes/${r(id)}/reclamo`, token), "El reporte pasó a Reclamos.")),

    async colaSanciones(token, f): Promise<ColaSanciones> {
      const s = await n.lectura(token, "sanciones.ver");
      const consulta = { pestana: f.pestana ?? "pendientes", tipo: f.tipo, motivo: f.motivo, q: f.busqueda };
      const [items, cabeza] = s ? await Promise.all([n.todas(token, "/admin/sanciones", consulta), n.get(token, "/admin/sanciones", { ...consulta, por_pagina: 1 })]) : [[], {} as J];
      const re = obj(cabeza.resumen) ?? {};
      const c = (k: string) => numero(re[k]) ?? 0;
      return {
        ...paginar(items.map(filaSancion), f.pagina, f.porPagina ?? 6),
        resumen: {
          pendientes: c("pendientes"), apelaciones: c("apelaciones"), segundaAprobacion: c("esperan_segunda_aprobacion"),
          advertidos: c("advertidos"), suspendidos: c("suspendidos"), expulsados: c("expulsados"), levantadas: c("levantadas"),
        },
        conteos: { pendientes: c("pendientes"), advertidos: c("advertidos"), suspendidos: c("suspendidos"), expulsados: c("expulsados"), levantadas: c("levantadas") },
      };
    },
    async detalleSancion(token, id) {
      const s = await n.lectura(token, "sanciones.ver");
      if (!s) return null;
      const x = await oNada(n.get(token, `/admin/sanciones/${r(id)}`));
      return x ? detalleSancion(x, s, await n.ahora()) : null;
    },
    confirmarSancionApelada: (token, id, m) =>
      n.escribir(token, async () =>
        hecho(undefined, await n.pedir("POST", `/admin/apelaciones/${r(id)}/confirmacion`, token, { cuerpo: { motivo_codigo: m.codigo, respuesta: m.detalle.trim() } }), "Confirmaste la sanción. Ya le llegó tu respuesta."),
      ),
    cambiarSancionApelada: (token, id, nueva: SancionPedida, m) =>
      n.escribir(token, async (s): Promise<Resultado<{ sancion: Sancion }>> => {
        if (nueva.tipo === "expulsion") return falla("estado_invalido", "Al resolver una apelación solo se cambia a advertencia o suspensión.");
        const x = await n.pedir("POST", `/admin/apelaciones/${r(id)}/cambio`, token, {
          cuerpo: { nueva_sancion: nueva.tipo, ...(nueva.tipo === "suspension" ? { dias: nueva.dias } : {}), motivo_codigo: m.codigo, respuesta: m.detalle.trim() },
        });
        const d = detalleSancion(await n.get(token, `/admin/sanciones/${r(id)}`), s, await n.ahora());
        return hecho({ sancion: d.sancion }, x, "Cambiaste la sanción. Ya le llegó tu respuesta.");
      }),
    levantarSancion: (token, id, m) =>
      n.escribir(token, async () => {
        const x = await n.pedir("POST", `/admin/${id.startsWith("AP-") ? "apelaciones" : "sanciones"}/${r(id)}/levantamiento`, token, {
          cuerpo: { motivo_codigo: m.codigo, respuesta: m.detalle.trim() },
        });
        return hecho({}, x, "Levantaste la sanción. Ya le avisamos.");
      }),
    deshacerLevantamientoSancion: () => Promise.resolve(falla("estado_invalido", "Un levantamiento no se puede deshacer todavía. Si fue un error, pon la sanción otra vez.")),
    confirmarSegundaAprobacion: (token, id, m) =>
      n.escribir(token, async (s) => {
        const x = await n.pedir("POST", `/admin/sanciones/${r(id)}/segunda-aprobacion`, token, { cuerpo: { nota: m.detalle.trim() || null } });
        const d = detalleSancion(await n.get(token, `/admin/sanciones/${r(id)}`), s, await n.ahora());
        return hecho({ sancion: d.sancion }, x, "Aprobada por dos personas. Ya quedó en firme.");
      }),
    rechazarSegundaAprobacion: (token, id, m) =>
      n.escribir(token, async () => hecho(undefined, await n.pedir("POST", `/admin/sanciones/${r(id)}/rechazo`, token, { cuerpo: motivoApi(m) }), "Rechazaste el pedido. Queda en la bitácora.")),

    async colaAsistente(token, f): Promise<ColaAsistente> {
      const s = await n.lectura(token, "asistente.ver");
      const estado = { por_revisar: "por_revisar", corregidas: "corregida", escaladas: "escalada" }[f.pestana ?? "por_revisar"];
      const origen = f.origen === "respuesta_automatica" ? "automatica_reportada" : f.origen;
      const [items, abiertos, cabeza] = s
        ? await Promise.all([
            casosAsistente(token, { estado, origen, falla: f.falla ? (FALLA_API[f.falla] ?? f.falla) : undefined, riesgo: f.riesgo }),
            casosAsistente(token, { estado: "por_revisar" }),
            n.get(token, "/admin/asistente/casos", { por_pagina: 1 }),
          ])
        : [[], [], {} as J];
      const pendientes = abiertos.map(filaConversacion);
      const co = obj(cabeza.conteos) ?? {};
      const cuenta = (fn: (x: FilaConversacion) => boolean) => pendientes.filter(fn).length;
      return {
        ...paginar(items.map(filaConversacion).filter((x) => coincide(f.busqueda, x.id, x.usuario, x.usuarioId)), f.pagina, f.porPagina ?? 7),
        resumen: {
          porRevisar: numero(co.por_revisar) ?? pendientes.length,
          riesgoAlto: cuenta((x) => x.riesgo === "alto"),
          riesgoMedio: cuenta((x) => x.riesgo === "medio"),
          riesgoBajo: cuenta((x) => x.riesgo === "bajo"),
          porOrigen: {
            queja: cuenta((x) => x.origen === "queja"),
            duda: cuenta((x) => x.origen === "duda"),
            deteccion: cuenta((x) => x.origen === "deteccion"),
            respuesta_automatica: cuenta((x) => x.origen === "respuesta_automatica"),
          },
        },
        conteos: { por_revisar: numero(co.por_revisar) ?? pendientes.length, corregidas: numero(co.corregida) ?? 0, escaladas: numero(co.escalada) ?? 0 },
      };
    },
    async detalleAsistente(token, id) {
      const s = await n.lectura(token, "asistente.ver");
      if (!s) return null;
      const x = await oNada(n.get(token, `/admin/asistente/casos/${r(id)}`));
      if (!x) return null;
      const uuid = texto(x.responsable_id);
      return detalleConversacion(uuid && !x.responsable ? { ...x, responsable: { nombre: lista(x.historial).findLast((h) => /tom/i.test(texto(h.que) ?? ""))?.quien } } : x, s, await n.ahora());
    },
    guardarCorreccionAsistente: (token, id, p) =>
      n.escribir(token, async () =>
        hecho(
          undefined,
          await n.pedir("POST", `/admin/asistente/casos/${r(id)}/correccion`, token, {
            cuerpo: {
              texto: p.texto.trim(),
              fallas: p.fallas.map((x) => FALLA_API[x] ?? x),
              ...si("nota", p.notaInterna || undefined),
              ...si("aviso_usuario", p.avisoUsuario || undefined),
              pausar_tema: p.pausarTema === true,
              avisar_rifador: p.enviarAlRifador === true,
            },
          }),
          "Corrección guardada.",
        ),
      ),
    escalarConversacion: (token, id, destino, m) =>
      n.escribir(token, async () => {
        const x = await n.pedir("POST", `/admin/asistente/casos/${r(id)}/escalamiento`, token, { cuerpo: { destino: DESTINO_API[destino], motivo_codigo: m.codigo, detalle: m.detalle.trim() } });
        return hecho({}, x, "Escalaste la conversación.");
      }),
    cerrarConversacionSinCambios: (token, id, m) =>
      n.escribir(token, async () =>
        hecho(undefined, await n.pedir("POST", `/admin/asistente/casos/${r(id)}/cierre`, token, { cuerpo: { motivo_codigo: m.codigo, detalle: m.detalle.trim() } }), "Cerraste la conversación sin cambios."),
      ),

    async consumoAsistente(token, f): Promise<TablaConsumo> {
      const s = await n.lectura(token, "asistente.ver");
      const x = s ? await n.get(token, "/admin/asistente/consumo", { por_pagina: 100 }) : ({} as J);
      const par = s ? await n.get<unknown>(token, "/parametros") : null;
      const valor = (clave: string) => numero(lista(obj(par)?.parametros).find((p) => p.clave === clave)?.valor) ?? 0;
      const filas = lista(x.items).map(filaConsumo).filter((q) => (!f.tipo || q.tipo === f.tipo) && coincide(f.busqueda, q.alias, q.usuarioId));
      const t = obj(x.totales) ?? {};
      const periodo = obj(x.periodo) ?? {};
      const desde = fecha(periodo.desde) ?? "";
      return {
        ...paginar(filas, f.pagina, f.porPagina ?? 7),
        resumen: {
          periodo: { nombre: desde ? new Intl.DateTimeFormat("es-CO", { month: "long", timeZone: "UTC" }).format(new Date(`${desde}T12:00:00Z`)) : "", desde, hasta: fecha(periodo.hasta) ?? "" },
          conversaciones: numero(t.conversaciones) ?? 0,
          mensajes: numero(t.mensajes) ?? 0,
          tokens: numero(t.tokens) ?? 0,
          costo: numero(t.costo) ?? 0,
          usuariosConUso: numero(t.usuarios) ?? numero(x.total) ?? filas.length,
          limites: {
            comprador: valor("asistente_limite_comprador_mes"),
            mensajesDiaComprador: valor("asistente_mensajes_dia"),
            rifador: valor("asistente_limite_rifador_mes"),
            tarifaPorMilTokens: valor("asistente_tarifa_mil_tokens"),
          },
        },
      };
    },
    cambiarLimiteAsistente: (token, usuario, limite, m) =>
      n.escribir(token, async (): Promise<Resultado<FilaConsumo>> => {
        const fila = (await consumos(token)).find((x) => obj(x.usuario)?.codigo === usuario);
        const uuid = texto(obj(fila?.usuario)?.id);
        if (!fila || !uuid) return falla("no_encontrado", "Esta persona no ha usado el asistente este mes.");
        const x = await n.pedir("PUT", `/admin/asistente/consumo/${r(uuid)}/limite`, token, { cuerpo: { limite, motivo_codigo: m.codigo, detalle: m.detalle.trim() } });
        const nueva = (await consumos(token)).find((q) => obj(q.usuario)?.codigo === usuario) ?? fila;
        return hecho(filaConsumo(nueva), x, "Límite cambiado.");
      }),
  };
}
