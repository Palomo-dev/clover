import type { HTMLAttributes } from "react";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";
import { Boton } from "../base/Boton";
import { Numero } from "./Numero";

export interface CantidadBoletosProps extends Omit<HTMLAttributes<HTMLDivElement>, "onChange"> {
  cantidad: number;
  alCambiar: (cantidad: number) => void;
  /** Mínimo por compra que puso el rifador. 1 si no hay. */
  minimo?: number;
  /** Los que quedan por vender, o el tope por compra. */
  maximo: number;
  /** Atajos bajo el número: 5, 10, 20. Se quitan solos los que no caben. */
  atajos?: readonly number[];
}

/** Cuántos boletos comprar (cl-cantidad): menos, el número grande y más. No deja bajar del mínimo de la rifa. */
export function CantidadBoletos({ cantidad, alCambiar, minimo = 1, maximo, atajos = [5, 10, 20], className, ...resto }: CantidadBoletosProps) {
  // Si quedan menos que el mínimo, se venden sueltos.
  const piso = maximo < minimo ? 1 : minimo;
  const poner = (n: number) => alCambiar(Math.min(maximo, Math.max(piso, n)));
  const caben = atajos.filter((a) => a >= piso && a <= maximo);
  return (
    <div role="group" aria-label="Cantidad de boletos" className={cx("cl-cantidad", className)} {...resto}>
      <div className="cl-cantidad__fila">
        <button type="button" className="cl-cantidad__boton" aria-label="Quitar un boleto" disabled={cantidad <= piso} onClick={() => poner(cantidad - 1)}>
          <Icono nombre="menos" tamano={24} />
        </button>
        <p className="cl-cantidad__valor" aria-live="polite">
          <b>{cantidad}</b> <span>{cantidad === 1 ? "boleto" : "boletos"}</span>
        </p>
        <button type="button" className="cl-cantidad__boton" aria-label="Agregar un boleto" disabled={cantidad >= maximo} onClick={() => poner(cantidad + 1)}>
          <Icono nombre="mas" tamano={24} />
        </button>
      </div>
      {caben.length > 1 && (
        <div className="cl-cantidad__atajos">
          {caben.map((a) => (
            <button key={a} type="button" className="cl-chip" aria-pressed={a === cantidad} aria-label={`${a} boletos`} onClick={() => poner(a)}>
              {a}
            </button>
          ))}
        </div>
      )}
      {piso > 1 && <p className="cl-cantidad__nota">El mínimo de esta rifa es {piso}</p>}
    </div>
  );
}

export interface NumerosElegidosProps extends HTMLAttributes<HTMLElement> {
  /** Los números elegidos a mano, con sus ceros. */
  numeros: readonly string[];
  /** Cuántos hay que elegir. */
  minimo: number;
  alQuitar?: (numero: string) => void;
  /** Con esta prop, mientras falten aparece «Completar al azar». */
  alCompletar?: () => void;
}

/** Los números que llevas (cl-elegidos), con los puestos que faltan para llegar al mínimo. */
export function NumerosElegidos({ numeros, minimo, alQuitar, alCompletar, className, ...resto }: NumerosElegidosProps) {
  const faltan = Math.max(0, minimo - numeros.length);
  const titulo = faltan ? `Llevas ${numeros.length} de ${minimo}` : `Tus ${numeros.length} números`;
  return (
    <section aria-label="Números elegidos" className={cx("cl-elegidos", className)} {...resto}>
      <p className="cl-elegidos__titulo" aria-live="polite">
        {titulo}
      </p>
      <ul role="list" className="cl-elegidos__lista">
        {numeros.map((n) => (
          <li key={n}>
            {alQuitar ? (
              <Numero numero={n} estado="seleccionado" aria-label={`Quitar el ${n}`} aria-pressed={undefined} alAlternar={() => alQuitar(n)} />
            ) : (
              <Numero numero={n} estado="seleccionado" estatico />
            )}
          </li>
        ))}
        {Array.from({ length: faltan }, (_, i) => (
          <li key={`falta-${i}`} aria-hidden="true">
            <span className="cl-elegidos__hueco" />
          </li>
        ))}
      </ul>
      {faltan > 0 && alCompletar && (
        <Boton bloque icono="azar" onClick={alCompletar}>
          Completar al azar
        </Boton>
      )}
    </section>
  );
}
