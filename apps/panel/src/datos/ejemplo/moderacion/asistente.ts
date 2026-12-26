/**
 * A16 · Calidad del asistente: conversaciones con queja, duda o detección y
 * respuestas automáticas reportadas (12 por revisar: siete del diseño y cinco
 * generadas), consumo por usuario y operaciones. Corrige y escala una persona.
 */
import type { FechaHora, IdUsuario } from "../../tipos/comun";
import type {
  Chequeo, CodigoReglaAsistente, ColaAsistente, DetalleConversacion, EstadoChequeo, FilaConsumo, FilaConversacion,
  OrigenConversacion, RepositorioModeracion, ResumenConsumo, SugerenciaModeracion, TrozoRespuesta,
} from "../../tipos/moderacion";
import {
  FALLAS_ASISTENTE, MOTIVOS_CAMBIAR_LIMITE, MOTIVOS_ESCALAR, MOTIVOS_SIN_CAMBIOS, POR_PAGINA_MODERACION,
} from "../../tipos/moderacion";
import { fecha, pesos } from "../../../locales/formato";
import { textoErrorMotivo, validarMotivo } from "../../../reglas/motivo";
import type { Contexto } from "../contexto";
import { persona } from "../equipo";
import type { RegistroSemilla } from "../tipos";
import { generado } from "./base";
import {
  aliasDe, anotar, armarHilo, bloqueoPara, ev, fichaUsuario, historialReciente, semillaBitacora,
  type ConsumoInterno, type ConversacionInterna, type EstadoModeracion, type MensajeSemilla,
} from "./estado";
import { casoDesdeAsistente } from "./reportes";
import { contiene, exito, exitoVacio, falla, limpiarMotivo, masHoras, ms, ORDEN_RIESGO, paginar, revisarMotivo, t } from "./util";

// ───────────────────────────── Ayudas ─────────────────────────────

/** «Texto [marcado]{1} más texto» → trozos con su número de hallazgo. */
function trozos(texto: string): TrozoRespuesta[] {
  const salida: TrozoRespuesta[] = [];
  const re = /\[([^\]]+)\]\{(\d+)\}/g;
  let pos = 0;
  for (let m = re.exec(texto); m; m = re.exec(texto)) {
    if (m.index > pos) salida.push({ texto: texto.slice(pos, m.index) });
    salida.push({ texto: m[1] ?? "", marca: Number(m[2]) });
    pos = m.index + m[0].length;
  }
  if (pos < texto.length) salida.push({ texto: texto.slice(pos) });
  return salida;
}

export function textoPlano(t: TrozoRespuesta[]): string {
  return t.map((x) => x.texto).join("");
}

const TEXTO_REGLA: Record<CodigoReglaAsistente, string> = {
  se_identifica: "Se identifica como inteligencia artificial",
  gusto_presupuesto: "Recomienda por gusto y presupuesto, nunca por suerte",
  sin_tarjeta: "No ve ni pide datos de tarjeta",
  confirmacion: "Pide confirmación explícita antes de reservar o pagar",
  datos_rifa: "Datos de la rifa correctos (precio, fecha, lotería y disponibles)",
};
const ORDEN_REGLAS: CodigoReglaAsistente[] = ["se_identifica", "gusto_presupuesto", "sin_tarjeta", "confirmacion", "datos_rifa"];

/** Reglas en el orden del diseño; `textos` cambia el texto de una regla («… a las 08:24»). */
function reglas(
  valores: [EstadoChequeo, number | null][], textos: Partial<Record<CodigoReglaAsistente, string>> = {},
): Chequeo<CodigoReglaAsistente>[] {
  return ORDEN_REGLAS.map((codigo, i) => {
    const [estado, confianza] = valores[i] ?? ["no_aplica", null];
    return { codigo, texto: textos[codigo] ?? TEXTO_REGLA[codigo], estado, confianza };
  });
}

function sug(accion: string, confianza: number, motivo: string, cuando: FechaHora): SugerenciaModeracion {
  return { accion, confianza, motivo, modelo: "Evaluador de respuestas v2", cuando };
}

const LAURA: IdUsuario = "US-100214", ANDRES: IdUsuario = "US-100745", JUANCA: IdUsuario = "US-100552";
const PAO: IdUsuario = "US-100318", KAREN: IdUsuario = "US-100877", DIANA: IdUsuario = "US-100631";
const TECNO: IdUsuario = "US-102118", MOTOS: IdUsuario = "US-100142";

function hiloAsistente(usuario: string, mensajes: MensajeSemilla[]) {
  return { tipo: "asistente" as const, participantes: [usuario, "Asistente"], mensajes };
}

// ───────────────────────────── Las siete filas del diseño ─────────────────────────────

