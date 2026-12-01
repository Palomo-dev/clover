/**
 * A15 · Sanciones: semillas (las de g3 y fuente/A15*.html, más las generadas para
 * que las pestañas «Advertidos 48», «Suspendidos 17» y «Expulsados 9» tengan filas
 * reales) y operaciones.
 */
import type { ClavePersona, FechaHora, IdReporte, IdUsuario, Sesion } from "../../tipos/comun";
import type {
  Apelacion, ColaSanciones, DetalleSancion, DiasSuspension, DobleAprobacionModeracion, FilaSancion, IdApelacion, IdSancion,
  MotivoModeracion, PestanaSanciones, RepositorioModeracion, Sancion, SancionPedida, TipoSancion,
} from "../../tipos/moderacion";
import {
  MOTIVOS_CONFIRMAR_SANCION, MOTIVOS_LEVANTAR_SANCION, MOTIVOS_RECHAZAR_EXPULSION, MOTIVOS_SANCION,
  POR_PAGINA_MODERACION,
} from "../../tipos/moderacion";
import { puedeSegundaAprobacion } from "../../../reglas/aprobacion";
import type { Contexto } from "../contexto";
import { persona } from "../equipo";
import type { RegistroSemilla } from "../tipos";
import { generado } from "./base";
import {
  aliasDe, anotar, aplicarEstadoCuenta, armarHilo, bloqueoPara, ev, fichaUsuario, historialReciente,
  resumenSancion, sancionesDe, semillaBitacora, type ApelacionInterna, type EstadoModeracion, type SancionInterna,
} from "./estado";
import {
  contiene, deMs, exito, exitoVacio, falla, id5, limpiarMotivo, masDias, masHoras, ms, paginar, revisarMotivo, t,
} from "./util";

// ───────────────────────────── Semillas escritas a mano ─────────────────────────────

/** Motivo con varias opciones marcadas (se guarda donde el tipo común pide `Motivo`). */
const conOtros = (m: MotivoModeracion): MotivoModeracion => m;

const CAMILO: IdUsuario = "US-103518";
const GANAFACIL: IdUsuario = "US-104771";

function sancionBase(
  id: IdSancion, usuarioId: IdUsuario, tipo: TipoSancion, desde: FechaHora, motivos: string[], detalleUsuario: string,
  decidio: ClavePersona, extra: Partial<SancionInterna> = {},
): SancionInterna {
  const dias = extra.dias;
  const s: SancionInterna = {
    id, usuarioId, tipo, desde, motivos, detalleUsuario, decidio, estado: "vigente",
    apelableHasta: masDias(desde, 15), historial: [], ...extra,
  };
  if (tipo === "suspension" && dias && !s.hasta) s.hasta = masDias(desde, dias);
  if (s.historial.length === 0) s.historial = [ev(desde, decidio, accionPuso(s))];
  return s;
}

function accionPuso(s: Pick<Sancion, "id" | "tipo" | "dias">): string {
  if (s.tipo === "advertencia") return `Puso la advertencia (${s.id})`;
  if (s.tipo === "suspension") return `Puso la suspensión de ${s.dias ?? 0} días (${s.id})`;
  return `Confirmó la expulsión (${s.id})`;
}

