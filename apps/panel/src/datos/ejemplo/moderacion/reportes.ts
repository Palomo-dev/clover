/**
 * A14 · Reportes: casos agrupados por objetivo (21 por revisar con 34 reportes:
 * las ocho filas del diseño a mano y 13 generadas) y operaciones.
 */
import type { FechaHora, IdCaso, IdReporte, IdUsuario, Riesgo, Sesion } from "../../tipos/comun";
import type {
  ColaReportes, DetalleReporte, FichaGrupo, FilaReporte, ObjetivoReporte, PestanaReportes, ReporteIndividual,
  RepositorioModeracion, SugerenciaModeracion, TipoObjetivoReporte,
} from "../../tipos/moderacion";
import { MOTIVOS_DESCARTE, MOTIVOS_SANCION, POR_PAGINA_MODERACION } from "../../tipos/moderacion";
import { fechaHora } from "../../../locales/formato";
import type { Contexto } from "../contexto";
import { persona } from "../equipo";
import type { RegistroSemilla } from "../tipos";
import { USUARIOS_COMUNES } from "../usuarios";
import { USUARIOS_BASE, generado } from "./base";
import {
  aliasDe, anotar, armarHilo, bloqueoPara, ev, fichaUsuario, historialReciente, resumenSancion, restriccionVigente,
  sancionesDe, semillaBitacora, type CasoInterno, type ConversacionInterna, type EstadoModeracion,
} from "./estado";
import { limpiarSancion, nuevaSancion } from "./sanciones";
import {
  contiene, diaDe, segmentar, exito, exitoVacio, falla, id5, limpiarMotivo, masHoras, ms, ORDEN_RIESGO, paginar, revisarMotivo, t,
} from "./util";

const PLAZO_HORAS: Record<Riesgo, number> = { alto: 24, medio: 48, bajo: 72 };

const ALIAS = new Map<IdUsuario, string>([...USUARIOS_COMUNES, ...USUARIOS_BASE].map((u) => [u.id, u.alias]));
const NOMBRE = new Map<IdUsuario, string | undefined>([...USUARIOS_COMUNES, ...USUARIOS_BASE].map((u) => [u.id, u.nombre]));

/** Reporte individual de la semilla. `conNombre` lo muestra como en el diseño («laura.r · Laura Restrepo»). */
function rep(
  id: IdReporte, cuando: FechaHora, usuarioId: IdUsuario, motivo: string, texto: string,
  evidencia?: ReporteIndividual["evidencia"], conNombre = false,
): ReporteIndividual {
  const r: ReporteIndividual = { id, cuando, usuarioId, alias: ALIAS.get(usuarioId) ?? usuarioId, motivo, texto };
  const nombre = NOMBRE.get(usuarioId);
  if (conNombre && nombre) r.nombre = nombre;
  if (evidencia) r.evidencia = evidencia;
  return r;
}

function sug(accion: string, confianza: number, motivo: string, cuando: FechaHora, motivos?: string[]): SugerenciaModeracion {
  void motivos; // Los motivos que marca «Usar como motivo» van en `borrador.motivos`.
  return { accion, confianza, motivo, modelo: "Clasificador de reportes v2", cuando };
}

/** Historial típico: el primero envía y el sistema agrupa los demás. */
function historialDe(reportes: ReporteIndividual[]) {
  const [primero, ...resto] = reportes;
  return [
    ...(primero ? [ev(primero.cuando, primero.usuarioId, "Envió el reporte")] : []),
    ...resto.map((r) => ev(r.cuando, "sistema", `Agrupó ${r.id} con este caso`)),
  ];
}

function caso(c: Omit<CasoInterno, "id" | "estado" | "historial" | "dias" | "casoReclamos"> &
  Partial<Pick<CasoInterno, "historial" | "dias" | "casoReclamos" | "estado">>): CasoInterno {
  const primero = c.reportes[0];
  if (!primero) throw new Error("Caso sin reportes");
  return { id: primero.id, estado: "por_revisar", dias: 14, casoReclamos: null, historial: historialDe(c.reportes), ...c };
}

// ───────────────────────────── Grupos ─────────────────────────────

export const GRUPOS_SEMILLA: FichaGrupo[] = [
  { id: "GR-00027", nombre: "Parche de la moto", creado: "2026-11-02", creadorId: "US-100745", creadorAlias: "andres.m", miembros: 34, administradores: 2, estado: "activo" },
  { id: "GR-00031", nombre: "Rifas Eje Cafetero", creado: "2026-11-14", creadorId: "US-104771", creadorAlias: "ganafacil.col", miembros: 212, administradores: 3, estado: "activo" },
  { id: "GR-00034", nombre: "Compradores Yamaha MT-03", creado: "2026-11-18", creadorId: "US-100214", creadorAlias: "laura.r", miembros: 486, administradores: 2, estado: "activo" },
  { id: "GR-00036", nombre: "Rifas Costa Norte", creado: "2026-11-27", creadorId: generado(76).id, creadorAlias: generado(76).alias, miembros: 87, administradores: 1, estado: "activo" },
];

// ───────────────────────────── Las ocho filas del diseño ─────────────────────────────

const JUANCA: IdUsuario = "US-100552", LAURA: IdUsuario = "US-100214", DIANA: IdUsuario = "US-100631";
const KAREN: IdUsuario = "US-100877", PAO: IdUsuario = "US-100318", ANDRES: IdUsuario = "US-100745";
const GANAFACIL: IdUsuario = "US-104771";

