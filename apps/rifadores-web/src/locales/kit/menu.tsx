'use client';

/**
 * Menú emergente (el «pop» de los tableros): tarjeta blanca que baja del botón que la abre.
 * Se cierra con Escape (y devuelve el foco), con un clic fuera, al salir con Tab o al elegir una fila.
 *
 *   <MenuEmergente etiqueta="Más opciones" boton={(p) => <button type="button" className="cl-btn" {...p}>Opciones</button>}>
 *     <FilaMenu icono="compartir" alElegir={compartir}>Compartir</FilaMenu>
 *     <FilaMenu icono="reportar" href="/historial?estado=soporte" apoyo="Te respondemos en un día">Escribir a soporte</FilaMenu>
 *   </MenuEmergente>
 *
 * Para elegir una entre varias (ordenar), usa `OpcionMenu` dentro: son radios de verdad y se mueven con las flechas.
 */
import Link from 'next/link';
import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { NombreIcono } from '@clover/tokens/iconos';
import { BotonIcono, Icono, TextoApp } from '@clover/ui-web';

const Cerrar = createContext<(conFoco?: boolean) => void>(() => {});

export interface PropsBotonMenu {
  'aria-expanded': boolean;
  'aria-controls': string;
  onClick: () => void;
}

export function MenuEmergente({
  etiqueta,
  boton,
  children,
  ancho = 288,
  lado = 'derecha',
  className,
}: {
  /** Nombre accesible del grupo. */
  etiqueta: string;
  /** El botón que lo abre: esparce lo que recibe en un <button>. */
  boton: (props: PropsBotonMenu) => ReactNode;
  children: ReactNode;
  /** 288 opciones, 336 el de perfil, 420 los avisos. */
  ancho?: 240 | 288 | 336 | 420;
  /** Borde del botón con el que se alinea. */
  lado?: 'derecha' | 'izquierda';
  className?: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const id = useId();
  const cerrar = (conFoco = false) => {
    setAbierto(false);
    if (conFoco) caja.current?.querySelector<HTMLElement>('[aria-expanded]')?.focus();
  };

  useEffect(() => {
    if (!abierto) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setAbierto(false);
      caja.current?.querySelector<HTMLElement>('[aria-expanded]')?.focus();
    };
    const fuera = (e: Event) => {
      if (!caja.current?.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener('keydown', tecla);
    document.addEventListener('mousedown', fuera);
    document.addEventListener('focusin', fuera);
    return () => {
      document.removeEventListener('keydown', tecla);
      document.removeEventListener('mousedown', fuera);
      document.removeEventListener('focusin', fuera);
    };
  }, [abierto]);

  return (
    <div ref={caja} className={['rw-pop-ancla', className ?? ''].filter(Boolean).join(' ')}>
      {boton({ 'aria-expanded': abierto, 'aria-controls': id, onClick: () => setAbierto((a) => !a) })}
      {abierto && (
        <div id={id} role="group" aria-label={etiqueta} className={`rw-pop rw-pop--${ancho} rw-pop--${lado}`}>
          <Cerrar.Provider value={cerrar}>{children}</Cerrar.Provider>
        </div>
      )}
    </div>
  );
}

/** Una fila del menú: enlace con `href`, o botón con `alElegir`. */
export function FilaMenu({
  icono,
  children,
  apoyo,
  derecha,
  href,
  alElegir,
  deshabilitada,
  className,
}: {
  icono?: NombreIcono;
  children: ReactNode;
  apoyo?: ReactNode;
  /** Valor de ahora, en una píldora a la derecha («1×»). */
  derecha?: ReactNode;
  href?: string;
  alElegir?: () => void;
  deshabilitada?: boolean;
  /** Para mostrarla solo en un ancho: `rw-solo-celular`, `rw-hasta-1023`. */
  className?: string;
}) {
  const clase = `rw-pop__fila${className ? ` ${className}` : ''}`;
  const cerrar = useContext(Cerrar);
  const dentro = (
    <>
      {icono && (
        <span className="rw-pop__icono">
          <Icono nombre={icono} tamano={20} />
        </span>
      )}
      <span className="rw-pop__texto">
        <b><TextoApp>{children}</TextoApp></b>
        {apoyo && <small><TextoApp>{apoyo}</TextoApp></small>}
      </span>
      {derecha && <span className="cl-etiqueta cl-etiqueta--pendiente">{derecha}</span>}
    </>
  );
  return href ? (
    <Link className={clase} href={href} onClick={() => cerrar()}>
      {dentro}
    </Link>
  ) : (
    <button
      type="button"
      className={clase}
      disabled={deshabilitada}
      onClick={() => {
        cerrar(true);
        alElegir?.();
      }}
    >
      {dentro}
    </button>
  );
}

/** El botón de cerrar, para cuando el menú se ve como hoja (Descubrir en celular). */
export function CerrarMenu() {
  const cerrar = useContext(Cerrar);
  return <BotonIcono icono="cerrar" etiqueta="Cerrar" variante="relleno" onClick={() => cerrar(true)} />;
}

/** Una opción de elegir una sola, con el radio a la derecha. Con el teclado, las flechas eligen sin cerrar. */
export function OpcionMenu({ nombre, children, apoyo, elegida, alElegir }: { nombre: string; children: ReactNode; apoyo?: ReactNode; elegida: boolean; alElegir: () => void }) {
  const cerrar = useContext(Cerrar);
  return (
    <label
      className="rw-pop__fila"
      // Un clic elige y cierra; las flechas del teclado también disparan clic, pero sin posición (detail 0).
      onClick={(e) => {
        if (e.detail > 0) window.setTimeout(() => cerrar(true), 0);
      }}
    >
      <span className="rw-pop__texto">
        <b>{children}</b>
        {apoyo && <small>{apoyo}</small>}
      </span>
      <input type="radio" name={nombre} className="rw-radio" checked={elegida} onChange={alElegir} />
    </label>
  );
}
