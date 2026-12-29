import type { HTMLAttributes } from "react";
import { cx } from "../utilidades/cx";

export interface FilaResumen {
  /** «2 boletos × $ 80.000». */
  etiqueta: string;
  /** Valor: «$ 160.000». */
  valor: string;
  /** Etiqueta en negro y seminegrita, sin ser el total. */
  fuerte?: boolean;
}

export interface ResumenProps extends HTMLAttributes<HTMLDListElement> {
  filas: readonly FilaResumen[];
  /** Fila final con línea arriba y valor en «precio»: «Total $ 160.000». */
  total?: { etiqueta: string; valor: string };
}

/** Resumen de compra (cl-resumen): etiquetas en terciario a la izquierda, valores en «dato» a la derecha. */
export function Resumen({ filas, total, className, ...resto }: ResumenProps) {
  return (
    <dl className={cx("cl-resumen", className)} {...resto}>
      {filas.map((f, i) => (
        <div key={`${i}-${f.etiqueta}`} className={cx("cl-resumen__fila", f.fuerte && "is-fuerte")}>
          <dt>{f.etiqueta}</dt>
          <dd>{f.valor}</dd>
        </div>
      ))}
      {total && (
        <div className="cl-resumen__fila cl-resumen__total">
          <dt>{total.etiqueta}</dt>
          <dd>{total.valor}</dd>
        </div>
      )}
    </dl>
  );
}
