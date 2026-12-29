import type { ReactNode } from 'react';
import { BarraAccion } from '@/locales/kit';

/** Barra pegada abajo solo en celular; mientras está, se quitan las pestañas. Los botones van uno debajo del otro. */
export function BarraCelular({ children, nota }: { children: ReactNode; nota?: string }) {
  return (
    <div className="cw-barra-cel cw-solo-celular">
      <BarraAccion
        accion={
          <>
            {children}
            {nota && <small>{nota}</small>}
          </>
        }
      />
    </div>
  );
}
