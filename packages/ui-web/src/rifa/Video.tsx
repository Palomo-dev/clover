import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../utilidades/cx";
import { formatearEntero } from "../utilidades/formato";
import { Icono } from "../base/Icono";
import { Avatar } from "../perfil/Avatar";
import { TEXTO_NIVEL, type NivelGarantias } from "./SelloGarantias";
import { Verificado } from "./Verificado";

export interface VideoProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  /** Premio: «Moto Yamaha MT-03 2027». */
  titulo: string;
  rifador: string;
  rifadorVerificado?: boolean;
  /** Precio por boleto: «$ 80.000». */
  precio: string;
  /** Día del sorteo: «26 feb» o «15/01/2027 23:00». */
  fechaSorteo: string;
  vendidos: number;
  total: number;
  /** Qué se puede decir de la rifa. Por defecto «verificada», lo que menos promete. */
  nivel?: NivelGarantias;
  /** Cápsulas bajo el título: compra mínima («Mínimo 5») o los premios de un combo. */
  fichas?: readonly string[];
  /** El medio: <video> o imagen. Sin él, un fondo oscuro con el ícono de video. */
  children?: ReactNode;
  /** Barra de arriba (logo, sonido, buscar). */
  arriba?: ReactNode;
  /** Barra de estado del sistema (solo maquetas): va arriba y baja la barra de arriba 44 px. */
  estadoSistema?: ReactNode;
  seguido?: boolean;
  alSeguir?: () => void;
  guardado?: boolean;
  alGuardar?: () => void;
  alCompartir?: () => void;
  alPreguntar?: () => void;
  /** Conteos completos, sin abreviar. */
  guardados?: number;
  compartidos?: number;
  preguntas?: number;
  /** Acción de compra propia. Por defecto, una barra Trébol con «Elegir números» y el precio. */
  accion?: ReactNode;
  /** Texto de la barra de compra: «Elegir 5 números». */
  textoCompra?: string;
  hrefCompra?: string;
  alElegir?: () => void;
}

/**
 * Video vertical a pantalla completa ligado a una rifa (cl-video). El video manda: abajo quedan solo el rifador, el
 * premio, cuándo se sortea, una acción de compra con su precio y la línea legal; a la derecha, seguir, guardar,
 * compartir y preguntar. El resto vive en la ficha.
 */
export function Video({
  titulo,
  rifador,
  rifadorVerificado = true,
  precio,
  fechaSorteo,
  vendidos,
  total,
  nivel = "verificada",
  fichas = [],
  children,
  arriba,
  estadoSistema,
  seguido,
  alSeguir,
  guardado,
  alGuardar,
  alCompartir,
  alPreguntar,
  guardados,
  compartidos,
  preguntas,
  accion,
  textoCompra = "Elegir números",
  hrefCompra,
  alElegir,
  className,
  ...resto
}: VideoProps) {
  const contenidoCompra = (
    <>
      <span>{textoCompra}</span> <span>{precio}</span>
    </>
  );
  const compra =
    accion ??
    (hrefCompra !== undefined ? (
      <a className="cl-video__compra" href={hrefCompra}>
        {contenidoCompra}
      </a>
    ) : (
      <button type="button" className="cl-video__compra" onClick={alElegir}>
        {contenidoCompra}
      </button>
    ));
  const conCuenta = (nombre: string, n?: number) => (n === undefined ? nombre : `${nombre} (${formatearEntero(n)})`);
  const disponibles = Math.max(0, total - vendidos);
  return (
    <div className={cx("cl-video", className)} {...resto}>
      <div className="cl-video__medio">{children ?? <Icono nombre="video" tamano={48} />}</div>
      {estadoSistema !== undefined && <div className="cl-video__estado">{estadoSistema}</div>}
      {arriba && <div className={cx("cl-video__arriba", estadoSistema !== undefined && "cl-video__arriba--con-estado")}>{arriba}</div>}
      <div className="cl-video__info">
        <div className="cl-video__datos">
          <div className="cl-video__rifador">
            {rifador}
            {rifadorVerificado && <Verificado soloIcono />}
          </div>
          <h2 className="cl-video__premio">{titulo}</h2>
          <p className="cl-video__cuando">
            Sortea el {fechaSorteo} · {formatearEntero(disponibles)} {disponibles === 1 ? "disponible" : "disponibles"}
          </p>
        </div>
        {fichas.length > 0 && (
          <ul className="cl-video__fichas" role="list">
            {fichas.map((f) => (
              <li key={f} className="cl-vidrio cl-vidrio--oscuro cl-vidrio--pildora">
                {f}
              </li>
            ))}
          </ul>
        )}
        {compra}
        <p className="cl-video__legal">{TEXTO_NIVEL[nivel]} · +18 · Juega con responsabilidad</p>
      </div>
      <div className="cl-video__lateral">
        {alSeguir && (
          <button
            type="button"
            className="cl-video__accion cl-video__seguir"
            aria-label={seguido ? `Siguiendo a ${rifador}` : `Seguir a ${rifador}`}
            aria-pressed={seguido}
            onClick={alSeguir}
          >
            <Avatar nombre={rifador} rifador decorativo />
            <b>
              <Icono nombre={seguido ? "check" : "mas"} />
            </b>
          </button>
        )}
        {alGuardar && (
          <button
            type="button"
            className={cx("cl-video__accion", guardado && "is-activo")}
            aria-label={conCuenta("Guardar", guardados)}
            aria-pressed={guardado}
            onClick={alGuardar}
          >
            <Icono nombre="guardar" />
            {guardado ? "Guardado" : "Guardar"}
          </button>
        )}
        {alCompartir && (
          <button type="button" className="cl-video__accion" aria-label={conCuenta("Compartir", compartidos)} onClick={alCompartir}>
            <Icono nombre="compartir" />
            Compartir
          </button>
        )}
        {alPreguntar && (
          <button type="button" className="cl-video__accion" aria-label={conCuenta("Preguntar", preguntas)} onClick={alPreguntar}>
            <Icono nombre="preguntar" />
            Preguntar
          </button>
        )}
      </div>
    </div>
  );
}
