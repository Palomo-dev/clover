/**
 * Textos y datos del Flujo 7 tal como los fija el diseño (`diseno/rifa/f7.md` y las mesas
 * R19 a R28). Donde el paquete de datos de ejemplo trae otra cosa, manda el diseño: lo que no
 * existe en el repositorio (registro de respuestas, novedades del canal, guion del asistente,
 * cifras de los videos) vive aquí y se anota en el informe del flujo.
 */
import type { AvisoOcultado, EstadoVideo } from "@clover/datos-rifadores";

// ---------------------------------------------------------------- Perfil (R19)

/** Descripción del perfil en el diseño (el ejemplo del paquete dice «desde 2012…»). */
export const DESCRIPCION_PERFIL =
  "Concesionario de motos en Cali desde 2009. Rifamos motos nuevas, con factura a nuestro nombre, y las entregamos matriculadas en nuestra sede.";
export const MAX_NOMBRE = 40;
export const MAX_DESCRIPCION = 300;

// ---------------------------------------------------------------- Videos (R20, R21)

export const MAX_TEXTO_VIDEO = 150;
export const ARCHIVO_EJEMPLO = { nombre: "moto-mt03-presentacion.mp4", duracion: "00:30", peso: "48 MB", resolucion: "1080 × 1920" };
export const TEXTO_VIDEO_ANTES = "Así es la Yamaha MT-03 2027 que rifamos.";
export const TEXTO_VIDEO_AGREGADO = " Sorteo el 15/01/2027 con la Lotería de Medellín. Boleto a $ 80.000.";
export const CODIGO_VIDEO_ENVIADO = "VD-00231";

export interface FilaChequeo {
  id: string;
  texto: string;
  cumple: boolean;
  observacion?: string;
  accion?: "agregar-texto" | "ver-segundo";
}

/** Revisión previa del asistente (R20, estado 4). */
export const REVISION_PREVIA: FilaChequeo[] = [
  { id: "vertical", texto: "Vertical (9:16)", cumple: true },
  { id: "rifa", texto: "Ligado a Moto Yamaha MT-03 2027, en venta", cumple: true },
  { id: "premio", texto: "Se ve el premio: Yamaha MT-03", cumple: true },
  { id: "adultos", texto: "Solo adultos en cámara", cumple: true },
  {
    id: "fecha",
    texto: "Fecha del sorteo y precio",
    cumple: false,
    observacion: "No se oye ni se lee la fecha del sorteo. Agrégala al texto del video.",
    accion: "agregar-texto",
  },
  {
    id: "promesas",
    texto: "Sin promesas",
    cumple: false,
    observacion: "En el segundo 00:21 dices “seguro te la llevas”. Es una promesa de ganar. Graba de nuevo ese tramo o córtalo.",
    accion: "ver-segundo",
  },
  { id: "efectivo", texto: "Sin dinero en efectivo ni lujo ostentoso", cumple: true },
  { id: "menores", texto: "Sin menores de edad", cumple: true },
  { id: "contacto", texto: "Sin teléfonos, enlaces ni datos de pago", cumple: true },
];

export interface VideoF7 {
  id: string;
  titulo: string;
  rifa: string;
  estado: EstadoVideo;
  /** Línea en mono bajo la rifa. */
  linea: string;
  duracion: string;
  vistas?: number;
  guardados?: number;
  boletos?: number;
  motivo?: string;
  texto: string;
}

