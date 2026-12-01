"use client";

import { useEffect, useId, useState, type ReactNode, type RefObject } from "react";
import { cx } from "../utilidades/cx";

/** Ancho real del contenedor, para dibujar el SVG a escala 1:1 (los textos quedan en 12 px exactos). */
export function useAncho(ref: RefObject<HTMLElement | null>, inicial: number): number {
  const [ancho, setAncho] = useState(inicial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const medir = () => {
      const w = Math.floor(el.getBoundingClientRect().width);
      if (w > 0) setAncho(w);
    };
    medir();
    if (typeof ResizeObserver === "undefined") return;
    const observador = new ResizeObserver(medir);
    observador.observe(el);
    return () => observador.disconnect();
  }, [ref]);
  return ancho;
}

/** Escala «bonita» de 0 al tope, con 4 divisiones de 1, 2, 2,5 o 5 × 10ⁿ. */
export function escalaBonita(maximo: number, divisiones = 4): { tope: number; marcas: number[] } {
  if (!(maximo > 0)) return { tope: 1, marcas: [0, 1] };
  const bruto = maximo / divisiones;
  const magnitud = 10 ** Math.floor(Math.log10(bruto));
  const resto = bruto / magnitud;
  const paso = (resto <= 1 ? 1 : resto <= 2 ? 2 : resto <= 2.5 ? 2.5 : resto <= 5 ? 5 : 10) * magnitud;
  const tope = Math.ceil(maximo / paso) * paso;
  const marcas: number[] = [];
  for (let v = 0; v <= tope + paso / 2; v += paso) marcas.push(Number(v.toPrecision(12)));
  return { tope, marcas };
}

/** Ancho aproximado de un texto en Geist Mono 12 (0,6 em por carácter + espaciado). */
export const anchoMono12 = (texto: string): number => Math.ceil(texto.length * 7.5);

/** Cada cuántas etiquetas del eje X se escribe una, para que no se monten. */
export function cadaCuantas(etiquetas: string[], anchoDisponible: number): number {
  const masLarga = Math.max(1, ...etiquetas.map((e) => anchoMono12(e))) + 12;
  const caben = Math.max(1, Math.floor(anchoDisponible / masLarga));
  return Math.max(1, Math.ceil(etiquetas.length / caben));
}

export type ModoTabla = "alternable" | "visible" | "oculta";

interface MarcoGraficaProps {
  titulo: string;
  descripcion?: ReactNode;
  className?: string;
  /** El dibujo (aria-hidden: lo accesible es la tabla). */
  dibujo: ReactNode;
  leyenda?: ReactNode;
  /** La tabla equivalente. */
  tabla: ReactNode;
  modoTabla: ModoTabla;
}

/** Figura común de las gráficas: título, dibujo, leyenda y tabla equivalente (visible a pedido o solo para lectores). */
export function MarcoGrafica({ titulo, descripcion, className, dibujo, leyenda, tabla, modoTabla }: MarcoGraficaProps) {
  const id = useId();
  const [abierta, setAbierta] = useState(modoTabla === "visible");
  const visible = modoTabla === "visible" || (modoTabla === "alternable" && abierta);
  return (
    <figure className={cx("cl-grafica", className)} aria-labelledby={`${id}-titulo`}>
      <figcaption className="cl-grafica__cabeza">
        <span id={`${id}-titulo`} className="cl-grafica__titulo">
          {titulo}
        </span>
        {descripcion && <span className="cl-grafica__descripcion">{descripcion}</span>}
      </figcaption>
      {dibujo}
      {leyenda}
      {modoTabla === "alternable" && (
        <button
          type="button"
          className="cl-btn cl-btn--texto cl-grafica__alternar"
          aria-expanded={abierta}
          aria-controls={`${id}-tabla`}
          onClick={() => setAbierta((a) => !a)}
        >
          {abierta ? "Ocultar la tabla" : "Ver los datos en tabla"}
        </button>
      )}
      <div id={`${id}-tabla`} className={cx("cl-grafica__tabla", !visible && "cl-solo-lector")}>
        {tabla}
      </div>
    </figure>
  );
}
