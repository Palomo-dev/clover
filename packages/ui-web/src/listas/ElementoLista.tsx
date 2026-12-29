import type { ElementType, HTMLAttributes, ReactNode } from "react";
import type { NombreIcono } from "@clover/tokens/iconos";
import { TextoApp } from "../idiomas/Idioma";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";
import { InsigniaVerificado } from "../base/InsigniaVerificado";

export interface ElementoListaProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  titulo: string;
  /** Segunda línea, en terciario: «Laura Restrepo · laura.r». */
  detalle?: string;
  /** Dato a la derecha, en la familia de marca: «$ 160.000». */
  dato?: string;
  /** Insignia de rifador verificado junto al título (lista de mensajes, rifadores). */
  verificado?: boolean;
  /** Ícono a la izquierda, en su caja de 44. */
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
  verificado,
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
      {icono && (
        <span className="cl-icono-caja">
          <Icono nombre={icono} />
        </span>
      )}
      <span className="cl-lista__texto">
        <TextoApp>{titulo}</TextoApp>
        {verificado && <InsigniaVerificado tamano={16} />}
        {detalle && (
          <>
            {" "}
            <small><TextoApp>{detalle}</TextoApp></small>
          </>
        )}
      </span>
      {dato && <span className="cl-lista__dato">{dato}</span>}
      {final ?? (navega && <Icono nombre="adelante" tamano={20} />)}
    </>
  );
  const clase = cx("cl-lista__fila", icono && "cl-lista__fila--icono", className);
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
