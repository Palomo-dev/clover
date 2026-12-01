import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";
import { Logo } from "../base/Logo";
import { TEXTO_RESPONSABLE } from "../estados/LineaResponsable";
import { Etiqueta } from "./Etiqueta";
import { QrMarcador } from "./QrMarcador";

export interface BoletoProps extends HTMLAttributes<HTMLElement> {
  /** Vertical en el celular (por defecto); horizontal para compartir y escritorio. */
  orientacion?: "vertical" | "horizontal";
  /** Número de cuatro cifras: «0427». */
  numero: string;
  /** Nombre de la rifa: «Moto Yamaha MT-03 2027». */
  rifa: string;
  /** Fecha y hora del sorteo: «15/01/2027 23:00». */
  sorteo: string;
  /** Valor del boleto: «$ 80.000». */
  valor: string;
  titular: string;
  /** Lotería: «Medellín». */
  loteria: string;
  /** Código de verificación: «CLV-7F3K-0427». Solo se ve en el vertical. */
  codigo?: string;
  /** QR real. Por defecto el marcador gráfico del diseño. */
  qr?: ReactNode;
  /** «ganador» o «no-ganador» suman una etiqueta en la cabeza. */
  estado?: "vigente" | "ganador" | "no-ganador";
  /** Línea legal fija. */
  legal?: string;
  /** Color del fondo detrás del boleto, para la muesca (--cl-boleto-muesca). */
  colorMuesca?: string;
}

/** Boleto digital (cl-boleto): cuerpo negro con la firma, talón blanco con número, QR y verificación. */
export function Boleto({
  orientacion = "vertical",
  numero,
  rifa,
  sorteo,
  valor,
  titular,
  loteria,
  codigo,
  qr,
  estado = "vigente",
  legal = TEXTO_RESPONSABLE,
  colorMuesca,
  className,
  style,
  ...resto
}: BoletoProps) {
  const horizontal = orientacion === "horizontal";
  const estilo = colorMuesca ? ({ ...style, "--cl-boleto-muesca": colorMuesca } as CSSProperties) : style;
  return (
    <article
      className={cx("cl-boleto", horizontal && "cl-boleto--horizontal", className)}
      aria-label={`Boleto N.º ${numero}, ${rifa}`}
      style={estilo}
      {...resto}
    >
      <div className="cl-boleto__cuerpo">
        <div className="cl-boleto__cabeza">
          <Logo variante="horizontal_negativo_sinfondo" alto={44} />
          {estado === "ganador" ? (
            <Etiqueta tono="ganador" icono="ganador">
              Ganador
            </Etiqueta>
          ) : estado === "no-ganador" ? (
            <Etiqueta tono="neutra">No ganador</Etiqueta>
          ) : (
            <span className="cl-boleto__rotulo">Boleto digital</span>
          )}
        </div>
        <h3 className="cl-boleto__rifa">{rifa}</h3>
        <dl className="cl-boleto__datos">
          <div>
            <dt>Sorteo</dt>
            <dd>{sorteo}</dd>
          </div>
          <div>
            <dt>Valor</dt>
            <dd>{valor}</dd>
          </div>
          <div>
            <dt>Titular</dt>
            <dd>{titular}</dd>
          </div>
          <div>
            <dt>Lotería</dt>
            <dd>{loteria}</dd>
          </div>
        </dl>
        <p className="cl-boleto__legal">{legal}</p>
      </div>
      <div className="cl-boleto__talon">
        <span className="cl-boleto__rotulo" style={{ color: "#5E5E5E" }}>
          Número
        </span>
        <span className="cl-boleto__numero">{numero}</span>
        {qr ?? <QrMarcador />}
        <span className="cl-boleto__verificacion">
          <Icono nombre="verificado" tamano={16} />
          {horizontal ? "Verificación" : "Código de verificación"}
        </span>
        {!horizontal && codigo && <span className="cl-boleto__codigo">{codigo}</span>}
      </div>
    </article>
  );
}
