'use client';

/**
 * Los combos: una rifa con varios premios que gana una sola persona (tableros FichaCombo, FichaComboHogar, ComboApto,
 * PagoCombo, BoletoCombo, GanadorCombo).
 */
import { useState, type ReactNode } from 'react';
import { corto, enumerar, pesos, type PremioRifa, type Rifa } from '@clover/datos-compradores';
import { Icono } from '@clover/ui-web';
import { Dialogo } from '@/locales/kit';
import { FotoDePremio } from './dibujos';
import { IconoLugar } from './iconos';

/** «los 3», para las frases del combo. */
export const cuantosPremios = (rifa: Pick<Rifa, 'premios'>): number => rifa.premios?.length ?? 0;
export const esCombo = (rifa: Pick<Rifa, 'esCombo' | 'premios'>): boolean => Boolean(rifa.esCombo) && cuantosPremios(rifa) > 1;

/** «Si sale, te llevas el apartamento, el carro y la moto.» */
export const teLlevas = (rifa: Pick<Rifa, 'premios'>): string =>
  `Si sale, te llevas ${enumerar((rifa.premios ?? []).map((p) => corto({ nombre: p.nombre, ...(p.tipo === 'vehiculo' ? { categoriaCodigo: palabraPremio(p).toLowerCase() } : {}) })))}.`;

/** «Apartamento», «Carro», «Moto», «Nevera»: el premio en una palabra, para chapas y pestañas. */
export function palabraPremio(p: Pick<PremioRifa, 'nombre' | 'tipo' | 'categoria'>): string {
  if (p.tipo === 'vehiculo') return /\bmoto/i.test(`${p.nombre} ${p.categoria ?? ''}`) ? 'Moto' : 'Carro';
  return p.nombre.split(' ')[0] ?? p.nombre;
}

/** ¿Hay algo más que decir de este premio que su nombre y su valor? */
const conDetalle = (p: PremioRifa) => Boolean(p.descripcion || p.datos?.length || p.tipo !== 'articulo');

export function UnaPersonaGana({ n }: { n: number }) {
  return (
    <section className="cw-uno cl-bloque cl-bloque--trebol">
      <span className="cw-uno__icono">
        <IconoLugar nombre="corona" />
      </span>
      <div>
        <h2>Una persona gana los {n}</h2>
        <p>Con un solo boleto. No se reparten.</p>
      </div>
    </section>
  );
}

/** Un premio por dentro: descripción, datos y los papeles que Clover revisó. */
export function DialogoPremio({ premio, alCerrar }: { premio: PremioRifa | null; alCerrar: () => void }) {
  return (
    <Dialogo
      abierto={premio !== null}
      alCerrar={alCerrar}
      titulo={premio?.nombre ?? ''}
      className="cw-premio-combo"
      pie={
        <button type="button" className="cl-btn cl-btn--grande cl-btn--bloque" onClick={alCerrar}>
          Cerrar
        </button>
      }
    >
      {premio && (
        <>
          <div className="cw-premio-combo__foto">
            <FotoDePremio premio={premio} />
          </div>
          {premio.descripcion && <p className="cw-premio-combo__texto">{premio.descripcion}</p>}
          <dl className="cw-larifa__datos cw-premio-combo__datos">
            <div>
              <dt>Valor</dt>
              <dd>{pesos(premio.valor, premio.moneda)}</dd>
            </div>
            {/* La matrícula va con los papeles, en Garantías. */}
            {premio.datos?.filter((d) => !/matr[ií]cula/i.test(d.rotulo)).map((d) => (
              <div key={d.rotulo}>
                <dt>{d.rotulo}</dt>
                <dd>{d.valor}</dd>
              </div>
            ))}
            {premio.entregaTexto && (
              <div>
                <dt>Entrega</dt>
                <dd>{premio.entregaTexto}</dd>
              </div>
            )}
          </dl>
          {premio.revisado && premio.papeles && premio.papeles.length > 0 && (
            <>
              <h3>Papeles que revisamos</h3>
              <ul className="cw-papeles">
                {premio.papeles.map((p) => (
                  <li key={p}>
                    <span className="cl-icono-caja">
                      <Icono nombre="documento" />
                    </span>
                    <span>{p}</span>
                    <Icono nombre="check" tamano={20} className="cw-garantias__ok" />
                  </li>
                ))}
              </ul>
              <p className="cw-premio-combo__nota">
                {premio.tipo === 'vivienda' ? 'Está a nombre del rifador, sin hipoteca ni embargos. ' : ''}Lo volvemos a revisar antes del sorteo.
              </p>
            </>
          )}
        </>
      )}
    </Dialogo>
  );
}

/** «Los 3 premios»: tarjetas desde 768 y filas en celular. Cada una abre lo suyo si hay más que contar. */
export function PremiosDelCombo({ rifa }: { rifa: Rifa }) {
  const [abierto, setAbierto] = useState<PremioRifa | null>(null);
  const premios = rifa.premios ?? [];
  return (
    <>
      <ul className="cw-premios" data-n={premios.length}>
        {premios.map((p) => {
          const contenido = (
            <>
              <span className="cw-premios__foto">
                <FotoDePremio premio={p} />
              </span>
              <span className="cw-premios__texto">
                <b>{p.nombre}</b>
                {p.detalle && <small>{p.detalle}</small>}
                <span className="cw-premios__valor">{pesos(p.valor, p.moneda)}</span>
              </span>
              {conDetalle(p) && <Icono nombre="adelante" tamano={20} className="cw-premios__ver" />}
            </>
          );
          return (
            <li key={p.id}>
              {conDetalle(p) ? (
                <button type="button" aria-haspopup="dialog" onClick={() => setAbierto(p)}>
                  {contenido}
                </button>
              ) : (
                <div>{contenido}</div>
              )}
            </li>
          );
        })}
      </ul>
      <DialogoPremio premio={abierto} alCerrar={() => setAbierto(null)} />
    </>
  );
}

/** Los premios en filas, para la compra, el boleto y Descubrir. `apoyo` cambia la línea de detalle. */
export function FilasDePremios({ premios, apoyo, className }: { premios: PremioRifa[]; apoyo?: (p: PremioRifa) => ReactNode; className?: string }) {
  return (
    <ul className={['cw-filas-premio', className ?? ''].filter(Boolean).join(' ')}>
      {premios.map((p) => (
        <li key={p.id}>
          <span className="cw-filas-premio__foto">
            <FotoDePremio premio={p} />
          </span>
          <span>
            <b>{p.nombre}</b>
            {apoyo ? apoyo(p) : p.detalle && <small>{p.detalle}</small>}
            <span className="cw-premios__valor">{pesos(p.valor, p.moneda)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** «Apartamento · Carro · Moto»: de cuál premio se ven los papeles. */
export function PestanasPremio({ premios, cual, alCambiar }: { premios: PremioRifa[]; cual: number; alCambiar: (i: number) => void }) {
  return (
    <div className="cw-pestanas-premio" role="group" aria-label="Papeles de cada premio">
      {premios.map((p, i) => (
        <button key={p.id} type="button" className="cl-chip" aria-pressed={i === cual} onClick={() => alCambiar(i)}>
          {palabraPremio(p)}
        </button>
      ))}
    </div>
  );
}
