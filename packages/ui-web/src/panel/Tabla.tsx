"use client";

import { useRef, useState, type KeyboardEvent, type ReactNode, type TableHTMLAttributes } from "react";
import { cx } from "../utilidades/cx";

export interface ColumnaTabla {
  clave: string;
  titulo: string;
  /** "fin" alinea a la derecha (montos y cantidades). */
  alineacion?: "inicio" | "fin";
  /** Celda en Geist Mono 14, sin partirse (códigos, montos, fechas). */
  mono?: boolean;
  /** Celda en seminegrita: el nombre de la fila. */
  principal?: boolean;
  /** La segunda línea (subs) va en mono. Por defecto, igual que `mono`. */
  subMono?: boolean;
}

export interface FilaTabla {
  /** Identificador único de la fila. */
  clave: string;
  /** Contenido de cada columna, por su clave. Los datos llegan ya formateados. */
  celdas: Record<string, ReactNode>;
  /** Segunda línea opcional de cada columna (cl-tabla__sub). */
  subs?: Record<string, ReactNode>;
}

export interface TablaProps<F extends FilaTabla = FilaTabla>
  extends Omit<TableHTMLAttributes<HTMLTableElement>, "children"> {
  /** Nombre de la tabla para lectores de pantalla (caption oculto). */
  etiqueta: string;
  columnas: ColumnaTabla[];
  filas: F[];
  /** Clave de la fila elegida (aria-selected). */
  seleccionada?: string;
  /** Si existe, las filas se eligen con clic, Enter o Espacio y se recorren con las flechas. */
  alElegir?: (fila: F) => void;
  /** Qué mostrar si no hay filas. */
  vacio?: ReactNode;
  /** Envuelve la tabla en cl-tabla-envoltura (desplazamiento propio). Por defecto, sí. */
  envoltura?: boolean;
}

/** Tabla del panel (cl-tabla) con fila seleccionable por teclado. Cinco columnas como máximo. */
export function Tabla<F extends FilaTabla>({
  etiqueta,
  columnas,
  filas,
  seleccionada,
  alElegir,
  vacio,
  envoltura = true,
  className,
  ...resto
}: TablaProps<F>) {
  const elegible = Boolean(alElegir);
  const refs = useRef<(HTMLTableRowElement | null)[]>([]);
  const indiceElegida = filas.findIndex((f) => f.clave === seleccionada);
  const [foco, setFoco] = useState<number | null>(null);
  const indiceFoco = foco !== null && foco < filas.length ? foco : Math.max(0, indiceElegida);

  const mover = (i: number) => {
    const destino = Math.min(Math.max(i, 0), filas.length - 1);
    setFoco(destino);
    refs.current[destino]?.focus();
  };

  const teclado = (i: number, fila: F) => (e: KeyboardEvent<HTMLTableRowElement>) => {
    switch (e.key) {
      case "ArrowDown":
        mover(i + 1);
        break;
      case "ArrowUp":
        mover(i - 1);
        break;
      case "Home":
        mover(0);
        break;
      case "End":
        mover(filas.length - 1);
        break;
      case "Enter":
      case " ":
        alElegir?.(fila);
        break;
      default:
        return;
    }
    e.preventDefault();
  };

  const tabla = (
    <table className={cx("cl-tabla", !elegible && "cl-tabla--estatica", className)} {...resto}>
      <caption className="cl-solo-lector">
        {etiqueta}
        {elegible && filas.length > 0 && ". Usa las flechas para moverte y Enter para abrir una fila."}
      </caption>
      <thead>
        <tr>
          {columnas.map((c) => (
            <th key={c.clave} scope="col" className={cx(c.alineacion === "fin" && "cl-tabla__num")}>
              {c.titulo}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {filas.length === 0 && vacio !== undefined && (
          <tr className="cl-tabla__vacia">
            <td colSpan={columnas.length}>{vacio}</td>
          </tr>
        )}
        {filas.map((fila, i) => (
          <tr
            key={fila.clave}
            ref={(el) => {
              refs.current[i] = el;
            }}
            aria-selected={elegible ? fila.clave === seleccionada : undefined}
            tabIndex={elegible ? (i === indiceFoco ? 0 : -1) : undefined}
            onClick={elegible ? () => alElegir?.(fila) : undefined}
            onKeyDown={elegible ? teclado(i, fila) : undefined}
            onFocus={elegible ? () => setFoco(i) : undefined}
          >
            {columnas.map((c) => {
              const sub = fila.subs?.[c.clave];
              const subMono = c.subMono ?? c.mono;
              return (
                <td key={c.clave} className={cx(c.alineacion === "fin" && "cl-tabla__num")}>
                  <span className={cx(c.mono && "cl-tabla__dato", c.principal && "cl-tabla__principal")}>{fila.celdas[c.clave]}</span>
                  {sub !== undefined && sub !== null && (
                    <span className={cx("cl-tabla__sub", subMono && "cl-mono cl-tabla__sub--dato")}>{sub}</span>
                  )}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );

  return envoltura ? <div className="cl-tabla-envoltura">{tabla}</div> : tabla;
}