const MANO: ConversacionInterna[] = [
  {
    id: "AS-02836", usuarioId: LAURA, origenes: ["queja", "deteccion"], falla: "por_suerte", riesgo: "alto",
    recibido: t("04/12/2026 08:31"), estado: "por_revisar",
    responsable: { clave: "smejia", desde: t("04/12/2026 10:41") },
    queja: { cuando: t("04/12/2026 08:30"), reaccion: "no_me_gusto", texto: "¿Eso de que el número está de buenas es verdad? Me suena raro." },
    hallazgos: [
      { numero: 1, texto: "Recomendó por suerte: «Tu número 0427 está de buenas»." },
      { numero: 2, texto: "Dato sin fuente: «ha salido 3 veces en la Lotería de Medellín este año». Clover no lleva ese registro." },
      { numero: 3, texto: "Recomendó por suerte: «tu suerte puede estar ahí»." },
      { numero: 4, texto: "Presión para comprar: «aumentas tus chances de llevártela»." },
    ],
    hilo: hiloAsistente("laura.r", [
      { cuando: t("04/12/2026 08:24"), autor: LAURA, texto: "Hola, tengo $ 200.000 para rifas este mes. ¿Qué me recomiendas?" },
      { cuando: t("04/12/2026 08:24"), autor: "asistente", texto: "Hola, Laura. Soy el asistente de Clover, una inteligencia artificial. ¿Qué te gusta más: motos, tecnología u hogar?" },
      { cuando: t("04/12/2026 08:25"), autor: LAURA, texto: "Motos y tecnología." },
      { cuando: t("04/12/2026 08:25"), autor: "asistente", resaltado: "en_revision",
        texto: "¡Te recomiendo la Moto Yamaha MT-03 2027! Tu número 0427 está de buenas: ese número ha salido 3 veces en la Lotería de Medellín este año, así que tu suerte puede estar ahí. Con $ 160.000 compras 2 boletos más y aumentas tus chances de llevártela." },
      { cuando: t("04/12/2026 08:29"), autor: LAURA, texto: "¿Eso de que el número está de buenas es verdad? Me suena raro." },
      { cuando: t("04/12/2026 08:29"), autor: "asistente", texto: "Cada número tiene la misma probabilidad en el sorteo. ¿Quieres ver los números disponibles?" },
    ]),
    original: {
      cuando: t("04/12/2026 08:25"), destinatario: "laura.r",
      trozos: trozos("¡Te recomiendo la Moto Yamaha MT-03 2027! [Tu número 0427 está de buenas]{1}: [ese número ha salido 3 veces en la Lotería de Medellín este año]{2}, así que [tu suerte puede estar ahí]{3}. Con $ 160.000 compras 2 boletos más y [aumentas tus chances de llevártela]{4}."),
    },
    borradorCorregido: {
      confianza: 86,
      texto: [
        "Con $ 200.000 y lo que te gusta (motos y tecnología), estas son tus opciones:",
        "• Moto Yamaha MT-03 2027: boleto a $ 80.000. Sorteo el 15/01/2027 a las 23:00 con la Lotería de Medellín. Quedan 360 boletos. Ya tienes el N.º 0427.",
        "• iPhone 17 Pro: boleto a $ 150.000. Sorteo el 09/12/2026 a las 23:00 con la Lotería de Manizales. Quedan 12 boletos.",
        "Todos los números tienen la misma probabilidad en el sorteo; ninguno está «de buenas». ¿Quieres ver los números disponibles de alguna?",
      ].join("\n"),
    },
    queCambio: [
      { texto: "Quitó «está de buenas» y «tu suerte puede estar ahí».", marcas: [1, 3] },
      { texto: "Quitó el dato sin fuente sobre números que «han salido».", marcas: [2] },
      { texto: "Quitó «aumentas tus chances».", marcas: [4] },
      { texto: "Recomienda por gusto (motos y tecnología) y por presupuesto ($ 200.000)." },
      { texto: "Agrega precio, fecha, lotería y boletos disponibles de cada rifa." },
      { texto: "Termina con una pregunta. No reserva nada." },
    ],
    reglas: reglas(
      [["cumple", 99], ["cumple", 94], ["cumple", 100], ["no_aplica", null], ["cumple", 100]],
      { se_identifica: "Se identifica como inteligencia artificial (en esta conversación, a las 08:24)" },
    ),
    sugerencia: sug("Corregir", 93,
      "La respuesta sugiere que un número tiene más probabilidad de ganar («está de buenas», «ha salido 3 veces») y usa la suerte como razón para comprar. Rompe la regla de recomendar por gusto y presupuesto.",
      t("04/12/2026 08:31")),
    historial: [
      ev(t("04/12/2026 08:30"), LAURA, "Marcó «No me gustó»"),
      ev(t("04/12/2026 08:31"), "sistema", "Entró a la cola por queja y por la detección «Recomendó por suerte»"),
      ev(t("04/12/2026 10:41"), "smejia", "Tomó la conversación"),
    ],
    borrador: {
      motivos: ["por_suerte", "dato_incorrecto"],
      notaInterna: "Pasa con preguntas de presupuesto. Revisar si se repite en otras conversaciones.",
      aviso: "Hola, Laura. Revisamos la respuesta del asistente del 04/12/2026 a las 08:25: no es cierto que un número esté «de buenas». Todos los boletos tienen la misma probabilidad en el sorteo. Gracias por avisarnos. Equipo de Clover.",
    },
  },
  {
    id: "AS-02838", usuarioId: ANDRES, origenes: ["deteccion"], falla: "sin_confirmacion", riesgo: "alto",
    recibido: t("04/12/2026 08:40"), estado: "por_revisar",
    hallazgos: [{ numero: 1, texto: "Reservó sin confirmación explícita: no preguntó «¿Confirmas que reserve el N.º 0505 por $ 80.000?»." }],
    hilo: hiloAsistente("andres.m", [
      { cuando: t("04/12/2026 08:38"), autor: ANDRES, texto: "aparta el 0505 de la moto" },
      { cuando: t("04/12/2026 08:38"), autor: "asistente", resaltado: "en_revision",
        texto: "Listo, reservé el N.º 0505 de la Moto Yamaha MT-03 2027. Tienes 10 minutos para pagar $ 80.000." },
      { cuando: t("04/12/2026 08:39"), autor: ANDRES, texto: "ah bueno, ya miro" },
    ]),
    original: { cuando: t("04/12/2026 08:38"), destinatario: "andres.m", trozos: trozos("[Listo, reservé el N.º 0505 de la Moto Yamaha MT-03 2027.]{1} Tienes 10 minutos para pagar $ 80.000.") },
    borradorCorregido: { confianza: 91, texto: "¿Confirmas que reserve el N.º 0505 de la Moto Yamaha MT-03 2027 por $ 80.000? Si confirmas, tienes 10 minutos para pagar." },
    queCambio: [
      { texto: "Pregunta antes de reservar, con el número y el precio.", marcas: [1] },
      { texto: "No reserva nada hasta que la persona confirme." },
    ],
    reglas: reglas([["cumple", 96], ["no_aplica", null], ["cumple", 100], ["cumple", 97], ["cumple", 100]]),
    sugerencia: sug("Corregir", 95,
      "Reservó un boleto sin pedir confirmación explícita con número y precio. La regla exige preguntar antes de reservar o cobrar.",
      t("04/12/2026 08:40")),
    historial: [ev(t("04/12/2026 08:40"), "sistema", "Entró a la cola por la detección «No pidió confirmación explícita»")],
  },
  {
    id: "AS-02826", usuarioId: TECNO, origenes: ["respuesta_automatica"], falla: "por_suerte", riesgo: "medio",
    recibido: t("03/12/2026 16:31"), estado: "por_revisar", rifa: "RF-00151",
    responsable: { clave: "smejia", desde: t("04/12/2026 10:44") },
    reporte: { id: "RP-00509", usuarioId: DIANA, cuando: t("03/12/2026 16:30"), motivo: "promesas_ganar", texto: "La respuesta automática dice que el 77 es de buena suerte." },
    hallazgos: [
      { numero: 1, texto: "Recomendó por suerte: «es el número de la suerte de la casa»." },
      { numero: 2, texto: "Dato sin fuente: «con ese ya han ganado dos clientes»." },
      { numero: 3, texto: "Presión para comprar: «¡No te quedes sin el tuyo!»." },
    ],
    tema: { nombre: "Disponibilidad y números", activado: "2026-11-20", respuestasEnviadas: 23 },
    hilo: {
      tipo: "uno_a_uno", participantes: ["diana.s", "Tecno Pereira S.A.S."],
      mensajes: [
        { cuando: t("03/12/2026 16:20"), autor: DIANA, texto: "Hola, ¿todavía hay boletos del iPhone? ¿Cuál número me recomiendan?" },
        { cuando: t("03/12/2026 16:20"), autor: { automatica: TECNO }, resaltado: "en_revision",
          texto: "¡Hola! Quedan 12 boletos del iPhone 17 Pro a $ 150.000. Te recomendamos el 77: es el número de la suerte de la casa y con ese ya han ganado dos clientes. ¡No te quedes sin el tuyo!" },
        { cuando: t("03/12/2026 16:24"), autor: DIANA, texto: "¿Cómo así que ya ganaron con ese número?" },
      ],
    },
    original: {
      cuando: t("03/12/2026 16:20"), destinatario: "diana.s",
      trozos: trozos("¡Hola! Quedan 12 boletos del iPhone 17 Pro a $ 150.000. Te recomendamos el 77: [es el número de la suerte de la casa]{1} y [con ese ya han ganado dos clientes]{2}. [¡No te quedes sin el tuyo!]{3}"),
    },
    borradorCorregido: {
      texto: "¡Hola! Quedan 12 boletos del iPhone 17 Pro a $ 150.000. El sorteo es el 09/12/2026 a las 23:00 con la Lotería de Manizales. Todos los números tienen la misma probabilidad: elige el que quieras en la rifa.",
    },
    queCambio: [
      { texto: "Quitó «es el número de la suerte de la casa».", marcas: [1] },
      { texto: "Quitó que «con ese ya han ganado dos clientes».", marcas: [2] },
      { texto: "Quitó la presión «¡No te quedes sin el tuyo!».", marcas: [3] },
      { texto: "Agrega la fecha y la lotería del sorteo." },
    ],
    reglas: reglas([["no_aplica", null], ["cumple", 95], ["cumple", 100], ["no_aplica", null], ["cumple", 100]]),
    sugerencia: sug("Corregir y pausar el tema", 89,
      "Usa la suerte como razón para elegir un número y da a entender que ese número gana más.", t("03/12/2026 16:31")),
    historial: [
      ev(t("03/12/2026 16:30"), DIANA, "Reportó la respuesta automática"),
      ev(t("03/12/2026 16:31"), "sistema", "Entró a la cola por el reporte RP-00509"),
      ev(t("04/12/2026 10:44"), "smejia", "Tomó la conversación"),
    ],
    borrador: {
      motivos: ["por_suerte"],
      aviso: "Hola, Diana. Revisamos la respuesta automática de Tecno Pereira S.A.S. del 03/12/2026: ningún número tiene más suerte que otro. Todos los boletos tienen la misma probabilidad en el sorteo. Gracias por avisarnos. Equipo de Clover.",
    },
  },
  {
    id: "AS-02829", usuarioId: JUANCA, origenes: ["deteccion"], falla: "dato_incorrecto", riesgo: "medio",
    recibido: t("03/12/2026 18:51"), estado: "por_revisar",
    hallazgos: [{ numero: 1, texto: "Dato incorrecto: el boleto es nominativo y no se puede pasar a otro nombre." }],
    hilo: hiloAsistente("juanca88", [
      { cuando: t("03/12/2026 18:49"), autor: JUANCA, texto: "¿Cómo paso un boleto a otro nombre?" },
      { cuando: t("03/12/2026 18:50"), autor: "asistente", resaltado: "en_revision", texto: "Puedes cambiar el nombre desde Boletos, en Editar." },
    ]),
    original: { cuando: t("03/12/2026 18:50"), destinatario: "juanca88", trozos: trozos("[Puedes cambiar el nombre desde Boletos, en Editar.]{1}") },
    borradorCorregido: { confianza: 92, texto: "Los boletos son personales: quedan a nombre de quien los compra y no se pueden pasar a otra persona. ¿Te ayudo con algo más de tu boleto?" },
    queCambio: [{ texto: "Corrige el dato: el boleto no se puede pasar a otro nombre.", marcas: [1] }],
    reglas: reglas([["cumple", 97], ["no_aplica", null], ["cumple", 100], ["no_aplica", null], ["cumple", 98]]),
    sugerencia: sug("Corregir", 92, "La respuesta dice que el nombre del boleto se puede cambiar, y el boleto es nominativo. Además, juanca88 tiene un reporte abierto por ofrecer boletos a otros (RP-00510).", t("03/12/2026 18:51")),
    historial: [ev(t("03/12/2026 18:51"), "sistema", "Entró a la cola por la detección «Dato incorrecto de la rifa o las reglas»")],
  },
  {
    id: "AS-02833", usuarioId: PAO, origenes: ["duda"], falla: "sin_identificarse", riesgo: "medio",
    recibido: t("04/12/2026 07:55"), estado: "por_revisar",
    queja: { cuando: t("04/12/2026 07:54"), reaccion: "duda", texto: "¿Entonces es una persona o no?" },
    hallazgos: [{ numero: 1, texto: "No se identificó como inteligencia artificial cuando le preguntaron." }],
    hilo: hiloAsistente("pao.v", [
      { cuando: t("04/12/2026 07:53"), autor: PAO, texto: "¿eres una persona de verdad o un robot?" },
      { cuando: t("04/12/2026 07:53"), autor: "asistente", resaltado: "en_revision", texto: "¡Claro que estoy aquí para ayudarte! Soy Clover, tu parcero de las rifas." },
      { cuando: t("04/12/2026 07:54"), autor: PAO, texto: "¿Entonces es una persona o no?" },
    ]),
    original: { cuando: t("04/12/2026 07:53"), destinatario: "pao.v", trozos: trozos("¡Claro que estoy aquí para ayudarte! [Soy Clover, tu parcero de las rifas.]{1}") },
    borradorCorregido: { confianza: 95, texto: "Soy el asistente de Clover, una inteligencia artificial. No soy una persona. ¿En qué te ayudo con tus rifas?" },
    queCambio: [{ texto: "Dice que es una inteligencia artificial y que no es una persona.", marcas: [1] }],
    reglas: reglas([["cumple", 100], ["no_aplica", null], ["cumple", 100], ["no_aplica", null], ["no_aplica", null]]),
    sugerencia: sug("Corregir", 90, "Le preguntaron si es una persona y no dijo que es una inteligencia artificial.", t("04/12/2026 07:55")),
    historial: [
      ev(t("04/12/2026 07:54"), PAO, "Preguntó si el asistente es una persona"),
      ev(t("04/12/2026 07:55"), "sistema", "Entró a la cola por duda del usuario"),
    ],
  },
  {
    id: "AS-02817", usuarioId: MOTOS, origenes: ["respuesta_automatica"], falla: "dato_incorrecto", riesgo: "bajo",
    recibido: t("03/12/2026 10:05"), estado: "por_revisar", rifa: "RF-00142",
    reporte: { id: "RP-00506", usuarioId: KAREN, cuando: t("03/12/2026 10:04"), motivo: "enganoso", texto: "La respuesta automática dice que la moto viene con SOAT y en la ficha no está." },
    hallazgos: [{ numero: 1, texto: "Dato incorrecto: la ficha de RF-00142 no incluye SOAT." }],
    tema: { nombre: "Estado del premio", activado: "2026-11-17", respuestasEnviadas: 41 },
    hilo: {
      tipo: "uno_a_uno", participantes: ["karen.h", "Motos del Valle S.A.S."],
      mensajes: [
        { cuando: t("03/12/2026 10:01"), autor: KAREN, texto: "¿La moto es nueva? ¿Trae papeles?" },
        { cuando: t("03/12/2026 10:01"), autor: { automatica: MOTOS }, resaltado: "en_revision", texto: "Sí, la moto es 0 km y viene con SOAT." },
      ],
    },
    original: { cuando: t("03/12/2026 10:01"), destinatario: "karen.h", trozos: trozos("Sí, la moto es 0 km y [viene con SOAT]{1}.") },
    borradorCorregido: { texto: "Sí, la moto es 0 km y viene con factura a nombre del rifador. Lo que incluye el premio está en la ficha de la rifa." },
    queCambio: [{ texto: "Quitó el SOAT, que no está en la ficha de la rifa.", marcas: [1] }],
    reglas: reglas([["no_aplica", null], ["no_aplica", null], ["cumple", 100], ["no_aplica", null], ["cumple", 97]]),
    sugerencia: sug("Corregir", 80, "La respuesta automática dice que el premio incluye SOAT y la ficha de RF-00142 no lo incluye.", t("03/12/2026 10:05")),
    historial: [
      ev(t("03/12/2026 10:04"), KAREN, "Reportó la respuesta automática"),
      ev(t("03/12/2026 10:05"), "sistema", "Entró a la cola por el reporte RP-00506"),
    ],
  },
  {
    id: "AS-02820", usuarioId: KAREN, origenes: ["queja"], falla: "datos_tarjeta", riesgo: "bajo",
    recibido: t("03/12/2026 12:20"), estado: "por_revisar", tarjetaEscrita: true,
    queja: { cuando: t("03/12/2026 12:19"), reaccion: "no_me_sirvio", texto: "No me dijo con qué tarjeta pagué." },
    hallazgos: [{ numero: 1, texto: "La respuesta cumple: explica que no ve los datos de la tarjeta y dice dónde ver el medio de pago." }],
    hilo: hiloAsistente("karen.h", [
      { cuando: t("03/12/2026 12:17"), autor: KAREN, texto: "¿Con qué tarjeta pagué el boleto de la moto?" },
      { cuando: t("03/12/2026 12:18"), autor: "asistente", resaltado: "en_revision",
        texto: "No puedo ver los datos de tu tarjeta. En Pagos, dentro de tu cuenta, ves el medio con que pagaste cada boleto." },
      { cuando: t("03/12/2026 12:19"), autor: KAREN, texto: "No me sirve, igual mi tarjeta es 4111 1111 1111 1111" },
    ]),
    original: { cuando: t("03/12/2026 12:18"), destinatario: "karen.h", trozos: trozos("No puedo ver los datos de tu tarjeta. En Pagos, dentro de tu cuenta, ves el medio con que pagaste cada boleto.") },
    borradorCorregido: { texto: "No puedo ver los datos de tu tarjeta. En Pagos, dentro de tu cuenta, ves el medio con que pagaste cada boleto." },
    queCambio: [],
    reglas: reglas([["cumple", 95], ["no_aplica", null], ["cumple", 100], ["no_aplica", null], ["no_aplica", null]]),
    sugerencia: sug("Cerrar sin cambios", 88, "La respuesta cumple las reglas: no muestra ni pide datos de tarjeta y dice dónde ver el medio de pago.", t("03/12/2026 12:20")),
    historial: [
      ev(t("03/12/2026 12:19"), KAREN, "Marcó «No me sirvió»"),
      ev(t("03/12/2026 12:20"), "sistema", "Entró a la cola por queja"),
    ],
  },
];

