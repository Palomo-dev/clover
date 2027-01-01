'use client';

/** El resultado en celular, como en la app (`flujos/f6/ganador.tsx`): el boleto ganador, las cifras que cuentan y la hoja «Cómo se elige al ganador». */
import type { ReactNode } from 'react';
import { formatearFecha, numeroBoleto, textoAyudaSorteo, type Rifa, type TamanoRifa } from '@clover/datos-rifadores';
import { Bloque, Boton, Icono, useIdioma } from '@clover/ui-web';
import { CifrasPremio, partirPremio } from '../piezas-sorteo';
import { CifraApp, HojaApp } from './piezas';

/** Menta mientras se verifica a quien ganó; Trébol cuando ya es definitivo. */
export function BloqueGanador({ boleto, definitivo, nombre, detalle }: { boleto: string; definitivo: boolean; nombre: string; detalle?: string | undefined }) {
  const { t } = useIdioma();
  const gris = definitivo ? '' : ' is-verde';
  return (
    <Bloque tono={definitivo ? 'trebol' : 'menta'} className="rwa-bloque">
      <p className="rwa-pief">{t(definitivo ? 'Ganó el boleto' : 'Boleto ganador')}</p>
      <CifraApp numero valor={boleto} className={gris.trim()} />
      <h2 className={`rwa-h2${gris}`} style={{ marginTop: 4 }}>{t(nombre)}</h2>
      {detalle ? <p className={`rwa-pief15${gris}`}>{t(detalle)}</p> : null}
    </Bloque>
  );
}

/** El número en grande sobre la página, cuando no hay nada que celebrar todavía. */
export function NumeroSuelto({ rotulo, numero, titulo, children }: { rotulo: string; numero: string; titulo: string; children: ReactNode }) {
  const { t } = useIdioma();
  return (
    <div>
      <p className="rwa-pief is-2">{t(rotulo)}</p>
      <div style={{ maxWidth: 230 }}>
        <CifraApp numero valor={numero} />
      </div>
      <h2 className="rwa-h1" style={{ marginTop: 8 }}>{t(titulo)}</h2>
      <p className="rwa-cuerpo is-2" style={{ marginTop: 8 }}>{typeof children === 'string' ? t(children) : children}</p>
    </div>
  );
}

const EJEMPLO = { numero: '5427', serie: '123' };

export function HojaComo({ rifa, tamano, resultado, alCerrar }: { rifa: Rifa; tamano: TamanoRifa; resultado?: { numero: string; serie?: string | undefined } | undefined; alCerrar: () => void }) {
  const { t } = useIdioma();
  const r = resultado ?? EJEMPLO;
  const partes = partirPremio(r.numero, r.serie, tamano);
  const ganador = numeroBoleto(Number(`${partes.serie?.cuentan ?? ''}${partes.cuentan}`) % rifa.boletos, tamano.cifras);
  return (
    <HojaApp titulo="Cómo se elige al ganador" alCerrar={alCerrar} acciones={<Boton onClick={alCerrar}>{t('Entendido')}</Boton>}>
      <div className="rwa-como">
        <p className="rwa-cuerpo">{t(textoAyudaSorteo(tamano, rifa.loteria, formatearFecha(rifa.fechaSorteo)))}</p>
        {resultado ? null : <p className="rwa-pie is-2">{t(`Por ejemplo, si sale el ${EJEMPLO.numero}${partes.serie ? ` con la serie ${EJEMPLO.serie}` : ''}:`)}</p>}
        <CifrasPremio numero={r.numero} partes={partes} />
        <p className="rwa-como__es">
          <Icono nombre="adelante" tamano={20} />
          <b className="rw-cifra-grupo rw-cifra-grupo--tinta">{ganador}</b>
          <span className="rwa-pief15">{t('es el boleto ganador')}</span>
        </p>
        <p className="rwa-pie is-2">{t('Si cae en un boleto sin vender, no hay ganador en ese intento. Los boletos vendidos vuelven a participar en otra fecha.')}</p>
      </div>
    </HojaApp>
  );
}
