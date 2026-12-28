/**
 * Repositorio contra la API de Clover. La implementación vive en el paquete
 * (`@clover/datos-rifadores/api`), la misma que usa la app móvil.
 * Lo que el contrato aún no ofrece lanza su error; nunca responde con datos de ejemplo. Ver BRECHAS-api.md.
 */
import type { RepositorioRifadores } from '@clover/datos-rifadores';
import { crearRepositorioApi as crear } from '@clover/datos-rifadores/api';
import { idiomaActual } from '@/idiomas';
import { avisarSesionReemplazada, avisarSesionVencida, LLAVE_SESION as LLAVE } from './sesion';

/** Con un correo aquí, la web entra sola con esa cuenta (solo si la API dice que es ensayo). Sin él, se ingresa como siempre. */
const CORREO_ENSAYO = process.env.NEXT_PUBLIC_CLOVER_CORREO_ENSAYO;

export function crearRepositorioApi(url: string): RepositorioRifadores {
  const almacen = typeof window === 'undefined' ? null : window.sessionStorage;
  return crear({
    url,
    ...(CORREO_ENSAYO ? { correoEnsayo: CORREO_ENSAYO } : {}),
    // Va en `Accept-Language`: los errores y los textos del servidor llegan en el idioma de la app.
    idioma: idiomaActual,
    token: () => almacen?.getItem(LLAVE) ?? null,
    guardarToken: (t) => (t ? almacen?.setItem(LLAVE, t) : almacen?.removeItem(LLAVE)),
    // Sesión única (A-06): otro dispositivo reemplazó esta sesión.
    alSesionReemplazada: avisarSesionReemplazada,
    alSesionVencida: avisarSesionVencida,
  });
}
