import type { EstadoNumero } from "./Numero";

/** Clase de estado de la celda (is-reservado…). «tuyo» y «mio» son el mismo estado y comparten is-mio. */
export const claseNumero = (estado: EstadoNumero): string | false =>
  estado !== "libre" && `is-${estado === "tuyo" ? "mio" : estado}`;
