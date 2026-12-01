"use client";
import { useEffect, useLayoutEffect, useRef, useState, type HTMLAttributes, type KeyboardEvent } from "react";
import { cx } from "../utilidades/cx";
import { Numero, numeroElegible, type EstadoNumero } from "./Numero";

export interface NumeroCuadricula {
  numero: string;
  estado: EstadoNumero;
}

export interface CuadriculaNumerosProps extends Omit<HTMLAttributes<HTMLDivElement>, "onKeyDown"> {
  numeros: readonly NumeroCuadricula[];
  /** Se llama al elegir o soltar un número libre o seleccionado. */
  alAlternar: (numero: string) => void;
  /** Nombre accesible de la cuadrícula: «Números de la rifa Moto Yamaha MT-03 2027». */
  etiqueta: string;
  /** Columnas fijas. Sin ellas se leen de la cuadrícula CSS (auto-fill de 52 px). */
  columnas?: number;
}

// Se usa useLayoutEffect solo en el navegador (en el servidor no hay medidas).
const useEfectoMedida = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Cuadrícula de números (cl-numeros) con patrón grid de ARIA:
 * una sola parada de Tab (tabindex itinerante), flechas, Inicio/Fin y Ctrl+Inicio/Fin.
 */
export function CuadriculaNumeros({ numeros, alAlternar, etiqueta, columnas, className, ...resto }: CuadriculaNumerosProps) {
  const contenedor = useRef<HTMLDivElement>(null);
  const botones = useRef<(HTMLButtonElement | null)[]>([]);
  const [medidas, setMedidas] = useState(6);
  const cols = Math.max(1, columnas ?? medidas);

  const inicial = () => {
    const sel = numeros.findIndex((n) => n.estado === "seleccionado");
    if (sel >= 0) return sel;
    const libre = numeros.findIndex((n) => numeroElegible(n.estado));
    return libre >= 0 ? libre : 0;
  };
  const [activo, setActivo] = useState(inicial);
  const actual = Math.min(activo, Math.max(0, numeros.length - 1));

  useEfectoMedida(() => {
    if (columnas !== undefined) return;
    const el = contenedor.current;
    if (!el) return;
    const medir = () => {
      const plantilla = getComputedStyle(el).gridTemplateColumns;
      const n = plantilla && plantilla !== "none" ? plantilla.trim().split(/\s+/).length : 0;
      if (n > 0) setMedidas(n);
    };
    medir();
    if (typeof ResizeObserver === "undefined") return;
    const observador = new ResizeObserver(medir);
    observador.observe(el);
    return () => observador.disconnect();
  }, [columnas]);

  const mover = (destino: number) => {
    const i = Math.max(0, Math.min(numeros.length - 1, destino));
    setActivo(i);
    botones.current[i]?.focus();
  };

  const alTeclear = (e: KeyboardEvent<HTMLDivElement>) => {
    const fila = Math.floor(actual / cols);
    const mapa: Record<string, number | undefined> = {
      ArrowRight: actual + 1,
      ArrowLeft: actual - 1,
      ArrowDown: actual + cols < numeros.length ? actual + cols : undefined,
      ArrowUp: actual - cols >= 0 ? actual - cols : undefined,
      Home: e.ctrlKey ? 0 : fila * cols,
      End: e.ctrlKey ? numeros.length - 1 : Math.min(numeros.length - 1, fila * cols + cols - 1),
      PageDown: Math.min(numeros.length - 1, actual + cols * 3),
      PageUp: Math.max(0, actual - cols * 3),
    };
    if (!(e.key in mapa)) return;
    e.preventDefault();
    const destino = mapa[e.key];
    if (destino !== undefined) mover(destino);
  };

  const filas: NumeroCuadricula[][] = [];
  for (let i = 0; i < numeros.length; i += cols) filas.push(numeros.slice(i, i + cols));

  return (
    <div
      ref={contenedor}
      className={cx("cl-numeros", className)}
      role="grid"
      aria-label={etiqueta}
      onKeyDown={alTeclear}
      {...resto}
    >
      {filas.map((fila, f) => (
        <div role="row" className="cl-numeros__fila" key={f}>
          {fila.map((n, c) => {
            const i = f * cols + c;
            return (
              <span role="gridcell" className="cl-numeros__celda" key={n.numero}>
                <Numero
                  ref={(el) => {
                    botones.current[i] = el;
                  }}
                  numero={n.numero}
                  estado={n.estado}
                  alAlternar={alAlternar}
                  tabIndex={i === actual ? 0 : -1}
                  onFocus={() => setActivo(i)}
                />
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}
