import type { CSSProperties, ReactNode } from "react";
import { cx } from "@clover/ui-web";

/** Sección de la galería, con el mismo marcado g-sec que diseno/clover/componentes.html. */
export function Seccion({
  id,
  titulo,
  texto,
  clases,
  children,
}: {
  id: string;
  titulo: string;
  texto: ReactNode;
  clases?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="g-sec" id={id}>
      <header>
        <h2 className="cl-h2">{titulo}</h2>
        <p>{texto}</p>
      </header>
      {clases && <p className="g-clases">{clases}</p>}
      {children}
    </section>
  );
}

/** Escenario gris, blanco o negro (g-esc). */
export function Escenario({
  tono = "gris",
  negativo,
  columna,
  children,
}: {
  tono?: "gris" | "blanco" | "tinta";
  negativo?: boolean;
  columna?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cx(
        "g-esc",
        tono === "blanco" && "g-esc--blanco",
        tono === "tinta" && "g-esc--tinta",
        negativo && "cl-negativo",
        columna && "g-esc--col",
      )}
    >
      {children}
    </div>
  );
}

/** Muestra con su nota en mono (g-item). «movil» la deja de 358 px, como en el diseño. */
export function Item({
  nota,
  movil,
  style,
  estiloNota,
  children,
}: {
  nota?: string;
  movil?: boolean;
  style?: CSSProperties;
  estiloNota?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <div className={cx("g-item", movil && "g-movil")} style={style}>
      {nota && (
        <span className="g-nota" style={estiloNota}>
          {nota}
        </span>
      )}
      {children}
    </div>
  );
}

/** Nota suelta dentro de un Item (g-nota con margen arriba). */
export function Nota({ children, arriba = 12 }: { children: ReactNode; arriba?: number }) {
  return (
    <span className="g-nota" style={{ marginTop: arriba }}>
      {children}
    </span>
  );
}

/** Lista de clases en mono (g-clases). */
export const C = ({ children }: { children: ReactNode }) => <code>{children}</code>;
