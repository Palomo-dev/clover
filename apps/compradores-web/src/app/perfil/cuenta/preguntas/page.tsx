import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PaginaPreguntas } from '@/locales/f2/preguntas';

export const metadata: Metadata = { title: 'Preguntas frecuentes' };

/** `/perfil/cuenta/preguntas`: se lee sin sesión. */
export default function Pagina() {
  return (
    <Suspense>
      <PaginaPreguntas />
    </Suspense>
  );
}
