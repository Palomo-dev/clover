import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PaginaReclamoDetalle } from '@/locales/f2/reclamos';

export const metadata: Metadata = { title: 'Detalle del reclamo' };

/** C16 · `/perfil/cuenta/reclamos/[reclamo]` */
export default function Pagina() {
  return (
    <Suspense>
      <PaginaReclamoDetalle />
    </Suspense>
  );
}
