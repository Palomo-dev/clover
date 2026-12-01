import type { Motivo, OpcionMotivo } from "../datos/tipos/comun";

/** Mínimo de caracteres del texto libre del motivo. */
export const MINIMO_DETALLE = 10;
export const MAXIMO_DETALLE = 500;

export type ErrorMotivo = "sin_opcion" | "detalle_corto" | "detalle_largo" | "opcion_desconocida";

/**
 * Valida un motivo: opción de la lista + texto libre obligatorio (COMUN §8.2).
 * Devuelve null si es válido.
 */
export function validarMotivo(
  motivo: Partial<Motivo> | undefined,
  opciones?: OpcionMotivo[],
  { minimo = MINIMO_DETALLE, detalleOpcional = false }: { minimo?: number; detalleOpcional?: boolean } = {},
): ErrorMotivo | null {
  if (!motivo?.codigo) return "sin_opcion";
  if (opciones && !opciones.some((o) => o.codigo === motivo.codigo)) return "opcion_desconocida";
  const detalle = (motivo.detalle ?? "").trim();
  if (!(detalleOpcional && detalle.length === 0) && detalle.length < minimo) return "detalle_corto";
  if (detalle.length > MAXIMO_DETALLE) return "detalle_largo";
  return null;
}

export function textoErrorMotivo(error: ErrorMotivo, minimo = MINIMO_DETALLE): string {
  switch (error) {
    case "sin_opcion":
    case "opcion_desconocida":
      return "Elige un motivo de la lista.";
    case "detalle_corto":
      return `Escribe el motivo con al menos ${minimo} caracteres.`;
    case "detalle_largo":
      return `El motivo no puede pasar de ${MAXIMO_DETALLE} caracteres.`;
  }
}

/** Textos con el mínimo por omisión (compatibilidad). */
export const TEXTO_ERROR_MOTIVO: Record<ErrorMotivo, string> = {
  sin_opcion: textoErrorMotivo("sin_opcion"),
  opcion_desconocida: textoErrorMotivo("opcion_desconocida"),
  detalle_corto: textoErrorMotivo("detalle_corto"),
  detalle_largo: textoErrorMotivo("detalle_largo"),
};
