/**
 * A13 · Moderación de videos: semillas (las ocho filas del diseño, el detalle de
 * VD-00314 tal cual y 29 videos de riesgo bajo generados para llegar a 37) y operaciones.
 */
import type { FechaHora, IdRifa, IdUsuario, IdVideo } from "../../tipos/comun";
import type {
  Chequeo, CodigoChequeoVideo, ColaVideos, DetalleVideo, EstadoChequeo, EtiquetaHallazgo, FilaVideo, LineaTranscripcion,
  MotivoModeracion, PestanaVideos, RepositorioModeracion, SugerenciaModeracion, TextoEnPantalla,
} from "../../tipos/moderacion";
import { CHEQUEOS_VIDEO, MOTIVOS_APROBAR_CON_FALLA, MOTIVOS_RECHAZO_VIDEO, POR_PAGINA_MODERACION } from "../../tipos/moderacion";
import { AHORA_HISTORIA, type Contexto } from "../contexto";
import { persona } from "../equipo";
import type { RegistroSemilla } from "../tipos";
import { EXTRA_RIFAS, RIFADORES_VIDEO, RIFAS_MODERACION } from "./base";
import { RIFAS_COMUNES } from "../rifas";
import {
  anotar, bloqueoPara, ev, historialReciente, semillaBitacora, type EstadoModeracion, type VideoInterno,
} from "./estado";
import {
  contiene, deMs, exito, exitoVacio, falla, id5, iniciales, limpiarMotivo, masDias, masHoras, ms, ORDEN_RIESGO,
  paginar, revisarMotivo, t,
} from "./util";

// ───────────────────────────── Ayudas para escribir las semillas ─────────────────────────────

function seg(mmss: string): number {
  const [m = "0", s = "0"] = mmss.split(":");
  return Number(m) * 60 + Number(s);
}

/** Línea de transcripción; lo que va entre ** ** es el hallazgo subrayado. */
function linea(inicio: string, texto: string, etiqueta?: EtiquetaHallazgo): LineaTranscripcion {
  const trozos = texto.split("**").map((x, i) => (i % 2 ? { texto: x, hallazgo: true } : { texto: x })).filter((x) => x.texto);
  const l: LineaTranscripcion = { inicio: seg(inicio), trozos };
  if (etiqueta) l.etiqueta = etiqueta;
  return l;
}

function pantalla(rango: string, texto: string, etiqueta?: EtiquetaHallazgo): TextoEnPantalla {
  const [a = "00:00", b = "00:00"] = rango.split("–");
  const p: TextoEnPantalla = { inicio: seg(a), fin: seg(b), texto };
  if (etiqueta) p.etiqueta = etiqueta;
  return p;
}

type FilaChequeo = [EstadoChequeo, string, number | null];

function chequeos(...filas: FilaChequeo[]): Chequeo<CodigoChequeoVideo>[] {
  return CHEQUEOS_VIDEO.map((c, i) => {
    const [estado, evidencia, confianza] = filas[i] ?? ["cumple", "", null];
    return { codigo: c.codigo, texto: c.texto, estado, evidencia, confianza };
  });
}

const RIFAS = new Map<IdRifa, (typeof RIFAS_MODERACION)[number]>([...RIFAS_COMUNES, ...RIFAS_MODERACION].map((r) => [r.id, r]));
function rifadorDe(rifa: IdRifa): IdUsuario {
  const r = RIFAS.get(rifa);
  if (!r) throw new Error(`Rifa desconocida en videos: ${rifa}`);
  return r.rifadorId;
}

function sembrados(v: Omit<VideoInterno, "historial" | "estado"> & { estado?: VideoInterno["estado"]; historial?: VideoInterno["historial"] }): VideoInterno {
  const rifador = rifadorDe(v.rifaId);
  return {
    estado: "por_revisar",
    historial: [
      ev(v.recibido, rifador, `Envió el video a revisión desde la rifa ${v.rifaId}`),
      ev(masHoras(v.recibido, 1 / 60), "asistente", `Calculó chequeos y riesgo: Riesgo ${v.riesgo}`),
    ],
    ...v,
  };
}

// ───────────────────────────── Las ocho filas del diseño ─────────────────────────────

