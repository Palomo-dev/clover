import type { ReactNode } from 'react';
import { InsigniaVerificado } from '@clover/ui-web';
import { Pagina } from '@/locales';
import { IconoLugar } from './iconos';

/** Página Trébol de cierre: «Clover cumplió», «Ya son tuyos los 3». En celular va alineada a la izquierda. */
export function PaginaCumplida({ icono, titulo, texto, acciones }: { icono: 'insignia' | 'corona'; titulo: string; texto: string; acciones: ReactNode }) {
  return (
    <Pagina className="cw-cumplida">
      <div className="cw-cumplida__caja" aria-live="polite">
        {icono === 'insignia' ? (
          <InsigniaVerificado tamano={40} decorativo className="cw-cumplida__insignia" />
        ) : (
          <span className="cw-cumplida__icono" aria-hidden="true">
            <IconoLugar nombre="corona" />
          </span>
        )}
        <h1>{titulo}</h1>
        <p>{texto}</p>
        <div className="cw-cumplida__acciones">{acciones}</div>
      </div>
    </Pagina>
  );
}
