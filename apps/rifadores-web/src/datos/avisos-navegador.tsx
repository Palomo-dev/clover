'use client';

/** Con sesión y permiso, este navegador recibe las notificaciones de la cuenta aunque Clover esté cerrado. */
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { mantenerAvisos } from '@clover/tokens/avisos-navegador';
import { useHidratado } from './hidratado';
import { useRepositorio } from './proveedor';
import { marcaSesion } from './sesion';

export function AvisosDelNavegador() {
  const repo = useRepositorio();
  // Al ingresar o salir se cambia de página: ahí se vuelve a mirar si hay sesión y de quién es.
  usePathname();
  const marca = useHidratado() ? marcaSesion.leer() : null;
  useEffect(() => {
    if (!marca) return undefined;
    return mantenerAvisos({ app: 'rifadores', llave: () => repo.llaveNavegador(), registrar: (token) => repo.registrarTelefono(token, 'web') });
  }, [repo, marca]);
  return null;
}
