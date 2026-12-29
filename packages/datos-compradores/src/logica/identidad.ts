/** Qué decirle a la persona cuando una foto de la cédula o del rostro no sirve. */
import { FALLO_CONEXION, falloDelServidor, type FalloFoto } from '@clover/tokens/prueba-vida';
import { ErrorDatos } from '../repositorio';

export type { EstadoVida, FalloFoto, PasoVida, PruebaVida } from '@clover/tokens/prueba-vida';

export function falloDeFoto(error: unknown): FalloFoto {
  if (!(error instanceof ErrorDatos) || error.codigo === 'sin_conexion') return FALLO_CONEXION;
  const d = error.detalle as { codigoApi?: string; detalles?: Record<string, unknown> } | undefined;
  const cerrada = d?.codigoApi === 'PRUEBA_CERRADA' || d?.codigoApi === 'PASO_EQUIVOCADO';
  return falloDelServidor(error.message, { ...d?.detalles, ...(cerrada ? { reinicia: true } : {}) });
}
