/** Configuración por variables de entorno (archivo `.env`). */
export type OrigenDatos = "ejemplo" | "api";

export const configuracion = {
  /** `EXPO_PUBLIC_DATOS=ejemplo|api`: qué implementación del repositorio usan las pantallas. */
  datos: (process.env.EXPO_PUBLIC_DATOS === "api" ? "api" : "ejemplo") as OrigenDatos,
  /** `EXPO_PUBLIC_ENTORNO=ensayo|produccion`: en ensayo la pasarela es de prueba y no cobra. */
  ensayo: process.env.EXPO_PUBLIC_ENTORNO !== "produccion",
  apiUrl: process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8000",
};

/** Textos fijos de producto que se repiten en varias pantallas. */
export const TEXTOS = {
  responsable: "Juega con responsabilidad · +18 · Aplican condiciones",
  asistente: "Asistente de Clover · IA",
  abrirAjustes: "Abrir ajustes del teléfono",
} as const;
