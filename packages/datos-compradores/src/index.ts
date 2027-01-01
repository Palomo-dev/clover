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
export * from './regalos';
export * from './gustos';
export * from './avisos';
export * from './vivo';
export * from './ayuda';
export * from './internacional';
export * from './control';
export * from './logica/formato';
export * from './logica/validaciones';
export * from './logica/reserva';
export * from './logica/chat';
export * from './logica/registro';
export * from './logica/identidad';
export * from './logica/parametros';
export * from './logica/hash';
export * from './logica/transparencia';
export * from './logica/compra-y-entrega';
export * from './logica/pago-prueba';
export * from './logica/cobro';
export * from './logica/qr';
export * from './logica/control';
export * from './logica/vivo';
export * from './logica/reparto';
export * from './logica/ver-rifa-en-vivo';
export * from './logica/vigia-video';
export * from './logica/invitado';
export * from './logica/carrete';
export * from './logica/reproductor';
export * from './logica/video-ficha';
export * from './logica/conteos';
export * from './logica/busqueda';
export * from './textos/control';

/**
 * Elige la implementación: `modo: 'api'` con `baseUrl` usa el backend y nunca mezcla datos de
 * ejemplo: lo que todavía no tiene ruta falla con `no_implementado` (`faltantes`, `apps/compradores-web/BRECHAS-api.md`);
 * cualquier otro valor (o ninguno) usa los datos de ejemplo en memoria.
 */
export function crearRepositorio(entorno: { modo?: string; baseUrl?: string } = {}): RepositorioCompradores {
  if (entorno.modo === 'api') {
    if (!entorno.baseUrl) throw new ErrorDatos('desconocido', 'Falta la dirección de la API (baseUrl).');
    return crearRepositorioApi({ baseUrl: entorno.baseUrl });
  }
  return crearRepositorioEjemplo();
}