/** Los cinco videos de R21 (el paquete trae otros títulos y cifras). */
export const VIDEOS_F7: VideoF7[] = [
  {
    id: "VD-00231",
    titulo: "Prueba de manejo en Cali",
    rifa: "Moto Yamaha MT-03 2027",
    estado: "En revisión",
    linea: "Enviado el 30/11/2026 a las 09:40 · 00:28",
    duracion: "00:28",
    texto: "Hoy probamos la MT-03 2027 que rifamos. Sorteo el 15/01/2027 con la Lotería de Medellín. Boleto a $ 80.000.",
  },
  {
    id: "VD-00218",
    titulo: "Cómo se elige al ganador",
    rifa: "Moto Yamaha MT-03 2027",
    estado: "Publicado",
    linea: "Publicado el 27/11/2026 · 00:41",
    duracion: "00:41",
    vistas: 5902,
    guardados: 128,
    boletos: 12,
    texto: "Gana el boleto cuyas últimas tres cifras coinciden con las del premio mayor de la Lotería de Medellín del 15/01/2027.",
  },
  {
    id: "VD-00215",
    titulo: "Abrimos la caja de la moto",
    rifa: "Moto Yamaha MT-03 2027",
    estado: "Rechazado",
    linea: "Rechazado el 26/11/2026 · 00:35",
    duracion: "00:35",
    motivo:
      "Se ve dinero en efectivo en el segundo 00:08, sobre la mesa. Clover no publica videos con billetes ni fajos de dinero. Corta ese tramo o grábalo de nuevo.",
    texto: "Abrimos la caja de la Yamaha MT-03 2027 que rifamos. Sorteo el 15/01/2027.",
  },
  {
    id: "VD-00209",
    titulo: "Así es la MT-03 2027",
    rifa: "Moto Yamaha MT-03 2027",
    estado: "Publicado",
    linea: "Publicado el 24/11/2026 · 00:30",
    duracion: "00:30",
    vistas: 12480,
    guardados: 316,
    boletos: 41,
    texto: "Así es la Yamaha MT-03 2027 que rifamos. Sorteo el 15/01/2027 con la Lotería de Medellín. Boleto a $ 80.000.",
  },
  {
    id: "VD-00142",
    titulo: "Presentación de la CB190R",
    rifa: "Moto Honda CB190R 2026",
    estado: "Retirado",
    linea: "Retirado el 18/09/2026 · 00:33",
    duracion: "00:33",
    vistas: 20115,
    guardados: 402,
    boletos: 63,
    motivo: "Se retiró solo cuando cerraron las ventas de la rifa. Los videos se muestran mientras su rifa está en venta.",
    texto: "Presentación de la Honda CB190R 2026 que rifamos. Sorteo el 18/09/2026 con la Lotería de Medellín.",
  },
];

/** Resumen del mes de R21 (solo videos publicados de noviembre). */
export const RESUMEN_MES = { titulo: "Noviembre de 2026 · videos publicados", vistas: 18382, guardados: 444, boletos: 53 };

// ---------------------------------------------------------------- Chat (R23)

export interface MensajeGuion {
  id: string;
  autor: "comprador" | "rifador" | "automatica";
  texto: string;
  hora: string;
  avisos?: AvisoOcultado[];
  leido?: boolean;
}

/** Conversación con laura.r tal como la dibuja R23 (el paquete trae otra). */
export const CHAT_LAURA: MensajeGuion[] = [
  { id: "g1", autor: "comprador", texto: "Hola. ¿A qué hora es el sorteo?", hora: "09:12" },
  {
    id: "g2",
    autor: "automatica",
    texto: "El sorteo es el 15/01/2027 a las 23:00, con la Lotería de Medellín. Gana el boleto cuyas últimas tres cifras coinciden con las del premio mayor.",
    hora: "09:12",
  },
  { id: "g3", autor: "comprador", texto: "Gracias. ¿La moto viene matriculada y con SOAT?", hora: "09:20" },
  {
    id: "g4",
    autor: "rifador",
    texto: "Hola, Laura. Sí: se entrega matriculada a nombre de quien gane y con SOAT por un año. Esos trámites los pagamos nosotros.",
    hora: "09:26",
    leido: true,
  },
  { id: "g5", autor: "comprador", texto: "Perfecto. Mejor te paso mi número y hablamos por fuera: ••••", hora: "09:31", avisos: ["telefono"] },
  { id: "g6", autor: "comprador", texto: "Alguien me mandó este enlace para pagar más barato: •••• ¿Es de ustedes?", hora: "09:34", avisos: ["enlace-pago"] },
];

export const SUGERENCIAS_CHAT = [
  "No es nuestro. Los boletos solo se pagan dentro de Clover, en la ficha de la rifa.",
  "Si alguien te escribe por fuera de Clover para cobrarte, repórtalo desde el menú del chat.",
  "Puedes ver la autorización y la póliza en la ficha de la rifa.",
];

export const AVISO_PRIVADO =
  "Esta conversación es privada. Los teléfonos y los enlaces de pago se ocultan solos. Puedes reportar o bloquear desde el menú.";

/** Aviso que ve el rifador antes de enviar (R23, variante 4). */
export const AVISO_ANTES_DE_ENVIAR: Record<AvisoOcultado, string> = {
  telefono: "Tu mensaje tiene un número de teléfono. Si lo envías, lo ocultamos. En Clover los datos de contacto no se comparten por chat.",
  "enlace-pago": "Tu mensaje tiene un enlace de pago. Si lo envías, lo ocultamos. Los boletos solo se pagan dentro de Clover.",
};