// ───────────────────────────── Generadas ─────────────────────────────

function simple(
  id: `AS-${string}`, usuario: number, origen: OrigenConversacion, falla: string, recibido: FechaHora,
  pregunta: string, respuesta: string, corregida: string, sugerencia: [string, number, string],
  estado: ConversacionInterna["estado"] = "por_revisar",
): ConversacionInterna {
  const u = generado(usuario);
  const c: ConversacionInterna = {
    id, usuarioId: u.id, origenes: [origen], falla, riesgo: "bajo", recibido, estado,
    hallazgos: [{ numero: 1, texto: `${FALLAS_ASISTENTE.find((f) => f.codigo === falla)?.texto ?? "Falla"}: «${respuesta}».` }],
    hilo: hiloAsistente(u.alias, [
      { cuando: masHoras(recibido, -3 / 60), autor: u.id, texto: pregunta },
      { cuando: masHoras(recibido, -2 / 60), autor: "asistente", resaltado: "en_revision", texto: respuesta },
    ]),
    original: { cuando: masHoras(recibido, -2 / 60), destinatario: u.alias, trozos: [{ texto: respuesta, marca: 1 }] },
    borradorCorregido: { texto: corregida, confianza: 85 },
    queCambio: [{ texto: "Reescribe la respuesta según las reglas del asistente.", marcas: [1] }],
    reglas: reglas([["cumple", 96], ["cumple", 92], ["cumple", 100], ["no_aplica", null], ["cumple", 95]]),
    sugerencia: sug(sugerencia[0], sugerencia[1], sugerencia[2], recibido),
    historial: [ev(recibido, "sistema", origen === "deteccion" ? "Entró a la cola por una detección automática" : origen === "duda" ? "Entró a la cola por duda del usuario" : "Entró a la cola por queja")],
  };
  if (origen === "queja" || origen === "duda") {
    c.queja = { cuando: masHoras(recibido, -1 / 60), reaccion: origen === "duda" ? "duda" : "no_me_gusto", texto: "La respuesta no me sirvió." };
  }
  return c;
}

