/**
 * Datos de la historia del alta que el diseño fija (f4.md) y el repositorio no trae o trae
 * distinto. Manda el diseño; cada constante está anotada en el informe como dato que le falta
 * al repositorio. Todo es inventado o marcador.
 */

/** Correo y celular de ejemplo de R2 (marcadores del diseño). */
export const CORREO_EJEMPLO = "andres.gomez@ejemplo.com";
export const CELULAR_EJEMPLO = "300 000 0000";

/** Línea de tiempo de R4 (registro y envío el lunes 03/03/2025). */
export const LINEA_VERIFICACION = {
  enviada: "03/03/2025 · 10:15",
  aprobada: { revisada: "03/03/2025 · 10:42", aprobada: "03/03/2025 · 10:42" },
  revision: { desde: "03/03/2025 · 10:16", limite: "2025-03-05T18:00:00-05:00", limiteDia: "05/03/2025" },
  rechazada: { revisada: "03/03/2025 · 14:30", rechazada: "03/03/2025 · 14:30" },
} as const;

/** Fechas leídas (simuladas) de los archivos que sube el rifador. */
export const EXPEDICION = { certificado: "27/02/2025", certificacionBancaria: "25/02/2025", vencida: "10/12/2024" } as const;

/** Bancos de ejemplo: la lista real la entrega Clover. Nunca nombres de entidades reales. */
export const BANCOS = [
  "Banco Ejemplo",
  "Banco Ejemplo Cooperativo",
  "Banco Ejemplo Digital",
  "Banco Ejemplo Rural",
  "Caja de Ahorros Ejemplo",
  "Cooperativa Financiera Ejemplo",
] as const;

export type IdMotivo = "reverso" | "frente" | "selfie" | "camara" | "vencida";

/** Catálogo de motivos de rechazo (R4, los mismos del panel A3). `corto`: la frase de Inicio. */
export const MOTIVOS: Record<IdMotivo, { titulo: string; motivo: string; corto: string; pasos: string[]; boton: string; botonCorto: string }> = {
  reverso: {
    titulo: "El reverso quedó\ncortado",
    motivo: "No se ven los números de la parte de abajo.",
    corto: "Quedó cortado el reverso de tu cédula",
    pasos: ["Pon la cédula sobre una superficie oscura", "Aleja un poco el celular hasta ver las cuatro esquinas", "Toma de nuevo solo el reverso"],
    boton: "Repetir el reverso",
    botonCorto: "Repetir la foto",
  },
  frente: {
    titulo: "No se lee\ntu cédula",
    motivo: "La foto del frente salió borrosa y no se ven tus datos.",
    corto: "No se lee el frente de tu cédula",
    pasos: ["Sácala del estuche", "Ponla sobre una mesa, sin flash", "Espera a que la guía se ponga verde"],
    boton: "Repetir el frente",
    botonCorto: "Repetir la foto",
  },
  selfie: {
    titulo: "La selfie\nno coincide",
    motivo: "La cara no se parece a la de la cédula. Suele pasar por poca luz.",
    corto: "La selfie no coincide con tu cédula",
    pasos: ["Pon la luz de frente", "Quítate gafas y gorra", "Sigue las cuatro instrucciones"],
    boton: "Repetir la selfie",
    botonCorto: "Repetir la selfie",
  },
  camara: {
    titulo: "El representante\nno coincide",
    motivo: "El nombre de la cédula no es el del representante legal en el certificado de Cámara de Comercio.",
    corto: "El representante no coincide con el certificado",
    pasos: ["Revisa que el certificado sea el más reciente", "Debe verificarse la persona que figura como representante legal"],
    boton: "Revisar mis datos",
    botonCorto: "Revisar mis datos",
  },
  vencida: {
    titulo: "Tu cédula\nno está vigente",
    motivo: "La cédula está vencida o reportada.",
    corto: "Tu cédula está vencida o reportada",
    pasos: ["Verifícate con tu cédula vigente", "Si crees que es un error, escríbenos"],
    boton: "Hablar con soporte",
    botonCorto: "Hablar con soporte",
  },
};

/** R6 · Sin cupo: la segunda rifa de noviembre (supuesto del diseño). */
export const RIFA_EN_REVISION = { titulo: "Moto Honda XR190L 2027", enviada: "2026-11-27" } as const;

/** R6 · Vacío: el día en que terminó el alta. */
export const HOY_ALTA = "2025-03-03";

/** Cómo reconocer el motivo en el texto que escribe quien revisa (los mismos motivos del panel A3). */
const CLAVES: [RegExp, IdMotivo][] = [
  [/reverso/i, "reverso"],
  [/frente|borrosa/i, "frente"],
  [/selfie/i, "selfie"],
  [/c[aá]mara de comercio|representante/i, "camara"],
  [/vencida|reportada/i, "vencida"],
];

/** El motivo de R4 para un texto del servidor, o `null` si no es de la lista: entonces se muestra tal cual. */
export const motivoDe = (texto?: string): IdMotivo | null => (texto ? (CLAVES.find(([re]) => re.test(texto))?.[1] ?? null) : null);