export const MOTIVOS_REPORTE = [
  "Pide o envía pagos por fuera de Clover",
  "Comparte datos de contacto",
  "Lenguaje ofensivo o acoso",
  "Se hace pasar por otra persona",
  "Otro motivo",
];

// ---------------------------------------------------------------- Canal (R24)

export interface Novedad {
  id: string;
  fecha: string;
  texto: string;
  vistas: number | null;
  foto?: string;
}

export const NOVEDADES: Novedad[] = [
  {
    id: "n1",
    fecha: "21/11/2026 · 09:00",
    texto: "Empezamos la venta. La rifa está autorizada con la Res. 0000 de 2026. El sorteo es el 15/01/2027 a las 23:00 con la Lotería de Medellín.",
    vistas: 214,
  },
  {
    id: "n2",
    fecha: "25/11/2026 · 16:20",
    texto: "Llegó la moto a nuestra sede en Cali. Está nueva, en su caja. La factura y la póliza están en la ficha de la rifa.",
    vistas: 356,
    foto: "Foto de la moto en su caja, en la sede de Cali",
  },
  {
    id: "n3",
    fecha: "28/11/2026 · 11:05",
    texto: "Van 602 boletos vendidos de 1.000. Gracias por participar. El ganador es el boleto cuyas últimas tres cifras coinciden con las del premio mayor de la Lotería de Medellín del 15/01/2027.",
    vistas: 389,
  },
];

export const IDEAS_CANAL = [
  { titulo: "Contar cuántos boletos quedan", texto: "Van 640 boletos vendidos de 1.000. Quedan 360. El sorteo es el 15/01/2027 a las 23:00 con la Lotería de Medellín." },
  { titulo: "Recordar la fecha del sorteo", texto: "Recuerden: el sorteo es el 15/01/2027 a las 23:00 con la Lotería de Medellín." },
  {
    titulo: "Explicar cómo se elige al ganador",
    texto: "El ganador es el boleto cuyas últimas tres cifras coinciden con las del premio mayor de la Lotería de Medellín del 15/01/2027.",
  },
];
export const COMPRADORES_CANAL = 412;
export const MAX_NOVEDAD = 500;

// ---------------------------------------------------------------- Grupos (R25)

export interface GrupoF7 {
  id: string;
  nombre: string;
  rol: "Creado por ti" | "Administras";
  miembros: number;
  vista: string;
  fecha: string;
  sinLeer: number;
}

/** Los dos grupos de R25 (el paquete trae «Compradores MT-03» con 96 miembros). */
export const GRUPOS_F7: GrupoF7[] = [
  { id: "GR-1", nombre: "Moteros del Valle", rol: "Creado por ti", miembros: 248, vista: "andres.m: ¿Para cuándo la próxima rifa?", fecha: "29/11/2026", sinLeer: 5 },
  {
    id: "GR-2",
    nombre: "Clientes Motos del Valle Cali",
    rol: "Administras",
    miembros: 1120,
    vista: "Tú: Recuerden que el sorteo es el 15/01/2027.",
    fecha: "27/11/2026",
    sinLeer: 0,
  },
];
export const MAX_GRUPOS = 5;

// ---------------------------------------------------------------- Preguntas (R26)

export interface PreguntaF7 {
  id: string;
  /** Id de la pregunta en el repositorio de ejemplo, para responder por ahí. */
  repoId: string;
  alias: string;
  cuando: string;
  texto: string;
  sugerencia: string;
  respuesta?: string;
}