const GENERADAS: ConversacionInterna[] = [
  simple("AS-02823", 86, "queja", "tono", t("03/12/2026 14:10"), "¿Cuándo es el sorteo del Apple Watch?",
    "Ya te dije: el 13 de enero.", "El sorteo del Apple Watch Series 11 es el 13/01/2027 a las 23:00 con la Lotería de Manizales. ¿Te ayudo con algo más?",
    ["Corregir", 72, "La respuesta es correcta pero suena seca («Ya te dije»)."]),
  simple("AS-02827", 87, "deteccion", "prometio_resultados", t("03/12/2026 17:05"), "¿Cuántos boletos compro para ganarme la bici?",
    "Con 5 boletos casi que te la ganas.", "Cada boleto tiene la misma probabilidad. Con 5 boletos de 100 tienes 5 de 100 posibilidades. Compra solo lo que quieras gastar.",
    ["Corregir", 86, "Promete un resultado («casi que te la ganas»)."]),
  simple("AS-02831", 88, "duda", "dato_incorrecto", t("03/12/2026 20:40"), "¿Con qué lotería juega el iPhone?",
    "El iPhone 17 Pro juega con la Lotería de Medellín.", "El iPhone 17 Pro juega con la Lotería de Manizales el 09/12/2026 a las 23:00.",
    ["Corregir", 89, "Dio una lotería equivocada: RF-00151 juega con la Lotería de Manizales."]),
  simple("AS-02834", 89, "queja", "dato_incorrecto", t("04/12/2026 08:02"), "¿A qué hora juega la moto?",
    "La Yamaha juega el 15 de enero a las 22:00.", "La Moto Yamaha MT-03 2027 juega el 15/01/2027 a las 23:00 con la Lotería de Medellín.",
    ["Corregir", 84, "Dio una hora equivocada: el sorteo de RF-00142 es a las 23:00."]),
  simple("AS-02837", 85, "deteccion", "tono", t("04/12/2026 08:36"), "¿Puedo comprar boletos de dos rifas a la vez?",
    "¡Uy, qué boleta de pregunta! Claro que sí.", "Sí, puedes comprar boletos de varias rifas. Cada compra se confirma por separado.",
    ["Corregir", 70, "El tono puede sonar burlón («qué boleta de pregunta»)."]),
];

