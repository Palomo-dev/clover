'use client';

/** Lo que Descubrir agrega a un combo y a una rifa con mínimo (tableros DescubrirCombo y DescubrirMinimo, y los de tableta). */
import { useState } from 'react';
import { diaMes, hora, miles, pesos, type PremioRifa, type Rifa } from '@clover/datos-compradores';
import { Etiqueta, Icono } from '@clover/ui-web';
import { disponibles } from '@/locales/f1/comun';
import { DialogoPremio, cuantosPremios, esCombo, palabraPremio } from './combo';
import { FotoDePremio } from './dibujos';
import { alcance } from './lugar-texto';
import { FilaMinimo, minimoDe } from './minimo';

export const conExtra = (rifa: Rifa): boolean => esCombo(rifa) || minimoDe(rifa, disponibles(rifa)) > 1;

/** Sobre el video: qué premio se ve, o cuánto cuesta y desde cuántos se compra. Sin `alCambiar`, los premios solo se leen. */
export function ChipsVideo({ rifa, cual, alCambiar, sePulsa = () => true, className }: { rifa: Rifa; cual: number; alCambiar: (i: number) => void; sePulsa?: (p: PremioRifa) => boolean; className?: string }) {
  const clase = ['cw-des__chips', className ?? ''].filter(Boolean).join(' ');
  if (esCombo(rifa))
    return (
      <div className={clase} role="group" aria-label="Premios del combo">
        {(rifa.premios ?? []).map((p, i) =>
          sePulsa(p) ? (
            <button key={p.id} type="button" aria-pressed={i === cual} onClick={() => alCambiar(i)}>
              {palabraPremio(p)}
            </button>
          ) : (
            <span key={p.id}>{palabraPremio(p)}</span>
          ),
        )}
      </div>
    );
  const n = minimoDe(rifa, disponibles(rifa));
  return n > 1 ? (
    <p className={clase}>
      <span>{pesos(rifa.precioBoleto, rifa.moneda)} cada boleto</span>
      <span className="is-activo">Mínimo {n}</span>
    </p>
  ) : null;
}

/** «3 premios», junto a «En venta». */
export const ChapaPremios = ({ rifa }: { rifa: Rifa }) =>
  esCombo(rifa) ? (
    <Etiqueta tono="exito" icono="regalo">
      {`${cuantosPremios(rifa)} premios`}
    </Etiqueta>
  ) : null;

/** La línea debajo del nombre: cambia con el ancho, como en los tableros. */
export function LineaRifa({ rifa }: { rifa: Rifa }) {
  const n = minimoDe(rifa, disponibles(rifa));
  const combo = esCombo(rifa);
  const dia = `Sortea el ${diaMes(rifa.fechaSorteo)}`;
  const conLugar = [alcance(rifa.lugar), dia, hora(rifa.fechaSorteo)].filter(Boolean).join(' · ');
  return (
    <p className="cw-des__linea">
      <span className="cw-des__ancho">{combo ? `Una persona gana los ${cuantosPremios(rifa)}` : conLugar}</span>
      <span className="cw-des__tableta">{n > 1 ? `Desde ${n} boletos de ${pesos(rifa.precioBoleto, rifa.moneda)} · ${dia}` : conLugar}</span>
      <span className="cw-solo-celular">
        {dia} · {miles(disponibles(rifa))} disponibles
      </span>
    </p>
  );
}

/** Los premios en filas; cada una abre los datos de ese premio. */
export function PremiosEnPanel({ rifa }: { rifa: Rifa }) {
  const [abierto, setAbierto] = useState<PremioRifa | null>(null);
  return (
    <>
      <ul className="cw-des__premios">
        {(rifa.premios ?? []).map((p) => (
          <li key={p.id}>
            <button type="button" aria-haspopup="dialog" onClick={() => setAbierto(p)}>
              <span className="cw-filas-premio__foto">
                <FotoDePremio premio={p} />
              </span>
              <span>
                <b>{p.nombre}</b>
                <strong>{pesos(p.valor, p.moneda)}</strong>
              </span>
              <Icono nombre="adelante" tamano={20} />
            </button>
          </li>
        ))}
      </ul>
      <DialogoPremio premio={abierto} alCerrar={() => setAbierto(null)} />
    </>
  );
}

export { FilaMinimo };
