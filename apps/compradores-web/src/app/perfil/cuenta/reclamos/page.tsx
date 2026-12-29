import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PaginaReclamos } from '@/locales/f2/reclamos';

export const metadata: Metadata = { title: 'Mis reclamos' };

/** C16 · `/perfil/cuenta/reclamos` */
export default function Pagina() {
  return (
    <Suspense>
      <PaginaReclamos />
    </Suspense>
  );
}