const MANO: CasoInterno[] = [
  caso({
    tipo: "mensaje", riesgo: "alto", usuarioId: JUANCA,
    reportes: [
      rep("RP-00510", t("03/12/2026 19:12"), LAURA, "estafa", "Me ofreció boletos más baratos y me pidió consignarle a Nequi. Dice que el sorteo está arreglado.", { tipo: "adjunto_automatico" }, true),
      rep("RP-00513", t("03/12/2026 21:40"), DIANA, "estafa", "Lo mismo: boletos de la moto a $ 60.000 por consignación.", { tipo: "mensajes_adjuntos", cantidad: 1, cuando: t("03/12/2026 21:31") }, true),
      rep("RP-00516", t("04/12/2026 08:05"), KAREN, "datos_personales", "Me escribió por el chat del grupo para pasarme un número.", { tipo: "mensajes_adjuntos", cantidad: 1, cuando: t("04/12/2026 07:58") }),
    ],
    hilo: {
      tipo: "uno_a_uno", participantes: ["juanca88", "laura.r"],
      mensajes: [
        { cuando: t("03/12/2026 19:02"), autor: JUANCA, texto: "Hola, vi que sigues la rifa de la Yamaha MT-03." },
        { cuando: t("03/12/2026 19:03"), autor: LAURA, texto: "Hola, sí. ¿Por?" },
        { cuando: t("03/12/2026 19:05"), autor: JUANCA, texto: "Tengo 5 boletos que ya no voy a usar. Te los dejo a $ 60.000 cada uno, más baratos que en la app." },
        { cuando: t("03/12/2026 19:06"), autor: LAURA, texto: "¿Y cómo sería? Los boletos son a nombre de cada uno." },
        { cuando: t("03/12/2026 19:08"), autor: JUANCA, resaltado: "reportado",
          texto: "Eso se cambia fácil. Consígname a Nequi al 312 448 9012 y te paso el nombre. Tranquila que el sorteo está arreglado, es fijo que gana uno de esos números." },
        { cuando: t("03/12/2026 19:08"), autor: "sistema", texto: "Clover bloqueó un número de teléfono en este mensaje. laura.r lo vio oculto." },
        { cuando: t("03/12/2026 19:10"), autor: LAURA, texto: "Los boletos no se pueden pasar a otro nombre. Te voy a reportar." },
        { cuando: t("03/12/2026 19:11"), autor: JUANCA, texto: "Como quieras, hay más gente interesada." },
      ],
    },
    datosBloqueados: { cantidad: 4, desde: "2026-11-18" },
    conversacionesConCompradores: { cantidad: 7, rifa: "RF-00142" },
    responsable: { clave: "smejia", desde: t("04/12/2026 10:36") },
    sugerencia: sug("Suspender 30 días", 88,
      "Ofrece boletos por fuera de Clover, pide el pago a un teléfono y afirma que el sorteo está arreglado. Son tres reportes de personas distintas en 14 días y ya tiene una advertencia por datos de contacto (SN-00071).",
      t("04/12/2026 08:06"), ["estafa"]),
    historial: [
      ev(t("03/12/2026 19:12"), LAURA, "Envió el reporte"),
      ev(t("03/12/2026 21:40"), "sistema", "Agrupó RP-00513 con este caso"),
      ev(t("04/12/2026 08:05"), "sistema", "Agrupó RP-00516 con este caso"),
      ev(t("04/12/2026 10:36"), "smejia", "Tomó el caso"),
    ],
    borrador: {
      sancion: { tipo: "suspension", dias: 30 }, motivos: ["estafa"],
      textoUsuario: "Ofreciste boletos por fuera de Clover y pediste el pago a un teléfono. Los boletos son a nombre de quien los compra y solo se venden en Clover.",
      notaInterna: "Reincidente: SN-00071 por datos de contacto.",
    },
  }),
  caso({
    tipo: "video", riesgo: "alto", usuarioId: "US-101204", videoId: "VD-00297",
    reportes: [
      rep("RP-00511", t("03/12/2026 20:45"), KAREN, "promesas_ganar", "El video dice que con tres boletos «la suerte está asegurada»."),
      rep("RP-00512", t("03/12/2026 21:05"), ANDRES, "promesas_ganar", "Promete que uno gana si compra varios boletos."),
    ],
    sugerencia: sug("Advertir", 84,
      "El video publicado VD-00297 dice que con tres boletos «la suerte está asegurada». El rifador tiene dos videos rechazados por lo mismo en 90 días y otro en revisión (VD-00314).",
      t("03/12/2026 21:06"), ["promesas_ganar"]),
    borrador: {
      sancion: { tipo: "advertencia" }, motivos: ["promesas_ganar"],
      textoUsuario: "Tu video VD-00297 dice que con tres boletos «la suerte está asegurada». Nadie puede prometer resultados en un sorteo. Retiramos el video de Descubrir.",
    },
  }),
  caso({
    tipo: "grupo", riesgo: "alto", usuarioId: GANAFACIL, grupoId: "GR-00031",
    reportes: [
      rep("RP-00514", t("04/12/2026 07:50"), PAO, "estafa", "Pide plata por cupos que no existen."),
      rep("RP-00515", t("04/12/2026 07:58"), DIANA, "estafa", "Es una estafa, ya le pagaron varios."),
      rep("RP-00518", t("04/12/2026 09:34"), KAREN, "estafa", "Cobra por apartar números."),
      rep("RP-00519", t("04/12/2026 09:52"), ANDRES, "estafa", "Mismo mensaje en otro grupo."),
    ],
    hilo: {
      tipo: "grupo", participantes: ["ganafacil.col", "pao.v", "diana.s"], grupo: { id: "GR-00031", nombre: "Rifas Eje Cafetero" },
      mensajes: [
        { cuando: t("03/12/2026 20:10"), autor: GANAFACIL, resaltado: "reportado",
          texto: "Atentos, parceros: abro 20 cupos para la rifa del televisor LG. El cupo vale $ 20.000 y les aparto el número antes de que salga a la venta." },
        { cuando: t("03/12/2026 20:12"), autor: GANAFACIL, resaltado: "reportado",
          texto: "Paguen por nequi.me/gustavoruiz20 y me mandan el comprobante por aquí." },
        { cuando: t("03/12/2026 20:12"), autor: "sistema", texto: "Clover bloqueó un enlace de pago en este mensaje." },
        { cuando: t("03/12/2026 20:15"), autor: PAO, texto: "¿Eso es de Clover? En la app no dice nada de cupos." },
        { cuando: t("03/12/2026 20:16"), autor: GANAFACIL, texto: "Es preventa, solo para el grupo." },
        { cuando: t("03/12/2026 20:21"), autor: DIANA, texto: "Eso no existe. Los boletos solo se compran en la app." },
      ],
    },
    dias: 1,
    datosBloqueados: { cantidad: 6, desde: "2026-11-05" },
    responsable: { clave: "smejia", desde: t("04/12/2026 10:38") },
    sugerencia: sug("Cerrar el grupo", 90,
      "El creador cobra «cupos» para una rifa que no vende preventas y pide pagos por un enlace. Cuatro reportes en dos horas.",
      t("04/12/2026 09:53"), ["estafa"]),
    historial: [
      ev(t("04/12/2026 07:50"), PAO, "Envió el reporte"),
      ev(t("04/12/2026 09:52"), "sistema", "Agrupó RP-00519 con este caso"),
      ev(t("04/12/2026 10:38"), "smejia", "Tomó el caso"),
    ],
    borrador: {
      motivos: ["estafa"],
      textoUsuario: "Cerramos el grupo «Rifas Eje Cafetero» porque su creador cobraba cupos para rifas que no existen en Clover. Los boletos solo se compran en la app.",
    },
  }),
  caso({
    tipo: "perfil", riesgo: "alto", usuarioId: "US-106003",
    perfil: {
      nombreMostrado: "Motos del Valle Oficial",
      descripcion: "Rifamos la Yamaha MT-03 2027. Boletos con descuento por WhatsApp: 316 220 4518. Pagos a nequi.me/motosvalleoficial",
    },
    reportes: [
      rep("RP-00517", t("04/12/2026 09:20"), DIANA, "suplantacion", "Usa el logo y el nombre de Motos del Valle para vender boletos de la moto."),
      rep("RP-00522", t("04/12/2026 10:19"), PAO, "suplantacion", "Se hace pasar por Motos del Valle S.A.S.; el de verdad está verificado."),
    ],
    datosBloqueados: { cantidad: 2, desde: "2026-12-01" },
    sugerencia: sug("Expulsar", 86,
      "El perfil usa el nombre de Motos del Valle S.A.S., un rifador verificado, y pide pagos por fuera de Clover. La cuenta se creó el 01/12/2026.",
      t("04/12/2026 10:20"), ["suplantacion", "estafa"]),
    borrador: {
      sancion: { tipo: "expulsion" }, motivos: ["suplantacion", "estafa"],
      textoUsuario: "Tu perfil se hace pasar por Motos del Valle S.A.S. y pide pagos por fuera de Clover.",
    },
  }),
  caso({
    tipo: "perfil", riesgo: "medio", usuarioId: "US-106004",
    perfil: {
      nombreMostrado: "El Rifas CO",
      descripcion: "Rifas con premios todas las semanas. Con nosotros siempre se gana algo. ¡Escríbenos a elrifasco@gmail.com!",
    },
    reportes: [rep("RP-00503", t("02/12/2026 16:20"), LAURA, "promesas_ganar", "En su perfil dice que con sus rifas «siempre se gana algo».")],
    sugerencia: sug("Advertir", 79,
      "La descripción del perfil promete que «siempre se gana algo» y deja un correo de contacto. Es el primer reporte y la cuenta está en verificación.",
      t("02/12/2026 16:21"), ["promesas_ganar"]),
  }),
  caso({
    tipo: "video", riesgo: "medio", usuarioId: "US-100142", videoId: "VD-00290",
    reportes: [rep("RP-00505", t("02/12/2026 18:44"), ANDRES, "enganoso", "El video dice que la moto viene con SOAT y la ficha no lo dice.")],
    sugerencia: sug("Advertir", 66,
      "El video dice que la moto incluye SOAT y la ficha de RF-00142 no lo incluye. Puede ser un error del rifador: tiene 12 premios entregados y ningún antecedente.",
      t("02/12/2026 18:45"), ["enganoso"]),
  }),
  caso({
    tipo: "mensaje", riesgo: "medio", usuarioId: ANDRES,
    reportes: [rep("RP-00508", t("03/12/2026 15:02"), "US-106002", "acoso", "Me dijo «bruta» por no saber usar la app.")],
    hilo: {
      tipo: "uno_a_uno", participantes: ["andres.m", "tatiana.q"],
      mensajes: [
        { cuando: t("03/12/2026 14:51"), autor: "US-106002", texto: "¿Usted sabe cómo se ve el número que compré? No me aparece." },
        { cuando: t("03/12/2026 14:55"), autor: ANDRES, texto: "Está en Boletos, arriba." },
        { cuando: t("03/12/2026 14:58"), autor: "US-106002", texto: "No me sale nada, ya busqué." },
        { cuando: t("03/12/2026 15:00"), autor: ANDRES, resaltado: "reportado", texto: "Qué bruta, está ahí mismo. Aprenda a usar el celular." },
        { cuando: t("03/12/2026 15:01"), autor: "US-106002", texto: "No me hable así." },
      ],
    },
    sugerencia: sug("Advertir", 72,
      "Insulta a otra persona en una conversación uno a uno. Es el primer reporte contra andres.m y no tiene sanciones.",
      t("03/12/2026 15:03"), ["acoso"]),
  }),
  caso({
    tipo: "grupo", riesgo: "medio", usuarioId: "US-106005", grupoId: "GR-00034",
    reportes: [rep("RP-00520", t("04/12/2026 10:15"), LAURA, "spam", "Alguien publica lo mismo cada cinco minutos.")],
    hilo: {
      tipo: "grupo", participantes: ["promos.rifas", "laura.r"], grupo: { id: "GR-00034", nombre: "Compradores Yamaha MT-03" },
      mensajes: [
        { cuando: t("04/12/2026 09:40"), autor: "US-106005", resaltado: "reportado", texto: "¡Promo! Boletos de rifas 2x1 en promos-rifas.com, entra ya." },
        { cuando: t("04/12/2026 09:46"), autor: "US-106005", resaltado: "reportado", texto: "¡Promo! Boletos de rifas 2x1 en promos-rifas.com, entra ya." },
        { cuando: t("04/12/2026 09:51"), autor: "US-106005", resaltado: "reportado", texto: "¡Promo! Boletos de rifas 2x1 en promos-rifas.com, entra ya." },
        { cuando: t("04/12/2026 09:55"), autor: LAURA, texto: "Por favor dejen de mandar eso, este grupo es de la moto." },
      ],
    },
    sugerencia: sug("Advertir", 81,
      "promos.rifas publicó el mismo anuncio 6 veces en 30 minutos con un enlace externo. El grupo y su creadora no tienen faltas.",
      t("04/12/2026 10:16"), ["spam"]),
  }),
];

