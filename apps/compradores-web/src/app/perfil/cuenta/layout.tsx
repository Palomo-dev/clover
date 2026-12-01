import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { CuentaYSoporte } from '@/locales/f2/cuenta';

export const metadata: Metadata = { title: 'Cuenta y soporte' };

/**
 * C16 · Cuenta y soporte. La página vive en el layout para que `/perfil/cuenta/reclamo` abra el diálogo
 * «Abrir un reclamo» sobre la misma página, sin volver a cargarla.
 */
export default function Disposicion({ children }: { children: ReactNode }) {
  return (
    <>
      <CuentaYSoporte />
      {children}
    </>
  );
}
