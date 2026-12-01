import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../utilidades/cx";
import { formatearEntero } from "../utilidades/formato";
import { Boton } from "../base/Boton";
import { Icono } from "../base/Icono";
import { TEXTO_RESPONSABLE } from "../estados/LineaResponsable";
import { Avatar } from "../perfil/Avatar";
import { Progreso } from "./Progreso";
import { SelloGarantias } from "./SelloGarantias";
import { Verificado } from "./Verificado";

export interface VideoProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  /** Premio: «Moto Yamaha MT-03 2027». */
  titulo: string;
  rifador: string;
  rifadorVerificado?: boolean;
  /** Precio por boleto: «$ 80.000». */
  precio: string;
  /** Fecha y hora del sorteo: «15/01/2027 23:00». */
  fechaSorteo: string;
  vendidos: number;
  total: number;
  /** «Lotería de Medellín» (a la derecha del progreso). */
  loteria?: string;
  /** «Res. 0000 de 2026» (autorización visible). */
  resolucion?: string;
  /** El medio: <video> o imagen. Sin él, el marcador gris con el ícono de video. */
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
  /** Conteos en mono, sin abreviar. */
  guardados?: number;
  compartidos?: number;
  preguntas?: number;
  /** Acción de compra. Por defecto «Elegir números» hacia hrefCompra o alElegir. */
  accion?: ReactNode;
  hrefCompra?: string;
  alElegir?: () => void;
}

/**
 * Video vertical a pantalla completa ligado a una rifa (cl-video): rifador, premio, precio,
 * porcentaje vendido, sello, autorización y juego responsable; a la derecha, seguir, guardar, compartir y preguntar.
 */
export function Video({
  titulo,
  rifador,
  rifadorVerificado = true,
  precio,
  fechaSorteo,
  vendidos,
  total,
  loteria,
  resolucion,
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
  hrefCompra,
  alElegir,
  className,
  ...resto
}: VideoProps) {
  const compra =
    accion ??
    (hrefCompra !== undefined ? (
      <Boton variante="compra" bloque href={hrefCompra}>
        Elegir números
      </Boton>
    ) : (
      <Boton variante="compra" bloque onClick={alElegir}>
        Elegir números
      </Boton>
    ));
  const cuenta = (n?: number) => (n === undefined ? null : formatearEntero(n));
  const etiquetaConCuenta = (accion: string, n?: number) => (n === undefined ? accion : `${accion} (${formatearEntero(n)})`);
  return (
    <div className={cx("cl-video", className)} {...resto}>
      <div className="cl-video__medio">{children ?? <Icono nombre="video" tamano={48} />}</div>
      {estadoSistema}
      {arriba && <div className={cx("cl-video__arriba", estadoSistema !== undefined && "cl-video__arriba--con-estado")}>{arriba}</div>}
      <div className="cl-video__info">
        <div className="cl-video__rifador">
          <Avatar nombre={rifador} tamano={32} rifador decorativo />
          {rifador}
          {rifadorVerificado && <Verificado soloIcono />}
        </div>
        <h2 className="cl-video__premio">{titulo}</h2>
        <dl className="cl-rifa__cifras">
          <dt>Boleto</dt>
          <dd>{precio}</dd>
          <dt>Sorteo</dt>
          <dd>{fechaSorteo}</dd>
        </dl>
        <Progreso vendidos={vendidos} total={total} fina texto={loteria} />
        <div className="cl-fila">
          <SelloGarantias />
          {resolucion && <span className="cl-video__legal">{resolucion}</span>}
        </div>
        {compra}
        <p className="cl-video__legal">{TEXTO_RESPONSABLE}</p>
      </div>
      <div className="cl-video__lateral cl-video__lateral--sobre-info">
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
            aria-label={etiquetaConCuenta("Guardar", guardados)}
            aria-pressed={guardado}
            onClick={alGuardar}
          >
            <span className="cl-video__circulo">
              <Icono nombre="guardar" />
            </span>
            {cuenta(guardados)}
          </button>
        )}
        {alCompartir && (
          <button type="button" className="cl-video__accion" aria-label={etiquetaConCuenta("Compartir", compartidos)} onClick={alCompartir}>
            <span className="cl-video__circulo">
              <Icono nombre="compartir" />
            </span>
            {cuenta(compartidos)}
          </button>
        )}
        {alPreguntar && (
          <button type="button" className="cl-video__accion" aria-label={etiquetaConCuenta("Preguntar", preguntas)} onClick={alPreguntar}>
            <span className="cl-video__circulo">
              <Icono nombre="preguntar" />
            </span>
            {cuenta(preguntas)}
          </button>
        )}
      </div>
    </div>
  );
}
