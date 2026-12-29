/**
 * Estado de las acciones del servidor para `useActionState`. Sin `next/headers`:
 * los componentes cliente importan de aquí (no de acciones/comun.ts).
 */
import type { CodigoError } from "@/datos/tipos/comun";
import type { ClavesSenales } from "@/datos/tipos/operacion";

export interface EstadoAccion {
  ok?: boolean;
  mensaje?: string;
  error?: CodigoError;
  /** Errores por campo, con el `name` del campo: { motivo_detalle: "…" }. */
  campos?: Record<string, string>;
}

/** Las claves de la transmisión solo viven en la pantalla de quien las pidió. */
export interface EstadoClaves extends EstadoAccion {
  claves?: ClavesSenales;
}

export const ESTADO_INICIAL: EstadoAccion = {};
