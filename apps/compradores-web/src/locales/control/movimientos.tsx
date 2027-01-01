'use client';

/** Lo que ha gastado: una barra por mes y las compras del mes elegido. Va en «Tu control» y en «En qué has gastado». */
import Link from 'next/link';
import { cantidad, fechaCorta, mesCorto, nombreMes, pesos, plataCorta, type ActividadGasto } from '@clover/datos-compradores';
import { Icono } from '@/locales';
import { RUTA, useTexto } from './piezas';

/** «0427 y 0433» o «12 números». */
export function numerosDe(n: string[]): string {
  if (n.length > 3) return cantidad(n.length, 'número');
  return n.length > 1 ? `${n.slice(0, -1).join(', ')} y ${n[n.length - 1]}` : (n[0] ?? '');
}

/** Una barra por mes con su valor encima. Al pulsarla se ve ese mes. */
export function Meses({ datos, alElegir }: { datos: ActividadGasto; alElegir?: (mes: string) => void }) {
  const t = useTexto();
  const tope = Math.max(1, ...datos.meses.map((m) => m.gastado));
  return (
    <section className="cw-tarjeta" aria-labelledby="ctl-meses">
      <h2 id="ctl-meses">{t('Últimos 6 meses')}</h2>
      <ul className="cw-ctl__meses">
        {datos.meses.map((m) => {
          const este = m.mes === datos.mes;
          const dentro = (
            <>
              <span className="cl-oculto">
                {t(nombreMes(m.mes))}: {t(pesos(m.gastado, datos.moneda))}
              </span>
              <small aria-hidden="true">{t(plataCorta(m.gastado))}</small>
              <i aria-hidden="true" style={{ height: `${Math.max(3, Math.round((m.gastado / tope) * 100))}%` }} />
              <em aria-hidden="true">{t(mesCorto(m.mes))}</em>
            </>
          );
          return (
            <li key={m.mes} className={este ? 'is-elegido' : undefined}>
              {alElegir ? (
                <button type="button" aria-pressed={este} onClick={() => alElegir(m.mes)}>
                  {dentro}
                </button>
              ) : (
                <span>{dentro}</span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function Compras({ datos, maximo }: { datos: ActividadGasto; /** Solo las primeras, con «Ver todo». */ maximo?: number }) {
  const t = useTexto();
  const plata = (v: number) => pesos(v, datos.moneda);
  const mes = (nombreMes(datos.mes).split(' de ')[0] ?? '').toLowerCase();
  const lista = maximo ? datos.compras.slice(0, maximo) : datos.compras;
  return (
    <section className="cw-tarjeta" aria-labelledby="ctl-compras">
      <div className="cw-ctl__cabeza">
        <h2 id="ctl-compras">{t(`Compras de ${mes}`)}</h2>
        {maximo !== undefined && (
          <Link className="cl-enlace" href={`${RUTA}/actividad`}>
            {t('Ver todo')}
          </Link>
        )}
      </div>
      {lista.length > 0 ? (
        <div className="cw-lista26 cw-lista26--lisa">
          {lista.map((c) => (
            <Link key={c.boletoId} className="cw-fila26" href={`/boletos/${c.boletoId}`}>
              <span className="cl-icono-caja">
                <Icono nombre="boleto" />
              </span>
              <span className="cw-fila26__texto">
                <b>{t(c.rifa)}</b>
                <small>
                  {[fechaCorta(c.compradaEn), t(numerosDe(c.numeros)), c.devuelto > 0 ? t(c.devuelto >= c.valor ? 'Devuelto' : `Te devolvimos ${plata(c.devuelto)}`) : ''].filter(Boolean).join(' · ')}
                </small>
              </span>
              <b className="cw-ctl__valor">{t(plata(c.valor))}</b>
            </Link>
          ))}
        </div>
      ) : (
        <p className="cw-apoyo">{t('Ese mes no compraste.')}</p>
      )}
    </section>
  );
}
