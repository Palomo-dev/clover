'use client';

/** Piezas del en vivo: el video propio, los botones de encima, las filas y los renglones de «todo listo». */
import Link from 'next/link';
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import type { ComentarioVivo } from '@clover/datos-rifadores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Avatar, Icono } from '@clover/ui-web';
import type { Aparato, FotoTransmision } from './transmision';

/** El micrófono todavía no está entre los íconos de la marca: es el trazo del diseño aprobado, con el mismo grosor. */
export function IconoMicro({ apagado = false, tamano = 24 }: { apagado?: boolean; tamano?: 20 | 24 }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className={`cl-icono${tamano === 20 ? ' cl-icono--20' : ''}`} focusable="false" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
        {apagado ? <path d="M3 3L21 21" /> : null}
      </g>
    </svg>
  );
}

/** El corazón tampoco: es el mismo trazo que toca quien mira. */
export function IconoCorazon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16" focusable="false" aria-hidden="true">
      <path d="M12 20.2C5.5 15.6 3 12.4 3 8.9 3 6.2 5 4.3 7.5 4.3c1.8 0 3.4 1 4.5 2.7 1.1-1.7 2.7-2.7 4.5-2.7C19 4.3 21 6.2 21 8.9c0 3.5-2.5 6.7-9 11.3z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

export function VideoPropio({ foto }: { foto: FotoTransmision }) {
  const caja = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (caja.current) caja.current.srcObject = foto.flujo;
  }, [foto.flujo]);
  return <video ref={caja} autoPlay muted playsInline className={foto.lado === 'user' ? 'es-espejo' : ''} aria-label="Lo que ve tu cámara" />;
}

export function BotonVivo({ etiqueta, children, apagado, nivel, ...resto }: { etiqueta: string; children: ReactNode; apagado?: boolean; nivel?: number; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className={`rv-boton${apagado ? ' es-apagado' : ''}`} aria-label={etiqueta} {...(nivel === undefined ? {} : { style: { '--rv-nivel': nivel.toFixed(2) } as CSSProperties })} {...resto}>
      {children}
    </button>
  );
}

/** Renglón de «todo listo»: la marca, qué es y cómo está. */
export function Renglon({ marca = 'bien', icono = 'check', titulo, apoyo, children, className }: { marca?: 'bien' | 'negra' | 'espera'; icono?: NombreIcono; titulo: string; apoyo: string; children?: ReactNode; className?: string }) {
  return (
    <li className={`rv-renglon${className ? ` ${className}` : ''}`}>
      <span className={`rv-marca es-${marca}`} aria-hidden="true">
        {marca === 'espera' ? null : <Icono nombre={icono} tamano={16} />}
      </span>
      <span className="rv-renglon__texto">
        <b>{titulo}</b>
        <small>{apoyo}</small>
      </span>
      {children}
    </li>
  );
}

/** Fila que abre algo: ícono, qué hace y qué pasa. */
export function FilaVivo({ icono, titulo, apoyo, alElegir, href, final }: { icono: NombreIcono; titulo: string; apoyo?: string; alElegir?: () => void; href?: string; final?: ReactNode }) {
  const dentro = (
    <>
      <Icono nombre={icono} tamano={24} />
      <span className="rv-renglon__texto">
        <b>{titulo}</b>
        {apoyo ? <small>{apoyo}</small> : null}
      </span>
      {final}
    </>
  );
  return (
    <li>
      {href ? (
        <Link className="rv-fila" href={href}>
          {dentro}
        </Link>
      ) : (
        <button type="button" className="rv-fila" onClick={alElegir}>
          {dentro}
        </button>
      )}
    </li>
  );
}

/** Con qué se transmite: la lista del sistema, encima de la fila completa. */
export function FilaAparato({ tipo, aparatos, usando, alElegir }: { tipo: 'video' | 'audio'; aparatos: readonly Aparato[]; usando: string; alElegir: (id: string) => void }) {
  const titulo = tipo === 'video' ? 'Cámara' : 'Micrófono';
  const nombre = (a: Aparato, i: number) => a.nombre || `${titulo} ${i + 1}`;
  const actual = aparatos.findIndex((a) => a.id === usando);
  const cual = aparatos[Math.max(0, actual)];
  return (
    <li>
      <label className="rv-fila">
        {tipo === 'video' ? <Icono nombre="camara" tamano={24} /> : <IconoMicro />}
        <span className="rv-renglon__texto">
          <b>{titulo}</b>
          <small translate="no">{cual ? nombre(cual, Math.max(0, actual)) : '…'}</small>
        </span>
        <Icono nombre="abajo" tamano={20} />
        <select aria-label={titulo} value={cual?.id ?? ''} onChange={(e) => alElegir(e.target.value)} disabled={aparatos.length === 0}>
          {aparatos.map((a, i) => (
            <option key={a.id} value={a.id} translate="no">
              {nombre(a, i)}
            </option>
          ))}
        </select>
      </label>
    </li>
  );
}

export function CaraVivo({ c }: { c: ComentarioVivo }) {
  return c.autor === 'clover' ? (
    <span className="rv-cara-clover" aria-hidden="true">
      <Icono nombre="verificado" tamano={16} />
    </span>
  ) : (
    <Avatar nombre={c.alias} tamano={32} decorativo rifador={c.autor === 'rifador'} {...(c.foto ? { imagen: c.foto } : {})} />
  );
}