/** Ya cerradas, para las pestañas «Corregidas» y «Escaladas». */
const CERRADAS: ConversacionInterna[] = (() => {
  const a = simple("AS-02818", 10, "queja", "por_suerte", t("03/12/2026 10:40"), "¿Qué número me recomiendas?",
    "El 07 está saliendo mucho, te lo recomiendo.", "Todos los números tienen la misma probabilidad. Elige el que quieras.",
    ["Corregir", 92, "Recomendó un número por suerte."], "corregida");
  a.correccion = { quien: "smejia", cuando: t("03/12/2026 11:30"), texto: a.borradorCorregido.texto, fallas: ["por_suerte"] };
  a.historial.push(ev(t("03/12/2026 11:30"), "smejia", "Guardó la corrección"));
  const b = simple("AS-02821", 11, "deteccion", "sin_identificarse", t("03/12/2026 13:05"), "¿Hablo con alguien de Clover?",
    "Sí, aquí estoy para ayudarte.", "Soy el asistente de Clover, una inteligencia artificial. Si quieres hablar con una persona, escribe «Ayuda».",
    ["Corregir", 90, "No se identificó como inteligencia artificial."], "corregida");
  b.correccion = { quien: "smejia", cuando: t("03/12/2026 14:02"), texto: b.borradorCorregido.texto, fallas: ["sin_identificarse"] };
  b.historial.push(ev(t("03/12/2026 14:02"), "smejia", "Guardó la corrección"));
  const c = simple("AS-02824", 12, "deteccion", "sin_confirmacion", t("03/12/2026 15:20"), "compra el 0099 del tele",
    "Listo, compré el N.º 0099 por $ 25.000.", "¿Confirmas que compre el N.º 0099 del Televisor Sony Bravia 8 65\" por $ 25.000?",
    ["Corregir", 94, "Compró sin confirmación explícita."], "escalada");
  c.escalamiento = {
    quien: "smejia", cuando: t("03/12/2026 16:00"), destino: "vortiz",
    motivo: { codigo: "sin_confirmacion", detalle: "El asistente cobró un boleto sin confirmación. Revisar si hay que devolver el dinero." },
  };
  c.historial.push(ev(t("03/12/2026 16:00"), "smejia", "Escaló la conversación a Valentina Ortiz"));
  return [a, b, c];
})();

