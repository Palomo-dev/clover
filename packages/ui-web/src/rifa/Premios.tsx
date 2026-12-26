import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";
import { Bloque } from "../base/Bloque";
import { FotoPremio } from "./FotoPremio";

export interface PremioCombo {
  clave: string;
  nombre: string;
  /** «Modelo 2026, 0 km», «Revisado el 12/12/2026». */
  detalle?: string;
  /** Valor ya formateado: «$ 32.000.000». */
  valor?: string;
  imagen?: string;
  /** Texto alternativo de la foto. */
  alt?: string;
  /** Etiqueta de estado de ese premio: se revisa y se entrega cada uno por aparte. */
  estado?: ReactNode;
}

export interface ListaPremiosProps extends HTMLAttributes<HTMLUListElement> {
  premios: readonly PremioCombo[];
}

/** Los premios de una rifa con varios (cl-premios), uno por fila. */
export function ListaPremios({ premios, className, ...resto }: ListaPremiosProps) {
  return (
    <ul role="list" className={cx("cl-premios", className)} {...resto}>
      {premios.map((p) => (
        <li key={p.clave}>
          <FotoPremio imagen={p.imagen} alt={p.alt} />
          <span className="cl-premios__texto">
            <b>{p.nombre}</b>
            {p.detalle && <span>{p.detalle}</span>}
            {p.estado}
          </span>
          {p.valor && <span className="cl-premios__valor">{p.valor}</span>}
        </li>
      ))}
    </ul>
  );
}

/** «Una persona gana los 3»: el bloque que evita creer que los premios se reparten. */
export function BloqueCombo({ cantidad, className, ...resto }: { cantidad: number } & Omit<HTMLAttributes<HTMLElement>, "children">) {
  return (
    <Bloque tono="trebol" className={cx("cl-combo", className)} {...resto}>
      <span className="cl-combo__icono">
        <Icono nombre="ganador" />
      </span>
      <div>
        <h2 className="cl-h3">Una persona gana los {cantidad}</h2>
        <p>Con un solo boleto. No se reparten.</p>
      </div>
    </Bloque>
  );
}
