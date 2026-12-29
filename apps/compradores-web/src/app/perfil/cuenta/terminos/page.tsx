import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PaginaTerminos } from '@/locales/f2/cuenta-paginas';

export const metadata: Metadata = { title: 'Términos y condiciones' };

/** C16 · `/perfil/cuenta/terminos` */
export default function Pagina() {
  return (
    <Suspense>
      <PaginaTerminos />
    </Suspense>
  );
}