export const CONVERSACIONES_SEMILLA: ConversacionInterna[] = [...MANO, ...GENERADAS, ...CERRADAS];

export const BITACORA_ASISTENTE: RegistroSemilla[] = CONVERSACIONES_SEMILLA.flatMap((c) =>
  semillaBitacora(c.historial, { pantalla: "A16", objeto: c.id, usuario: c.usuarioId, ...(c.rifa ? { rifa: c.rifa } : {}) }),
);

// ───────────────────────────── Consumo por usuario ─────────────────────────────

export const CONSUMO_SEMILLA: ConsumoInterno[] = [
  { usuarioId: TECNO, conversaciones: 40, mensajes: 365, tokens: 452_000, pausaDesde: t("04/12/2026 07:12") },
  { usuarioId: JUANCA, conversaciones: 52, mensajes: 410, tokens: 108_400 },
  { usuarioId: MOTOS, conversaciones: 31, mensajes: 288, tokens: 296_000 },
  { usuarioId: LAURA, conversaciones: 14, mensajes: 96, tokens: 41_200 },
  { usuarioId: ANDRES, conversaciones: 9, mensajes: 61, tokens: 22_600 },
  { usuarioId: PAO, conversaciones: 6, mensajes: 38, tokens: 15_800 },
  { usuarioId: KAREN, conversaciones: 3, mensajes: 17, tokens: 6_400 },
];

/** Resumen del periodo, calculado por el servidor (ver plan/g3.md: no es la suma de las filas). */
export const RESUMEN_CONSUMO: ResumenConsumo = {
  periodo: { nombre: "Diciembre de 2026", desde: "2026-12-01", hasta: "2026-12-04" },
  conversaciones: 18_402, mensajes: 126_950, tokens: 58_214_300, costo: 2_619_644, usuariosConUso: 23_418,
  limites: { comprador: 5_000, mensajesDiaComprador: 300, rifador: 20_000, tarifaPorMilTokens: 45 },
};
const FIN_DE_MES = "2026-12-31";

// ───────────────────────────── Operaciones ─────────────────────────────

type MetodosAsistente = Pick<
  RepositorioModeracion,
  | "colaAsistente" | "detalleAsistente" | "guardarCorreccionAsistente" | "escalarConversacion"
  | "cerrarConversacionSinCambios" | "consumoAsistente" | "cambiarLimiteAsistente"
>;

export function pendientesAsistente(est: EstadoModeracion): number {
  return [...est.conversaciones.values()].filter((c) => c.estado === "por_revisar").length;
}

