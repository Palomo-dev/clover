"use client";
/**
 * Chip de filtro que despliega su panel («Rifa: Todas», «Tipo de acción: Todas»).
 * Es un <details> nativo: sin JavaScript abre y cierra igual; con JavaScript además
 * se cierra con Escape (devolviendo el foco al chip) y al hacer clic fuera.
 */
import { useEffect, useRef, type ReactNode } from "react";
import { Icono } from "@/locales/Icono";

export function ChipFiltro({
  texto,
  activo = false,
  icono,
  children,
  etiqueta,
}: {
  texto: ReactNode;
  /** El filtro tiene un valor distinto de «Todos». */
  activo?: boolean;
  /** Ícono a la izquierda en lugar de la flecha (fechas). */
  icono?: "fecha";
  children: ReactNode;
  /** Nombre accesible del panel desplegado. */
  etiqueta: string;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const fuera = (e: MouseEvent) => {
      if (d.open && e.target instanceof Node && !d.contains(e.target)) d.open = false;
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape" && d.open) {
        d.open = false;
        d.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("mousedown", fuera);
    d.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("mousedown", fuera);
      d.removeEventListener("keydown", tecla);
    };
  }, []);
  return (
    <details ref={ref} className="px-g2-desplegable">
      <summary className={`cl-chip${activo ? " px-g2-chip-activo" : ""}`}>
        {icono === "fecha" && <Icono nombre="fecha" />}
        {texto}
        {!icono && <Icono nombre="abajo" />}
      </summary>
      <div className="px-g2-desplegable__panel" role="group" aria-label={etiqueta}>
        {children}
      </div>
    </details>
  );
}
