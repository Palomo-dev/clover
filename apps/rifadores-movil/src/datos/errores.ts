/** Cómo se le cuenta a la persona lo que respondió el servidor. */
import { ErrorRepositorio } from "@clover/datos-rifadores";

/** El mensaje del servidor, o `null` si no hubo respuesta (sin conexión). Un 429 también es respuesta. */
export function mensajeServidor(e: unknown): string | null {
  return e instanceof ErrorRepositorio && (e.codigoApi || e.codigo !== "red") && e.message ? e.message : null;
}

export const codigoServidor = (e: unknown): string => (e instanceof ErrorRepositorio ? e.codigoApi : "");

/** El campo que el servidor señala, si señala uno. */
export const campoServidor = (e: unknown): string => (e instanceof ErrorRepositorio && typeof e.detalles.campo === "string" ? e.detalles.campo : "");
