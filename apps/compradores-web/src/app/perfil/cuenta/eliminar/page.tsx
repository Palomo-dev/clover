import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PaginaEliminarCuenta } from '@/locales/f2/cuenta-paginas';

export const metadata: Metadata = { title: 'Eliminar mi cuenta' };

/** C16 · `/perfil/cuenta/eliminar` */
export default function Pagina() {
  return (
    <Suspense>
      <PaginaEliminarCuenta />
    </Suspense>
  );
}