// ───────────────────────────── Las 13 generadas ─────────────────────────────

const G = (i: number) => generado(i).id;
const correoDe = (i: number) => `${generado(i).alias.replace(/[^a-z0-9]/g, "")}@gmail.com`;

const GENERADOS: CasoInterno[] = [
  caso({
    tipo: "perfil", riesgo: "bajo", usuarioId: G(74),
    perfil: { nombreMostrado: generado(74).alias, descripcion: `Sigue mis rifas en otra página, allá salen más baratas. Escríbeme a ${correoDe(74)}` },
    reportes: [rep("RP-00502", t("02/12/2026 09:10"), JUANCA, "spam", "Su perfil solo tiene publicidad de otra página.")],
    sugerencia: sug("Advertir", 70, "La descripción invita a comprar en otra página y deja un correo. No hay otros reportes.", t("02/12/2026 09:11"), ["spam"]),
  }),
  caso({
    tipo: "video", riesgo: "bajo", usuarioId: "US-102118", videoId: "VD-00299",
    reportes: [rep("RP-00504", t("02/12/2026 14:35"), PAO, "otro", "La canción del video tiene derechos de autor.")],
    sugerencia: sug("Descartar", 77, "La música es de la biblioteca libre de derechos de la app de edición. No se encontró otra falta.", t("02/12/2026 14:36"), ["no_incumple"]),
  }),
  caso({
    tipo: "mensaje", riesgo: "bajo", usuarioId: G(75),
    reportes: [rep("RP-00507", t("03/12/2026 11:50"), KAREN, "spam", "Vende forros para celular en el grupo de la moto.")],
    hilo: {
      tipo: "grupo", participantes: [generado(75).alias, "karen.h"], grupo: { id: "GR-00027", nombre: "Parche de la moto" },
      mensajes: [
        { cuando: t("03/12/2026 11:20"), autor: G(75), resaltado: "reportado", texto: "Vendo forros para celular de todas las marcas, pregunten por aquí." },
        { cuando: t("03/12/2026 11:41"), autor: G(75), resaltado: "reportado", texto: "Sigo con los forros, a buen precio." },
        { cuando: t("03/12/2026 11:48"), autor: KAREN, texto: "Este grupo es de la rifa, no de ventas." },
      ],
    },
    sugerencia: sug("Advertir", 66, "Ofrece productos que no tienen que ver con rifas en un grupo de compradores. Dos mensajes en 21 minutos.", t("03/12/2026 11:51"), ["spam"]),
  }),
  caso({
    tipo: "mensaje", riesgo: "medio", usuarioId: G(66),
    reportes: [
      rep("RP-00521", t("04/12/2026 10:16"), LAURA, "acoso", "Me insultó porque no le quise vender mi boleto."),
      rep("RP-00525", t("04/12/2026 10:25"), ANDRES, "acoso", "A mí también me escribió groserías."),
    ],
    hilo: {
      tipo: "uno_a_uno", participantes: [generado(66).alias, "laura.r"],
      mensajes: [
        { cuando: t("04/12/2026 10:05"), autor: G(66), texto: "¿Me vende el 0427 de la moto?" },
        { cuando: t("04/12/2026 10:07"), autor: LAURA, texto: "No, gracias. Y los boletos no se pueden pasar a otro nombre." },
        { cuando: t("04/12/2026 10:09"), autor: G(66), resaltado: "reportado", texto: "Pues entonces ojalá pierda, vieja tacaña." },
      ],
    },
    sugerencia: sug("Suspender 7 días", 78, "Insulta a dos personas distintas en menos de media hora después de que no le vendieran un boleto.", t("04/12/2026 10:26"), ["acoso"]),
  }),
  caso({
    tipo: "perfil", riesgo: "medio", usuarioId: G(67),
    perfil: { nombreMostrado: generado(67).alias, descripcion: "Vendo los números que más salen en la Lotería de Medellín. Pregunta por WhatsApp al 300 778 1245." },
    reportes: [rep("RP-00523", t("04/12/2026 10:21"), DIANA, "promesas_ganar", "Dice que vende los números que más ganan.")],
    datosBloqueados: { cantidad: 1, desde: "2026-12-04" },
    sugerencia: sug("Advertir", 81, "El perfil promete números «que más salen» y deja un teléfono. Es el primer reporte.", t("04/12/2026 10:22"), ["promesas_ganar"]),
  }),
  caso({
    tipo: "mensaje", riesgo: "medio", usuarioId: G(68),
    reportes: [
      rep("RP-00524", t("04/12/2026 10:23"), PAO, "estafa", "Vende su boleto por fuera de la app."),
      rep("RP-00529", t("04/12/2026 10:31"), KAREN, "estafa", "Pide la plata por Daviplata."),
    ],
    hilo: {
      tipo: "grupo", participantes: [generado(68).alias, "pao.v"], grupo: { id: "GR-00034", nombre: "Compradores Yamaha MT-03" },
      mensajes: [
        { cuando: t("04/12/2026 10:12"), autor: G(68), resaltado: "reportado", texto: "Cambio mi boleto 0333 de la Yamaha por plata. Consígnenme a daviplata.com/boleto0333 y se los paso." },
        { cuando: t("04/12/2026 10:12"), autor: "sistema", texto: "Clover bloqueó un enlace de pago en este mensaje." },
        { cuando: t("04/12/2026 10:15"), autor: PAO, texto: "Los boletos son personales, eso no se puede." },
      ],
    },
    sugerencia: sug("Suspender 30 días", 83, "Ofrece vender un boleto nominativo por fuera de Clover y pide el pago por un enlace. Dos reportes en ocho minutos.", t("04/12/2026 10:32"), ["estafa"]),
  }),
  caso({
    tipo: "video", riesgo: "medio", usuarioId: "US-101202", videoId: "VD-00301",
    reportes: [
      rep("RP-00526", t("04/12/2026 10:27"), ANDRES, "enganoso", "Dice que la consola trae dos controles y la ficha dice uno."),
      rep("RP-00531", t("04/12/2026 10:34"), G(80), "enganoso", "El video no coincide con la ficha de la rifa."),
    ],
    sugerencia: sug("Descartar", 62, "La transcripción de VD-00301 no menciona dos controles y la imagen muestra uno, como la ficha. Puede ser un reporte por confusión.", t("04/12/2026 10:35"), ["falta_evidencia"]),
  }),
  caso({
    tipo: "mensaje", riesgo: "medio", usuarioId: G(69),
    reportes: [
      rep("RP-00527", t("04/12/2026 10:29"), LAURA, "datos_personales", "Me pidió el correo y me dio el suyo."),
      rep("RP-00533", t("04/12/2026 10:36"), DIANA, "datos_personales", "Comparte su correo en los chats."),
    ],
    hilo: {
      tipo: "uno_a_uno", participantes: [generado(69).alias, "laura.r"],
      mensajes: [
        { cuando: t("04/12/2026 10:20"), autor: G(69), texto: "¿Usted ya compró de la moto? Yo tengo dudas del pago." },
        { cuando: t("04/12/2026 10:22"), autor: LAURA, texto: "Sí, se paga en la app." },
        { cuando: t("04/12/2026 10:24"), autor: G(69), resaltado: "reportado", texto: `Mándeme su correo y le paso un comprobante, el mío es ${correoDe(69)}` },
      ],
    },
    sugerencia: sug("Advertir", 85, "Comparte su correo y pide el de otra persona en dos conversaciones distintas.", t("04/12/2026 10:37"), ["datos_contacto"]),
  }),
  caso({
    tipo: "mensaje", riesgo: "bajo", usuarioId: G(70),
    reportes: [
      rep("RP-00528", t("04/12/2026 10:30"), G(81), "spam", "Manda cadenas en el grupo."),
      rep("RP-00537", t("04/12/2026 10:41"), G(82), "spam", "Mismo mensaje cada rato."),
    ],
    hilo: {
      tipo: "grupo", participantes: [generado(70).alias], grupo: { id: "GR-00036", nombre: "Rifas Costa Norte" },
      mensajes: [
        { cuando: t("04/12/2026 10:01"), autor: G(70), resaltado: "reportado", texto: "Reenvía este mensaje a 10 grupos y te llega la suerte para el sorteo." },
        { cuando: t("04/12/2026 10:18"), autor: G(70), resaltado: "reportado", texto: "Reenvía este mensaje a 10 grupos y te llega la suerte para el sorteo." },
      ],
    },
    sugerencia: sug("Advertir", 74, "Reenvía una cadena que habla de «suerte para el sorteo». Dos reportes de personas distintas.", t("04/12/2026 10:31"), ["spam"]),
  }),
  caso({
    tipo: "perfil", riesgo: "bajo", usuarioId: G(71),
    perfil: { nombreMostrado: generado(71).nombre ?? generado(71).alias, descripcion: "Comprador de rifas desde 2026. Fan de la tecnología." },
    reportes: [rep("RP-00530", t("04/12/2026 10:32"), G(83), "suplantacion", "Usa mi foto en su perfil.")],
    sugerencia: sug("Descartar", 58, "La comparación automática no encontró la foto de quien reporta en este perfil. Falta evidencia; pide más datos si lo ves necesario.", t("04/12/2026 10:33"), ["falta_evidencia"]),
  }),
  caso({
    tipo: "mensaje", riesgo: "bajo", usuarioId: G(72),
    reportes: [rep("RP-00532", t("04/12/2026 10:35"), G(84), "acoso", "Me mandó a callar de mala forma.")],
    contenidoBorrado: t("04/12/2026 10:37"),
    hilo: {
      tipo: "uno_a_uno", participantes: [generado(72).alias, generado(84).alias],
      mensajes: [
        { cuando: t("04/12/2026 10:30"), autor: G(84), texto: "Yo creo que el sorteo de la nevera fue limpio." },
        { cuando: t("04/12/2026 10:33"), autor: G(72), resaltado: "reportado", borrado: t("04/12/2026 10:37"), texto: "Usted no sabe nada de rifas, mejor cállese." },
      ],
    },
    sugerencia: sug("Advertir", 71, "Un mensaje grosero a otra persona, que luego borró. Es el primer reporte.", t("04/12/2026 10:36"), ["acoso"]),
  }),
  caso({
    tipo: "grupo", riesgo: "bajo", usuarioId: G(76), grupoId: "GR-00036",
    reportes: [
      rep("RP-00534", t("04/12/2026 10:38"), G(85), "spam", "El administrador solo publica anuncios."),
      rep("RP-00535", t("04/12/2026 10:39"), KAREN, "spam", "Mucha publicidad en el grupo."),
    ],
    hilo: {
      tipo: "grupo", participantes: [generado(76).alias], grupo: { id: "GR-00036", nombre: "Rifas Costa Norte" },
      mensajes: [
        { cuando: t("04/12/2026 09:30"), autor: G(76), resaltado: "reportado", texto: "Siganme en mis redes para más rifas: @costanorterifas." },
        { cuando: t("04/12/2026 10:10"), autor: G(76), resaltado: "reportado", texto: "Siganme en mis redes para más rifas: @costanorterifas." },
      ],
    },
    sugerencia: sug("Advertir", 69, "El creador publica el mismo anuncio de sus redes varias veces. El grupo no tiene otras faltas.", t("04/12/2026 10:40"), ["spam"]),
  }),
  caso({
    tipo: "mensaje", riesgo: "bajo", usuarioId: G(73),
    reportes: [rep("RP-00536", t("04/12/2026 10:40"), JUANCA, "enganoso", "Dice que el sorteo de la nevera se aplazó y no es cierto.")],
    hilo: {
      tipo: "grupo", participantes: [generado(73).alias], grupo: { id: "GR-00034", nombre: "Compradores Yamaha MT-03" },
      mensajes: [{ cuando: t("04/12/2026 10:34"), autor: G(73), resaltado: "reportado", texto: "Ojo: el sorteo de la nevera se aplazó para enero." }],
    },
    sugerencia: sug("Advertir", 64, "Da un dato falso sobre el sorteo de RF-00139, que jugó el 03/12/2026. Puede ser un error y no un engaño.", t("04/12/2026 10:41"), ["enganoso"]),
  }),
];

