import type { ElementType, HTMLAttributes, ReactNode } from "react";
import { Icono } from "../base/Icono";
import { cx } from "../utilidades/cx";

export interface MesaPanelProps extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  /** Nombre accesible de la pantalla, por ejemplo «Revisión de rifas». */
  etiqueta: string;
  /** El menú lateral (normalmente `<MenuLateral>`). */
  menu: ReactNode;
  /** El área de trabajo: `<AreaPanel>` o cualquier contenido. */
  children: ReactNode;
  /**
   * `false` (por defecto) = mesa de 1440 × 900 exactos, como en el diseño.
   * `true` = ocupa la ventana (100 % × 100 vh) en la app real.
   */
  completa?: boolean;
}

/** Mesa del panel (cl-mesa-panel): menú lateral y área. Trae la escala del panel (data-cl-tema="panel"). */
export function MesaPanel({ etiqueta, menu, children, completa = false, className, ...resto }: MesaPanelProps) {
  return (
    <section
      aria-label={etiqueta}
      data-cl-tema="panel"
      className={cx("cl-mesa-panel", completa && "cl-mesa-panel--completa", className)}
      {...resto}
    >
      {menu}
      {children}
    </section>
  );
}

export interface CabeceraPanelProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  /** Una línea sobre el título: el camino de vuelta, «Sorteos · RF-00163». */
  antes?: ReactNode;
  /** Título de la pantalla (h1). */
  titulo: string;
  /** Etiquetas junto al título: «14 por revisar», «3 vencen hoy». */
  marcas?: ReactNode;
  /** Una línea bajo el título. */
  descripcion?: ReactNode;
  /** Botones a la derecha (Exportar, Actualizar…). */
  acciones?: ReactNode;
  /** Alertas sin ver. Con `alVerAlertas` aparece la campana. */
  alertas?: number;
  alVerAlertas?: () => void;
  /** La campana propia de la app, en vez de la que abre `alVerAlertas`. */
  campana?: ReactNode;
}

/** Cabecera de una pantalla del panel (cl-panel-cabecera): título, marcas, acciones y campana. */
export function CabeceraPanel({
  antes,
  titulo,
  marcas,
  descripcion,
  acciones,
  alertas = 0,
  alVerAlertas,
  campana,
  className,
  ...resto
}: CabeceraPanelProps) {
  return (
    <header className={cx("cl-panel-cabecera", className)} {...resto}>
      <div className="cl-panel-cabecera__texto">
        {antes && <div className="cl-panel-cabecera__antes">{antes}</div>}
        <div className="cl-panel-cabecera__titulo">
          <h1 className="cl-h1">{titulo}</h1>
          {marcas}
        </div>
        {descripcion && <p className="cl-panel-cabecera__descripcion">{descripcion}</p>}
      </div>
      {acciones && <div className="cl-fila">{acciones}</div>}
      {campana}
      {alVerAlertas && (
        <span className="cl-panel-campana">
          <button
            type="button"
            className="cl-btn-icono cl-btn-icono--relleno"
            aria-label={alertas ? `Alertas, ${alertas} sin ver` : "Alertas"}
            onClick={alVerAlertas}
          >
            <Icono nombre="notificaciones" tamano={20} />
          </button>
          {alertas > 0 && (
            <span className="cl-panel-campana__cuenta" aria-hidden="true">
              {alertas}
            </span>
          )}
        </span>
      )}
    </header>
  );
}

export interface PestanaPanel {
  clave: string;
  etiqueta: string;
  /** Cuántas hay, ya formateado. */
  cuenta?: number | string;
  href: string;
}

export interface PestanasPanelProps extends HTMLAttributes<HTMLElement> {
  /** Nombre accesible: «Estado de los perfiles». */
  etiqueta: string;
  pestanas: readonly PestanaPanel[];
  activa: string;
  /** Componente de enlace (por ejemplo, Link de Next.js). */
  comoEnlace?: ElementType;
}

