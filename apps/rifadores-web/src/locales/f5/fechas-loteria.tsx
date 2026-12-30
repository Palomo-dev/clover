'use client';

/**
 * R9 · ¿Cuándo se sortea? Los días en que juega la lotería, como los da el servidor: si el de siempre es festivo, sale
 * el que juega de verdad, con el porqué. Cada tarjeta dice hasta cuándo se vende.
 */
import { useState } from 'react';
import { diaLargo, textoCierreDeFecha, textoFestivo, type FechaDeLoteria } from '@clover/datos-rifadores';
import { Boton, Icono } from '@clover/ui-web';

/** Cuántas se ven al abrir y cuántas suma «Ver más fechas». */
const TANDA = 6;

export function FechasLoteria({ fechas, elegida, alElegir }: { fechas: readonly FechaDeLoteria[]; elegida?: string | undefined; alElegir: (fecha: string) => void }) {
  const [tandas, setTandas] = useState(1);
  const visibles = Math.max(tandas * TANDA, fechas.findIndex((f) => f.fecha === elegida) + 1);
  return (
    <>
      <div className="rw-c-dias" role="radiogroup" aria-labelledby="r9-cuando" aria-describedby="r9-explica">
        {fechas.slice(0, visibles).map((f) => {
          const festivo = textoFestivo(f);
          return (
            <button key={f.fecha} type="button" role="radio" data-fecha={f.fecha} aria-checked={f.fecha === elegida} className="rw-c-dia" onClick={() => alElegir(f.fecha)}>
              <i aria-hidden="true" />
              <span>
                <b>{diaLargo(f.fecha)}</b>
                <small>{textoCierreDeFecha(f)}</small>
                {festivo ? (
                  <em>
                    <Icono nombre="fecha" tamano={20} />
                    {festivo}
                  </em>
                ) : null}
              </span>
            </button>
          );
        })}
      </div>
      {visibles < fechas.length ? (
        <Boton variante="secundario" compacto className="rw-c-dias__mas" onClick={() => setTandas(Math.floor(visibles / TANDA) + 1)}>
          Ver más fechas
        </Boton>
      ) : null}
    </>
  );
}