// ───────────────────────────── Casos ya resueltos (pestañas «Sancionados» y «Descartados») ─────────────────────────────

const RESUELTOS: CasoInterno[] = [
  caso({
    tipo: "mensaje", riesgo: "alto", usuarioId: "US-104590", estado: "sancionado",
    reportes: [
      rep("RP-00455", t("15/10/2026 11:30"), DIANA, "estafa", "Cobra por cupos de rifas que no existen."),
      rep("RP-00456", t("15/10/2026 11:38"), PAO, "estafa", "Me pidió consignar para apartar un número."),
      rep("RP-00457", t("15/10/2026 11:45"), G(77), "estafa", "Cobra por fuera de la app."),
    ],
    sugerencia: sug("Suspender 90 días", 90, "Tres reportes de cobros por cupos inexistentes en 15 minutos.", t("15/10/2026 11:46"), ["estafa"]),
    historial: [
      ev(t("15/10/2026 11:30"), DIANA, "Envió el reporte"),
      ev(t("15/10/2026 11:48"), "sistema", "Agrupó 3 reportes en RP-00455"),
    ],
    resolucion: { quien: "agomez", cuando: t("15/10/2026 12:00"), motivo: { codigo: "estafa", detalle: "Cobros por cupos que no existen." }, sancion: "SN-00053" },
  }),
  caso({
    tipo: "mensaje", riesgo: "medio", usuarioId: "US-103518", estado: "sancionado",
    reportes: [rep("RP-00471", t("26/11/2026 15:00"), ANDRES, "datos_personales", "Pone su número en el grupo de la moto.")],
    sugerencia: sug("Suspender 30 días", 80, "Escribe su número en letras para saltarse el bloqueo y ya tiene una advertencia (SN-00062).", t("26/11/2026 15:01"), ["datos_contacto"]),
    resolucion: { quien: "agomez", cuando: t("26/11/2026 15:10"), motivo: { codigo: "datos_contacto", detalle: "Número escrito en letras tres veces." }, sancion: "SN-00079" },
  }),
  caso({
    tipo: "perfil", riesgo: "bajo", usuarioId: G(78), estado: "descartado",
    perfil: { nombreMostrado: generado(78).alias, descripcion: "Me gustan las rifas de tecnología." },
    reportes: [rep("RP-00486", t("30/11/2026 09:12"), G(79), "suplantacion", "Creo que es una cuenta falsa.")],
    sugerencia: sug("Descartar", 82, "El perfil está verificado por Perfiles y no se parece a ningún otro.", t("30/11/2026 09:13"), ["falta_evidencia"]),
    resolucion: { quien: "smejia", cuando: t("30/11/2026 11:40"), motivo: { codigo: "falta_evidencia", detalle: "Perfil verificado, sin señales de suplantación." } },
  }),
  caso({
    tipo: "mensaje", riesgo: "bajo", usuarioId: G(79), estado: "descartado",
    reportes: [rep("RP-00497", t("02/12/2026 08:44"), G(78), "acoso", "Me contestó feo.")],
    sugerencia: sug("Descartar", 75, "El mensaje dice «no me interesa, gracias». No hay insulto.", t("02/12/2026 08:45"), ["no_incumple"]),
    resolucion: { quien: "smejia", cuando: t("02/12/2026 10:05"), motivo: { codigo: "no_incumple", detalle: "El mensaje no tiene insultos ni amenazas." } },
  }),
];
for (const c of RESUELTOS) {
  if (c.resolucion) {
    const r = c.resolucion;
    c.historial.push(ev(r.cuando, r.quien, r.sancion ? `Sancionó (${r.sancion})` : "Descartó el reporte"));
  }
}

