'use client';

/** Lo que el asistente agrega con la compra mínima y el lugar (tableros AsistenteMinimo y AsistenteLugar). */
import Link from 'next/link';
import { useState } from 'react';
import { fecha, nombreLoteria, pesos, type Rifa } from '@clover/datos-compradores';
import { Numero } from '@clover/ui-web';
import { FotoRifa } from '@/locales/kit';
import { DialogoQueLugar } from './lugar';

/** Varios números en una sola compra: nada se reserva sin tocar «Sí, reservar los 5». */
export function PropuestaVarios({
  rifa,
  numeros,
  respondida,
  ocupado,
  alReservar,
  alCambiar,
}: {
  rifa: Rifa;
  numeros: string[];
  respondida: boolean;
  ocupado: boolean;
  alReservar: () => void;
  alCambiar: () => void;
}) {
  return (
    <>
      <div className="cw-ia-tarjeta cw-ia-varios">
        <div className="cw-ia-varios__rifa">
          <span className="cw-filas-premio__foto">
            <FotoRifa rifa={rifa} chica />
          </span>
          <span>
            <b>{rifa.nombre}</b>
            <small>
              {fecha(rifa.fechaSorteo)} · {nombreLoteria(rifa.loteria)}
            </small>
          </span>
        </div>
        <ul aria-label="Números">
          {numeros.map((n) => (
            <li key={n}>
              <Numero numero={n} estado="seleccionado" estatico />
            </li>
          ))}
        </ul>
        <p>
          {numeros.length} boletos de {pesos(rifa.precioBoleto, rifa.moneda)}
          <b>{pesos(rifa.precioBoleto * numeros.length, rifa.moneda)}</b>
        </p>
        {!respondida && (
          <button type="button" className="cl-btn cl-btn--compra cl-btn--bloque" disabled={ocupado} onClick={alReservar}>
            {ocupado ? 'Reservando…' : `Sí, reservar los ${numeros.length}`}
          </button>
        )}
      </div>
      {!respondida && (
        <div className="cw-enlaces">
          <button type="button" className="cw-enlace" onClick={alCambiar}>
            Cambiar números
          </button>
          {(rifa.compraMinima ?? 1) > 1 && (
            <Link className="cw-enlace" href="/rifas?minimo=no">
              Ver rifas sin mínimo
            </Link>
          )}
        </div>
      )}
    </>
  );
}

/** «Ver rifas para Medellín» y qué significa cada lugar. */
export function BotonesPorLugar({ ciudad }: { ciudad?: string }) {
  const [que, setQue] = useState(false);
  return (
    <>
      <div className="cw-ia-botones cw-ia-botones--fila">
        <Link className="cl-btn cl-btn--compacto" href="/rifas">
          {ciudad ? `Ver rifas para ${ciudad}` : 'Ver rifas para tu ciudad'}
        </Link>
        <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" aria-haspopup="dialog" onClick={() => setQue(true)}>
          Qué significa cada lugar
        </button>
      </div>
      <DialogoQueLugar abierto={que} alCerrar={() => setQue(false)} />
    </>
  );
}
