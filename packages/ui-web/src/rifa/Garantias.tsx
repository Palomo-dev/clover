import type { ElementType, HTMLAttributes, ReactNode } from "react";
import type { NombreIcono } from "@clover/tokens/iconos";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";
import { InsigniaVerificado } from "../base/InsigniaVerificado";
import { Aviso } from "../estados/Aviso";
import { Etiqueta } from "./Etiqueta";
import { FRASE_SIN_AUTORIZACION, SelloGarantias, type NivelGarantias } from "./SelloGarantias";

/** Las cinco, en su orden: rifador y premio verificados, autorización, entrega respaldada y derechos pagados. */
export type ClaveGarantia = "rifador" | "premio" | "autorizacion" | "entrega" | "derechos";

export interface ItemGarantia {
  clave: ClaveGarantia | (string & {});
  titulo: string;
  /** El dato que la prueba: «Factura revisada», «Hasta $ 32.000.000». */
  detalle: string;
  /** Solo si la clave no es una de las cinco. La fila «rifador» usa siempre la insignia de verificado. */
  icono?: NombreIcono;
  /** «listo» (por defecto) o «pendiente». */
  estado?: "listo" | "pendiente";
  /** Ruta del comprobante: el ítem es un enlace. */
  comprobante?: string;
  /** Sin comprobante, el ítem es un botón que llama aquí. */
  alVer?: () => void;
}

export interface GarantiasProps extends HTMLAttributes<HTMLElement> {
  items: readonly ItemGarantia[];
  /**
   * Lo que ve quien compra: el sello del nivel y, en «verificada», la frase de que aún no hay autorización.
   * Sin nivel es la vista de revisión del rifador y del panel: dice cuántas faltan.
   */
  nivel?: NivelGarantias;
  /** Título del bloque. Por defecto «Garantías». */
  titulo?: string;
  /** Nivel del título (h2 o h3). Por defecto h3, como en la ficha. */
  nivelTitulo?: 2 | 3;
  /** Componente de enlace para los comprobantes (por ejemplo, Link de Next.js). */
  comoEnlace?: ElementType;
}

const ICONOS: Record<ClaveGarantia, NombreIcono> = {
  rifador: "verificado",
  premio: "premio",
  autorizacion: "autorizacion",
  entrega: "poliza",
  derechos: "derechos-pagados",
};

/** Garantías de una rifa (cl-garantias): cada una con su estado y su comprobante. */
export function Garantias({
  items,
  nivel,
  titulo = "Garantías",
  nivelTitulo = 3,
  comoEnlace,
  className,
  ...resto
}: GarantiasProps) {
  const faltan = items.filter((i) => i.estado === "pendiente").length;
  const Titulo = nivelTitulo === 2 ? "h2" : "h3";
  const Enlace = comoEnlace ?? "a";
  return (
    <section className={cx("cl-garantias", className)} {...resto}>
      <div className="cl-garantias__cabeza">
        <Titulo className="cl-h2">{titulo}</Titulo>
        {nivel ? (
          <SelloGarantias nivel={nivel} />
        ) : (
          <Etiqueta tono={faltan ? "pendiente" : "exito"} icono={faltan ? "reloj" : "check"}>
            {faltan === 0 ? "Completas" : faltan === 1 ? "Falta 1" : `Faltan ${faltan}`}
          </Etiqueta>
        )}
      </div>
      <div className="cl-garantias__lista">
      {items.map((item) => {
        const pendiente = item.estado === "pendiente";
        // Dentro de un <button> solo vale contenido en línea.
        const enBoton = !item.comprobante && item.alVer !== undefined;
        const Caja = enBoton ? "span" : "div";
        const Linea = enBoton ? "span" : "p";
        const contenido: ReactNode = (
          <>
            <span className={cx("cl-icono-caja", pendiente && "cl-icono-caja--gris")}>
              {item.clave === "rifador" ? (
                <InsigniaVerificado tamano={24} decorativo />
              ) : (
                <Icono nombre={item.icono ?? ICONOS[item.clave as ClaveGarantia] ?? "check-circulo"} tamano={24} />
              )}
            </span>
            <Caja className="cl-garantias__texto">
              <Linea className="cl-garantias__titulo">{item.titulo}</Linea>
              <Linea className="cl-garantias__detalle">{item.detalle}</Linea>
            </Caja>
            <span className="cl-garantias__estado">
              <Icono
                nombre={pendiente ? "reloj" : "check"}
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
      </div>
      {nivel === "verificada" && <Aviso role="note">{FRASE_SIN_AUTORIZACION}</Aviso>}
    </section>
  );
}
