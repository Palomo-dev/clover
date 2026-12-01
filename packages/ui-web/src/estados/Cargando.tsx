import type { CSSProperties, HTMLAttributes } from "react";
import { cx } from "../utilidades/cx";
import { Logo } from "../base/Logo";

export interface CargandoProps extends HTMLAttributes<HTMLDivElement> {
  /** Texto en mono debajo del símbolo: «Cargando rifas». Vacío para solo el símbolo. */
  texto?: string;
  /** Símbolo en negativo (pantallas negras de entrada). */
  negativo?: boolean;
  /** Ancho del símbolo en px. Por defecto 56 (el de cl-cargando). */
  tamano?: number;
}

/**
 * Carga (cl-cargando): el símbolo de Clover gira 12° en 600 ms y vuelve (cl-giro).
 * Con «reducir movimiento» solo aparece, sin girar.
 */
export function Cargando({ texto = "Cargando", negativo, tamano, className, ...resto }: CargandoProps) {
  const estilo: CSSProperties | undefined = tamano ? { width: tamano, height: tamano } : undefined;
  return (
    <div className={cx("cl-cargando", className)} role="status" aria-label={texto || "Cargando"} {...resto}>
      <Logo
        variante={negativo ? "simbolo_negativo_sinfondo" : "simbolo_positivo_sinfondo"}
        alto={tamano ?? 56}
        alt=""
        className="cl-giro"
        style={estilo}
      />
      {texto && <span className="cl-cargando__texto">{texto}</span>}
    </div>
  );
}
