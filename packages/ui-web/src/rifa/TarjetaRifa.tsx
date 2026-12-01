import type { ElementType, HTMLAttributes, ReactNode } from "react";
import { cx } from "../utilidades/cx";
import { Boton } from "../base/Boton";
import { FotoPremio } from "./FotoPremio";
import { Etiqueta } from "./Etiqueta";
import { Progreso } from "./Progreso";
import { SelloGarantias } from "./SelloGarantias";
import { Verificado } from "./Verificado";

export interface TarjetaRifaProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  titulo: string;
  /** Precio por boleto, ya formateado: «$ 80.000». */
  precio: string;
  /** Fecha del sorteo, ya formateada: «15/01/2027». */
  fechaSorteo: string;
  /** Texto de boletos, en mono, junto al precio y la fecha: «1.000 boletos». */
  boletos?: string;
  vendidos?: number;
  total?: number;
  /** Valor del premio (solo en la destacada): «$ 32.000.000». */
  premio?: string;
  rifador?: string;
  verificado?: boolean;
  /** Versión en negativo, una por pantalla (cl-rifa--destacada). */
  destacada?: boolean;
  /** Etiqueta extra en el pie: <Etiqueta tono="neutra">Lotería de Bogotá</Etiqueta>. */
  etiqueta?: ReactNode;
  /** Sello del pie. Por defecto «Garantías 5/5»; null para quitarlo. */
  sello?: ReactNode;
  /** Foto. Por defecto el marcador gris del premio. */
  foto?: ReactNode;
  /** Acción de la destacada. Por defecto «Elegir números» (compra) hacia href o alPresionar. */
  accion?: ReactNode;
  /** La tarjeta de lista es un enlace. */
  href?: string;
  /** Sin href, la tarjeta de lista es un botón. */
  alPresionar?: () => void;
  /** Componente de enlace (por ejemplo, Link de Next.js). Por defecto <a>. */
  comoEnlace?: ElementType;
  /** Nivel del título. Por defecto h3. */
  nivelTitulo?: 2 | 3 | 4;
}

/** Tarjeta de rifa (cl-rifa): precio por boleto, fecha del sorteo, porcentaje vendido y sello. */
export function TarjetaRifa({
  titulo,
  precio,
  fechaSorteo,
  boletos,
  vendidos,
  total,
  premio,
  rifador,
  verificado,
  destacada,
  etiqueta,
  sello = <SelloGarantias />,
  foto,
  accion,
  href,
  alPresionar,
  comoEnlace,
  nivelTitulo = 3,
  className,
  ...resto
}: TarjetaRifaProps) {
  const hayProgreso = vendidos !== undefined && total !== undefined;
  const lineaRifador = rifador && (
    <span className="cl-fila cl-pie cl-texto-2">
      {rifador}
      {verificado && <Verificado soloIcono />}
    </span>
  );

  if (destacada) {
    const Titulo = `h${nivelTitulo}` as ElementType;
    const accionFinal =
      accion ??
      (href !== undefined ? (
        <Boton variante="compra" bloque href={href} comoEnlace={comoEnlace}>
          Elegir números
        </Boton>
      ) : alPresionar ? (
        <Boton variante="compra" bloque onClick={alPresionar}>
          Elegir números
        </Boton>
      ) : null);
    return (
      <article className={cx("cl-rifa cl-rifa--destacada", className)} {...resto}>
        {foto ?? <FotoPremio tamanoIcono={48} etiqueta="FOTO DEL PREMIO" />}
        <div className="cl-rifa__cuerpo">
          <div className="cl-fila">
            <Etiqueta tono="ganador">Destacada</Etiqueta>
            {sello}
          </div>
          <Titulo className="cl-rifa__nombre">{titulo}</Titulo>
          {lineaRifador}
          <dl className="cl-rifa__cifras">
            <dt>Boleto</dt>
            <dd>{precio}</dd>
            <dt>Sorteo</dt>
            <dd>{fechaSorteo}</dd>
            {premio && (
              <>
                <dt>Premio</dt>
                <dd>{premio}</dd>
              </>
            )}
          </dl>
          {hayProgreso && <Progreso vendidos={vendidos} total={total} />}
          {accionFinal}
        </div>
      </article>
    );
  }

  // Dentro de un <button> solo vale contenido en línea: título y datos van en <span>.
  const esBoton = href === undefined && alPresionar !== undefined;
  const Titulo = (esBoton ? "span" : `h${nivelTitulo}`) as ElementType;
  const Datos = esBoton ? "span" : "p";
  const cuerpo = (
    <>
      {foto ?? <FotoPremio />}
      <div className="cl-rifa__cuerpo">
        <Titulo className="cl-rifa__nombre">{titulo}</Titulo>
        <Datos className="cl-rifa__datos">
          <span>{precio}</span>
          <span>{fechaSorteo}</span>
          {boletos && <span>{boletos}</span>}
        </Datos>
        {lineaRifador}
        {hayProgreso && <Progreso vendidos={vendidos} total={total} fina />}
        {(sello || etiqueta) && (
          <div className="cl-rifa__pie">
            {sello}
            {etiqueta}
          </div>
        )}
      </div>
    </>
  );
  if (href !== undefined) {
    const Enlace = comoEnlace ?? "a";
    return (
      <Enlace className={cx("cl-rifa", className)} href={href} {...resto}>
        {cuerpo}
      </Enlace>
    );
  }
  if (esBoton) {
    return (
      <button type="button" className={cx("cl-rifa", className)} onClick={alPresionar} {...resto}>
        {cuerpo}
      </button>
    );
  }
  return (
    <article className={cx("cl-rifa", className)} {...resto}>
      {cuerpo}
    </article>
  );
}
