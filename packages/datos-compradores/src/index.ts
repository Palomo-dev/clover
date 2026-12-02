/**
 * @clover/datos-compradores: tipos del dominio del comprador, repositorio de datos y lógica pura.
 * Las pantallas piden un repositorio con `crearRepositorio` y solo leen y escriben por él.
 */
import { crearRepositorioApi } from './api';
import { crearRepositorioEjemplo } from './ejemplo/repositorio';
import { ErrorDatos, type RepositorioCompradores } from './repositorio';

export * from './tipos';
export * from './transparencia';
export * from './repositorio';
export * from './logica/formato';
export * from './logica/validaciones';
export * from './logica/reserva';
export * from './logica/chat';
export * from './logica/registro';
export * from './logica/parametros';
export * from './logica/hash';
export * from './logica/transparencia';

/**
 * Elige la implementación: `modo: 'api'` con `baseUrl` usa el backend, con el de ejemplo como respaldo
 * para lo que el contrato todavía no ofrece (ver `faltantes` y `apps/compradores-web/BRECHAS-api.md`);
 * cualquier otro valor (o ninguno) usa los datos de ejemplo en memoria.
 */
export function crearRepositorio(entorno: { modo?: string; baseUrl?: string } = {}): RepositorioCompradores {
  if (entorno.modo === 'api') {
    if (!entorno.baseUrl) throw new ErrorDatos('desconocido', 'Falta la dirección de la API (baseUrl).');
    return crearRepositorioApi({ baseUrl: entorno.baseUrl, respaldo: crearRepositorioEjemplo() });
  }
  return crearRepositorioEjemplo();
}