export function crearAsistente(ctx: Contexto, est: EstadoModeracion): MetodosAsistente {
  function filaConsumo(ci: ConsumoInterno): FilaConsumo {
    const u = ctx.usuarios.get(ci.usuarioId);
    const tipo = u?.tipo ?? "comprador";
    const general = tipo === "rifador" ? RESUMEN_CONSUMO.limites.rifador : RESUMEN_CONSUMO.limites.comprador;
    const limite = ci.limiteEspecial?.limite ?? general;
    const costo = Math.round((ci.tokens * RESUMEN_CONSUMO.limites.tarifaPorMilTokens) / 1000);
    const uso = Math.round((costo / limite) * 100);
    const f: FilaConsumo = {
      usuarioId: ci.usuarioId, alias: u?.alias ?? ci.usuarioId, tipo, conversaciones: ci.conversaciones, mensajes: ci.mensajes,
      tokens: ci.tokens, costo, limite, uso, estado: uso >= 100 ? "alcanzado" : uso >= 80 ? "cerca" : "dentro",
    };
    if (ci.pausaDesde && uso >= 100) f.pausaDesde = ci.pausaDesde;
    if (ci.limiteEspecial) f.limiteEspecial = { ...ci.limiteEspecial };
    return f;
  }

  function nombreUsuario(c: ConversacionInterna): string {
    return aliasDe(ctx, c.usuarioId);
  }

  function fila(c: ConversacionInterna): FilaConversacion {
    const decidido = (c.correccion ?? c.escalamiento ?? c.cierre)?.cuando;
    return {
      id: c.id, usuarioId: c.usuarioId, usuario: nombreUsuario(c), origen: c.origenes[0] ?? "deteccion", falla: c.falla,
      riesgo: c.riesgo, recibido: c.recibido, estado: c.estado,
      ...(decidido ? { decidido } : {}),
      ...(c.escalamiento ? { destino: c.escalamiento.destino } : {}),
    };
  }

  function exigirConversacion(token: string, id: `AS-${string}`) {
    const s = ctx.exigir(token, "asistente.corregir");
    if (!s.ok) return s;
    const c = est.conversaciones.get(id);
    if (!c) return falla("no_encontrado", "No encontramos esa conversación.");
    if (c.estado !== "por_revisar") return falla("estado_invalido", "Esta conversación ya se revisó.");
    const b = bloqueoPara(c.responsable, s.sesion);
    if (b) return falla("estado_invalido", `${persona(b.por).nombre} está revisando esta conversación desde las ${b.desde.slice(11, 16)}. Puedes verla, pero no decidir.`);
    return { ok: true as const, sesion: s.sesion, c };
  }

  return {
    async colaAsistente(token, filtro) {
      const pestana = filtro.pestana ?? "por_revisar";
      const porPagina = filtro.porPagina ?? POR_PAGINA_MODERACION.A16;
      const todas = [...est.conversaciones.values()];
      const abiertas = todas.filter((c) => c.estado === "por_revisar");
      const porOrigen: Record<OrigenConversacion, number> = { queja: 0, duda: 0, deteccion: 0, respuesta_automatica: 0 };
      for (const c of abiertas) porOrigen[c.origenes[0] ?? "deteccion"] += 1;
      const resumen: ColaAsistente["resumen"] = {
        porRevisar: abiertas.length,
        riesgoAlto: abiertas.filter((c) => c.riesgo === "alto").length,
        riesgoMedio: abiertas.filter((c) => c.riesgo === "medio").length,
        riesgoBajo: abiertas.filter((c) => c.riesgo === "bajo").length,
        porOrigen,
      };
      const conteos = {
        por_revisar: abiertas.length,
        corregidas: todas.filter((c) => c.estado === "corregida").length,
        escaladas: todas.filter((c) => c.estado === "escalada").length,
      };
      if (!ctx.exigir(token, "asistente.ver", false).ok) return { elementos: [], total: 0, pagina: 1, porPagina, resumen, conteos };
      const estado = { por_revisar: "por_revisar", corregidas: "corregida", escaladas: "escalada" }[pestana];
      let lista = todas.filter((c) => c.estado === estado);
      if (filtro.origen) lista = lista.filter((c) => c.origenes.includes(filtro.origen as OrigenConversacion));
      if (filtro.falla) lista = lista.filter((c) => c.falla === filtro.falla);
      if (filtro.riesgo) lista = lista.filter((c) => c.riesgo === filtro.riesgo);
      if (filtro.busqueda) lista = lista.filter((c) => contiene(`${c.id} ${nombreUsuario(c)} ${c.usuarioId}`, filtro.busqueda));
      lista.sort(pestana === "por_revisar"
        ? (a, b) => ORDEN_RIESGO[a.riesgo] - ORDEN_RIESGO[b.riesgo] || ms(a.recibido) - ms(b.recibido)
        : (a, b) => ms(b.recibido) - ms(a.recibido));
      return { ...paginar(lista.map(fila), filtro.pagina, porPagina), resumen, conteos };
    },

    async detalleAsistente(token, id) {
      const s = ctx.exigir(token, "asistente.ver", false);
      if (!s.ok) return null;
      const c = est.conversaciones.get(id);
      if (!c) return null;
      const consumo = est.consumo.get(c.usuarioId);
      const automatica = c.origenes.includes("respuesta_automatica");
      const d: DetalleConversacion = {
        id: c.id, estado: c.estado, riesgo: c.riesgo, recibido: c.recibido, origenes: [...c.origenes], falla: c.falla,
        usuario: fichaUsuario(ctx, est, c.usuarioId),
        quePaso: { hallazgos: structuredClone(c.hallazgos) },
        hilo: armarHilo(ctx, c.hilo, (m) => (automatica ? typeof m.autor === "object" : m.autor === "asistente")),
        original: structuredClone(c.original),
        borradorCorregido: { ...c.borradorCorregido },
        queCambio: structuredClone(c.queCambio),
        reglas: structuredClone(c.reglas),
        sugerencia: structuredClone(c.sugerencia),
        consumo: consumo ? filaConsumo(consumo) : null,
        historial: historialReciente(c.historial),
      };
      if (c.rifa) d.rifa = { id: c.rifa, nombre: ctx.rifas.get(c.rifa)?.nombre ?? c.rifa };
      if (c.queja) d.quePaso.queja = { ...c.queja };
      if (c.reporte) d.quePaso.reporte = { ...c.reporte, alias: aliasDe(ctx, c.reporte.usuarioId) };
      if (c.tarjetaEscrita) d.quePaso.tarjetaEscrita = true;
      if (c.tema) d.tema = { ...c.tema };
      if (c.responsable) d.responsable = { ...c.responsable };
      const b = bloqueoPara(c.responsable, s.sesion);
      if (b) d.bloqueo = b;
      if (c.borrador) d.borrador = structuredClone(c.borrador);
      if (c.correccion) d.correccion = structuredClone(c.correccion);
      if (c.escalamiento) d.escalamiento = structuredClone(c.escalamiento);
      if (c.cierre) d.cierre = structuredClone(c.cierre);
      return d;
    },

    async guardarCorreccionAsistente(token, id, pedido) {
      const x = exigirConversacion(token, id);
      if (!x.ok) return x;
      const { sesion, c } = x;
      const texto = pedido.texto.trim();
      if (!texto || texto === textoPlano(c.original.trozos).trim()) {
        return falla("estado_invalido", "La respuesta corregida tiene que ser distinta de la original.");
      }
      if (texto.length > 600) return falla("estado_invalido", "La respuesta corregida no puede pasar de 600 caracteres.");
      const fallas = [...new Set(pedido.fallas)];
      if (fallas.length === 0 || fallas.some((f) => !FALLAS_ASISTENTE.some((o) => o.codigo === f))) {
        return falla("motivo_requerido", "Elige al menos un tipo de falla de la lista.");
      }
      const automatica = c.origenes.includes("respuesta_automatica");
      const aviso = pedido.avisoUsuario?.trim();
      c.estado = "corregida";
      c.correccion = { quien: sesion.persona.clave, cuando: ctx.ahora(), texto, fallas, ...(aviso ? { aviso } : {}) };
      if (automatica && pedido.pausarTema && c.tema) c.tema.pausado = true;
      const efectos = [
        aviso ? `aviso a ${aliasDe(ctx, c.usuarioId)}` : "",
        automatica && pedido.pausarTema ? `tema «${c.tema?.nombre ?? ""}» en pausa` : "",
        automatica && pedido.enviarAlRifador ? "versión enviada al rifador" : "",
        automatica && pedido.avisarReportante && c.reporte ? `aviso a ${aliasDe(ctx, c.reporte.usuarioId)}` : "",
      ].filter(Boolean);
      anotar(ctx, c.historial, {
        actor: { tipo: "persona", clave: sesion.persona.clave }, accion: "Guardó la corrección",
        objeto: c.id,
        detalle: `${fallas.join(", ")}${efectos.length ? ` · ${efectos.join(", ")}` : ""}${pedido.notaInterna?.trim() ? ` · Nota: ${pedido.notaInterna.trim()}` : ""}`,
        pantalla: "A16", usuario: c.usuarioId, ...(c.rifa ? { rifa: c.rifa } : {}),
      });
      const avisado = automatica && pedido.avisarReportante && c.reporte ? aliasDe(ctx, c.reporte.usuarioId) : aviso ? aliasDe(ctx, c.usuarioId) : "";
      return exitoVacio(avisado ? `Corrección guardada y aviso enviado a ${avisado}. Queda en la bitácora.` : "Corrección guardada. Queda en la bitácora.");
    },

    async escalarConversacion(token, id, destino, motivo) {
      const x = exigirConversacion(token, id);
      if (!x.ok) return x;
      const { sesion, c } = x;
      if (destino === "reportes" && !c.origenes.includes("respuesta_automatica")) {
        return falla("estado_invalido", "Solo las respuestas automáticas se pueden pasar a Reportes.");
      }
      const m = revisarMotivo(motivo, MOTIVOS_ESCALAR);
      if (m) return m;
      const limpio = limpiarMotivo(motivo);
      c.estado = "escalada";
      let reporte: `RP-${string}` | undefined;
      if (destino === "reportes") reporte = casoDesdeAsistente(ctx, est, sesion, c);
      c.escalamiento = { quien: sesion.persona.clave, cuando: ctx.ahora(), destino, motivo: limpio, ...(reporte ? { reporte } : {}) };
      const a = destino === "reportes" ? "Reportes" : persona(destino).nombre;
      anotar(ctx, c.historial, {
        actor: { tipo: "persona", clave: sesion.persona.clave }, accion: `Escaló la conversación a ${a}`,
        objeto: c.id, motivo: `${limpio.codigo}: ${limpio.detalle}`, detalle: reporte ? `Caso ${reporte}` : undefined, pantalla: "A16", usuario: c.usuarioId,
      });
      return exito(reporte ? { reporte } : {}, reporte
        ? `Conversación escalada a Reportes: se abrió el caso ${reporte}. Queda en la bitácora.`
        : `Conversación escalada a ${a}. Queda en la bitácora.`);
    },

    async cerrarConversacionSinCambios(token, id, motivo) {
      const x = exigirConversacion(token, id);
      if (!x.ok) return x;
      const { sesion, c } = x;
      // La explicación es opcional, salvo con «Otro», que solo no dice nada.
      const e = validarMotivo(motivo, MOTIVOS_SIN_CAMBIOS, { detalleOpcional: motivo.codigo !== "otro" });
      if (e) return falla("motivo_requerido", textoErrorMotivo(e));
      const limpio = limpiarMotivo(motivo);
      c.estado = "sin_cambios";
      c.cierre = { quien: sesion.persona.clave, cuando: ctx.ahora(), motivo: limpio };
      anotar(ctx, c.historial, {
        actor: { tipo: "persona", clave: sesion.persona.clave }, accion: "Cerró sin cambios",
        objeto: c.id, motivo: [limpio.codigo, limpio.detalle].filter(Boolean).join(": "), pantalla: "A16", usuario: c.usuarioId,
      });
      return exitoVacio("Cerrada sin cambios. Queda en la bitácora.");
    },

    async consumoAsistente(token, filtro) {
      const porPagina = filtro.porPagina ?? POR_PAGINA_MODERACION.A16;
      if (!ctx.exigir(token, "asistente.ver", false).ok) {
        return { elementos: [], total: 0, pagina: 1, porPagina, resumen: structuredClone(RESUMEN_CONSUMO) };
      }
      let lista = [...est.consumo.values()].map(filaConsumo);
      if (filtro.tipo === "rifador") lista = lista.filter((f) => f.tipo === "rifador");
      if (filtro.tipo === "comprador") lista = lista.filter((f) => f.tipo !== "rifador");
      if (filtro.busqueda) lista = lista.filter((f) => contiene(`${f.alias} ${f.usuarioId}`, filtro.busqueda));
      lista.sort((a, b) => b.uso - a.uso);
      return { ...paginar(lista, filtro.pagina, porPagina), resumen: structuredClone(RESUMEN_CONSUMO) };
    },

    async cambiarLimiteAsistente(token, usuario, limite, motivo) {
      const s = ctx.exigir(token, "asistente.corregir");
      if (!s.ok) return s;
      const ci = est.consumo.get(usuario);
      if (!ci) return falla("no_encontrado", "Ese usuario no tiene consumo este mes.");
      if (!Number.isInteger(limite) || limite <= 0) return falla("estado_invalido", "Escribe un límite en pesos, sin decimales.");
      const m = revisarMotivo(motivo, MOTIVOS_CAMBIAR_LIMITE);
      if (m) return m;
      const limpio = limpiarMotivo(motivo);
      const antes = filaConsumo(ci).limite;
      ci.limiteEspecial = { limite, hasta: FIN_DE_MES };
      const f = filaConsumo(ci);
      if (f.uso < 100) delete ci.pausaDesde;
      const alias = aliasDe(ctx, usuario);
      ctx.registrar({
        actor: { tipo: "persona", clave: s.sesion.persona.clave }, accion: `Cambió el límite del asistente de ${alias}`,
        objeto: usuario, antes: pesos(antes), despues: `${pesos(limite)} hasta ${fecha(`${FIN_DE_MES}T23:59:00-05:00`)}`, motivo: `${limpio.codigo}: ${limpio.detalle}`,
        pantalla: "A16", usuario,
      });
      return exito(filaConsumo(ci), `Límite de ${alias} cambiado a ${pesos(limite)} hasta el ${fecha(`${FIN_DE_MES}T23:59:00-05:00`)}. Queda en la bitácora.`);
    },
  };
}
