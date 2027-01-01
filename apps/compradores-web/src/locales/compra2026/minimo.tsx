'use client';

/** La compra mínima: desde cuántos boletos se compra y por qué (tableros FichaMinimo y MinimoQue). */
import Link from 'next/link';
import { useState } from 'react';
import { pesos, type Rifa } from '@clover/datos-compradores';
import { Icono, useIdioma } from '@clover/ui-web';
import { Dialogo } from '@/locales/kit';
import { Fila, Grupo } from '../f1/celular-piezas';

/** Cuántos boletos hay que llevar: el mínimo de la rifa o, si quedan menos, uno. */
export function minimoDe(rifa: Pick<Rifa, 'compraMinima'>, libres?: number): number {
  const n = rifa.compraMinima ?? 1;
  return libres !== undefined && libres < n ? 1 : n;
}

export function DialogoMinimo({ rifa, abierto, alCerrar }: { rifa: Pick<Rifa, 'compraMinima' | 'precioBoleto' | 'moneda'>; abierto: boolean; alCerrar: () => void }) {
  const { t } = useIdioma();
  const n = rifa.compraMinima ?? 1;
  return (
    <Dialogo
      abierto={abierto}
      alCerrar={alCerrar}
      titulo={t(`Desde ${n} boletos`)}
      className="cw-que cw-que-minimo"
      pie={
        <>
          <button type="button" className="cl-btn cl-btn--bloque" onClick={alCerrar}>
            {t('Entendido')}
          </button>
          <Link className="cl-btn cl-btn--secundario cl-btn--bloque" href="/rifas?minimo=no">
            {t('Ver rifas sin mínimo')}
          </Link>
        </>
      }
    >
      <p>{t(`Este rifador vende sus boletos de a ${n} o más, porque cada pago tiene un costo fijo y el boleto vale muy poco.`)}</p>
      <ul className="cw-que__filas">
        <li>
          <span className="cl-icono-caja">
            <Icono nombre="boleto" />
          </span>
          <span>
            <b>{t('Cada boleto cuesta lo mismo')}</b>
            <small>
              {t(`${pesos(rifa.precioBoleto, rifa.moneda)}, lleves ${n} o ${n * 4}`)}
            </small>
          </span>
        </li>
        <li>
          <span className="cl-icono-caja">
            <Icono nombre="azar" />
          </span>
          <span>
            <b>{t('Tú escoges los números')}</b>
            <small>{t('A mano o al azar')}</small>
          </span>
        </li>
        <li>
          <span className="cl-icono-caja">
            <Icono nombre="tarjeta" />
          </span>
          <span>
            <b>{t('Es por compra')}</b>
            <small>{t(`Si vuelves otro día, también desde ${n}`)}</small>
          </span>
        </li>
        <li>
          <span className="cl-icono-caja">
            <Icono nombre="check" />
          </span>
          <span>
            <b>{t(`Si quedan menos de ${n}`)}</b>
            <small>{t('Puedes llevarte los que queden')}</small>
          </span>
        </li>
      </ul>
    </Dialogo>
  );
}

/** «Se compra desde 5 boletos · Son $ 10.000 por compra». Abre el porqué. */
export function FilaMinimo({ rifa, enGrupo }: { rifa: Pick<Rifa, 'compraMinima' | 'pagoMinimo' | 'precioBoleto' | 'moneda'>; /** En celular: una fila en su tarjeta, como en la app. */ enGrupo?: boolean }) {
  const { t } = useIdioma();
  const [abierto, setAbierto] = useState(false);
  const n = rifa.compraMinima ?? 1;
  const detalle = `Son ${pesos(rifa.pagoMinimo ?? n * rifa.precioBoleto, rifa.moneda)} por compra`;
  if (enGrupo)
    return (
      <>
        <Grupo>
          <Fila icono="boleto" titulo={`Se compra desde ${n} boletos`} detalle={detalle} hoja alTocar={() => setAbierto(true)} />
        </Grupo>
        <DialogoMinimo rifa={rifa} abierto={abierto} alCerrar={() => setAbierto(false)} />
      </>
    );
  return (
    <>
      <button type="button" className="cw-minimo" aria-haspopup="dialog" onClick={() => setAbierto(true)}>
        <span className="cl-icono-caja">
          <Icono nombre="boleto" />
        </span>
        <span>
          <b>{t(`Se compra desde ${n} boletos`)}</b>
          <small>{t(detalle)}</small>
        </span>
        <Icono nombre="adelante" tamano={20} />
      </button>
      <DialogoMinimo rifa={rifa} abierto={abierto} alCerrar={() => setAbierto(false)} />
    </>
  );
}