export const PREGUNTAS_F7: PreguntaF7[] = [
  {
    id: "q1",
    repoId: "PR-1",
    alias: "diana.s",
    cuando: "08:14",
    texto: "¿De qué color es la moto?",
    sugerencia: "Es gris oscuro con detalles negros, como en las fotos de la ficha.",
  },
  {
    id: "q2",
    repoId: "PR-2",
    alias: "juanca88",
    cuando: "29/11/2026",
    texto: "¿La moto se entrega matriculada? ¿Quién paga la matrícula?",
    sugerencia: "Sí. Se entrega matriculada a nombre de quien gane y con SOAT por un año. La matrícula y el SOAT los pagamos nosotros.",
  },
  {
    id: "q3",
    repoId: "PR-3",
    alias: "pao.v",
    cuando: "29/11/2026",
    texto: "¿Tiene garantía?",
    sugerencia:
      "Sí, tiene la garantía de fábrica del fabricante desde el día de la entrega. Las condiciones están en la factura, que puedes ver en la ficha.",
  },
  {
    id: "q4",
    repoId: "PR-4",
    alias: "karen.h",
    cuando: "28/11/2026",
    texto: "¿Qué pasa si no se venden todos los boletos?",
    sugerencia:
      "La rifa se sortea igual el 15/01/2027 con la Lotería de Medellín, se vendan o no todos los boletos. Solo participan los boletos vendidos. Si el número ganador no se vendió, el premio se sortea de nuevo entre los boletos vendidos con el siguiente sorteo de la Lotería de Medellín.",
  },
];
export const RESPONDIDAS_TOTAL = 23;

// ---------------------------------------------------------------- Asistente (R27)

export const PRESENTACION_ASISTENTE =
  "Hola. Soy el Asistente de Clover, una inteligencia artificial. Te ayudo a crear tu rifa y tus videos. Puedo equivocarme: revisa lo que te sugiero. No cambio nada sin que lo confirmes.";
export const PIE_ASISTENTE = "El asistente es una inteligencia artificial y puede equivocarse. No cambia nada sin tu confirmación.";
export const DESCRIPCION_ANTES = "Moto MT03 nueva modelo 2027.";
export const DESCRIPCION_SUGERIDA =
  "Moto Yamaha MT-03 2027, nueva, 0 kilómetros. Se entrega matriculada a nombre de quien gane, con SOAT por un año y garantía de fábrica. Factura a nombre de Motos del Valle S.A.S. Valor del premio: $ 32.000.000. Entrega en nuestra sede de Cali.";

export const FACTURA_LEIDA: { etiqueta: string; valor: string; estado: string; revisar?: boolean; mono?: boolean }[] = [
  { etiqueta: "Vendedor", valor: "Distribuidora de motos (marcador)", estado: "Leído" },
  { etiqueta: "A nombre de", valor: "Motos del Valle S.A.S. · NIT 900.000.000-0", estado: "Coincide con tu cuenta" },
  { etiqueta: "Producto", valor: "Yamaha MT-03 2027", estado: "Coincide con tu rifa" },
  { etiqueta: "Estado", valor: "Nueva, 0 kilómetros", estado: "Cumple la regla" },
  { etiqueta: "Fecha", valor: "05/11/2026", estado: "Leído", mono: true },
  { etiqueta: "Valor con IVA", valor: "$ 32.000.000", estado: "Coincide con tu rifa", mono: true },
  { etiqueta: "Serial (VIN)", valor: "000000000000000?0", estado: "Revisar", revisar: true, mono: true },
  { etiqueta: "Número de motor", valor: "000000?00", estado: "Revisar", revisar: true, mono: true },
];

export const PENDIENTES_RIFA: { texto: string; listo: boolean; paso?: string }[] = [
  { texto: "Premio, fotos y video", listo: true },
  { texto: "Números y precio: 1.000 boletos a $ 80.000", listo: true },
  { texto: "Sorteo: 15/01/2027 · 23:00 · Lotería de Medellín", listo: true },
  { texto: "Factura", listo: true },
  { texto: "Serial y número de motor", listo: false, paso: "/crear-rifa/evidencias" },
  { texto: "Prueba de propiedad (tarjeta de propiedad o certificado)", listo: false, paso: "/crear-rifa/evidencias" },
  { texto: "Póliza por $ 32.000.000: cotízala o sube la tuya", listo: false, paso: "/crear-rifa/poliza" },
];

export const GUION_VIDEO: { tiempo: string; imagen: string; dices: string }[] = [
  { tiempo: "00:00–00:05", imagen: "La moto completa, de frente.", dices: "Esta es la Yamaha MT-03 2027 que rifamos en Clover." },
  { tiempo: "00:05–00:15", imagen: "Detalles: tablero, llantas, factura en la mano.", dices: "Es nueva, 0 kilómetros, y se entrega matriculada y con SOAT." },
  { tiempo: "00:15–00:25", imagen: "Tú a cuadro, junto a la moto.", dices: "Son 1.000 boletos a $ 80.000. El sorteo es el 15/01/2027 con la Lotería de Medellín." },
  {
    tiempo: "00:25–00:30",
    imagen: "La moto de lado.",
    dices: "La autorización y la póliza están en la ficha. Solo para mayores de 18. Juega con responsabilidad.",
  },
];