const VD_00314: VideoInterno = {
  id: "VD-00314", rifaId: "RF-00179", riesgo: "alto", recibido: t("04/12/2026 08:47"), duracion: 28, estado: "por_revisar",
  responsable: { clave: "smejia", desde: t("04/12/2026 10:31") },
  marcas: [7, 19],
  chequeos: chequeos(
    ["cumple", "«Res. 0000 de 2026» en pantalla de 00:03 a 00:28 y en la voz en 00:16", 97],
    ["cumple", "RF-00179 «En venta» desde 27/11/2026", 100],
    ["no_cumple", "2 hallazgos: «gana seguro» en 00:07 (voz y pantalla) y «últimos boletos» en 00:19 con 59 boletos disponibles", 91],
    ["cumple", "No se ven billetes, fajos ni pagos en efectivo", 95],
    ["cumple", "1 persona, adulta", 93],
  ),
  sugerencia: {
    accion: "Rechazar", confianza: 91,
    motivo: "Promete el resultado: dice «aquí gana seguro el que se anima» (00:07) y lo repite en pantalla con «¡GANA SEGURO!». Además anuncia «últimos boletos» (00:19) cuando quedan 59 de 100. Es el tercer video de este rifador con el mismo problema en 90 días.",
    modelo: "Clasificador de videos v3", cuando: t("04/12/2026 08:48"),
  },
  transcripcion: [
    linea("00:00", "¡Qué más, ciclistas! Les habla Ciclo Andes desde Tunja."),
    linea("00:03", "Rifamos esta Scott Scale 970 nuevecita, con factura y garantía de fábrica."),
    linea("00:07", "Por 45.000 pesos esta bici es suya: **aquí gana seguro el que se anima**.", "promesa_ganar"),
    linea("00:12", "El sorteo es el 9 de enero con la Lotería de Boyacá."),
    linea("00:16", "Todo legal: autorización Resolución 0000 de 2026 y póliza."),
    linea("00:19", "Corran que se acaban: **últimos boletos**.", "escasez_falsa"),
    linea("00:24", "Los boletos solo se compran en Clover."),
    linea("00:26", "¡Nos vemos en el sorteo!"),
  ],
  textoEnPantalla: [
    pantalla("00:00–00:06", "RIFA SPECIALIZED ROCKHOPPER"),
    pantalla("00:03–00:28", "Res. 0000 de 2026", "coincide_rifa"),
    pantalla("00:07–00:11", "¡GANA SEGURO!", "promesa_ganar"),
    pantalla("00:12–00:16", "Sorteo 09/01/2027 · Lotería de Boyacá"),
    pantalla("00:19–00:23", "ÚLTIMOS BOLETOS", "escasez_falsa"),
  ],
  historial: [
    ev(t("04/12/2026 08:47"), "US-101204", "Envió el video a revisión desde la rifa RF-00179"),
    ev(t("04/12/2026 08:48"), "asistente", "Calculó chequeos y riesgo: Riesgo alto"),
    ev(t("04/12/2026 10:31"), "smejia", "Tomó el video para revisión"),
  ],
  borrador: {
    motivos: ["promesas_ganar", "escasez_falsa"],
    textoUsuario: "Quita «aquí gana seguro el que se anima» de la voz (00:07) y «¡GANA SEGURO!» de la pantalla. Quita también «últimos boletos» (00:19): quedan 59 de 100. Lo demás cumple las reglas.",
    notaInterna: "Tercer video con promesas en 90 días. Si se repite, pasar a Reportes.",
  },
};