const MANO: SancionInterna[] = [
  sancionBase("SN-00052", "US-106001", "expulsion", t("12/10/2026 11:00"), ["suplantacion"],
    "Te registraste con los datos de otra persona para comprar y reclamar boletos. Cerramos tu cuenta.", "smejia", {
      origen: "RP-00431",
      evidencia: { reportes: ["RP-00431"], casos: ["CS-0191"] },
      aprobacion: {
        accion: "expulsar_usuario",
        motivo: { codigo: "suplantacion", detalle: "Usó la identidad de otra persona para registrarse y reclamar boletos." },
        primera: { quien: "smejia", cuando: t("12/10/2026 09:30") },
        segunda: { quien: "dcardenas", cuando: t("12/10/2026 11:00") },
      },
      levantamiento: {
        accion: "levantar_expulsion",
        motivo: {
          codigo: "identidad_aclarada",
          detalle: "Lo expulsamos el 12/10/2026 por suplantación. Perfiles confirmó su identidad el 02/12/2026 (CS-0191): es la persona real.",
        },
        primera: { quien: "vortiz", cuando: t("03/12/2026 16:05") },
      },
      historial: [
        ev(t("12/10/2026 09:30"), "smejia", "Pidió la expulsión (SN-00052)"),
        ev(t("12/10/2026 11:00"), "dcardenas", "Confirmó la expulsión (SN-00052)"),
        ev(t("03/12/2026 16:05"), "vortiz", "Pidió levantar la expulsión: identidad aclarada (CS-0191)"),
      ],
      borrador: { motivos: ["identidad_aclarada"], explicacion: "Revisé CS-0191: Perfiles confirmó su identidad con documento y selfi el 02/12/2026." },
    }),
  sancionBase("SN-00053", "US-104590", "suspension", t("15/10/2026 12:00"), ["estafa"],
    "Cobraste por cupos en rifas que no existen en Clover y pediste pagos por fuera de la app. No puedes comprar, escribir, publicar ni crear grupos hasta el 13/01/2027 12:00.",
    "agomez", {
      dias: 90, origen: "RP-00455",
      historial: [
        ev(t("15/10/2026 11:48"), "sistema", "Agrupó 3 reportes en RP-00455"),
        ev(t("15/10/2026 12:00"), "agomez", "Puso la suspensión de 90 días (SN-00053)"),
      ],
    }),
  sancionBase("SN-00062", CAMILO, "advertencia", t("14/10/2026 11:20"), ["datos_contacto"],
    "Dejaste tu número de teléfono en una conversación con un rifador. En Clover no se comparten teléfonos, correos ni enlaces de pago.", "smejia"),
  sancionBase("SN-00066", GANAFACIL, "advertencia", t("05/11/2026 15:30"), ["datos_contacto"],
    "Publicaste un enlace de pago en un grupo. En Clover no se comparten teléfonos, correos ni enlaces de pago.", "agomez"),
  sancionBase("SN-00068", "US-106008", "suspension", t("10/11/2026 09:05"), ["datos_contacto"],
    "Compartiste tu número de teléfono varias veces en grupos después de una advertencia. No puedes comprar, escribir ni publicar hasta el 10/12/2026 09:05.",
    "smejia", { dias: 30 }),
  sancionBase("SN-00071", "US-100552", "advertencia", t("18/11/2026 14:30"), ["datos_contacto"],
    "Escribiste tu número de teléfono en una conversación con una compradora. En Clover no se comparten teléfonos, correos ni enlaces de pago.", "smejia"),
  sancionBase("SN-00074", "US-106009", "suspension", t("20/11/2026 16:45"), ["promesas_ganar"],
    "Escribiste en varios grupos que «el 07 siempre sale» y que vendías números «seguros». Nadie puede prometer resultados en un sorteo.",
    "smejia", { dias: 30 }),
  sancionBase("SN-00075", GANAFACIL, "suspension", t("20/11/2026 10:15"), ["estafa"],
    "Cobraste por apartar números de una rifa por fuera de Clover. No puedes comprar, escribir ni publicar hasta el 27/11/2026 10:15.",
    "agomez", { dias: 7, estado: "cumplida" }),
  sancionBase("SN-00079", CAMILO, "suspension", t("26/11/2026 15:10"), ["datos_contacto"],
    "Publicaste tu número de teléfono tres veces en el grupo «Parche de la moto» el 26/11/2026. En Clover no se comparten teléfonos, correos ni enlaces de pago en chats, grupos ni perfiles.",
    "agomez", { dias: 30, origen: "RP-00471", estado: "apelada", apelacion: "AP-00024" }),
  sancionBase("SN-00081", "US-106006", "suspension", t("29/11/2026 18:30"), ["acoso"],
    "Insultaste a otra persona en un grupo. No puedes comprar, escribir ni publicar hasta el 06/12/2026 18:30.", "smejia", { dias: 7 }),
  sancionBase("SN-00082", "US-106007", "suspension", t("01/12/2026 11:20"), ["spam"],
    "Publicaste el mismo anuncio más de 20 veces en tres grupos. No puedes comprar, escribir ni publicar hasta el 08/12/2026 11:20.", "smejia", { dias: 7 }),
  sancionBase("SN-00084", "US-101208", "advertencia", t("30/11/2026 10:20"), ["enganoso"],
    "Tu video VD-00283 decía que el televisor trae «instalación y soporte de pared gratis», y eso no está en la ficha de la rifa RF-00178.",
    "agomez", { origen: "RP-00478", estado: "apelada", apelacion: "AP-00023" }),
  sancionBase("SN-00086", "US-106002", "advertencia", t("02/12/2026 19:40"), ["acoso"],
    "Insultaste a un rifador en una conversación. En Clover se habla con respeto.", "smejia",
    { origen: "RP-00499", estado: "apelada", apelacion: "AP-00025" }),
  sancionBase("SN-00088", GANAFACIL, "expulsion", t("04/12/2026 09:41"), ["estafa", "reincidencia"],
    "Cobraste «inscripciones» por cupos en rifas que no existen en Clover, después de una suspensión por lo mismo. Cerramos tu cuenta.",
    "agomez", {
      origen: "RP-00514", estado: "pendiente_segunda", preventivaDesde: t("04/12/2026 09:41"), estadoPrevio: "activo",
      evidencia: { reportes: ["RP-00489", "RP-00492", "RP-00495", "RP-00498", "RP-00501"], casos: ["CS-0187"] },
      aprobacion: {
        accion: "expulsar_usuario",
        motivo: conOtros({
          codigo: "estafa", otros: ["reincidencia"],
          detalle: "Cobró $ 20.000 de «inscripción» a 14 personas por cupos en rifas que no existen en Clover. Volvió a hacerlo después de la suspensión de noviembre.",
        }),
        primera: { quien: "agomez", cuando: t("04/12/2026 09:41") },
      },
      responsable: { clave: "smejia", desde: t("04/12/2026 10:41") },
      historial: [
        ev(t("04/12/2026 09:41"), "sistema", "Puso la cuenta en suspensión preventiva"),
        ev(t("04/12/2026 09:41"), "agomez", "Pidió la expulsión desde Reportes (RP-00514)"),
        ev(t("04/12/2026 10:41"), "smejia", "Abrió la segunda aprobación"),
      ],
      sugerencia: {
        accion: "Confirmar la expulsión", confianza: 92,
        motivo: "Hay cinco reportes de cobros por cupos que no existen (RP-00489 a RP-00501), un caso abierto en Reclamos y fraude (CS-0187) y una suspensión por lo mismo en noviembre (SN-00075).",
        modelo: "Clasificador de reportes v2", cuando: t("04/12/2026 09:42"),
      },
      borrador: {
        motivos: ["estafa"],
        explicacion: "Revisé RP-00489 a RP-00501 y CS-0187. Hay cobros a 14 personas y reincidencia después de la suspensión.",
      },
    }),
];

