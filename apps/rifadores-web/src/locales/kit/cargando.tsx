/** Zona que está cargando: anuncia «Cargando» a los lectores de pantalla y adentro van los esqueletos. */
import type { ReactNode } from 'react';

export { Esqueleto } from '@clover/ui-web';

export function Cargando({ children, etiqueta = 'Cargando' }: { children: ReactNode; etiqueta?: string }) {
  return (
    <div className="rw-cargando" aria-busy="true">
      <span className="cl-solo-lector" role="status">
        {etiqueta}
      </span>
      {children}
    </div>
  );
}