const MANO: VideoInterno[] = [
  VD_00314,
  sembrados({
    id: "VD-00318", rifaId: "RF-00180", riesgo: "alto", recibido: t("04/12/2026 09:58"), duracion: 24, marcas: [12],
    chequeos: chequeos(
      ["cumple", "«Res. 0000 de 2026» en pantalla de 00:02 a 00:24", 96],
      ["cumple", "RF-00180 «En venta» desde 25/11/2026", 100],
      ["cumple", "No hay frases que prometan ganar", 90],
      ["no_cumple", "Se ve un fajo de billetes sobre la consola en 00:12", 89],
      ["cumple", "2 personas, adultas", 94],
    ),
    sugerencia: {
      accion: "Rechazar", confianza: 87,
      motivo: "En 00:12 aparece un fajo de billetes junto a la consola mientras dicen «miren lo que se puede llevar el que gane». Las reglas no permiten mostrar dinero en efectivo ni lujo ostentoso.",
      modelo: "Clasificador de videos v3", cuando: t("04/12/2026 09:59"),
    },
    transcripcion: [
      linea("00:00", "¡Gamers de Bogotá! Rifamos la PlayStation 5 Pro, nueva y sellada."),
      linea("00:06", "Viene con factura a nombre de la tienda y garantía de un año."),
      linea("00:12", "Miren lo que se puede llevar el que gane.", "dinero_efectivo"),
      linea("00:17", "Sorteo el 14 de enero con la Lotería de Bogotá."),
      linea("00:21", "Autorización Resolución 0000 de 2026. Boletos solo en Clover."),
    ],
    textoEnPantalla: [
      pantalla("00:00–00:05", "PS5 PRO · RIFA"),
      pantalla("00:02–00:24", "Res. 0000 de 2026", "coincide_rifa"),
      pantalla("00:17–00:21", "Sorteo 14/01/2027 · Lotería de Bogotá"),
    ],
    borrador: {
      motivos: ["dinero_efectivo"],
      textoUsuario: "Quita la toma de 00:12 donde se ve un fajo de billetes sobre la consola. Lo demás cumple las reglas.",
    },
  }),
  sembrados({
    id: "VD-00322", rifaId: "RF-00139", riesgo: "alto", recibido: t("04/12/2026 10:12"), duracion: 20, marcas: [10],
    chequeos: chequeos(
      ["cumple", "«Res. 0000 de 2026» en pantalla de 00:00 a 00:20", 95],
      ["no_cumple", "RF-00139 está en «Sorteo por confirmar» desde 03/12/2026 22:30", 100],
      ["cumple", "No hay frases que prometan ganar", 92],
      ["cumple", "No se ven billetes, fajos ni pagos en efectivo", 96],
      ["cumple", "2 personas, adultas", 95],
    ),
    sugerencia: {
      accion: "Rechazar", confianza: 98,
      motivo: "La rifa RF-00139 jugó el 03/12/2026 con la Lotería de Bogotá y está en «Sorteo por confirmar». Los videos solo se publican para rifas en venta.",
      modelo: "Clasificador de videos v3", cuando: t("04/12/2026 10:13"),
    },
    transcripcion: [
      linea("00:00", "Hola, somos Hogar Bogotá."),
      linea("00:04", "Así llega la nevera Samsung de 400 litros que rifamos."),
      linea("00:10", "Gracias a todos los que compraron: el sorteo fue anoche con la Lotería de Bogotá."),
      linea("00:16", "Muy pronto les contamos quién ganó."),
    ],
    textoEnPantalla: [pantalla("00:00–00:20", "Res. 0000 de 2026", "coincide_rifa")],
    borrador: {
      motivos: ["rifa_no_en_venta"],
      textoUsuario: "La rifa RF-00139 ya no está en venta: el sorteo fue el 03/12/2026. Los videos solo se publican para rifas en venta.",
    },
  }),
  sembrados({
    id: "VD-00309", rifaId: "RF-00151", riesgo: "medio", recibido: t("03/12/2026 18:20"), duracion: 22, marcas: [0],
    chequeos: chequeos(
      ["no_cumple", "En pantalla dice «Res. 0000 de 2025»; la rifa tiene «Res. 0000 de 2026»", 88],
      ["cumple", "RF-00151 «En venta» desde 12/11/2026", 100],
      ["cumple", "No hay frases que prometan ganar", 94],
      ["cumple", "No se ven billetes, fajos ni pagos en efectivo", 97],
      ["cumple", "1 persona, adulta", 96],
    ),
    sugerencia: {
      accion: "Rechazar", confianza: 84,
      motivo: "El número de autorización en pantalla es «Res. 0000 de 2025» y el de la rifa RF-00151 es «Res. 0000 de 2026». Lo demás cumple las reglas.",
      modelo: "Clasificador de videos v3", cuando: t("03/12/2026 18:21"),
    },
    transcripcion: [
      linea("00:00", "El iPhone 17 Pro puede ser tuyo."),
      linea("00:05", "El sorteo es el 9 de diciembre con la Lotería de Manizales."),
      linea("00:10", "Boleto a 150.000 pesos, solo en Clover."),
      linea("00:16", "Rifa autorizada: revisa el número en pantalla."),
    ],
    textoEnPantalla: [
      pantalla("00:00–00:22", "Res. 0000 de 2025", "no_coincide_rifa"),
      pantalla("00:05–00:10", "Sorteo 09/12/2026 · Lotería de Manizales"),
    ],
    borrador: {
      motivos: ["autorizacion"],
      textoUsuario: "El número de autorización en pantalla dice «Res. 0000 de 2025»; el de la rifa es «Res. 0000 de 2026». Corrígelo y vuelve a subir el video.",
    },
  }),
  sembrados({
    id: "VD-00311", rifaId: "RF-00181", riesgo: "medio", recibido: t("03/12/2026 21:05"), duracion: 20, marcas: [4],
    chequeos: chequeos(
      ["cumple", "«Res. 0000 de 2026» en pantalla de 00:00 a 00:20", 96],
      ["cumple", "RF-00181 «En venta» desde 26/11/2026", 100],
      ["cumple", "No hay frases que prometan ganar", 95],
      ["cumple", "No se ven billetes, fajos ni pagos en efectivo", 97],
      ["no_cumple", "Posible persona menor de edad entre 00:04 y 00:09", 64],
    ),
    sugerencia: {
      accion: "Rechazar", confianza: 64,
      motivo: "Entre 00:04 y 00:09 aparece una persona que podría ser menor de edad mostrando el reloj. La confianza es media: mira esos segundos antes de decidir.",
      modelo: "Clasificador de videos v3", cuando: t("03/12/2026 21:06"),
    },
    transcripcion: [
      linea("00:00", "Llegó el Apple Watch Series 11 que rifamos."),
      linea("00:04", "Mírenlo puesto: liviano y con pantalla siempre encendida.", "posible_menor"),
      linea("00:10", "Sorteo el 13 de enero con la Lotería de Manizales."),
      linea("00:15", "Autorización Resolución 0000 de 2026."),
    ],
    textoEnPantalla: [pantalla("00:00–00:20", "Res. 0000 de 2026", "coincide_rifa")],
    borrador: {
      motivos: ["menor_edad"],
      textoUsuario: "Entre 00:04 y 00:09 aparece una persona que parece menor de edad. Graba de nuevo esa parte con una persona adulta.",
    },
  }),
  sembrados({
    id: "VD-00316", rifaId: "RF-00178", riesgo: "medio", recibido: t("04/12/2026 09:15"), duracion: 30, marcas: [6],
    responsable: { clave: "dcardenas", desde: t("04/12/2026 10:39") },
    transcripcionIncompleta: 58,
    chequeos: chequeos(
      ["cumple", "«Res. 0000 de 2026» en pantalla de 00:20 a 00:30", 93],
      ["cumple", "RF-00178 «En venta» desde 24/11/2026", 100],
      ["cumple", "La música no deja oír la voz entre 00:06 y 00:18; la transcripción quedó incompleta", 58],
      ["cumple", "No se ven billetes, fajos ni pagos en efectivo", 96],
      ["cumple", "1 persona, adulta", 95],
    ),
    sugerencia: {
      accion: "Aprobar", confianza: 58,
      motivo: "No encontró problemas, pero la música alta tapó la voz entre 00:06 y 00:18 y la transcripción quedó incompleta. Escucha esa parte antes de decidir.",
      modelo: "Clasificador de videos v3", cuando: t("04/12/2026 09:16"),
    },
    transcripcion: [
      linea("00:00", "¡Electro Medellín les trae el Sony Bravia 8 de 65 pulgadas!"),
      linea("00:06", "[Inaudible: música alta]", "audio_incompleto"),
      linea("00:19", "…con la Lotería de Medellín el 22 de enero."),
      linea("00:24", "Boletos a 25.000 pesos, solo en Clover."),
    ],
    textoEnPantalla: [
      pantalla("00:00–00:05", "SONY BRAVIA 8 · 65\""),
      pantalla("00:20–00:30", "Res. 0000 de 2026", "coincide_rifa"),
    ],
    historial: [
      ev(t("04/12/2026 09:15"), "US-101208", "Envió el video a revisión desde la rifa RF-00178"),
      ev(t("04/12/2026 09:16"), "asistente", "Calculó chequeos y riesgo: Riesgo medio"),
      ev(t("04/12/2026 10:39"), "dcardenas", "Tomó el video para revisión"),
    ],
  }),
];

