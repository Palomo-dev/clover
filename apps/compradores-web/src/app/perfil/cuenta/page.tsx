import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CuentaYSoporte } from '@/locales/f2/cuenta';

export const metadata: Metadata = { title: 'Cuenta y soporte' };

/** C16 · `/perfil/cuenta` */
export default function Pagina() {
  return (
    <Suspense>
      <CuentaYSoporte />
    </Suspense>
  );
}