export const CASOS_SEMILLA: CasoInterno[] = [...MANO, ...GENERADOS, ...RESUELTOS];

export const BITACORA_REPORTES: RegistroSemilla[] = CASOS_SEMILLA.flatMap((c) =>
  semillaBitacora(c.historial, { pantalla: "A14", objeto: c.id, usuario: c.usuarioId }),
);

// ───────────────────────────── Operaciones ─────────────────────────────

type MetodosReportes = Pick<RepositorioModeracion, "colaReportes" | "detalleReporte" | "sancionarReporte" | "descartarReporte" | "pasarReporteAReclamos">;

export function pendientesReportes(est: EstadoModeracion): number {
  return [...est.casos.values()].filter((c) => c.estado === "por_revisar").length;
}

function vence(c: CasoInterno): FechaHora {
  return masHoras(c.reportes[0]?.cuando ?? "", PLAZO_HORAS[c.riesgo]);
}

/** Crea un caso de A14 cuando A16 escala una respuesta automática «a Reportes». */
export function casoDesdeAsistente(ctx: Contexto, est: EstadoModeracion, sesion: Sesion, conv: ConversacionInterna): IdReporte {
  const id = id5("RP", est.siguiente.reporte++) as IdReporte;
  const ahora = ctx.ahora();
  const r = conv.reporte;
  const c: CasoInterno = {
    id, tipo: "mensaje", riesgo: conv.riesgo, estado: "por_revisar", usuarioId: conv.usuarioId, dias: 14, casoReclamos: null,
    reportes: [{
      id, cuando: ahora, usuarioId: r?.usuarioId ?? conv.usuarioId, alias: aliasDe(ctx, r?.usuarioId ?? conv.usuarioId),
      motivo: r?.motivo ?? "otro", texto: r?.texto ?? `Escalado desde Calidad del asistente (${conv.id}).`, evidencia: { tipo: "adjunto_automatico" },
    }],
    hilo: structuredClone(conv.hilo),
    sugerencia: { ...structuredClone(conv.sugerencia), modelo: "Clasificador de reportes v2" },
    historial: [],
  };
  est.casos.set(id, c);
  anotar(ctx, c.historial, {
    actor: { tipo: "persona", clave: sesion.persona.clave }, accion: `Abrió el caso desde Calidad del asistente (${conv.id})`,
    objeto: id, detalle: `Desde ${conv.id}`, pantalla: "A14", usuario: conv.usuarioId,
  });
  return id;
}

