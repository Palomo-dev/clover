"use client";
import { useRef } from "react";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";
import { Entrada } from "./Entrada";

export interface BuscadorProps {
  valor: string;
  alCambiar: (valor: string) => void;
  /** Nombre accesible, y texto de ayuda si no hay `ayuda`: «Buscar rifas o rifadores». */
  etiqueta: string;
  /** Texto gris dentro de la caja, más corto que la etiqueta. */
  ayuda?: string;
  /** Al enviar con Enter. */
  alBuscar?: (valor: string) => void;
  /** Con esta prop aparece el botón redondo de filtros, al lado. */
  alFiltrar?: () => void;
  /** Filtros puestos: se ven como un número sobre el botón. */
  filtros?: number;
  className?: string;
}

/** El único buscador de Clover (cl-buscador): píldora con lupa y, si hace falta, el botón de filtros aparte. */
export function Buscador({ valor, alCambiar, etiqueta, ayuda = etiqueta, alBuscar, alFiltrar, filtros = 0, className }: BuscadorProps) {
  const caja = useRef<HTMLInputElement>(null);
  return (
    <form
      role="search"
      className={cx("cl-buscador", className)}
      onSubmit={(e) => {
        e.preventDefault();
        alBuscar?.(valor);
      }}
    >
      <Entrada
        ref={caja}
        tipo="buscar"
        icono="buscar"
        aria-label={etiqueta}
        placeholder={ayuda}
        valor={valor}
        alCambiar={alCambiar}
        final={
          valor ? (
            <button
              type="button"
              className="cl-buscador__borrar"
              aria-label="Borrar la búsqueda"
              onClick={() => {
                alCambiar("");
                caja.current?.focus();
              }}
            >
              <Icono nombre="cerrar" tamano={16} />
            </button>
          ) : undefined
        }
      />
      {alFiltrar && (
        <span className="cl-buscador__filtros">
          <button
            type="button"
            className="cl-btn-icono cl-btn-icono--relleno"
            aria-label={filtros ? `Filtros, ${filtros} ${filtros === 1 ? "puesto" : "puestos"}` : "Filtros"}
            onClick={alFiltrar}
          >
            <Icono nombre="filtro" tamano={20} />
          </button>
          {filtros > 0 && (
            <span className="cl-buscador__cuenta" aria-hidden="true">
              {filtros}
            </span>
          )}
        </span>
      )}
    </form>
  );
}
