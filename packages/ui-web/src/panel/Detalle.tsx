import { useId, type HTMLAttributes, type ReactNode } from "react";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono } from "../base/Icono";
import { cx } from "../utilidades/cx";

/* ───────────── Detalle ───────────── */

export interface DetalleProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  /** Línea de referencia en mono sobre el título: «RF-0001 · Motos del Valle S.A.S.». */
  referencia?: ReactNode;
  /** Título del elemento abierto (h2). */
  titulo: string;
  /** Etiquetas de estado bajo el título. */
  estado?: ReactNode;
  /** Cuerpo desplazable: avisos, `<Datos>`, `<Documentos>`, pasos… */
  children: ReactNode;
  /** Barra fija abajo: normalmente `<Acciones>`. La autoridad no la tiene. */
  acciones?: ReactNode;
}

/** Detalle del elemento elegido (cl-detalle), 432 px a la derecha de la cola. */
export function Detalle({ referencia, titulo, estado, children, acciones, className, ...resto }: DetalleProps) {
  const id = useId();
  return (
    <aside aria-labelledby={id} className={cx("cl-detalle", className)} {...resto}>
      <div className="cl-detalle__cabeza">
        {referencia && <span className="cl-dato cl-texto-2">{referencia}</span>}
        <h2 id={id} className="cl-h3">
          {titulo}
        </h2>
        {estado && <div className="cl-fila cl-fila--envuelve">{estado}</div>}
      </div>
      <div className="cl-detalle__cuerpo">{children}</div>
      {acciones}
    </aside>
  );
}

/* ───────────── Datos ───────────── */

export interface FilaDatos {
  etiqueta: string;
  valor: ReactNode;
  /** Valor en Geist Mono 14 (montos, fechas, códigos). */
  mono?: boolean;
  /** Nota bajo el valor, en mono pequeño: «43,96 % del total emitido». */
  nota?: ReactNode;
}

export interface DatosProps extends HTMLAttributes<HTMLDListElement> {
  filas: FilaDatos[];
  /** Una sola columna en lugar de dos. */
  una?: boolean;
}

/** Pares etiqueta–valor en dos columnas (cl-datos). */
export function Datos({ filas, una = false, className, ...resto }: DatosProps) {
  return (
    <dl className={cx("cl-datos", una && "cl-datos--una", className)} {...resto}>
      {filas.map((f) => (
        <div key={f.etiqueta}>
          <dt>{f.etiqueta}</dt>
          <dd className={cx(f.mono && "cl-dato cl-datos__dato")}>{f.valor}</dd>
          {f.nota && <dd className="cl-datos__nota">{f.nota}</dd>}
        </div>
      ))}
    </dl>
  );
}

/* ───────────── Documentos ───────────── */

export interface DocumentoPanel {
  clave: string;
  /** Nombre visible: «Factura», «Fotos (6)», «Póliza». */
  nombre: string;
  icono?: NombreIcono;
  href?: string;
  alAbrir?: () => void;
}

export interface DocumentosProps extends HTMLAttributes<HTMLDivElement> {
  items: DocumentoPanel[];
}

/** Evidencias en miniatura (cl-documentos), tres por fila. Abren el comprobante si tienen `href` o `alAbrir`. */
export function Documentos({ items, className, ...resto }: DocumentosProps) {
  return (
    <div className={cx("cl-documentos", className)} {...resto}>
      {items.map((d) => {
        const muestra = <Icono nombre={d.icono ?? "documento"} tamano={20} />;
        const etiqueta = `Abrir ${d.nombre}`;
        return (
          <figure key={d.clave}>
            {d.href ? (
              <a className="cl-foto cl-documentos__abrir" href={d.href} aria-label={etiqueta}>
                {muestra}
              </a>
            ) : d.alAbrir ? (
              <button type="button" className="cl-foto cl-documentos__abrir" aria-label={etiqueta} onClick={d.alAbrir}>
                {muestra}
              </button>
            ) : (
              <div className="cl-foto">{muestra}</div>
            )}
            <figcaption>{d.nombre}</figcaption>
          </figure>
        );
      })}
    </div>
  );
}

/* ───────────── Acciones ───────────── */

export interface AccionesProps extends HTMLAttributes<HTMLDivElement> {
  /** Los botones de decisión (Aprobar, Devolver, Rechazar). */
  children: ReactNode;
  /** Lo que va encima de los botones: el campo «Motivo», el responsable… */
  campo?: ReactNode;
  /** Nota bajo los botones: por qué algo está deshabilitado, qué pasa al aprobar. */
  nota?: ReactNode;
}

/** Barra de decisión fija al pie del detalle (cl-acciones). */
export function Acciones({ children, campo, nota, className, ...resto }: AccionesProps) {
  return (
    <div role="group" aria-label="Acciones" className={cx("cl-acciones", className)} {...resto}>
      {campo}
      <div className="cl-acciones__botones">{children}</div>
      {nota && <p className="cl-pie cl-texto-2 cl-acciones__nota">{nota}</p>}
    </div>
  );
}

/* ───────────── SoloLectura ───────────── */

export interface SoloLecturaProps extends HTMLAttributes<HTMLDivElement> {
  /** Por defecto «Solo lectura». */
  children?: ReactNode;
}

/** Marca de la autoridad de fiscalización (cl-solo-lectura): ve todo, no cambia nada. */
export function SoloLectura({ children = "Solo lectura", className, ...resto }: SoloLecturaProps) {
  return (
    <div className={cx("cl-solo-lectura", className)} {...resto}>
      <Icono nombre="ojo" tamano={16} />
      <span>{children}</span>
    </div>
  );
}
