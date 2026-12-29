'use client';

/** En la ficha: dónde se vende la rifa y si la puedes comprar desde tu ciudad (tableros FichaLocal y FichaFuera). */
import Link from 'next/link';
import { useState } from 'react';
import type { LugarVenta } from '@clover/datos-compradores';
import { Icono, useIdioma } from '@clover/ui-web';
import type { Ciudad } from './ciudad';
import { DialogoQueLugar } from './lugar';
import { alcance, nombreLugar, seCompraDesde } from './lugar-texto';

/** «Solo Medellín», junto al rifador. Abre qué significa. */
export function LineaLugar({ lugar }: { lugar: LugarVenta }) {
  const { t } = useIdioma();
  const [que, setQue] = useState(false);
  return (
    <>
      <button type="button" className="cw-larifa__lugar" aria-haspopup="dialog" onClick={() => setQue(true)}>
        <Icono nombre="ubicacion" tamano={20} />
        {lugar.tipo === 'departamento' ? t(`Solo ${nombreLugar(lugar)}`) : t(alcance(lugar) ?? '')}
      </button>
      <DialogoQueLugar abierto={que} alCerrar={() => setQue(false)} />
    </>
  );
}

/** Menta si la puedes comprar; amarilla, con la salida, si no. En las de todo el país no sale. */
export function BandaLugar({ lugar, ciudad }: { lugar: LugarVenta; ciudad: Ciudad | null }) {
  const { t } = useIdioma();
  if (lugar.tipo === 'pais') return null;
  const donde = nombreLugar(lugar);
  const puede = seCompraDesde(lugar, ciudad?.municipio);
  if (puede === false && ciudad)
    return (
      <div className="cw-banda-lugar cw-banda-lugar--fuera">
        <p>
          <Icono nombre="ubicacion" />
          <span>
            <b>{t(`Solo se vende en ${donde}`)}</b>
            {t(`Puedes verla, pero no comprarla desde ${ciudad.nombre}.`)}
          </span>
        </p>
        <Link className="cl-btn cl-btn--bloque" href="/rifas">
          {t(`Ver rifas para ${ciudad.nombre}`)}
        </Link>
      </div>
    );
  return (
    <div className="cw-banda-lugar">
      <p>
        <Icono nombre="ubicacion" />
        <span>
          <b>{t(`Solo se vende en ${donde}`)}</b>
          {t(!puede || !ciudad
            ? 'La compran quienes estén ahí. Lo confirmamos al pagar.'
            : ciudad.origen === 'elegida'
              ? `Estás viendo ${ciudad.nombre}. La compras si estás ahí al pagar.`
              : `Estás en ${ciudad.nombre}: la puedes comprar.`)}
        </span>
      </p>
    </div>
  );
}
