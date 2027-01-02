import type { CSSProperties, HTMLAttributes } from "react";
import { useIdioma } from "../idiomas/Idioma";
import { cx } from "../utilidades/cx";
import { anchoAvance, formatearEntero, porcentaje, textoPorcentaje } from "../utilidades/formato";

export interface ProgresoProps extends HTMLAttributes<HTMLDivElement> {
  vendidos: number;
  total: number;
  /** Texto de la derecha. Por defecto «640 de 1.000». */
  texto?: string;
  /** Nombre accesible de la barra. Por defecto «Boletos vendidos». */
  etiqueta?: string;
  /** Barra de 6 px para listas (cl-progreso--fina). */
  fina?: boolean;
}

/** Barra de progreso de ventas (cl-progreso) en Verde Trébol, con el porcentaje siempre escrito. */
export function Progreso({ vendidos, total, texto, etiqueta = "Boletos vendidos", fina, className, ...resto }: ProgresoProps) {
  const { t } = useIdioma();
  const valor = porcentaje(vendidos, total);
  const avance = textoPorcentaje(vendidos, total);
  const derecha = texto ?? `${formatearEntero(vendidos)} de ${formatearEntero(total)}`;
  return (
    <div className={cx("cl-progreso", fina && "cl-progreso--fina", className)} {...resto}>
      <div
        className="cl-progreso__barra"
        role="progressbar"
        aria-label={t(etiqueta)}
        aria-valuenow={valor}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuetext={t(`${avance} vendido, ${formatearEntero(vendidos)} de ${formatearEntero(total)}`)}
      >
        <span style={{ "--valor": `${anchoAvance(vendidos, total)}%` } as CSSProperties} />
      </div>
      <div className="cl-progreso__texto">
        <span aria-hidden="true">
          <b>{t(avance)}</b> {t("vendido")}
        </span>
        <span aria-hidden={texto === undefined || undefined}>{t(derecha)}</span>
      </div>
    </div>
  );
}
