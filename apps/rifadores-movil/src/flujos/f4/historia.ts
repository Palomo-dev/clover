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
  revision: { desde: "Desde 03/03/2025 · 10:16", limite: "05/03/2025 · 18:00", limiteDia: "05/03/2025" },
  videollamada: { limite: "06/03/2025 · 18:00" },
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

/** Catálogo de motivos de rechazo (R4, mismo texto del panel A3). */
export const MOTIVOS: Record<IdMotivo, { motivo: string; pasos: string[]; boton: string; titulo: string }> = {
  reverso: {
    titulo: "Falta corregir una foto",
    motivo: "El reverso de la cédula quedó cortado: no se ven los números de la parte de abajo.",
    pasos: [
      "Pon la cédula sobre una superficie oscura.",
      "Aleja un poco el celular hasta ver las cuatro esquinas.",
      "Toma de nuevo solo el reverso.",
    ],
    boton: "Corregir la foto del reverso",
  },
  frente: {
    titulo: "Falta corregir una foto",
    motivo: "La foto del frente está borrosa y no se leen tus datos.",
    pasos: ["Toma de nuevo el frente con buena luz y el celular quieto."],
    boton: "Corregir la foto del frente",
  },
  selfie: {
    titulo: "Falta corregir una foto",
    motivo: "La selfie no coincide con la foto de tu cédula.",
    pasos: ["Repite la selfie mirando de frente, sin gafas ni gorra. Si cambiaste mucho de aspecto, pide videollamada."],
    boton: "Repetir la selfie",
  },
  camara: {
    titulo: "Falta corregir una foto",
    motivo: "El nombre de la cédula no coincide con el representante legal del certificado de Cámara de Comercio.",
    pasos: ["Revisa que el certificado sea el más reciente o que se verifique la persona que figura como representante legal."],
    boton: "Revisar mis datos",
  },
  vencida: {
    titulo: "Falta corregir una foto",
    motivo: "La cédula está vencida o reportada.",
    pasos: ["Verifícate con tu cédula vigente. Si crees que es un error, escríbenos."],
    boton: "Hablar con soporte",
  },
};

/** R6 · Sin cupo: la segunda rifa de noviembre (supuesto del diseño). */
export const RIFA_EN_REVISION = { titulo: "Moto Honda XR190L 2027", enviada: "2026-11-27" } as const;

/** R6 · Vacío: el día en que terminó el alta. */
export const HOY_ALTA = "2025-03-03";