export const SUBTITULOS: { tiempo: string; texto: string; alerta?: boolean }[] = [
  { tiempo: "00:00", texto: "Hoy probamos la MT-03 2027 que rifamos." },
  { tiempo: "00:06", texto: "Mírenla en la vía, en Cali." },
  { tiempo: "00:12", texto: "Boleto a $ 80.000. Sorteo el 15/01/2027." },
  { tiempo: "00:18", texto: "Lotería de Medellín. 1.000 boletos." },
  { tiempo: "00:21", texto: "Seguro te la llevas.", alerta: true },
  { tiempo: "00:24", texto: "Juega con responsabilidad. Solo mayores de 18." },
];

// ---------------------------------------------------------------- Respuestas automáticas (R28)

export type TemaF7 = "fecha" | "precio" | "ganador" | "autorizacion" | "entrega";

export const TEMAS_F7: { id: TemaF7; titulo: string; ejemplo: string }[] = [
  { id: "fecha", titulo: "Fecha y lotería del sorteo", ejemplo: "El sorteo es el 15/01/2027 a las 23:00, con la Lotería de Medellín." },
  { id: "precio", titulo: "Precio y boletos disponibles", ejemplo: "Cada boleto cuesta $ 80.000. Quedan 360 de 1.000." },
  {
    id: "ganador",
    titulo: "Cómo se elige al ganador",
    ejemplo: "Gana el boleto cuyas últimas tres cifras coinciden con las del premio mayor de la Lotería de Medellín del 15/01/2027.",
  },
  { id: "autorizacion", titulo: "Autorización y póliza", ejemplo: "La rifa está autorizada con la Res. 0000 de 2026 y tiene la Póliza N.º 000000 por $ 32.000.000." },
  { id: "entrega", titulo: "Entrega del premio", ejemplo: "Se entrega en nuestra sede de Cali, matriculada y con SOAT. Coordinamos la fecha con quien gane." },
];

export const NUNCA_CONTESTA = [
  "Pagos por fuera de Clover",
  "Promesas de ganar o “trucos” para ganar",
  "Datos personales tuyos o de otros compradores",
  "Quejas, reclamos y devoluciones",
];

export interface FilaRegistro {
  id: string;
  cuando: string;
  alias: string;
  conversacion: string;
  pregunta: string;
  respuesta?: string;
  tema?: string;
  pasada?: string;
}

export const REGISTRO_F7: FilaRegistro[] = [
  {
    id: "r1",
    cuando: "09:12",
    alias: "laura.r",
    conversacion: "CV-laura",
    pregunta: "¿A qué hora es el sorteo?",
    respuesta: "El sorteo es el 15/01/2027 a las 23:00, con la Lotería de Medellín. Gana el boleto cuyas últimas tres cifras coinciden con las del premio mayor.",
    tema: "Fecha y lotería del sorteo",
  },
  {
    id: "r2",
    cuando: "08:47",
    alias: "diana.s",
    conversacion: "CV-diana",
    pregunta: "¿Cuánto vale el boleto?",
    respuesta: "Cada boleto cuesta $ 80.000. Quedan 366 de 1.000.",
    tema: "Precio y boletos disponibles",
  },
  {
    id: "r3",
    cuando: "08:02",
    alias: "juanca88",
    conversacion: "CV-juanca",
    pregunta: "¿Te puedo pagar por transferencia directa y me guardas el número?",
    pasada: "No la contestó: es un pago por fuera de Clover. Te la pasamos.",
  },
  {
    id: "r4",
    cuando: "29/11/2026 21:40",
    alias: "karen.h",
    conversacion: "CV-laura",
    pregunta: "¿Cómo eligen al ganador?",
    respuesta: "Gana el boleto cuyas últimas tres cifras coinciden con las del premio mayor de la Lotería de Medellín del 15/01/2027.",
    tema: "Cómo se elige al ganador",
  },
];
export const RESUMEN_REGISTRO = "Últimos 7 días: 23 respondidas · 4 pasadas a ti";

// ---------------------------------------------------------------- Mensajes (R22)

/** Hoy y la hora del marco, para listas («09:34» hoy, la fecha antes). */
export const HOY_F7 = "2026-11-30";