const APELACIONES_MANO: ApelacionInterna[] = [
  {
    id: "AP-00023", sancionId: "SN-00084", usuarioId: "US-101208", recibida: t("02/12/2026 11:03"), vence: t("05/12/2026 11:03"),
    numero: 1, estado: "por_resolver",
    texto: "Buenos días. El soporte de pared sí lo entregamos con el televisor: lo compramos aparte para el ganador y está en la factura. Lo que pasó es que no lo pusimos en la ficha de la rifa. Ya pedimos agregarlo. Les pedimos quitar la advertencia porque no fue para engañar a nadie.",
    desdeLaSancion: { reportesNuevos: 0, intentosBloqueados: 0, apelacionesAnteriores: 0 },
    sugerencia: {
      accion: "Levantar la sanción", confianza: 61,
      motivo: "El rifador adjunta la factura del soporte de pared y ya pidió corregir la ficha de RF-00178. Parece información incompleta, no un engaño. La confianza es media porque la ficha sigue sin cambiar.",
      modelo: "Clasificador de apelaciones v1", cuando: t("02/12/2026 11:04"),
    },
    historial: [ev(t("02/12/2026 11:03"), "US-101208", "Envió la apelación")],
  },
  {
    id: "AP-00024", sancionId: "SN-00079", usuarioId: CAMILO, recibida: t("03/12/2026 17:26"), vence: t("06/12/2026 17:26"),
    numero: 1, estado: "por_resolver",
    texto: "Hola. Me suspendieron 30 días por poner mi número en el grupo \"Parche de la moto\". No estaba vendiendo nada: queríamos juntar plata entre cinco amigos para comprar boletos de la Yamaha y yo puse mi número para coordinar. No sabía que estaba prohibido. Ya entendí la regla y no lo vuelvo a hacer. Les pido que me la cambien por una advertencia, porque el sorteo es el 15 de enero y quiero poder escribir en el grupo antes. Gracias.",
    responsable: { clave: "smejia", desde: t("04/12/2026 10:40") },
    loSancionado: {
      tipo: "grupo", participantes: ["camilo.ar", "andres.m"], grupo: { id: "GR-00027", nombre: "Parche de la moto" },
      mensajes: [
        { cuando: t("26/11/2026 14:52"), autor: CAMILO, texto: "Parce, hagamos la vaca para los boletos de la Yamaha." },
        { cuando: t("26/11/2026 14:53"), autor: CAMILO, resaltado: "sancionado", oculto: true,
          texto: "Escríbanme al tres uno cinco cuatro ocho dos siete siete cuarenta y cinco y yo organizo." },
        { cuando: t("26/11/2026 14:58"), autor: CAMILO, resaltado: "sancionado", oculto: true,
          texto: "Al 315 482 7745, por WhatsApp, que aquí no deja." },
        { cuando: t("26/11/2026 15:01"), autor: "US-100745", texto: "Camilo, eso no se puede poner aquí." },
        { cuando: t("26/11/2026 15:04"), autor: CAMILO, resaltado: "sancionado", oculto: true,
          texto: "tres uno cinco cuatro ocho dos siete siete cuarenta y cinco, sin espacios lo bloquea." },
        { cuando: t("26/11/2026 15:10"), autor: "sistema",
          texto: "Moderación ocultó 3 mensajes. El número estaba escrito en letras o separado y el bloqueo automático no lo detectó." },
      ],
    },
    notaAntecedentes: "La advertencia fue por lo mismo: dejó su número en una conversación con un rifador.",
    desdeLaSancion: { reportesNuevos: 0, intentosBloqueados: 2, apelacionesAnteriores: 0 },
    sugerencia: {
      accion: "Confirmar la sanción", confianza: 74,
      motivo: "La apelación dice que no conocía la regla, pero ya tenía una advertencia por lo mismo (SN-00062) y escribió el número en letras para saltarse el bloqueo. No hay hechos nuevos. La confianza es media porque no hubo intención de venta.",
      modelo: "Clasificador de apelaciones v1", cuando: t("03/12/2026 17:27"),
    },
    historial: [
      ev(t("03/12/2026 17:26"), CAMILO, "Envió la apelación"),
      ev(t("04/12/2026 10:40"), "smejia", "Tomó la apelación"),
    ],
    borrador: {
      motivos: ["reincidencia"],
      textoUsuario: "Revisamos tu apelación. Ya tenías una advertencia por compartir tu número (14/10/2026) y esta vez lo escribiste en letras para que no se bloqueara. La suspensión se mantiene hasta el 26/12/2026 15:10. Tus boletos siguen vigentes.",
    },
  },
  {
    id: "AP-00025", sancionId: "SN-00086", usuarioId: "US-106002", recibida: t("04/12/2026 08:12"), vence: t("07/12/2026 08:12"),
    numero: 1, estado: "por_resolver",
    texto: "No insulté a nadie. Le dije al rifador que eran unos avispados porque no me contestaban, pero no fue con mala intención. Les pido que revisen bien la conversación.",
    loSancionado: {
      tipo: "uno_a_uno", participantes: ["tatiana.q", "Tecno Pereira S.A.S."],
      mensajes: [
        { cuando: t("02/12/2026 18:58"), autor: "US-106002", texto: "¿Y entonces qué? ¿Me van a responder o no?" },
        { cuando: t("02/12/2026 19:02"), autor: "US-102118", texto: "Hola, Tatiana. El sorteo del iPhone es el 09/12/2026 con la Lotería de Manizales." },
        { cuando: t("02/12/2026 19:05"), autor: "US-106002", resaltado: "sancionado",
          texto: "Ustedes son unos ladrones de quinta, seguro el sorteo ya lo tienen comprado." },
        { cuando: t("02/12/2026 19:06"), autor: "US-106002", resaltado: "sancionado", texto: "Avispados y ladrones, eso es lo que son." },
      ],
    },
    desdeLaSancion: { reportesNuevos: 0, intentosBloqueados: 0, apelacionesAnteriores: 0 },
    sugerencia: {
      accion: "Confirmar la sanción", confianza: 68,
      motivo: "En la conversación hay dos mensajes con insultos al rifador después de que él respondió. La palabra que cita la apelación no es la única que se sancionó.",
      modelo: "Clasificador de apelaciones v1", cuando: t("04/12/2026 08:13"),
    },
    historial: [ev(t("04/12/2026 08:12"), "US-106002", "Envió la apelación")],
  },
];

// ───────────────────────────── Semillas generadas ─────────────────────────────

const FIJOS = new Set([52, 53, 62, 66, 68, 71, 74, 75, 79, 81, 82, 84, 86, 88]);

const DETALLE_POR_MOTIVO: Record<string, string> = {
  datos_contacto: "Compartiste un número de teléfono en un chat. En Clover no se comparten teléfonos, correos ni enlaces de pago.",
  spam: "Publicaste el mismo mensaje muchas veces en un grupo. Repetir anuncios no está permitido.",
  acoso: "Escribiste insultos a otra persona en un chat. En Clover se habla con respeto.",
  promesas_ganar: "Escribiste que un número «siempre gana». Nadie puede prometer resultados en un sorteo.",
  enganoso: "Publicaste datos de una rifa que no coinciden con su ficha.",
  estafa: "Pediste pagos por fuera de Clover por boletos o cupos que no existen.",
  suplantacion: "Te hiciste pasar por otra persona o por un rifador verificado.",
  menores: "Publicaste contenido con una persona menor de edad.",
  reincidencia: "Repetiste una falta por la que ya tenías una sanción.",
};

