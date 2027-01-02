"use client";
/**
 * A12 · un comprobante: los datos que se conocen y «Descargar PDF», que baja el archivo de verdad.
 * Aquí no se dibuja ninguna hoja. Si el comprobante todavía no existe, o no hay archivo, lo dice.
 */
import { Datos } from "@clover/ui-web";
import { BotonCancelar, Dialogo } from "@/locales/Dialogo";
import { BotonDescarga } from "./BotonDescarga";

export function VisorComprobante({
  titulo,
  id,
  detalle,
  fechaDocumento,
  descripcion,
  fuentes,
  disponible,
  hrefCerrar,
  hrefDescarga,
}: {
  titulo: string;
  /** Id de la rifa («RF-00144»). */
  id: string;
  /** Bajo el título: «RF-00144 · Lotería de Medellín · 27/11/2026». */
  detalle: string;
  /** «28/11/2026». */
  fechaDocumento?: string;
  descripcion?: string;
  fuentes?: string;
  disponible: boolean;
  hrefCerrar: string;
  /** Sin él hay constancia (fecha, número) pero ningún archivo que bajar. */
  hrefDescarga?: string;
}) {
  return (
    <Dialogo titulo={titulo} abierto hrefCerrar={hrefCerrar} detalle={detalle} ancho={640}>
      <div className="pn-documento pn-ct-visor">
        {!disponible ? (
          <p role="status">Este comprobante todavía no existe. Aparece cuando se complete el paso.</p>
        ) : (
          <Datos
            columnas={2}
            filas={[
              { etiqueta: "Rifa", valor: id },
              ...(fechaDocumento ? [{ etiqueta: "Fecha", valor: fechaDocumento }] : []),
              ...(descripcion ? [{ etiqueta: "Qué dice", valor: descripcion }] : []),
              ...(fuentes ? [{ etiqueta: "De dónde sale", valor: fuentes.replace(/^Fuentes: /, "") }] : []),
              ...(hrefDescarga ? [] : [{ etiqueta: "Archivo", valor: "No hay un archivo guardado para bajar" }]),
            ]}
          />
        )}
      </div>
      <div className="pn-dialogo__pie">
        <BotonCancelar hrefCerrar={hrefCerrar} texto="Cerrar" />
        {disponible && hrefDescarga && (
          <BotonDescarga href={hrefDescarga} clase="cl-btn">
            Descargar PDF
          </BotonDescarga>
        )}
      </div>
    </Dialogo>
  );
}
