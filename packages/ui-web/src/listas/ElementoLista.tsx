import type { ElementType, HTMLAttributes, ReactNode } from "react";
import type { NombreIcono } from "@clover/tokens/iconos";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";

export interface ElementoListaProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  titulo: string;
  /** Segunda línea en gris: «Laura Restrepo · laura.r». */
  detalle?: string;
  /** Dato en mono a la derecha: «$ 160.000». */
  dato?: string;
  /** Ícono de 24 a la izquierda. */
  icono?: NombreIcono;
  /** Lo de la derecha. Por defecto, en filas que navegan, la flecha «adelante». */
  final?: ReactNode;
  href?: string;
  alPresionar?: () => void;
  /** Componente de enlace (por ejemplo, Link de Next.js). Por defecto <a>. */
  comoEnlace?: ElementType;
}

/** Fila de lista (cl-lista__fila): enlace, botón o fila fija. */
export function ElementoLista({
  titulo,
  detalle,
  dato,
  icono,
  final,
  href,
  alPresionar,
  comoEnlace,
  className,
  ...resto
}: ElementoListaProps) {
  const navega = href !== undefined || alPresionar !== undefined;
  const contenido = (
    <>
      {icono && <Icono nombre={icono} />}
      <span className="cl-lista__texto">
        {titulo}
        {detalle && (
          <>
            {" "}
            <small>{detalle}</small>
          </>
        )}
      </span>
      {dato && <span className="cl-lista__dato">{dato}</span>}
      {final ?? (navega && <Icono nombre="adelante" tamano={20} />)}
    </>
  );
  const clase = cx("cl-lista__fila", className);
  if (href !== undefined) {
    const Enlace = comoEnlace ?? "a";
    return (
      <Enlace className={clase} href={href} {...resto}>
        {contenido}
      </Enlace>
    );
  }
  if (alPresionar) {
    return (
      <button type="button" className={clase} onClick={alPresionar} {...resto}>
        {contenido}
      </button>
    );
  }
  return (
    <div className={clase} {...resto}>
      {contenido}
    </div>
  );
}
