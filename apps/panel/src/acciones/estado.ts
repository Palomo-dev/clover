/**
 * Estado de las acciones del servidor para `useActionState`. Sin `next/headers`:
 * los componentes cliente importan de aquí (no de acciones/comun.ts).
 */
import type { CodigoError } from "@/datos/tipos/comun";

export interface EstadoAccion {
  ok?: boolean;
  mensaje?: string;
  error?: CodigoError;
  /** Errores por campo, con el `name` del campo: { motivo_detalle: "…" }. */
  campos?: Record<string, string>;
}

export const ESTADO_INICIAL: EstadoAccion = {};
