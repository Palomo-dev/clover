'use client';

/** En la ficha: dónde se vende la rifa y si la puedes comprar desde tu ciudad (tableros FichaLocal y FichaFuera). */
import Link from 'next/link';
import { useState } from 'react';
import type { LugarVenta } from '@clover/datos-compradores';
import { Icono, useIdioma } from '@clover/ui-web';
import type { Ciudad } from './ciudad';
import { DialogoQueLugar } from './lugar';
import { Fila, Grupo } from '../f1/celular-piezas';
import { alcance, nombreLugar, seCompraDesde } from './lugar-texto';

/** «Solo Medellín», junto al rifador. Abre qué significa. */
export function LineaLugar({ lugar, completa }: { lugar: LugarVenta; /** En celular: «Se vende solo en Antioquia», en su propia línea. */ completa?: boolean }) {
  const { t } = useIdioma();
  const [que, setQue] = useState(false);
  return (
    <>
      <button type="button" className="cw-larifa__lugar" aria-haspopup="dialog" onClick={() => setQue(true)}>
        <Icono nombre="ubicacion" tamano={20} />
        {completa ? t(lugar.tipo === 'pais' ? 'Se vende en todo el país' : `Se vende solo en ${nombreLugar(lugar)}`) : lugar.tipo === 'departamento' ? t(`Solo ${nombreLugar(lugar)}`) : t(alcance(lugar) ?? '')}
      </button>
      <DialogoQueLugar abierto={que} alCerrar={() => setQue(false)} />
    </>
  );
}

/** En celular, si la rifa es local: dónde se vende y si la puedes comprar desde tu ciudad. Abre qué significa. */
export function FilaLugar({ lugar, ciudad }: { lugar: LugarVenta; ciudad: Ciudad | null }) {
  const [que, setQue] = useState(false);
  if (lugar.tipo === 'pais') return null;
  const puede = seCompraDesde(lugar, ciudad?.municipio);
  const detalle =
    puede === false && ciudad
      ? `Puedes verla, pero no comprarla desde ${ciudad.nombre}.`
      : !puede || !ciudad
        ? 'La compran quienes estén ahí. Lo confirmamos al pagar.'
        : ciudad.origen === 'elegida'
          ? `Estás viendo ${ciudad.nombre}. La compras si estás ahí al pagar.`
          : `Estás en ${ciudad.nombre}: la puedes comprar.`;
  return (
    <>
      <Grupo>
        <Fila
          izquierda={
            <span className="cl-icono-caja ca-caja-trebol">
              <Icono nombre="ubicacion" tamano={20} />
            </span>
          }
          titulo={`Solo se vende en ${nombreLugar(lugar)}`}
          detalle={detalle}
          hoja
          alTocar={() => setQue(true)}
        />
      </Grupo>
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