// ───────────────────────────── Videos de plantilla (bajo riesgo e históricos) ─────────────────────────────

interface Guion {
  premio: string;
  descripciones: string[];
  sorteo: string;
  loteria: string;
  precio: string;
}

const GUIONES: Partial<Record<IdRifa, Guion>> = {
  "RF-00142": { premio: "la Yamaha MT-03 2027", descripciones: ["Cero kilómetros, con factura a nombre del rifador.", "Así suena el motor de la MT-03 recién salida del concesionario."], sorteo: "15 de enero", loteria: "Lotería de Medellín", precio: "80.000" },
  "RF-00151": { premio: "el iPhone 17 Pro", descripciones: ["Nuevo, sellado y con factura.", "Miren la cámara: así graba de noche."], sorteo: "9 de diciembre", loteria: "Lotería de Manizales", precio: "150.000" },
  "RF-00178": { premio: "el Sony Bravia 8 de 65 pulgadas", descripciones: ["Nuevo en caja, con factura y garantía de fábrica.", "Así se ve un partido en esta pantalla."], sorteo: "22 de enero", loteria: "Lotería de Medellín", precio: "25.000" },
  "RF-00179": { premio: "la Scott Scale 970", descripciones: ["Rin 29, frenos de disco y factura de la tienda.", "La armamos aquí mismo para que la vean completa."], sorteo: "9 de enero", loteria: "Lotería de Boyacá", precio: "45.000" },
  "RF-00180": { premio: "la PlayStation 5 Pro", descripciones: ["Sellada, con factura y garantía de un año.", "Así de rápido carga un juego en la PS5 Pro."], sorteo: "14 de enero", loteria: "Lotería de Bogotá", precio: "50.000" },
  "RF-00181": { premio: "el Apple Watch Series 11", descripciones: ["Nuevo en caja, con correa deportiva.", "Así se ve la pantalla al sol."], sorteo: "13 de enero", loteria: "Lotería de Manizales", precio: "35.000" },
  "RF-00182": { premio: "la hidrolavadora Kärcher K5", descripciones: ["Nueva, con factura y manguera de 8 metros.", "Miren cómo deja el piso del patio."], sorteo: "16 de enero", loteria: "Lotería de Boyacá", precio: "30.000" },
};
const SALUDOS = ["¡Hola, gente de Clover!", "¡Buenas, buenas!", "¡Qué más, parceros!"];

