'use client';

/**
 * Lo que flota sobre la página: el aviso corto y la barra de acción de tableta y celular.
 */
import { useEffect, useRef, type ReactNode } from 'react';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Notificacion, TextoApp } from '@clover/ui-web';
import { useHidratado } from '@/datos/hidratado';
import { createPortal } from 'react-dom';

/**
 * Aviso negro abajo al centro, encima de la barra de navegación. A los 5 s llama a `alCerrar`, salvo `duracion={0}`.
 *
 *   <AvisoFlotante texto="Guardada en tus rifas" icono="guardar" alCerrar={() => setAviso(null)}
 *     accion={{ etiqueta: 'Deshacer', alPresionar: deshacer }} />
 */
export function AvisoFlotante({
  texto,
  icono = 'check',
  alCerrar,
  accion,
  duracion = 5000,
}: {
  texto: string;
  icono?: NombreIcono;
  alCerrar?: () => void;
  accion?: { etiqueta: string; alPresionar: () => void };
  duracion?: number;
}) {
  const hidratado = useHidratado();
  const cerrar = useRef(alCerrar);
  useEffect(() => {
    cerrar.current = alCerrar;
  });
  useEffect(() => {
    if (!duracion) return;
    const fin = window.setTimeout(() => cerrar.current?.(), duracion);
    return () => window.clearTimeout(fin);
  }, [texto, duracion]);
  if (!hidratado) return null;
  return createPortal(
    <div className="rw-aviso cl-app">
      <Notificacion
        icono={icono}
        {...(alCerrar ? { alCerrar } : {})}
        {...(accion
          ? {
              accion: (
                <button type="button" className="cl-btn cl-btn--texto" onClick={accion.alPresionar}>
                  {accion.etiqueta}
                </button>
              ),
            }
          : {})}
      >
        <TextoApp>{texto}</TextoApp>
      </Notificacion>
    </div>,
    document.body,
  );
}

/**
 * Barra de acción fija de tableta (píldora de vidrio) y celular (pegada abajo). Desde 1024 no se ve: ahí la acción
 * va en el lateral. La página que la use pasa `sinPestanas` a Marco para que no se junte con la navegación.
 *
 *   <BarraAccion valor="$ 240.000" apoyo="3 números" accion={<Boton variante="compra">Pagar</Boton>} />
 */
export function BarraAccion({ valor, apoyo, accion, children, etiqueta = 'Acción' }: { valor?: ReactNode; apoyo?: ReactNode; accion: ReactNode; children?: ReactNode; etiqueta?: string }) {
  return (
    <>
      <div className="rw-accion-aire" aria-hidden="true" />
      <div className="rw-accion cl-vidrio cl-vidrio--claro" role="region" aria-label={etiqueta}>
        {children}
        <div className="rw-accion__fila">
          {(valor || apoyo) && (
            <p className="rw-accion__valor">
              {valor && <b>{valor}</b>}
              {apoyo && <span>{apoyo}</span>}
            </p>
          )}
          <div className="rw-accion__botones">{accion}</div>
        </div>
      </div>
    </>
  );
}
