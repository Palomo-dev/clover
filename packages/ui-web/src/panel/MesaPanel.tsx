import type { HTMLAttributes, ReactNode } from "react";
import { Icono } from "../base/Icono";
import { cx } from "../utilidades/cx";

export interface MesaPanelProps extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  /** Nombre accesible de la pantalla, por ejemplo «Revisión de rifas». */
  etiqueta: string;
  /** El menú lateral (normalmente `<MenuLateral>`). */
  menu: ReactNode;
  /** El área de trabajo: `<AreaPanel>`, un tablero de cifras o cualquier contenido. */
  children: ReactNode;
  /**
   * `false` (por defecto) = mesa de 1440 × 900 exactos, como en el diseño.
   * `true` = ocupa la ventana (100 % × 100 vh) en la app real; nunca menos de 1280 de ancho.
   */
  completa?: boolean;
}

/** Mesa del panel de administración (cl-mesa-panel): menú lateral de 272 px + área. */
export function MesaPanel({ etiqueta, menu, children, completa = false, className, ...resto }: MesaPanelProps) {
  return (
    <section aria-label={etiqueta} className={cx("cl-mesa-panel", completa && "cl-mesa-panel--completa", className)} {...resto}>
      {menu}
      {children}
    </section>
  );
}

export interface AreaPanelProps extends HTMLAttributes<HTMLDivElement> {
  /** La cola (normalmente `<ColaPanel>`). */
  children: ReactNode;
  /** El detalle a la derecha, de 432 px (normalmente `<Detalle>`). Sin detalle, la cola ocupa todo. */
  detalle?: ReactNode;
}

/** Área de trabajo (cl-panel-area): cola a la izquierda y detalle de 432 px a la derecha. */
export function AreaPanel({ children, detalle, className, ...resto }: AreaPanelProps) {
  return (
    <div className={cx("cl-panel-area", !detalle && "cl-panel-area--sin-detalle", className)} {...resto}>
      {children}
      {detalle}
    </div>
  );
}

export interface ColaPanelProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  /** Rótulo en mono sobre el título, por ejemplo «Cola». */
  rotulo?: string;
  /** Título de la pantalla (h1). */
  titulo: string;
  /** Línea de datos bajo el título, en mono: «14 por revisar · 3 con riesgo alto». */
  resumen?: ReactNode;
  /** Acciones de la cabecera (Exportar, Actualizar…). */
  acciones?: ReactNode;
  /** Buscador, chips y filtros (cl-panel-herramientas). */
  herramientas?: ReactNode;
  /** La tabla. */
  children: ReactNode;
  /** Pie de la cola, normalmente `<Paginacion>`. */
  pie?: ReactNode;
}

/** Cola de pendientes (cl-panel-cola): cabecera, herramientas, tabla y paginación. */
export function ColaPanel({ rotulo, titulo, resumen, acciones, herramientas, children, pie, className, ...resto }: ColaPanelProps) {
  return (
    <section className={cx("cl-panel-cola", className)} {...resto}>
      <div className="cl-panel-cabecera">
        <div className="cl-pila cl-panel-cabecera__texto">
          <div>
            {rotulo && <span className="cl-rotulo">{rotulo}</span>}
            <h1 className="cl-h2">{titulo}</h1>
          </div>
          {resumen && <p className="cl-dato cl-texto-2">{resumen}</p>}
        </div>
        {acciones && <div className="cl-fila">{acciones}</div>}
      </div>
      {herramientas && <div className="cl-panel-herramientas">{herramientas}</div>}
      {children}
      {pie}
    </section>
  );
}

export interface PaginacionProps extends HTMLAttributes<HTMLElement> {
  /** Texto ya formateado: «1–8 de 14». */
  texto: string;
  alAnterior?: () => void;
  alSiguiente?: () => void;
  /** Por defecto, hay anterior si existe `alAnterior`. */
  hayAnterior?: boolean;
  haySiguiente?: boolean;
}

/** Pie de la cola con el conteo y los botones Anterior / Siguiente (cl-paginacion). */
export function Paginacion({ texto, alAnterior, alSiguiente, hayAnterior, haySiguiente, className, ...resto }: PaginacionProps) {
  const anterior = hayAnterior ?? Boolean(alAnterior);
  const siguiente = haySiguiente ?? Boolean(alSiguiente);
  return (
    <nav aria-label="Paginación" className={cx("cl-paginacion", className)} {...resto}>
      <span aria-live="polite">{texto}</span>
      <div className="cl-fila">
        <button type="button" className="cl-btn-icono" aria-label="Página anterior" disabled={!anterior} onClick={alAnterior}>
          <Icono nombre="atras" tamano={20} />
        </button>
        <button type="button" className="cl-btn-icono" aria-label="Página siguiente" disabled={!siguiente} onClick={alSiguiente}>
          <Icono nombre="adelante" tamano={20} />
        </button>
      </div>
    </nav>
  );
}