/** Pestañas del panel como enlaces (cl-pestanas-panel): la activa en negro. Cada una es una dirección propia. */
export function PestanasPanel({ etiqueta, pestanas, activa, comoEnlace, className, ...resto }: PestanasPanelProps) {
  const Enlace = comoEnlace ?? "a";
  return (
    <nav aria-label={etiqueta} className={cx("cl-pestanas-panel", className)} {...resto}>
      {pestanas.map((p) => (
        <Enlace key={p.clave} href={p.href} aria-current={p.clave === activa ? "page" : undefined}>
          {p.etiqueta}
          {p.cuenta !== undefined && p.cuenta !== 0 && p.cuenta !== "" && <span className="cl-pestanas-panel__cuenta">{p.cuenta}</span>}
        </Enlace>
      ))}
    </nav>
  );
}

export interface AreaPanelProps extends HTMLAttributes<HTMLElement> {
  /** `<CabeceraPanel>`. */
  cabecera?: ReactNode;
  /** `<Pestanas>` de estados, bajo la cabecera. */
  pestanas?: ReactNode;
  /** La cola (normalmente `<ColaPanel>`), de 404 px, a la izquierda. */
  cola?: ReactNode;
  /** El detalle, o todo el contenido si no hay cola. */
  children?: ReactNode;
}

/** Área de trabajo (cl-panel-area): cabecera, pestañas y, debajo, la cola con el detalle a su derecha. */
export function AreaPanel({ cabecera, pestanas, cola, children, className, ...resto }: AreaPanelProps) {
  return (
    <main className={cx("cl-panel-area", className)} {...resto}>
      {cabecera}
      {pestanas && <div className="cl-panel-pestanas">{pestanas}</div>}
      {cola ? (
        <div className="cl-panel-trabajo">
          {cola}
          {children}
        </div>
      ) : (
        children
      )}
    </main>
  );
}

export interface ColaPanelProps extends HTMLAttributes<HTMLElement> {
  /** Nombre accesible: «Rifas por revisar». */
  etiqueta: string;
  /** Buscador y botón de filtros: `<Buscador>`. */
  herramientas?: ReactNode;
  /** Los dos rótulos sobre las filas: ["Rifa", "Vence"]. */
  rotulos?: readonly [string, string];
  /** Las filas: `<FilaCola>`, o un `<EstadoVacio>`. */
  children: ReactNode;
  /** Pie de la cola, normalmente `<Paginacion>`. */
  pie?: ReactNode;
}

/** Cola de pendientes (cl-panel-cola): buscador, filas de dos líneas y paginación. */
export function ColaPanel({ etiqueta, herramientas, rotulos, children, pie, className, ...resto }: ColaPanelProps) {
  return (
    <section aria-label={etiqueta} className={cx("cl-panel-cola", className)} {...resto}>
      {herramientas && <div className="cl-panel-cola__herramientas">{herramientas}</div>}
      {rotulos && (
        <div className="cl-panel-cola__rotulos" aria-hidden="true">
          <span>{rotulos[0]}</span>
          <span>{rotulos[1]}</span>
        </div>
      )}
      <div className="cl-panel-cola__filas">{children}</div>
      {pie}
    </section>
  );
}

export interface FilaColaProps {
  titulo: ReactNode;
  /** Segunda línea: «RF-0001 · Motos del Valle S.A.S.». */
  detalle?: ReactNode;
  /** A la derecha: cuándo vence, un monto. */
  dato?: ReactNode;
  /** Bajo el dato: el responsable. */
  datoDetalle?: ReactNode;
  /** El dato va en rojo: ya venció. */
  vencida?: boolean;
  /** La fila abierta en el detalle. */
  elegida?: boolean;
  /** Antes del texto: una casilla para elegir varias, una foto. */
  inicio?: ReactNode;
  href?: string;
  alElegir?: () => void;
  comoEnlace?: ElementType;
}

