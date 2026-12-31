import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import type { NombreIcono } from "@clover/tokens/iconos";
import { cx } from "../utilidades/cx";
import { Boton } from "../base/Boton";
import { Etiqueta, type TonoEtiqueta } from "./Etiqueta";
import { QrMarcador } from "./QrMarcador";
import { SelloGarantias, type NivelGarantias } from "./SelloGarantias";

export type EstadoBoleto = "vigente" | "por-confirmar" | "ganador" | "no-ganador" | "vencido";

export interface BoletoProps extends HTMLAttributes<HTMLElement> {
  /** Vertical en el celular (por defecto); horizontal para compartir y escritorio. */
  orientacion?: "vertical" | "horizontal";
  /** Número completo, con sus ceros: «0427», «04270». */
  numero: string;
  /** Nombre de la rifa: «Moto Yamaha MT-03 2027». */
  rifa: string;
  /** Quién la organiza: «Motos del Valle S.A.S.». */
  rifador?: string;
  /** «15/01/2027», con hora si hace falta. */
  sorteo: string;
  /** La fecha de antes, tachada, si el sorteo pasó a otro día. */
  sorteoAntes?: string;
  /** Valor del boleto: «$ 80.000». Se lee siempre y se ve en el horizontal. */
  valor: string;
  /** Se lee siempre y se ve en el horizontal. */
  titular: string;
  /** Con qué se sortea, completo: «Lotería de Medellín», «Número aleatorio». */
  loteria: string;
  /** Código de verificación: «CLV-7F3K-0427». Solo se ve en el vertical. */
  codigo?: string;
  /** El sello de la rifa, arriba a la derecha. Sin él no se muestra ninguno. */
  nivel?: NivelGarantias;
  /** QR real. Por defecto el marcador gráfico del diseño. */
  qr?: ReactNode;
  /** Al tocar el QR, para verlo grande. */
  alAbrirQr?: () => void;
  /** Botón «Copiar» bajo el código. */
  alCopiar?: () => void;
  /** Verde Trébol mientras juega, negro si ganó y gris cuando ya se sorteó. El estado va siempre con palabra. */
  estado?: EstadoBoleto;
  /** Botones al pie: compartir, ver el acta. */
  acciones?: ReactNode;
  /** Línea al pie del talón. La de juego responsable la pone la pantalla. */
  legal?: string;
}

const ESTADO: Record<EstadoBoleto, { clase: string; tono: TonoEtiqueta; icono?: NombreIcono; texto: string }> = {
  vigente: { clase: "cl-bloque--trebol", tono: "activa", icono: "check", texto: "Pagado" },
  "por-confirmar": { clase: "cl-bloque--trebol", tono: "activa", icono: "reloj", texto: "Por confirmar" },
  ganador: { clase: "cl-bloque--negro", tono: "ganador", icono: "ganador", texto: "Ganador" },
  "no-ganador": { clase: "cl-boleto__cuerpo--apagado", tono: "activa", texto: "Sorteado" },
  vencido: { clase: "cl-boleto__cuerpo--apagado", tono: "activa", texto: "Vencido" },
};

/**
 * Boleto digital (cl-boleto): arriba, a color pleno, el estado, el sello, el número monumental, la rifa y el sorteo;
 * troquel con dos muescas recortadas de verdad; abajo, en blanco, el código para verificarlo y el QR.
 */
export function Boleto({
  orientacion = "vertical",
  numero,
  rifa,
  rifador,
  sorteo,
  sorteoAntes,
  valor,
  titular,
  loteria,
  codigo,
  nivel,
  qr,
  alAbrirQr,
  alCopiar,
  estado = "vigente",
  acciones,
  legal,
  className,
  style,
  ...resto
}: BoletoProps) {
  const horizontal = orientacion === "horizontal";
  const { clase, tono, icono, texto } = ESTADO[estado];
  const apagado = estado === "no-ganador" || estado === "vencido";
  const codigoQr = qr ?? <QrMarcador />;
  return (
    <article
      className={cx("cl-boleto", horizontal && "cl-boleto--horizontal", className)}
      aria-label={`Boleto N.º ${numero}, ${rifa}`}
      style={{ "--cl-caracteres": numero.length, ...style } as CSSProperties}
      {...resto}
    >
      <div className={cx("cl-boleto__cuerpo", clase)}>
        <div className="cl-boleto__cabeza">
          <Etiqueta tono={tono} icono={icono}>
            {texto}
          </Etiqueta>
          {nivel && !apagado && <SelloGarantias nivel={nivel} />}
        </div>
        <p className="cl-boleto__numero">{numero}</p>
        <div>
          <h3 className="cl-boleto__rifa">{rifa}</h3>
          {rifador && <p className="cl-boleto__rifador">{rifador}</p>}
        </div>
        <p className="cl-boleto__datos">
          <span>{loteria}</span>
          <span>
            {sorteo}
            {sorteoAntes && (
              <s>
                <span className="cl-solo-lector">Antes: </span>
                {sorteoAntes}
              </s>
            )}
          </span>
        </p>
        <p className={cx("cl-boleto__persona", !horizontal && "cl-solo-lector")}>
          <span>{titular}</span> <span>{valor}</span>
        </p>
      </div>
      <div className="cl-boleto__talon">
        {!horizontal && (
          <div className="cl-boleto__comprobante">
            {codigo && (
              <p>
                <span className="cl-boleto__rotulo">Código verificable</span>
                <span className="cl-boleto__codigo">{codigo}</span>
              </p>
            )}
            {alCopiar && (
              <Boton variante="secundario" compacto icono="copiar" aria-label="Copiar el código" onClick={alCopiar}>
                Copiar
              </Boton>
            )}
          </div>
        )}
        {alAbrirQr ? (
          <button type="button" className="cl-boleto__marco" onClick={alAbrirQr} aria-label={`Código QR del boleto ${numero}. Toca para ampliarlo`}>
            {codigoQr}
          </button>
        ) : (
          <span className="cl-boleto__marco">{codigoQr}</span>
        )}
        {horizontal && <span className="cl-boleto__rotulo">Escanéalo para verificar</span>}
        {legal && <p className="cl-boleto__legal">{legal}</p>}
        {acciones && <div className="cl-boleto__acciones">{acciones}</div>}
      </div>
    </article>
  );
}
