/** Qué decirle a la persona cuando una foto de la cédula o del rostro no sirve. */
import { FALLO_CONEXION, falloDelServidor, type FalloFoto } from '@clover/tokens/prueba-vida';
import { ErrorRepositorio } from './repositorio';

export type { EstadoVida, FalloFoto, PasoVida, PruebaVida } from '@clover/tokens/prueba-vida';

export function falloDeFoto(error: unknown): FalloFoto {
  if (!(error instanceof ErrorRepositorio) || error.codigo === 'red') return FALLO_CONEXION;
  const cerrada = error.codigoApi === 'PRUEBA_CERRADA' || error.codigoApi === 'PASO_EQUIVOCADO';
  return falloDelServidor(error.message, { ...error.detalles, ...(cerrada ? { reinicia: true } : {}) });
}
