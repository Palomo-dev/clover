import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PaginaReclamo } from '@/locales/f2/reclamos';

export const metadata: Metadata = { title: 'Abrir un reclamo' };

/** C16 · `/perfil/cuenta/reclamo` */
export default function Pagina() {
  return (
    <Suspense>
      <PaginaReclamo />
    </Suspense>
  );
}
