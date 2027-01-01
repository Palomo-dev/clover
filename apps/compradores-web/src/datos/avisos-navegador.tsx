'use client';

/** Con sesión y permiso, este navegador recibe las notificaciones de la cuenta aunque Clover esté cerrado. */
import { useEffect } from 'react';
import { mantenerAvisos } from '@clover/tokens/avisos-navegador';
import { useRepositorio, useSesion } from './proveedor';

export function AvisosDelNavegador() {
  const repo = useRepositorio();
  const cuenta = useSesion().comprador?.id;
  useEffect(() => {
    if (!cuenta) return undefined;
    return mantenerAvisos({ app: 'compradores', llave: () => repo.llaveNavegador(), registrar: (token) => repo.registrarTelefono(token, 'web') });
  }, [repo, cuenta]);
  return null;
}