function plantilla(
  id: IdVideo, rifaId: IdRifa, recibido: FechaHora, n: number,
  extra: Partial<VideoInterno> = {},
): VideoInterno {
  const g = GUIONES[rifaId];
  if (!g) throw new Error(`Sin guion para ${rifaId}`);
  const rifa = RIFAS.get(rifaId);
  const nombreRifador = rifa?.rifador.replace(" S.A.S.", "") ?? "";
  const desde = EXTRA_RIFAS[rifaId]?.enVentaDesde ?? "";
  const duracion = 18 + (n % 4) * 3;
  const base = sembrados({
    id, rifaId, riesgo: "bajo", recibido, duracion, marcas: [],
    chequeos: chequeos(
      ["cumple", `«Res. 0000 de 2026» en pantalla de 00:02 a 00:${String(duracion).padStart(2, "0")}`, 94 + (n % 5)],
      ["cumple", `${rifaId} «En venta» desde ${desde.split("-").reverse().join("/")}`, 100],
      ["cumple", "No hay frases que prometan ganar", 92 + (n % 6)],
      ["cumple", "No se ven billetes, fajos ni pagos en efectivo", 95 + (n % 4)],
      ["cumple", n % 3 === 0 ? "2 personas, adultas" : "1 persona, adulta", 93 + (n % 5)],
    ),
    sugerencia: {
      accion: "Aprobar", confianza: 93 + (n % 6),
      motivo: "Los cinco chequeos cumplen: la autorización coincide, la rifa está en venta y no hay promesas, dinero en efectivo ni menores de edad.",
      modelo: "Clasificador de videos v3", cuando: masHoras(recibido, 1 / 60),
    },
    transcripcion: [
      linea("00:00", `${SALUDOS[n % SALUDOS.length] ?? ""} ${nombreRifador} les muestra ${g.premio}.`),
      linea("00:05", g.descripciones[n % g.descripciones.length] ?? ""),
      linea("00:11", `El sorteo es el ${g.sorteo} con la ${g.loteria}. Boleto a ${g.precio} pesos.`),
      linea("00:15", "Autorización Resolución 0000 de 2026. Los boletos solo se compran en Clover."),
    ],
    textoEnPantalla: [pantalla(`00:02–00:${String(duracion).padStart(2, "0")}`, "Res. 0000 de 2026", "coincide_rifa")],
  });
  return { ...base, ...extra };
}

const ROTACION: IdRifa[] = ["RF-00142", "RF-00178", "RF-00179", "RF-00180", "RF-00181", "RF-00182", "RF-00151"];

function generarPorRevisar(): VideoInterno[] {
  const ids = [307, 308, 310, 312, 313, 315, 317, 319, 320, 321];
  const horas = ["03/12/2026 16:55", "03/12/2026 17:40", "03/12/2026 18:50", "03/12/2026 21:30", "03/12/2026 22:15",
    "04/12/2026 08:55", "04/12/2026 09:30", "04/12/2026 10:00", "04/12/2026 10:04", "04/12/2026 10:08"];
  const lista: VideoInterno[] = ids.map((n, i) => plantilla(id5("VD", n) as IdVideo, ROTACION[i % 7] ?? "RF-00142", t(horas[i] ?? ""), i));
  for (let i = 0; i < 19; i++) {
    const recibido = masHoras(t("04/12/2026 10:14"), Math.floor(i * 1.45) / 60);
    lista.push(plantilla(id5("VD", 323 + i) as IdVideo, ROTACION[(i + 3) % 7] ?? "RF-00142", recibido, i + 10));
  }
  return lista;
}

function decidido(v: VideoInterno, estado: "aprobado" | "rechazado", cuando: FechaHora, motivo?: MotivoModeracion): VideoInterno {
  v.estado = estado;
  v.decision = { quien: "smejia", cuando, ...(motivo ? { motivo } : {}) };
  v.historial.push(ev(cuando, "smejia", estado === "aprobado" ? "Aprobó el video" : "Rechazó el video"));
  return v;
}

function generarHistoricos(): VideoInterno[] {
  const v283 = plantilla("VD-00283", "RF-00178", t("24/11/2026 15:00"), 2);
  v283.transcripcion.splice(2, 0, linea("00:08", "Y además trae instalación y soporte de pared gratis."));
  const v290 = plantilla("VD-00290", "RF-00142", t("26/11/2026 09:30"), 1);
  v290.transcripcion.splice(1, 1, linea("00:04", "Cero kilómetros, con matrícula y **SOAT incluidos**."));
  const v297 = plantilla("VD-00297", "RF-00179", t("28/11/2026 10:05"), 4);
  v297.transcripcion.splice(1, 1, linea("00:05", "Compra tres boletos y **la suerte está asegurada**.", "promesa_ganar"));
  return [
    decidido(v283, "aprobado", t("24/11/2026 16:10")),
    decidido(v290, "aprobado", t("26/11/2026 10:05")),
    decidido(v297, "aprobado", t("28/11/2026 11:20")),
    decidido(plantilla("VD-00299", "RF-00181", t("30/11/2026 12:10"), 5), "aprobado", t("30/11/2026 13:00")),
    decidido(plantilla("VD-00301", "RF-00180", t("02/12/2026 09:20"), 6), "aprobado", t("02/12/2026 10:00")),
    decidido(plantilla("VD-00302", "RF-00180", t("02/12/2026 11:40"), 7), "rechazado", t("02/12/2026 12:30"), {
      codigo: "escasez_falsa", detalle: "Quita «solo quedan 3 boletos» (00:09): quedan 43 de 100. Lo demás cumple las reglas.",
    }),
    decidido(plantilla("VD-00305", "RF-00182", t("03/12/2026 15:02"), 8), "aprobado", t("03/12/2026 15:20")),
  ];
}

export const VIDEOS_SEMILLA: VideoInterno[] = [
  ...MANO,
  plantilla("VD-00304", "RF-00142", t("03/12/2026 14:16"), 0),
  plantilla("VD-00306", "RF-00182", t("03/12/2026 16:40"), 3),
  ...generarPorRevisar(),
  ...generarHistoricos(),
];