function generarSanciones(): SancionInterna[] {
  const lista: Omit<SancionInterna, "id">[] = [];
  const quien = (i: number): ClavePersona => (i % 3 === 2 ? "agomez" : "smejia");
  const crear = (u: number, tipo: TipoSancion, desde: FechaHora, motivo: string, decidio: ClavePersona, extra: Partial<SancionInterna> = {}) => {
    const s = sancionBase("SN-00000", generado(u).id, tipo, desde, [motivo], DETALLE_POR_MOTIVO[motivo] ?? "", decidio, extra);
    s.historial = [];
    lista.push(s);
  };
  const motivosAdv = ["datos_contacto", "spam", "acoso", "promesas_ganar", "enganoso"];
  for (let i = 0; i < 43; i++) {
    crear(i, "advertencia", masHoras(t("10/06/2026 09:00"), i * 96 + (i % 5) * 3), motivosAdv[i % 5] ?? "spam", quien(i));
  }
  const motivosSusp = ["estafa", "suplantacion", "reincidencia", "menores"];
  for (let i = 0; i < 11; i++) {
    crear(43 + i, "suspension", masHoras(t("16/10/2026 09:00"), i * 96 + i), motivosSusp[i % 4] ?? "estafa", quien(i), { dias: 90 });
  }
  const motivosExp = ["estafa", "suplantacion", "menores", "estafa"];
  for (let i = 0; i < 8; i++) {
    const desde = masHoras(t("15/06/2026 11:00"), i * 14 * 24);
    const motivo = motivosExp[i % 4] ?? "estafa";
    crear(54 + i, "expulsion", desde, motivo, i % 2 ? "dcardenas" : "vortiz", {
      aprobacion: {
        accion: "expulsar_usuario",
        motivo: { codigo: motivo, detalle: "Cobros por fuera de Clover a varias personas, con reportes que coinciden." },
        primera: { quien: "smejia", cuando: masHoras(desde, -2) },
        segunda: { quien: i % 2 ? "dcardenas" : "vortiz", cuando: desde },
      },
    });
  }
  for (let i = 0; i < 4; i++) {
    const desde = masHoras(t("01/09/2026 10:00"), i * 15 * 24);
    const tipo: TipoSancion = i % 2 ? "advertencia" : "suspension";
    crear(62 + i, tipo, desde, i % 2 ? "spam" : "datos_contacto", "agomez", {
      ...(tipo === "suspension" ? { dias: 30 as DiasSuspension } : {}),
      estado: "levantada",
      levantada: {
        quien: "smejia", cuando: masDias(desde, 5),
        motivo: { codigo: i % 2 ? "error_asistente" : "error_moderacion", detalle: "El mensaje era de otra persona del grupo; se sancionó a quien no era." },
      },
    });
  }
  lista.sort((a, b) => ms(a.desde) - ms(b.desde));
  const libres: number[] = [];
  for (let n = 1; n <= 89 && libres.length < lista.length; n++) if (!FIJOS.has(n)) libres.push(n);
  return lista.map((s, i) => {
    const id = id5("SN", libres[i] ?? 0) as IdSancion;
    const con: SancionInterna = { ...s, id };
    if (con.tipo === "expulsion" && con.aprobacion) {
      con.historial = [
        ev(con.aprobacion.primera.cuando, con.aprobacion.primera.quien, `Pidió la expulsión (${id})`),
        ev(con.desde, con.decidio, `Confirmó la expulsión (${id})`),
      ];
    } else {
      con.historial = [ev(con.desde, con.decidio, accionPuso(con))];
    }
    if (con.levantada) con.historial.push(ev(con.levantada.cuando, con.levantada.quien, `Levantó la sanción (${id})`));
    return con;
  });
}

export const SANCIONES_SEMILLA: SancionInterna[] = [...MANO, ...generarSanciones()];
export const APELACIONES_SEMILLA: ApelacionInterna[] = APELACIONES_MANO;

export const BITACORA_SANCIONES: RegistroSemilla[] = [
  ...SANCIONES_SEMILLA.flatMap((s) => semillaBitacora(s.historial, { pantalla: "A15", objeto: s.id, usuario: s.usuarioId })),
  ...APELACIONES_SEMILLA.flatMap((a) => semillaBitacora(a.historial, { pantalla: "A15", objeto: a.id, detalle: `Sanción ${a.sancionId}`, usuario: a.usuarioId })),
];

// ───────────────────────────── Lógica compartida con A14 ─────────────────────────────

const TEXTO_TIPO: Record<TipoSancion, string> = { advertencia: "advertencia", suspension: "suspensión", expulsion: "expulsión" };

function textoSancion(s: Pick<Sancion, "tipo" | "dias">): string {
  return s.tipo === "suspension" ? `suspensión de ${s.dias ?? 0} días` : TEXTO_TIPO[s.tipo];
}

/** Doble aprobación pendiente de una sanción, si la hay. */
function doblePendiente(s: SancionInterna): DobleAprobacionModeracion | undefined {
  if (s.estado === "pendiente_segunda" && s.aprobacion && !s.aprobacion.segunda && !s.aprobacion.rechazo) return s.aprobacion;
  if (s.levantamiento && !s.levantamiento.segunda && !s.levantamiento.rechazo && s.estado === "vigente") return s.levantamiento;
  return undefined;
}


export function siguienteSancion(est: EstadoModeracion): IdSancion {
  return id5("SN", est.siguiente.sancion++) as IdSancion;
}

/**
 * Crea la sanción que se decidió en A14. Advertencia y suspensión se aplican ya
 * (la suspensión reemplaza a la vigente); la expulsión queda como aprobación 1 de 2
 * con la cuenta en suspensión preventiva.
 */
export function nuevaSancion(
  ctx: Contexto, est: EstadoModeracion, sesion: Sesion, usuarioId: IdUsuario, pedido: SancionPedida,
  motivo: MotivoModeracion, origen: IdReporte,
): SancionInterna {
  const ahora = ctx.ahora();
  const id = siguienteSancion(est);
  const motivos = [motivo.codigo, ...(motivo.otros ?? [])];
  const s: SancionInterna = {
    id, usuarioId, tipo: pedido.tipo, desde: ahora, motivos, detalleUsuario: motivo.detalle, decidio: sesion.persona.clave,
    origen, estado: "vigente", apelableHasta: masDias(ahora, 15), historial: [],
  };
  if (motivo.notaInterna) s.notaInterna = motivo.notaInterna;
  if (pedido.tipo === "suspension") {
    s.dias = pedido.dias;
    s.hasta = masDias(ahora, pedido.dias);
    for (const vieja of sancionesDe(est, usuarioId)) {
      if (vieja.tipo === "suspension" && (vieja.estado === "vigente" || vieja.estado === "apelada")) {
        vieja.estado = "reemplazada";
        vieja.reemplazadaPor = id;
      }
    }
  }
  if (pedido.tipo === "expulsion") {
    s.estado = "pendiente_segunda";
    s.preventivaDesde = ahora;
    s.estadoPrevio = ctx.usuarios.get(usuarioId)?.estado ?? "activo";
    s.aprobacion = { accion: "expulsar_usuario", motivo, primera: { quien: sesion.persona.clave, cuando: ahora } };
    s.evidencia = { reportes: [origen], casos: [] };
  }
  est.sanciones.set(id, s);
  const accion = pedido.tipo === "expulsion" ? `Pidió la expulsión desde Reportes (${origen})` : `${accionPuso(s)} desde Reportes`;
  anotar(ctx, s.historial, {
    actor: { tipo: "persona", clave: sesion.persona.clave }, accion, objeto: id, detalle: `Reporte ${origen}`, motivo: `${motivo.codigo}: ${motivo.detalle}`, pantalla: "A14", usuario: usuarioId,
  });
  aplicarEstadoCuenta(ctx, est, usuarioId);
  return s;
}

