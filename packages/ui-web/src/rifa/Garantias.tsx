import type { ElementType, HTMLAttributes, ReactNode } from "react";
import type { NombreIcono } from "@clover/tokens/iconos";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";
import { InsigniaVerificado } from "../base/InsigniaVerificado";
import { Etiqueta } from "./Etiqueta";

export interface ItemGarantia {
  clave: string;
  titulo: string;
  /** Detalle en mono: «Res. 0000 de 2026», «$ 32.000.000 · hasta 15/02/2027». */
  detalle: string;
  /** Ícono de la garantía: premio, autorizacion, poliza, derechos-pagados. La fila con clave «rifador» usa siempre la insignia de rifador verificado. */
  icono: NombreIcono;
  /** «listo» (por defecto) o «pendiente» (solo del lado del rifador y del panel). */
  estado?: "listo" | "pendiente";
  /** Ruta del comprobante: el ítem es un enlace. */
  comprobante?: string;
  /** Sin comprobante, el ítem es un botón que llama aquí. */
  alVer?: () => void;
}

export interface GarantiasProps extends HTMLAttributes<HTMLElement> {
  items: readonly ItemGarantia[];
  /** Título del bloque. Por defecto «Garantías». */
  titulo?: string;
  /** Nivel del título (h2 o h3). Por defecto h3, como en la ficha. */
  nivelTitulo?: 2 | 3;
  /** Componente de enlace para los comprobantes (por ejemplo, Link de Next.js). */
  comoEnlace?: ElementType;
}

/** Sello completo de garantías (cl-garantias): cada una con su estado y comprobante. */
export function Garantias({
  items,
  titulo = "Garantías",
  nivelTitulo = 3,
  comoEnlace,
  className,
  ...resto
}: GarantiasProps) {
  const listas = items.filter((i) => (i.estado ?? "listo") === "listo").length;
  const completas = listas === items.length;
  const Titulo = nivelTitulo === 2 ? "h2" : "h3";
  const Enlace = comoEnlace ?? "a";
  return (
    <section className={cx("cl-garantias", className)} {...resto}>
      <div className="cl-garantias__cabeza">
        <Titulo className="cl-h3">{titulo}</Titulo>
        <Etiqueta tono={completas ? "exito" : "pendiente"} icono={completas ? "check" : "reloj"}>
          {listas} de {items.length}
        </Etiqueta>
      </div>
      {items.map((item) => {
        const pendiente = item.estado === "pendiente";
        const contenido: ReactNode = (
          <>
            <span className="cl-icono-caja">
              {item.clave === "rifador" ? <InsigniaVerificado tamano={24} decorativo /> : <Icono nombre={item.icono} />}
            </span>
            <div>
              <p className="cl-garantias__titulo">{item.titulo}</p>
              <p className="cl-garantias__detalle">{item.detalle}</p>
            </div>
            <span className="cl-garantias__estado">
              <Icono
                nombre={pendiente ? "reloj" : "check-circulo"}
                tamano={20}
                etiqueta={pendiente ? "Pendiente" : "Cumplida"}
              />
            </span>
          </>
        );
        const clase = cx("cl-garantias__item", pendiente && "is-pendiente");
        if (item.comprobante) {
          return (
            <Enlace key={item.clave} className={clase} href={item.comprobante}>
              {contenido}
            </Enlace>
          );
        }
        if (item.alVer) {
          return (
            <button key={item.clave} type="button" className={clase} onClick={item.alVer}>
              {contenido}
            </button>
          );
        }
        return (
          <div key={item.clave} className={clase}>
            {contenido}
          </div>
        );
      })}
    </section>
  );
}
