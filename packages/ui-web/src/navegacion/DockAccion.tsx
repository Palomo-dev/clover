"use client";
import { useRef, type HTMLAttributes, type MouseEvent, type ReactNode } from "react";
import type { ModoVidrio } from "@clover/tokens";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";
import { Vidrio } from "../base/Vidrio";

export interface FichaDock {
  clave: string;
  /** Lo que se ve: «0003». */
  texto: string;
  /** Texto accesible del botón de quitar. Por defecto «Quitar el 0003». */
  etiqueta?: string;
}

export interface DockAccionProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** El Boton `grande` de la acción. Con `total`, el botón no repite el precio. */
  children: ReactNode;
  /** El total de la compra, a la izquierda del botón: «$ 10.000». */
  total?: string;
  /** Bajo el total: «5 boletos de $ 2.000». */
  detalle?: string;
  /** Lo elegido hasta ahora: los números de la compra. */
  fichas?: readonly FichaDock[];
  /** Con esta prop cada ficha lleva su botón de quitar. */
  alQuitarFicha?: (clave: string) => void;
  /** A la derecha de las fichas: «Guardamos tus números 10 minutos». */
  nota?: string;
  /** Algo que hay que ver antes de tocar el botón. Va sobre el total. */
  encima?: ReactNode;
  /** Línea legal, fuera del vidrio y sobre fondo sólido: <LineaResponsable />. */
  legal?: ReactNode;
  /** Pegado abajo de la ventana, con el área segura del teléfono. Deja aire al final de la página. */
  fijo?: boolean;
  /** «oscuro» sobre foto o video. */
  modo?: ModoVidrio;
}

/**
 * Dock de acción (cl-dock): el botón de compra o avance flotando en vidrio, con las fichas elegidas encima
 * y la línea legal afuera, en sólido. Uno por pantalla.
 */
export function DockAccion({
  children,
  total,
  detalle,
  fichas = [],
  alQuitarFicha,
  nota,
  encima,
  legal,
  fijo,
  modo = "claro",
  className,
  ...resto
}: DockAccionProps) {
  const ref = useRef<HTMLDivElement>(null);

  const quitar = (clave: string, e: MouseEvent<HTMLButtonElement>) => {
    // El botón va a desaparecer: el foco pasa a la ficha vecina o, si era la última, al dock.
    const ficha = e.currentTarget.closest("li");
    const vecina = ficha?.nextElementSibling ?? ficha?.previousElementSibling;
    (vecina?.querySelector("button") ?? ref.current)?.focus();
    alQuitarFicha?.(clave);
  };

  return (
    <div
      ref={ref}
      tabIndex={-1}
      className={cx("cl-dock", fijo && "cl-dock--fijo", modo === "oscuro" && "cl-dock--oscuro", className)}
      {...resto}
    >
      <Vidrio modo={modo} forma="dock" className="cl-dock__vidrio">
        {(fichas.length > 0 || nota) && (
          <div className="cl-dock__cabeza">
            {fichas.length > 0 && (
              // role explícito: Safari deja de anunciar la lista cuando no tiene viñetas.
              <ul className="cl-dock__fichas" role="list" aria-label="Elegidos">
                {fichas.map((f) => (
                  <li key={f.clave} className={cx("cl-dock__ficha", alQuitarFicha && "cl-dock__ficha--quitable")}>
                    {f.texto}
                    {alQuitarFicha && (
                      <button
                        type="button"
                        className="cl-dock__quitar"
                        aria-label={f.etiqueta ?? `Quitar el ${f.texto}`}
                        onClick={(e) => quitar(f.clave, e)}
                      >
                        <Icono nombre="cerrar" tamano={16} />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {nota && <p className="cl-dock__nota">{nota}</p>}
          </div>
        )}
        {encima}
        <div className="cl-dock__accion">
          {total && (
            <p className="cl-dock__total" aria-live="polite">
              <b>{total}</b>
              {detalle && <span>{detalle}</span>}
            </p>
          )}
          {children}
        </div>
      </Vidrio>
      {legal && <div className={cx("cl-dock__legal", modo === "oscuro" && "cl-negativo")}>{legal}</div>}
    </div>
  );
}