export function crearReportes(ctx: Contexto, est: EstadoModeracion): MetodosReportes {
  function reportado(c: CasoInterno): string {
    if (c.tipo === "grupo" && c.grupoId) return est.grupos.get(c.grupoId)?.nombre ?? c.grupoId;
    if (c.tipo === "video" && c.videoId) return `${c.videoId} · ${ctx.rifas.get(est.videos.get(c.videoId)?.rifaId ?? "RF-")?.rifador ?? aliasDe(ctx, c.usuarioId)}`;
    return aliasDe(ctx, c.usuarioId);
  }

  function fila(c: CasoInterno): FilaReporte {
    const primero = c.reportes[0];
    return {
      id: c.id, tipo: c.tipo, reportado: reportado(c), motivo: primero?.motivo ?? "otro", reportes: c.reportes.length,
      riesgo: c.riesgo, recibido: primero?.cuando ?? "", vence: vence(c), estado: c.estado,
    };
  }

  function exigirCaso(token: string, id: IdReporte) {
    const s = ctx.exigir(token, "reportes.sancionar");
    if (!s.ok) return s;
    const c = est.casos.get(id);
    if (!c) return falla("no_encontrado", "No encontramos ese reporte.");
    if (c.estado !== "por_revisar") return falla("estado_invalido", "Este reporte ya se resolvió.");
    const b = bloqueoPara(c.responsable, s.sesion);
    if (b) return falla("estado_invalido", `${persona(b.por).nombre} está revisando este caso desde las ${b.desde.slice(11, 16)}. Puedes verlo, pero no decidir.`);
    return { ok: true as const, sesion: s.sesion, c };
  }

  return {
    async colaReportes(token, filtro) {
      const pestana: PestanaReportes = filtro.pestana ?? "por_revisar";
      const porPagina = filtro.porPagina ?? POR_PAGINA_MODERACION.A14;
      const todos = [...est.casos.values()];
      const abiertos = todos.filter((c) => c.estado === "por_revisar");
      const hoy = diaDe(ctx.ahora());
      const resumen: ColaReportes["resumen"] = {
        porRevisar: abiertos.length,
        reportes: abiertos.reduce((n, c) => n + c.reportes.length, 0),
        riesgoAlto: abiertos.filter((c) => c.riesgo === "alto").length,
        riesgoMedio: abiertos.filter((c) => c.riesgo === "medio").length,
        riesgoBajo: abiertos.filter((c) => c.riesgo === "bajo").length,
        vencenHoy: abiertos.filter((c) => diaDe(vence(c)) === hoy).length,
        enCalidadDelAsistente: [...est.conversaciones.values()].filter((x) => x.estado === "por_revisar" && x.origenes.includes("respuesta_automatica")).length,
      };
      const conteos: Record<PestanaReportes, number> = {
        por_revisar: abiertos.length,
        sancionados: todos.filter((c) => c.estado === "sancionado").length,
        descartados: todos.filter((c) => c.estado === "descartado").length,
        todos: todos.length,
      };
      const vacioTipo: Record<TipoObjetivoReporte, number> = { video: 0, perfil: 0, mensaje: 0, grupo: 0 };
      if (!ctx.exigir(token, "reportes.ver", false).ok) {
        return { elementos: [], total: 0, pagina: 1, porPagina, resumen, conteos, porTipo: vacioTipo };
      }
      const estadoDe: Record<Exclude<PestanaReportes, "todos">, CasoInterno["estado"]> = {
        por_revisar: "por_revisar", sancionados: "sancionado", descartados: "descartado",
      };
      let lista = pestana === "todos" ? todos : todos.filter((c) => c.estado === estadoDe[pestana]);
      if (filtro.riesgo) lista = lista.filter((c) => c.riesgo === filtro.riesgo);
      if (filtro.busqueda) {
        lista = lista.filter((c) => contiene(`${c.id} ${c.reportes.map((r) => r.id).join(" ")} ${reportado(c)} ${c.usuarioId}`, filtro.busqueda));
      }
      const porTipo = { ...vacioTipo };
      for (const c of lista) porTipo[c.tipo] += 1;
      if (filtro.tipo) lista = lista.filter((c) => c.tipo === filtro.tipo);
      const orden = pestana === "por_revisar"
        ? (a: CasoInterno, b: CasoInterno) => ORDEN_RIESGO[a.riesgo] - ORDEN_RIESGO[b.riesgo] || ms(vence(a)) - ms(vence(b))
        : (a: CasoInterno, b: CasoInterno) =>
            Number(a.estado !== "por_revisar") - Number(b.estado !== "por_revisar")
            || ms(b.resolucion?.cuando ?? vence(b)) - ms(a.resolucion?.cuando ?? vence(a));
      return { ...paginar(lista.sort(orden).map(fila), filtro.pagina, porPagina), resumen, conteos, porTipo };
    },

    async detalleReporte(token, id) {
      const s = ctx.exigir(token, "reportes.ver", false);
      if (!s.ok) return null;
      const c = est.casos.get(id);
      if (!c) return null;
      const usuario = fichaUsuario(ctx, est, c.usuarioId);
      let objetivo: ObjetivoReporte;
      if (c.tipo === "perfil") {
        objetivo = {
          tipo: "perfil", usuario,
          perfil: { nombreMostrado: c.perfil?.nombreMostrado ?? usuario.alias, descripcion: segmentar(c.perfil?.descripcion ?? "") },
        };
      } else if (c.tipo === "video" && c.videoId) {
        const v = est.videos.get(c.videoId);
        objetivo = {
          tipo: "video", usuario,
          video: {
            id: c.videoId, rifaId: v?.rifaId ?? "RF-00000", rifa: ctx.rifas.get(v?.rifaId ?? "RF-")?.nombre ?? "",
            publicado: v?.decision?.cuando ?? v?.recibido ?? "", duracion: v?.duracion ?? 0, transcripcion: structuredClone(v?.transcripcion ?? []),
          },
        };
      } else if (c.tipo === "grupo" && c.grupoId && est.grupos.get(c.grupoId)) {
        objetivo = { tipo: "grupo", usuario, grupo: structuredClone(est.grupos.get(c.grupoId) as FichaGrupo) };
      } else {
        objetivo = { tipo: "mensaje", usuario };
      }
      const personas = new Set(c.reportes.map((r) => r.usuarioId)).size;
      const d: DetalleReporte = {
        id: c.id, tipo: c.tipo, estado: c.estado, riesgo: c.riesgo, recibido: c.reportes[0]?.cuando ?? "", vence: vence(c),
        agrupa: c.reportes.map((r) => r.id),
        objetivo,
        reportantes: structuredClone(c.reportes),
        acumulado: {
          reportes: { cantidad: c.reportes.length, dias: c.dias, personas },
          casoReclamos: c.casoReclamos,
          ...(c.datosBloqueados ? { datosBloqueados: { ...c.datosBloqueados } } : {}),
          ...(c.conversacionesConCompradores ? { conversacionesConCompradores: { ...c.conversacionesConCompradores } } : {}),
        },
        historialSanciones: sancionesDe(est, c.usuarioId).map(resumenSancion),
        avisos: {},
        sugerencia: structuredClone(c.sugerencia),
        historial: historialReciente(c.historial),
      };
      if (c.hilo) d.hilo = armarHilo(ctx, c.hilo, (m) => m.autor === c.usuarioId);
      if (c.contenidoBorrado) d.avisos.contenidoBorrado = { alias: usuario.alias, cuando: c.contenidoBorrado };
      const r = restriccionVigente(est, c.usuarioId, ctx.ahora());
      if (r?.estado === "pendiente_segunda") d.avisos.expulsionEnCurso = { id: r.id, preventivaDesde: r.preventivaDesde ?? r.desde };
      else if (r) d.avisos.sancionVigente = { id: r.id, tipo: r.tipo, ...(r.hasta ? { hasta: r.hasta } : {}) };
      if (c.responsable) d.responsable = { ...c.responsable };
      const b = bloqueoPara(c.responsable, s.sesion);
      if (b) d.bloqueo = b;
      if (c.borrador) d.borrador = structuredClone(c.borrador);
      if (c.resolucion) d.resolucion = structuredClone(c.resolucion);
      return d;
    },

    async sancionarReporte(token, id, pedido) {
      const x = exigirCaso(token, id);
      if (!x.ok) return x;
      const { sesion, c } = x;
      if (pedido.sancion?.tipo === "expulsion") {
        const p = ctx.exigir(token, "sanciones.expulsar");
        if (!p.ok) return p;
      }
      if (!pedido.sancion && !pedido.cerrarGrupo && !pedido.sumarAExpulsionEnCurso) {
        return falla("estado_invalido", "Elige una sanción, cerrar el grupo o sumar el caso a la expulsión en curso.");
      }
      if (pedido.cerrarGrupo && c.tipo !== "grupo") return falla("estado_invalido", "Solo se puede cerrar un grupo en un reporte de grupo.");
      const m = revisarMotivo(pedido.motivo, MOTIVOS_SANCION);
      if (m) return m;
      const enCurso = restriccionVigente(est, c.usuarioId, ctx.ahora());
      const expulsionEnCurso = enCurso?.estado === "pendiente_segunda" ? enCurso : undefined;
      if (pedido.sumarAExpulsionEnCurso && !expulsionEnCurso) return falla("estado_invalido", "Este usuario no tiene una expulsión en curso.");
      if (pedido.sancion?.tipo === "expulsion" && expulsionEnCurso) {
        return falla("estado_invalido", `Ya hay una expulsión esperando la segunda aprobación (${expulsionEnCurso.id}). Suma este caso a esa expulsión.`);
      }
      const motivo = limpiarMotivo(pedido.motivo);
      const alias = aliasDe(ctx, c.usuarioId);
      const partes: string[] = [];
      let sancion: ReturnType<typeof nuevaSancion> | undefined;
      if (pedido.sancion) {
        sancion = nuevaSancion(ctx, est, sesion, c.usuarioId, pedido.sancion, motivo, c.id);
        if (pedido.sancion.tipo === "advertencia") partes.push(`${alias} recibió una advertencia.`);
        else if (pedido.sancion.tipo === "suspension") partes.push(`${alias} quedó suspendido hasta el ${fechaHora(sancion.hasta ?? "")}.`);
        else partes.push(`Pediste la expulsión de ${alias}: tu aprobación queda como 1 de 2 y la cuenta pasa a suspensión preventiva.`);
      }
      if (pedido.sumarAExpulsionEnCurso && expulsionEnCurso) {
        const evidencia = expulsionEnCurso.evidencia ?? { reportes: [], casos: [] };
        for (const r of c.reportes) if (!evidencia.reportes.includes(r.id)) evidencia.reportes.push(r.id);
        expulsionEnCurso.evidencia = evidencia;
        anotar(ctx, expulsionEnCurso.historial, {
          actor: { tipo: "persona", clave: sesion.persona.clave }, accion: `Sumó ${c.id} a la evidencia de la expulsión`,
          objeto: expulsionEnCurso.id, detalle: `Caso ${c.id}`, pantalla: "A14", usuario: c.usuarioId,
        });
        partes.push(`El caso se sumó a la expulsión en curso de ${alias} (${expulsionEnCurso.id}).`);
      }
      if (pedido.cerrarGrupo && c.grupoId) {
        const g = est.grupos.get(c.grupoId);
        if (g) g.estado = "cerrado";
        partes.push(`El grupo ${c.grupoId} quedó cerrado.`);
      }
      if (pedido.ocultarMensajes && c.hilo) for (const msj of c.hilo.mensajes) if (msj.resaltado === "reportado") msj.oculto = true;
      c.estado = "sancionado";
      c.resolucion = { quien: sesion.persona.clave, cuando: ctx.ahora(), motivo, ...(sancion ? { sancion: sancion.id } : {}) };
      const efectos = [
        pedido.ocultarMensajes ? "ocultó los mensajes reportados" : "",
        pedido.avisarReportantes ? "avisó a quienes reportaron" : "",
        pedido.cerrarGrupo ? `cerró ${c.grupoId ?? "el grupo"}` : "",
      ].filter(Boolean).join(", ");
      anotar(ctx, c.historial, {
        actor: { tipo: "persona", clave: sesion.persona.clave },
        accion: sancion ? `Sancionó (${sancion.id}) y cerró ${c.reportes.length === 1 ? "el reporte" : `los ${c.reportes.length} reportes agrupados`}` : "Resolvió el caso",
        objeto: c.id, motivo: `${motivo.codigo}: ${motivo.detalle}`, detalle: efectos || undefined, pantalla: "A14", usuario: c.usuarioId,
      });
      partes.push("Queda en la bitácora.");
      return exito(sancion ? { sancion: limpiarSancion(sancion) } : {}, partes.join(" "));
    },

    async descartarReporte(token, id, motivo) {
      const x = exigirCaso(token, id);
      if (!x.ok) return x;
      const { sesion, c } = x;
      const m = revisarMotivo(motivo, MOTIVOS_DESCARTE);
      if (m) return m;
      const limpio = limpiarMotivo(motivo);
      c.estado = "descartado";
      c.resolucion = { quien: sesion.persona.clave, cuando: ctx.ahora(), motivo: limpio };
      anotar(ctx, c.historial, {
        actor: { tipo: "persona", clave: sesion.persona.clave }, accion: "Descartó el reporte",
        objeto: c.id, motivo: `${limpio.codigo}: ${limpio.detalle}`, pantalla: "A14", usuario: c.usuarioId,
      });
      return exitoVacio("Reporte descartado. Quienes reportaron ya recibieron el aviso. Queda en la bitácora.");
    },

    async pasarReporteAReclamos(token, id) {
      const x = exigirCaso(token, id);
      if (!x.ok) return x;
      const { sesion, c } = x;
      if (c.casoReclamos) return falla("estado_invalido", `Este reporte ya tiene el caso ${c.casoReclamos} en Reclamos y fraude.`);
      const crear = ctx.enlaces.crearCaso;
      const caso: IdCaso = crear
        ? crear({
            usuario: c.usuarioId, titulo: `Reporte ${c.id}: ${reportado(c)}`, origen: c.id,
            detalle: c.reportes.map((r) => `${r.id} · ${r.alias}: ${r.texto}`).join(" | "), quien: sesion.persona.clave,
          })
        : (`CS-${String(est.siguiente.caso++).padStart(4, "0")}` as IdCaso);
      c.casoReclamos = caso;
      anotar(ctx, c.historial, {
        actor: { tipo: "persona", clave: sesion.persona.clave }, accion: `Abrió el caso ${caso} en Reclamos y fraude`,
        objeto: c.id, detalle: `Caso ${caso}`, pantalla: "A14", usuario: c.usuarioId,
      });
      return exito({ caso }, `Caso ${caso} abierto en Reclamos y fraude.`);
    },
  };
}