/** Fila de la cola (cl-panel-fila). La elegida lleva fondo Menta y una barra Pino a la izquierda. */
export function FilaCola({
  titulo,
  detalle,
  dato,
  datoDetalle,
  vencida = false,
  elegida = false,
  inicio,
  href,
  alElegir,
  comoEnlace,
}: FilaColaProps) {
  const contenido = (
    <>
      <span className="cl-panel-fila__texto">
        <span className="cl-panel-fila__titulo">{titulo}</span>
        {detalle && <span className="cl-panel-fila__detalle">{detalle}</span>}
      </span>
      {(dato || datoDetalle) && (
        <span className="cl-panel-fila__fin">
          <span className={cx("cl-panel-fila__dato", vencida && "is-vencida")}>{dato}</span>
          {datoDetalle && <span className="cl-panel-fila__detalle">{datoDetalle}</span>}
        </span>
      )}
    </>
  );
  const Enlace = comoEnlace ?? "a";
  return (
    <div className={cx("cl-panel-fila", elegida && "is-elegida")}>
      {inicio && <span className="cl-panel-fila__inicio">{inicio}</span>}
      {href !== undefined ? (
        <Enlace className="cl-panel-fila__abrir" href={href} aria-current={elegida ? "true" : undefined}>
          {contenido}
        </Enlace>
      ) : (
        <button type="button" className="cl-panel-fila__abrir" aria-current={elegida ? "true" : undefined} onClick={alElegir}>
          {contenido}
        </button>
      )}
    </div>
  );
}

export interface PaginacionProps extends HTMLAttributes<HTMLElement> {
  /** Texto ya formateado: «1 a 8 de 14». */
  texto: string;
  alAnterior?: () => void;
  alSiguiente?: () => void;
  /** Por defecto, hay anterior si existe `alAnterior`. */
  hayAnterior?: boolean;
  haySiguiente?: boolean;
  /** Con direcciones, las flechas son enlaces y funcionan sin JavaScript. */
  hrefAnterior?: string;
  hrefSiguiente?: string;
  comoEnlace?: ElementType;
}

/** Pie de la cola con el conteo y los botones Anterior / Siguiente (cl-paginacion). */
export function Paginacion({
  texto,
  alAnterior,
  alSiguiente,
  hayAnterior,
  haySiguiente,
  hrefAnterior,
  hrefSiguiente,
  comoEnlace,
  className,
  ...resto
}: PaginacionProps) {
  const Enlace = comoEnlace ?? "a";
  const flecha = (nombre: string, icono: "atras" | "adelante", href?: string, alTocar?: () => void, hay = Boolean(alTocar)) =>
    href !== undefined ? (
      <Enlace className="cl-btn-icono" href={href} aria-label={nombre}>
        <Icono nombre={icono} tamano={16} />
      </Enlace>
    ) : (
      <button type="button" className="cl-btn-icono" aria-label={nombre} disabled={!hay} onClick={alTocar}>
        <Icono nombre={icono} tamano={16} />
      </button>
    );
  return (
    <nav aria-label="Paginación" className={cx("cl-paginacion", className)} {...resto}>
      <span aria-live="polite">{texto}</span>
      {flecha("Página anterior", "atras", hrefAnterior, alAnterior, hayAnterior)}
      {flecha("Página siguiente", "adelante", hrefSiguiente, alSiguiente, haySiguiente)}
    </nav>
  );
}

export interface BarraLoteProps extends HTMLAttributes<HTMLDivElement> {
  /** Qué espera una decisión: «3 elegidas», «2 cambios sin guardar». */
  texto: string;
  /** Uno o dos botones compactos. */
  children: ReactNode;
}

/** Barra flotante (cl-barra-lote) para actuar sobre varias filas o guardar cambios. Aparece solo cuando hay algo pendiente. */
export function BarraLote({ texto, children, className, ...resto }: BarraLoteProps) {
  return (
    <div role="group" aria-label={texto} className={cx("cl-barra-lote cl-negativo", className)} {...resto}>
      <p className="cl-barra-lote__texto" aria-live="polite">
        {texto}
      </p>
      {children}
    </div>
  );
}