// ───────────────────────────── Operaciones de A15 ─────────────────────────────

type MetodosSanciones = Pick<
  RepositorioModeracion,
  | "colaSanciones" | "detalleSancion" | "confirmarSancionApelada" | "cambiarSancionApelada" | "levantarSancion"
  | "deshacerLevantamientoSancion" | "confirmarSegundaAprobacion" | "rechazarSegundaAprobacion"
>;

export function pendientesSanciones(est: EstadoModeracion): number {
  const apelaciones = [...est.apelaciones.values()].filter((a) => a.estado === "por_resolver").length;
  const dobles = [...est.sanciones.values()].filter((s) => doblePendiente(s)).length;
  return apelaciones + dobles;
}

export function crearSanciones(ctx: Contexto, est: EstadoModeracion): MetodosSanciones {
  const ahoraMs = () => ms(ctx.ahora());

  function filas(pestana: PestanaSanciones): FilaSancion[] {
    const ahora = ahoraMs();
    const alias = (id: IdUsuario) => aliasDe(ctx, id);
    const todas = [...est.sanciones.values()];
    if (pestana === "pendientes") {
      const apel = [...est.apelaciones.values()].filter((a) => a.estado === "por_resolver").map((a): FilaSancion => {
        const s = est.sanciones.get(a.sancionId);
        const pedido: FilaSancion["pedido"] = { clase: "apelacion", tipo: s?.tipo ?? "advertencia" };
        if (s?.dias) pedido.dias = s.dias;
        return { id: a.id, usuarioId: a.usuarioId, alias: alias(a.usuarioId), pedido, estado: "por_resolver", vence: a.vence };
      });
      const dobles = todas.flatMap((s): FilaSancion[] => {
        const d = doblePendiente(s);
        if (!d) return [];
        return [{
          id: s.id, usuarioId: s.usuarioId, alias: alias(s.usuarioId),
          pedido: { clase: d.accion === "expulsar_usuario" ? "expulsion" : "levantar_expulsion" },
          estado: "aprobacion_1_de_2", vence: masHoras(d.primera.cuando, 24),
        }];
      });
      return [...apel, ...dobles].sort((a, b) => ms(a.vence) - ms(b.vence));
    }
    const fila = (s: SancionInterna, estado: FilaSancion["estado"], vence: FechaHora): FilaSancion => {
      const pedido: FilaSancion["pedido"] = { clase: "sancion", tipo: s.tipo, motivo: s.motivos[0] ?? "otro" };
      if (s.dias) pedido.dias = s.dias;
      return { id: s.id, usuarioId: s.usuarioId, alias: alias(s.usuarioId), pedido, estado, vence };
    };
    const vigente = (s: SancionInterna) => s.estado === "vigente" || s.estado === "apelada";
    if (pestana === "advertidos") {
      return todas
        .filter((s) => s.tipo === "advertencia" && vigente(s) && ms(masDias(s.desde, 180)) > ahora)
        .map((s) => fila(s, "advertido", masDias(s.desde, 180)))
        .sort((a, b) => ms(a.vence) - ms(b.vence));
    }
    if (pestana === "suspendidos") {
      return todas
        .filter((s) => s.tipo === "suspension" && vigente(s) && s.hasta && ms(s.hasta) > ahora)
        .map((s) => fila(s, s.estado === "apelada" ? "apelada" : "suspendido", s.hasta ?? s.desde))
        .sort((a, b) => ms(a.vence) - ms(b.vence));
    }
    if (pestana === "expulsados") {
      return todas
        .filter((s) => s.tipo === "expulsion" && vigente(s))
        .map((s) => fila(s, "expulsado", s.desde))
        .sort((a, b) => ms(b.vence) - ms(a.vence));
    }
    return todas
      .filter((s) => s.estado === "levantada")
      .map((s) => fila(s, "levantada", s.levantada?.cuando ?? s.desde))
      .sort((a, b) => ms(b.vence) - ms(a.vence));
  }

  function sancionDeFila(f: FilaSancion): SancionInterna | undefined {
    if (f.id.startsWith("AP-")) {
      const a = est.apelaciones.get(f.id as IdApelacion);
      return a ? est.sanciones.get(a.sancionId) : undefined;
    }
    return est.sanciones.get(f.id as IdSancion);
  }

  /** Valida la sesión y que nadie más tenga el elemento tomado. */
  function exigirLibre(token: string, permiso: Parameters<Contexto["exigir"]>[1], responsable: { clave: ClavePersona; desde: FechaHora } | undefined) {
    const s = ctx.exigir(token, permiso);
    if (!s.ok) return s;
    const b = bloqueoPara(responsable, s.sesion);
    if (b) {
      return falla("estado_invalido", `${persona(b.por).nombre} está revisando esto desde las ${b.desde.slice(11, 16)}. Puedes verlo, pero no decidir.`);
    }
    return s;
  }

  function apelacionAbierta(id: IdApelacion) {
    const a = est.apelaciones.get(id);
    if (!a) return { ok: false as const, error: falla("no_encontrado", "No encontramos esa apelación.") };
    if (a.estado !== "por_resolver") return { ok: false as const, error: falla("estado_invalido", "Esta apelación ya está resuelta.") };
    const s = est.sanciones.get(a.sancionId);
    if (!s) return { ok: false as const, error: falla("no_encontrado", "No encontramos la sanción apelada.") };
    return { ok: true as const, a, s };
  }

  function separacion(s: SancionInterna, sesion: Sesion) {
    return s.decidio === sesion.persona.clave
      ? falla("separacion_funciones", "Pusiste esta sanción: su apelación la resuelve otra persona.")
      : null;
  }

  function levantar(s: SancionInterna, sesion: Sesion, motivo: MotivoModeracion, a?: ApelacionInterna) {
    const previoS = structuredClone(s);
    const previoA = a ? structuredClone(a) : undefined;
    const ahora = ctx.ahora();
    s.estado = "levantada";
    s.levantada = { quien: sesion.persona.clave, cuando: ahora, motivo };
    if (a) {
      a.estado = "levantada";
      a.respuesta = { quien: sesion.persona.clave, cuando: ahora, motivo };
    }
    const historial = a?.historial ?? s.historial;
    const r = anotar(ctx, historial, {
      actor: { tipo: "persona", clave: sesion.persona.clave },
      accion: a ? `Levantó la ${textoSancion(s)} por apelación (${s.id})` : `Levantó la ${textoSancion(s)} (${s.id})`,
      objeto: a?.id ?? s.id, detalle: a ? `Sanción ${s.id}` : undefined, motivo: `${motivo.codigo}: ${motivo.detalle}`, pantalla: "A15", usuario: s.usuarioId,
    });
    aplicarEstadoCuenta(ctx, est, s.usuarioId);
    let deshacerHasta: FechaHora | undefined;
    if (s.tipo === "suspension") {
      const hasta = Date.now() + 10_000;
      deshacerHasta = deMs(ms(r.cuando) + 10_000);
      est.deshacer.set(s.id, {
        hasta, quien: sesion.persona.clave,
        restaurar: () => {
          Object.assign(s, previoS);
          if (a && previoA) Object.assign(a, previoA);
        },
      });
    }
    return deshacerHasta;
  }

  return {
    async colaSanciones(token, filtro) {
      const pestana = filtro.pestana ?? "pendientes";
      const vacio: ColaSanciones = {
        elementos: [], total: 0, pagina: 1, porPagina: filtro.porPagina ?? POR_PAGINA_MODERACION.A15,
        resumen: { pendientes: 0, apelaciones: 0, segundaAprobacion: 0, advertidos: 0, suspendidos: 0, expulsados: 0, levantadas: 0 },
        conteos: { pendientes: 0, advertidos: 0, suspendidos: 0, expulsados: 0, levantadas: 0 },
      };
      if (!ctx.exigir(token, "sanciones.ver", false).ok) return vacio;
      const conteos = {
        pendientes: filas("pendientes").length, advertidos: filas("advertidos").length, suspendidos: filas("suspendidos").length,
        expulsados: filas("expulsados").length, levantadas: filas("levantadas").length,
      };
      let lista = filas(pestana);
      if (filtro.tipo) lista = lista.filter((f) => sancionDeFila(f)?.tipo === filtro.tipo);
      if (filtro.motivo) lista = lista.filter((f) => sancionDeFila(f)?.motivos.includes(filtro.motivo ?? ""));
      if (filtro.busqueda) lista = lista.filter((f) => contiene(`${f.id} ${f.alias} ${f.usuarioId} ${sancionDeFila(f)?.id ?? ""}`, filtro.busqueda));
      const apelaciones = [...est.apelaciones.values()].filter((a) => a.estado === "por_resolver").length;
      return {
        ...paginar(lista, filtro.pagina, filtro.porPagina ?? POR_PAGINA_MODERACION.A15),
        resumen: {
          pendientes: conteos.pendientes, apelaciones, segundaAprobacion: conteos.pendientes - apelaciones,
          advertidos: conteos.advertidos, suspendidos: conteos.suspendidos, expulsados: conteos.expulsados, levantadas: conteos.levantadas,
        },
        conteos,
      };
    },

    async detalleSancion(token, id) {
      const v = ctx.exigir(token, "sanciones.ver", false);
      if (!v.ok) return null;
      const sesion = v.sesion;
      const antecedentesDe = (usuario: IdUsuario, sin: IdSancion) =>
        sancionesDe(est, usuario).filter((x) => x.id !== sin).map(resumenSancion);
      if (id.startsWith("AP-")) {
        const a = est.apelaciones.get(id as IdApelacion);
        const s = a ? est.sanciones.get(a.sancionId) : undefined;
        if (!a || !s) return null;
        const d: DetalleSancion = {
          clase: "apelacion",
          apelacion: apelacionPublica(a),
          sancion: limpiarSancion(s),
          usuario: fichaUsuario(ctx, est, a.usuarioId),
          antecedentes: antecedentesDe(a.usuarioId, s.id),
          desdeLaSancion: { ...a.desdeLaSancion },
          sugerencia: structuredClone(a.sugerencia),
          historial: historialReciente([...s.historial, ...a.historial]),
        };
        if (a.loSancionado) d.loSancionado = armarHilo(ctx, a.loSancionado, (m) => m.autor === a.usuarioId);
        if (a.notaAntecedentes) d.notaAntecedentes = a.notaAntecedentes;
        if (a.responsable) d.responsable = { ...a.responsable };
        const b = bloqueoPara(a.responsable, sesion);
        if (b) d.bloqueo = b;
        if (s.decidio === sesion.persona.clave) d.separacion = "pusiste_la_sancion";
        if (a.borrador) d.borrador = structuredClone(a.borrador);
        return d;
      }
      const s = est.sanciones.get(id as IdSancion);
      if (!s) return null;
      const doble = doblePendiente(s);
      if (doble) {
        const d: DetalleSancion = {
          clase: "doble_aprobacion",
          sancion: limpiarSancion(s),
          aprobacion: structuredClone(doble),
          vence: masHoras(doble.primera.cuando, 24),
          usuario: fichaUsuario(ctx, est, s.usuarioId),
          evidencia: structuredClone(s.evidencia ?? { reportes: [], casos: [] }),
          antecedentes: antecedentesDe(s.usuarioId, s.id),
          historial: historialReciente(s.historial),
        };
        if (s.sugerencia) d.sugerencia = structuredClone(s.sugerencia);
        if (s.responsable) d.responsable = { ...s.responsable };
        const b = bloqueoPara(s.responsable, sesion);
        if (b) d.bloqueo = b;
        if (doble.primera.quien === sesion.persona.clave) d.separacion = "diste_la_primera";
        if (s.borrador) d.borrador = structuredClone(s.borrador);
        return d;
      }
      const d: DetalleSancion = {
        clase: "sancion",
        sancion: limpiarSancion(s),
        usuario: fichaUsuario(ctx, est, s.usuarioId),
        antecedentes: antecedentesDe(s.usuarioId, s.id),
        historial: historialReciente(s.historial),
      };
      if (s.tipo === "suspension" && s.dias && s.hasta && (s.estado === "vigente" || s.estado === "apelada")) {
        const dia = 24 * 3600_000;
        const cumplidos = Math.min(s.dias, Math.max(0, Math.round((ms(ctx.ahora()) - ms(s.desde)) / dia)));
        d.tiempo = { cumplidos, total: s.dias, faltan: Math.max(0, Math.round((ms(s.hasta) - ms(ctx.ahora())) / dia)) };
      }
      const ap = s.apelacion ? est.apelaciones.get(s.apelacion) : undefined;
      if (ap) d.apelacion = apelacionPublica(ap);
      return d;
    },

    async confirmarSancionApelada(token, id, motivo) {
      const x = apelacionAbierta(id);
      if (!x.ok) return x.error;
      const { a, s } = x;
      const v = exigirLibre(token, "sanciones.decidir", a.responsable);
      if (!v.ok) return v;
      const sep = separacion(s, v.sesion);
      if (sep) return sep;
      const m = revisarMotivo(motivo, MOTIVOS_CONFIRMAR_SANCION);
      if (m) return m;
      const limpio = limpiarMotivo(motivo);
      a.estado = "confirmada";
      a.respuesta = { quien: v.sesion.persona.clave, cuando: ctx.ahora(), motivo: limpio };
      s.estado = "vigente";
      anotar(ctx, a.historial, {
        actor: { tipo: "persona", clave: v.sesion.persona.clave }, accion: `Confirmó la ${textoSancion(s)} apelada (${s.id})`,
        objeto: a.id, detalle: `Sanción ${s.id}`, motivo: `${limpio.codigo}: ${limpio.detalle}`, pantalla: "A15", usuario: s.usuarioId,
      });
      return exitoVacio(`Apelación resuelta: ${TEXTO_TIPO[s.tipo]} confirmada. ${aliasDe(ctx, s.usuarioId)} ya recibió tu respuesta. Queda en la bitácora.`);
    },

    async cambiarSancionApelada(token, id, nueva, motivo) {
      const x = apelacionAbierta(id);
      if (!x.ok) return x.error;
      const { a, s } = x;
      const v = exigirLibre(token, "sanciones.decidir", a.responsable);
      if (!v.ok) return v;
      const sep = separacion(s, v.sesion);
      if (sep) return sep;
      const peso = (p: SancionPedida | Sancion) => (p.tipo === "advertencia" ? 0 : p.tipo === "suspension" ? (p.dias ?? 0) : 1000);
      if (nueva.tipo === "expulsion" || peso(nueva) >= peso(s)) {
        return falla("estado_invalido", "La nueva sanción tiene que ser más leve que la actual.");
      }
      const m = revisarMotivo(motivo, MOTIVOS_LEVANTAR_SANCION);
      if (m) return m;
      const limpio = limpiarMotivo(motivo);
      const ahora = ctx.ahora();
      const nuevoId = siguienteSancion(est);
      const n: SancionInterna = {
        id: nuevoId, usuarioId: s.usuarioId, tipo: nueva.tipo, desde: s.desde, motivos: [...s.motivos], detalleUsuario: limpio.detalle,
        decidio: v.sesion.persona.clave, estado: "vigente", apelableHasta: s.apelableHasta, historial: [],
      };
      if (s.origen) n.origen = s.origen;
      if (nueva.tipo === "suspension") {
        n.dias = nueva.dias;
        n.hasta = masDias(s.desde, nueva.dias);
        if (ms(n.hasta) <= ms(ahora)) n.estado = "cumplida";
      }
      est.sanciones.set(nuevoId, n);
      s.estado = "reemplazada";
      s.reemplazadaPor = nuevoId;
      a.estado = "cambiada";
      a.respuesta = { quien: v.sesion.persona.clave, cuando: ahora, motivo: limpio, nueva };
      anotar(ctx, a.historial, {
        actor: { tipo: "persona", clave: v.sesion.persona.clave },
        accion: `Cambió la ${textoSancion(s)} por ${textoSancion(n)} (${nuevoId})`,
        objeto: a.id, antes: s.id, despues: nuevoId, motivo: `${limpio.codigo}: ${limpio.detalle}`, pantalla: "A15", usuario: s.usuarioId,
      });
      aplicarEstadoCuenta(ctx, est, s.usuarioId);
      return exito(
        { sancion: limpiarSancion(n) },
        `Apelación resuelta: la sanción cambió a ${textoSancion(n)}. ${aliasDe(ctx, s.usuarioId)} ya recibió tu respuesta. Queda en la bitácora.`,
      );
    },

    async levantarSancion(token, id, motivo) {
      if (id.startsWith("AP-")) {
        const x = apelacionAbierta(id as IdApelacion);
        if (!x.ok) return x.error;
        const { a, s } = x;
        const v = exigirLibre(token, s.tipo === "expulsion" ? "sanciones.expulsar" : "sanciones.decidir", a.responsable);
        if (!v.ok) return v;
        const sep = separacion(s, v.sesion);
        if (sep) return sep;
        const m = revisarMotivo(motivo, MOTIVOS_LEVANTAR_SANCION);
        if (m) return m;
        const deshacerHasta = levantar(s, v.sesion, limpiarMotivo(motivo), a);
        return exito(deshacerHasta ? { deshacerHasta } : {}, `${mayuscula(TEXTO_TIPO[s.tipo])} levantada. ${aliasDe(ctx, s.usuarioId)} ya recibió tu respuesta. Queda en la bitácora.`);
      }
      const s = est.sanciones.get(id as IdSancion);
      if (!s) return falla("no_encontrado", "No encontramos esa sanción.");
      if (s.estado !== "vigente" && s.estado !== "apelada") return falla("estado_invalido", "Esta sanción ya no está vigente.");
      if (s.tipo === "expulsion") {
        const v = exigirLibre(token, "sanciones.expulsar", s.responsable);
        if (!v.ok) return v;
        if (s.levantamiento && !s.levantamiento.segunda && !s.levantamiento.rechazo) {
          return falla("estado_invalido", "Ya hay un pedido para levantar esta expulsión esperando la segunda aprobación.");
        }
        const m = revisarMotivo(motivo, MOTIVOS_LEVANTAR_SANCION);
        if (m) return m;
        const limpio = limpiarMotivo(motivo);
        s.levantamiento = { accion: "levantar_expulsion", motivo: limpio, primera: { quien: v.sesion.persona.clave, cuando: ctx.ahora() } };
        anotar(ctx, s.historial, {
          actor: { tipo: "persona", clave: v.sesion.persona.clave }, accion: `Pidió levantar la expulsión (${s.id})`,
          objeto: s.id, motivo: `${limpio.codigo}: ${limpio.detalle}`, pantalla: "A15", usuario: s.usuarioId,
        });
        return exito({}, "Pediste levantar la expulsión. Tu aprobación queda como 1 de 2: falta la de otra persona con permiso. Queda en la bitácora.");
      }
      const v = exigirLibre(token, "sanciones.decidir", s.responsable);
      if (!v.ok) return v;
      const ap = s.apelacion ? est.apelaciones.get(s.apelacion) : undefined;
      const abierta = ap?.estado === "por_resolver" ? ap : undefined;
      if (abierta) {
        const sep = separacion(s, v.sesion);
        if (sep) return sep;
      }
      const m = revisarMotivo(motivo, MOTIVOS_LEVANTAR_SANCION);
      if (m) return m;
      const deshacerHasta = levantar(s, v.sesion, limpiarMotivo(motivo), abierta);
      return exito(deshacerHasta ? { deshacerHasta } : {}, `${mayuscula(TEXTO_TIPO[s.tipo])} levantada. Queda en la bitácora.`);
    },

    async deshacerLevantamientoSancion(token, id) {
      const v = ctx.exigir(token, "sanciones.decidir");
      if (!v.ok) return v;
      const d = est.deshacer.get(id);
      if (!d || d.quien !== v.sesion.persona.clave) return falla("estado_invalido", "Ya no se puede deshacer.");
      est.deshacer.delete(id);
      if (Date.now() > d.hasta) return falla("estado_invalido", "Pasaron los 10 segundos: ya no se puede deshacer.");
      d.restaurar();
      const s = est.sanciones.get(id);
      if (s) {
        anotar(ctx, s.historial, {
          actor: { tipo: "persona", clave: v.sesion.persona.clave }, accion: `Deshizo el levantamiento (${s.id})`,
          objeto: s.id, pantalla: "A15", usuario: s.usuarioId,
        });
        aplicarEstadoCuenta(ctx, est, s.usuarioId);
      }
      return exitoVacio("Listo: la sanción sigue vigente. Queda en la bitácora.");
    },

    async confirmarSegundaAprobacion(token, id, motivo) {
      const s = est.sanciones.get(id);
      if (!s) return falla("no_encontrado", "No encontramos esa sanción.");
      const d = doblePendiente(s);
      if (!d) return falla("estado_invalido", "No hay ninguna aprobación pendiente en esta sanción.");
      const v = exigirLibre(token, "sanciones.expulsar", s.responsable);
      if (!v.ok) return v;
      if (!puedeSegundaAprobacion(d, v.sesion.persona.clave)) {
        return falla("misma_persona", "Diste la primera aprobación. La segunda la tiene que dar otra persona con permiso.");
      }
      const m = revisarMotivo(motivo, d.accion === "expulsar_usuario" ? MOTIVOS_SANCION : MOTIVOS_LEVANTAR_SANCION);
      if (m) return m;
      const limpio = limpiarMotivo(motivo);
      const ahora = ctx.ahora();
      d.segunda = { quien: v.sesion.persona.clave, cuando: ahora };
      const alias = aliasDe(ctx, s.usuarioId);
      if (d.accion === "expulsar_usuario") {
        s.estado = "vigente";
        s.desde = ahora;
        s.apelableHasta = masDias(ahora, 15);
        anotar(ctx, s.historial, {
          actor: { tipo: "persona", clave: v.sesion.persona.clave }, accion: `Confirmó la expulsión (${s.id})`,
          objeto: s.id, detalle: "Aprobación 2 de 2", motivo: `${limpio.codigo}: ${limpio.detalle}`, pantalla: "A15", usuario: s.usuarioId,
        });
        aplicarEstadoCuenta(ctx, est, s.usuarioId);
        return exito({ sancion: limpiarSancion(s) }, `Expulsión confirmada. ${alias} ya no puede entrar. Queda en la bitácora.`);
      }
      s.estado = "levantada";
      s.levantada = { quien: v.sesion.persona.clave, cuando: ahora, motivo: d.motivo };
      anotar(ctx, s.historial, {
        actor: { tipo: "persona", clave: v.sesion.persona.clave }, accion: `Confirmó el levantamiento de la expulsión (${s.id})`,
        objeto: s.id, detalle: "Aprobación 2 de 2", motivo: `${limpio.codigo}: ${limpio.detalle}`, pantalla: "A15", usuario: s.usuarioId,
      });
      aplicarEstadoCuenta(ctx, est, s.usuarioId);
      return exito({ sancion: limpiarSancion(s) }, `Levantamiento confirmado. ${alias} recupera su cuenta ahora mismo. Queda en la bitácora.`);
    },

    async rechazarSegundaAprobacion(token, id, motivo) {
      const s = est.sanciones.get(id);
      if (!s) return falla("no_encontrado", "No encontramos esa sanción.");
      const d = doblePendiente(s);
      if (!d) return falla("estado_invalido", "No hay ninguna aprobación pendiente en esta sanción.");
      const v = exigirLibre(token, "sanciones.expulsar", s.responsable);
      if (!v.ok) return v;
      if (!puedeSegundaAprobacion(d, v.sesion.persona.clave)) {
        return falla("misma_persona", "Diste la primera aprobación. La segunda la tiene que dar otra persona con permiso.");
      }
      const m = revisarMotivo(motivo, MOTIVOS_RECHAZAR_EXPULSION);
      if (m) return m;
      const limpio = limpiarMotivo(motivo);
      d.rechazo = { quien: v.sesion.persona.clave, cuando: ctx.ahora(), motivo: limpio };
      if (d.accion === "expulsar_usuario") s.estado = "rechazada";
      anotar(ctx, s.historial, {
        actor: { tipo: "persona", clave: v.sesion.persona.clave },
        accion: d.accion === "expulsar_usuario" ? `Rechazó la expulsión (${s.id})` : `Rechazó levantar la expulsión (${s.id})`,
        objeto: s.id, motivo: `${limpio.codigo}: ${limpio.detalle}`, pantalla: "A15", usuario: s.usuarioId,
      });
      aplicarEstadoCuenta(ctx, est, s.usuarioId);
      const quien = persona(d.primera.quien).nombre;
      return exitoVacio(d.accion === "expulsar_usuario"
        ? `Expulsión rechazada. Vuelve a ${quien} con tu nota y la cuenta sale de la suspensión preventiva. Queda en la bitácora.`
        : `Levantamiento rechazado. Vuelve a ${quien} con tu nota. Queda en la bitácora.`);
    },
  };
}

/** La apelación sin los campos internos del ejemplo. */
function apelacionPublica(a: ApelacionInterna): Apelacion {
  const salida: Apelacion = {
    id: a.id, sancionId: a.sancionId, usuarioId: a.usuarioId, recibida: a.recibida, vence: a.vence, numero: a.numero,
    texto: a.texto, estado: a.estado,
  };
  if (a.respuesta) salida.respuesta = structuredClone(a.respuesta);
  return salida;
}

function mayuscula(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** La sanción sin los campos internos del ejemplo. */
export function limpiarSancion(s: SancionInterna): Sancion {
  const { responsable, sugerencia, historial, borrador, estadoPrevio, ...resto } = structuredClone(s);
  void responsable; void sugerencia; void historial; void borrador; void estadoPrevio;
  return resto;
}
