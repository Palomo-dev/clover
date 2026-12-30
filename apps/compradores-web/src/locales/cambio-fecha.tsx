'use client';

/** El sorteo pasó a otro día: el aviso verde del boleto y de la página de la rifa. */
import { avisoCambioFecha, type Rifa } from '@clover/datos-compradores';
import { Bloque, Icono, useIdioma } from '@clover/ui-web';

export function CambioDeFecha({ rifa, conBoleto = false }: { rifa: Pick<Rifa, 'fechaSorteo' | 'cambioFecha'>; conBoleto?: boolean }) {
  const { t } = useIdioma();
  const aviso = avisoCambioFecha(rifa, conBoleto);
  if (!aviso) return null;
  return (
    <Bloque tono="menta" como="div" role="status" className="cw-cambio-fecha">
      <Icono nombre="fecha" />
      <div>
        <h2>{t(aviso.titulo)}</h2>
        <p>
          {t(aviso.texto)}
          {rifa.cambioFecha?.enlace && (
            <>
              {' '}
              <a className="cl-enlace" href={rifa.cambioFecha.enlace} target="_blank" rel="noopener noreferrer">
                {t('Ver el aviso de la lotería')}
              </a>
            </>
          )}
        </p>
      </div>
    </Bloque>
  );
}
