import type { HTMLAttributes, ReactNode } from "react";
import type { NombreIcono } from "@clover/tokens/iconos";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";

export type TonoAviso = "info" | "exito" | "alerta" | "tinta";

export interface AvisoProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  /** «info» gris; «exito» con ícono en Verde Texto; «alerta» con borde negro (nunca rojo); «tinta» negro. */
  tono?: TonoAviso;
  /** Por defecto: info → «info», exito → «check-circulo», alerta → «alerta», tinta → «info». */
  icono?: NombreIcono;
  /** Primera frase en negrita: «Pago aprobado.» */
  titulo?: string;
  children?: ReactNode;
  /** Botón debajo del texto. */
  accion?: ReactNode;
}

const iconoPorTono: Record<TonoAviso, NombreIcono> = {
  info: "info",
  exito: "check-circulo",
  alerta: "alerta",
  tinta: "info",
};

/** Aviso en línea (cl-aviso). role=alert si es alerta; role=status en los demás. */
export function Aviso({ tono = "info", icono, titulo, children, accion, className, ...resto }: AvisoProps) {
  const texto = (
    <p>
      {titulo && <b>{titulo}</b>}
      {titulo && children ? " " : null}
      {children}
    </p>
  );
  return (
    <div
      className={cx("cl-aviso", tono !== "info" && `cl-aviso--${tono}`, className)}
      role={tono === "alerta" ? "alert" : "status"}
      {...resto}
    >
      <Icono nombre={icono ?? iconoPorTono[tono]} />
      {accion ? (
        <div className="cl-aviso__cuerpo">
          {texto}
          {accion}
        </div>
      ) : (
        texto
      )}
    </div>
  );
}