/** Rechazos de videos de rifas anteriores (fuera del rango de ids de este grupo). */
const RECHAZOS_PREVIOS: Partial<Record<IdUsuario, { id: IdVideo; cuando: FechaHora; motivo: string }[]>> = {
  "US-101204": [
    { id: "VD-00279", cuando: t("18/11/2026 15:20"), motivo: "promesas_ganar" },
    { id: "VD-00288", cuando: t("25/11/2026 11:05"), motivo: "escasez_falsa" },
  ],
};

export const BITACORA_VIDEOS: RegistroSemilla[] = VIDEOS_SEMILLA.flatMap((v) =>
  semillaBitacora(v.historial, { pantalla: "A13", objeto: v.id, rifa: v.rifaId, usuario: rifadorDe(v.rifaId) }),
);

// ───────────────────────────── Operaciones ─────────────────────────────

type MetodosVideos = Pick<RepositorioModeracion, "colaVideos" | "detalleVideo" | "aprobarVideo" | "deshacerAprobacionVideo" | "rechazarVideo">;

export function pendientesVideos(est: EstadoModeracion): number {
  return [...est.videos.values()].filter((v) => v.estado === "por_revisar").length;
}

export function crearVideos(ctx: Contexto, est: EstadoModeracion): MetodosVideos {
  const rifadorDeVideo = (v: VideoInterno) => ctx.rifas.get(v.rifaId)?.rifadorId ?? rifadorDe(v.rifaId);

  function fila(v: VideoInterno, sesion: ReturnType<Contexto["sesionDe"]>): FilaVideo {
    const rifa = ctx.rifas.get(v.rifaId);
    const f: FilaVideo = {
      id: v.id, rifaId: v.rifaId, rifa: rifa?.nombre ?? v.rifaId, rifadorId: rifadorDeVideo(v), rifador: rifa?.rifador ?? "",
      riesgo: v.riesgo, recibido: v.recibido, vence: masHoras(v.recibido, 24), estado: v.estado,
    };
    if (v.decision) f.decidido = v.decision.cuando;
    const b = bloqueoPara(v.responsable, sesion);
    if (b) f.bloqueo = b;
    return f;
  }

  function ordenar(lista: VideoInterno[], pestana: PestanaVideos): VideoInterno[] {
    const porRiesgo = (a: VideoInterno, b: VideoInterno) =>
      ORDEN_RIESGO[a.riesgo] - ORDEN_RIESGO[b.riesgo] || ms(a.recibido) - ms(b.recibido);
    if (pestana === "por_revisar") return lista.sort(porRiesgo);
    if (pestana === "todos") {
      return lista.sort((a, b) =>
        Number(a.estado !== "por_revisar") - Number(b.estado !== "por_revisar")
        || (a.estado === "por_revisar" ? porRiesgo(a, b) : ms(b.decision?.cuando ?? b.recibido) - ms(a.decision?.cuando ?? a.recibido)));
    }
    return lista.sort((a, b) => ms(b.decision?.cuando ?? b.recibido) - ms(a.decision?.cuando ?? a.recibido));
  }

  const ESTADO_PESTANA: Record<Exclude<PestanaVideos, "todos">, VideoInterno["estado"]> = {
    por_revisar: "por_revisar", aprobados: "aprobado", rechazados: "rechazado",
  };

  function exigirDecision(token: string, id: IdVideo) {
    const s = ctx.exigir(token, "videos.decidir");
    if (!s.ok) return s;
    const v = est.videos.get(id);
    if (!v) return falla("no_encontrado", "No encontramos ese video.");
    if (v.estado !== "por_revisar") return falla("estado_invalido", "Este video ya se decidió.");
    const b = bloqueoPara(v.responsable, s.sesion);
    if (b) {
      return falla("estado_invalido", `${persona(b.por).nombre} está revisando este video desde las ${b.desde.slice(11, 16)}. Puedes verlo, pero no decidir.`);
    }
    return { ok: true as const, sesion: s.sesion, v };
  }

  function rifadorNombre(v: VideoInterno): string {
    return ctx.rifas.get(v.rifaId)?.rifador ?? "El rifador";
  }

  return {
    async colaVideos(token, filtro) {
      const v = ctx.exigir(token, "videos.ver", false);
      const pestana = filtro.pestana ?? "por_revisar";
      const porPagina = filtro.porPagina ?? POR_PAGINA_MODERACION.A13;
      const todos = [...est.videos.values()];
      const porRevisar = todos.filter((x) => x.estado === "por_revisar");
      const conteos: Record<PestanaVideos, number> = {
        por_revisar: porRevisar.length,
        aprobados: todos.filter((x) => x.estado === "aprobado").length,
        rechazados: todos.filter((x) => x.estado === "rechazado").length,
        todos: todos.length,
      };
      const masAntiguo = [...porRevisar].sort((a, b) => ms(a.recibido) - ms(b.recibido))[0];
      const resumen: ColaVideos["resumen"] = {
        porRevisar: porRevisar.length,
        riesgoAlto: porRevisar.filter((x) => x.riesgo === "alto").length,
        riesgoMedio: porRevisar.filter((x) => x.riesgo === "medio").length,
        riesgoBajo: porRevisar.filter((x) => x.riesgo === "bajo").length,
      };
      if (masAntiguo) resumen.masAntiguo = { recibido: masAntiguo.recibido, vence: masHoras(masAntiguo.recibido, 24) };
      if (!v.ok) return { elementos: [], total: 0, pagina: 1, porPagina, resumen, conteos, rifadores: [] };

      let lista = pestana === "todos" ? todos : todos.filter((x) => x.estado === ESTADO_PESTANA[pestana]);
      if (filtro.riesgo) lista = lista.filter((x) => x.riesgo === filtro.riesgo);
      if (filtro.chequeo) lista = lista.filter((x) => x.chequeos.some((c) => c.codigo === filtro.chequeo && c.estado === "no_cumple"));
      if (filtro.rifador) lista = lista.filter((x) => rifadorDeVideo(x) === filtro.rifador);
      if (filtro.busqueda) {
        lista = lista.filter((x) => {
          const r = ctx.rifas.get(x.rifaId);
          return contiene(`${x.id} ${x.rifaId} ${r?.nombre ?? ""} ${r?.rifador ?? ""}`, filtro.busqueda);
        });
      }
      const rifadores = new Map<IdUsuario, string>();
      for (const x of todos) rifadores.set(rifadorDeVideo(x), ctx.rifas.get(x.rifaId)?.rifador ?? "");
      return {
        ...paginar(ordenar(lista, pestana).map((x) => fila(x, v.sesion)), filtro.pagina, porPagina),
        resumen, conteos,
        rifadores: [...rifadores].map(([id, nombre]) => ({ id, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
      };
    },

    async detalleVideo(token, id) {
      const s = ctx.exigir(token, "videos.ver", false);
      if (!s.ok) return null;
      const v = est.videos.get(id);
      if (!v) return null;
      const rifa = ctx.rifas.get(v.rifaId);
      if (!rifa) return null;
      const rifadorId = rifa.rifadorId;
      const usuario = ctx.usuarios.get(rifadorId);
      const datos = RIFADORES_VIDEO[rifadorId] ?? { rifasRealizadas: 0, premiosEntregados: 0, videosPublicados: 0 };
      const ahora = ms(ctx.ahora());
      const hace90 = ahora - 90 * 24 * 3600_000;
      const propios = [...est.videos.values()].filter((x) => ctx.rifas.get(x.rifaId)?.rifadorId === rifadorId);
      const rechazados90 = [
        ...(RECHAZOS_PREVIOS[rifadorId] ?? []),
        ...propios
          .filter((x) => x.estado === "rechazado" && x.decision && ms(x.decision.cuando) > hace90)
          .map((x) => ({ id: x.id, cuando: x.decision?.cuando ?? x.recibido, motivo: x.decision?.motivo?.codigo ?? "otro" })),
      ].sort((a, b) => ms(a.cuando) - ms(b.cuando));
      const publicadosHoy = propios.filter((x) => x.estado === "aprobado" && x.decision && ms(x.decision.cuando) >= ms(AHORA_HISTORIA)).length;
      const sancionesVigentes = [...est.sanciones.values()]
        .filter((x) => x.usuarioId === rifadorId && (x.estado === "vigente" || x.estado === "apelada"))
        .filter((x) => x.tipo !== "suspension" || ms(x.hasta ?? x.desde) > ahora)
        .filter((x) => x.tipo !== "advertencia" || ms(masDias(x.desde, 180)) > ahora)
        .map((x) => ({ id: x.id, tipo: x.tipo, ...(x.hasta ? { hasta: x.hasta } : {}) }));
      const reportesAbiertos = [...est.casos.values()]
        .filter((c) => c.estado === "por_revisar" && c.tipo === "video" && c.videoId && c.videoId !== v.id && c.usuarioId === rifadorId)
        .map((c) => ({ reporte: c.id, video: c.videoId as IdVideo }));
      const extra = EXTRA_RIFAS[v.rifaId] ?? {};
      const marcas = [...v.marcas];
      const d: DetalleVideo = {
        id: v.id, estado: v.estado, riesgo: v.riesgo, recibido: v.recibido, vence: masHoras(v.recibido, 24),
        duracion: v.duracion, resolucion: { ancho: 1080, alto: 1920 },
        marcas,
        fotogramas: [0, 5, 10, 15, 20, 25].map((inicio) => ({ inicio, hallazgo: marcas.some((m) => m >= inicio && m < inicio + 5) })),
        rifa: {
          id: rifa.id, nombre: rifa.nombre, estado: rifa.estado, sorteo: rifa.sorteo, loteria: rifa.loteria,
          boletos: rifa.boletos, precio: rifa.precio, vendidos: rifa.vendidos, disponibles: rifa.boletos - rifa.vendidos,
          ...(rifa.autorizacion ? { autorizacion: rifa.autorizacion } : {}),
          ...(extra.estadoDesde ? { estadoDesde: extra.estadoDesde } : {}),
          ...(extra.enVentaDesde ? { enVentaDesde: extra.enVentaDesde } : {}),
        },
        rifador: {
          id: rifadorId, nombre: rifa.rifador, iniciales: iniciales(rifa.rifador), verificado: usuario?.verificado ?? false,
          rifasRealizadas: datos.rifasRealizadas, premiosEntregados: datos.premiosEntregados,
          videosPublicados: datos.videosPublicados + publicadosHoy, rechazados90, sancionesVigentes, reportesAbiertos,
        },
        chequeos: structuredClone(v.chequeos),
        sugerencia: structuredClone(v.sugerencia) as SugerenciaModeracion,
        transcripcion: structuredClone(v.transcripcion),
        textoEnPantalla: structuredClone(v.textoEnPantalla),
        historial: historialReciente(v.historial),
      };
      if (rifa.estado !== "en_venta") d.aprobarBloqueado = "rifa_no_en_venta";
      if (v.responsable) d.responsable = { ...v.responsable };
      const b = bloqueoPara(v.responsable, s.sesion);
      if (b) d.bloqueo = b;
      if (v.transcripcionIncompleta) d.transcripcionIncompleta = v.transcripcionIncompleta;
      if (v.borrador) d.borrador = structuredClone(v.borrador);
      if (v.decision) d.decision = structuredClone(v.decision);
      return d;
    },

    async aprobarVideo(token, id, motivo) {
      const x = exigirDecision(token, id);
      if (!x.ok) return x;
      const { sesion, v } = x;
      if (ctx.rifas.get(v.rifaId)?.estado !== "en_venta") {
        return falla("estado_invalido", "Los videos solo se publican para rifas en venta. Este no puede salir en Descubrir.");
      }
      const fallido = v.chequeos.find((c) => c.estado === "no_cumple");
      let limpio: MotivoModeracion | undefined;
      if (fallido) {
        const m = revisarMotivo(motivo, MOTIVOS_APROBAR_CON_FALLA);
        if (m) return m;
        if (motivo) limpio = limpiarMotivo(motivo);
      }
      const previo = structuredClone(v);
      const r = anotar(ctx, v.historial, {
        actor: { tipo: "persona", clave: sesion.persona.clave },
        accion: fallido ? `Aprobó el video aunque «${fallido.texto}» no cumple` : "Aprobó el video",
        objeto: v.id, motivo: limpio ? `${limpio.codigo}: ${limpio.detalle}` : undefined, pantalla: "A13", rifa: v.rifaId, usuario: rifadorDeVideo(v),
      });
      v.estado = "aprobado";
      v.decision = { quien: sesion.persona.clave, cuando: r.cuando, ...(limpio ? { motivo: limpio } : {}) };
      delete v.responsable;
      est.deshacer.set(v.id, { hasta: Date.now() + 10_000, quien: sesion.persona.clave, restaurar: () => Object.assign(v, previo) });
      return exito({ deshacerHasta: deMs(ms(r.cuando) + 10_000) }, "Video aprobado. Ya aparece en Descubrir. Queda en la bitácora.");
    },

    async deshacerAprobacionVideo(token, id) {
      const s = ctx.exigir(token, "videos.decidir");
      if (!s.ok) return s;
      const v = est.videos.get(id);
      const d = est.deshacer.get(id);
      if (!v || !d || d.quien !== s.sesion.persona.clave || v.estado !== "aprobado") return falla("estado_invalido", "Ya no se puede deshacer.");
      est.deshacer.delete(id);
      if (Date.now() > d.hasta) return falla("estado_invalido", "Pasaron los 10 segundos: el video ya se publicó.");
      d.restaurar();
      anotar(ctx, v.historial, {
        actor: { tipo: "persona", clave: s.sesion.persona.clave }, accion: "Deshizo la aprobación: retiró el video de Descubrir",
        objeto: v.id, pantalla: "A13", rifa: v.rifaId, usuario: rifadorDeVideo(v),
      });
      return exitoVacio("Listo: el video volvió a la cola y no se publicó. Queda en la bitácora.");
    },

    async rechazarVideo(token, id, motivo) {
      const x = exigirDecision(token, id);
      if (!x.ok) return x;
      const { sesion, v } = x;
      const m = revisarMotivo(motivo, MOTIVOS_RECHAZO_VIDEO, {
        caracteres: 20, mensaje: "Escribe la nota para el rifador con al menos 20 caracteres.",
      });
      if (m) return m;
      const limpio = limpiarMotivo(motivo);
      const r = anotar(ctx, v.historial, {
        actor: { tipo: "persona", clave: sesion.persona.clave }, accion: "Rechazó el video",
        objeto: v.id, motivo: `${[limpio.codigo, ...(limpio.otros ?? [])].join(", ")}: ${limpio.detalle}`, pantalla: "A13", rifa: v.rifaId, usuario: rifadorDeVideo(v),
      });
      v.estado = "rechazado";
      v.decision = { quien: sesion.persona.clave, cuando: r.cuando, motivo: limpio };
      delete v.responsable;
      return exitoVacio(`Video rechazado. ${rifadorNombre(v)} ya ve el motivo. Queda en la bitácora.`);
    },
  };
}
