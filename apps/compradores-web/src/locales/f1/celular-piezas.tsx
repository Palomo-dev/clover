'use client';

/**
 * Las piezas de la app, para las pantallas de comprar en celular (menos de 768): secciones, filas en una tarjeta,
 * enlaces y la barra de compra pegada abajo. Sus estilos están en estilos/celular-compra.css, con el prefijo «ca-».
 */
import Link from 'next/link';
import { useEffect, useRef, type ReactNode } from 'react';
import type { NombreIcono } from '@clover/tokens/iconos';
import { DockAccion, Icono, PatronGiro, useIdioma, type DockAccionProps } from '@clover/ui-web';

/** Título con su enlace a la derecha y, debajo, el contenido. */
export function Seccion({ id, titulo, accion, children, className }: { id: string; titulo: string; accion?: { texto: string; href?: string; alTocar?: () => void }; children: ReactNode; className?: string }) {
  const { t } = useIdioma();
  return (
    <section className={['ca-seccion', className ?? ''].filter(Boolean).join(' ')} aria-labelledby={id}>
      <div className="ca-seccion__titulo">
        <h2 id={id}>{t(titulo)}</h2>
        {accion &&
          (accion.href ? (
            <Link className="ca-enlace" href={accion.href}>
              {t(accion.texto)}
            </Link>
          ) : (
            <button type="button" className="ca-enlace" onClick={accion.alTocar}>
              {t(accion.texto)}
            </button>
          ))}
      </div>
      {children}
    </section>
  );
}

/** Filas dentro de una tarjeta blanca, separadas por una línea. */
export function Grupo({ children, className }: { children: ReactNode; className?: string }) {
  return <ul className={['ca-grupo', className ?? ''].filter(Boolean).join(' ')}>{children}</ul>;
}

export interface FilaProps {
  titulo: ReactNode;
  detalle?: ReactNode;
  icono?: NombreIcono;
  /** En lugar del ícono en su caja. */
  izquierda?: ReactNode;
  /** En lugar de la flecha. */
  derecha?: ReactNode;
  href?: string;
  alTocar?: () => void;
  /** Abre una hoja. */
  hoja?: boolean;
}

/** Fila de la app: ícono en su caja, título, detalle y, si lleva a otra parte, la flecha. */
export function Fila({ titulo, detalle, icono, izquierda, derecha, href, alTocar, hoja }: FilaProps) {
  const { t } = useIdioma();
  const dentro = (
    <>
      {izquierda ??
        (icono && (
          <span className="cl-icono-caja">
            <Icono nombre={icono} tamano={20} />
          </span>
        ))}
      <span className="ca-fila__texto">
        <b>{typeof titulo === 'string' ? t(titulo) : titulo}</b>
        {detalle && <small>{typeof detalle === 'string' ? t(detalle) : detalle}</small>}
      </span>
      {derecha !== undefined ? derecha : (href || alTocar) && <Icono nombre="adelante" tamano={20} className="ca-fila__flecha" />}
    </>
  );
  return (
    <li>
      {href ? (
        <Link className="ca-fila" href={href}>
          {dentro}
        </Link>
      ) : alTocar ? (
        <button type="button" className="ca-fila" onClick={alTocar} {...(hoja ? { 'aria-haspopup': 'dialog' as const } : {})}>
          {dentro}
        </button>
      ) : (
        <div className="ca-fila">{dentro}</div>
      )}
    </li>
  );
}

/** Pareja de datos en dos columnas: rótulo y valor. */
export function Datos({ pares }: { pares: { rotulo: string; valor: ReactNode }[] }) {
  const { t } = useIdioma();
  return (
    <dl className="ca-datos">
      {pares.map((p) => (
        <div key={p.rotulo}>
          <dt>{t(p.rotulo)}</dt>
          <dd>{typeof p.valor === 'string' ? t(p.valor) : p.valor}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Vacío o error, con el dibujo de la app. `nivel` 1 si es lo único de la página. */
export function EstadoCelular({ icono, titulo, texto, error, nivel = 1, children }: { icono: NombreIcono; titulo: string; texto?: string; error?: boolean; nivel?: 1 | 2; children?: ReactNode }) {
  const { t } = useIdioma();
  const Titulo = nivel === 1 ? 'h1' : 'h2';
  return (
    <div className="ca-estado">
      <div className={`cl-estado${error ? ' cl-estado--error' : ''}`} {...(error ? { role: 'alert' } : {})}>
        <div className="cl-estado__figura">
          <PatronGiro ancho={240} alto={120} paso={40} radioHoja={8} className="cl-estado__patron" />
          <span className={`cl-icono-caja cl-icono-caja--l${error ? '' : ' cl-icono-caja--verde'}`}>
            <Icono nombre={icono} tamano={32} />
          </span>
        </div>
        <Titulo className="cl-estado__titulo">{t(titulo)}</Titulo>
        {texto && <p className="cl-estado__texto">{t(texto)}</p>}
        {children && <div className="cl-estado__acciones">{children}</div>}
      </div>
    </div>
  );
}

/** La barra de abajo, siempre a la vista. La página que la usa pasa `sinPestanas` a Marco. */
export function BarraCompra({ children, etiqueta = 'Comprar', ...resto }: Omit<DockAccionProps, 'fijo'> & { etiqueta?: string }) {
  const { t } = useIdioma();
  const caja = useRef<HTMLDivElement>(null);
  // Lo que mide, para dejarle aire a la página y poner encima los avisos.
  useEffect(() => {
    const barra = caja.current?.firstElementChild;
    if (!barra || typeof ResizeObserver === 'undefined') return;
    const raiz = document.documentElement.style;
    const mira = new ResizeObserver(() => raiz.setProperty('--ca-dock', `${Math.round(barra.getBoundingClientRect().height)}px`));
    mira.observe(barra);
    return () => {
      mira.disconnect();
      raiz.removeProperty('--ca-dock');
    };
  }, []);
  return (
    <div ref={caja}>
      <DockAccion fijo role="region" aria-label={t(etiqueta)} {...resto}>
        {children}
      </DockAccion>
    </div>
  );
}
