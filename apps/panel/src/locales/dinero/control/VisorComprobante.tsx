"use client";
/**
 * A12 · visor de un comprobante: la hoja sobre fondo hundido, sus páginas y «Descargar PDF».
 * El panel de ejemplo no guarda los archivos: la primera hoja trae los datos que sí conoce.
 * Si el comprobante todavía no existe, lo dice.
 */
import { Datos } from "@clover/ui-web";
import { useState, type ReactNode } from "react";
import { BotonCancelar, Dialogo } from "@/locales/Dialogo";
import { Icono } from "@/locales/Icono";
import { BotonDescarga } from "./BotonDescarga";

const RENGLONES = [46, 70, 58, 0, 90, 84, 90, 76, 0, 40];

export function VisorComprobante({
  marca,
  titulo,
  id,
  detalle,
  fechaDocumento,
  descripcion,
  fuentes,
  paginas,
  disponible,
  hrefCerrar,
  hrefDescarga,
}: {
  /** El logo de la hoja. */
  marca: ReactNode;
  titulo: string;
  /** Id de la rifa («RF-00144»). */
  id: string;
  /** Bajo el título: «RF-00144 · Lotería de Medellín · 27/11/2026». */
  detalle: string;
  /** «28/11/2026». */
  fechaDocumento?: string;
  descripcion?: string;
  fuentes?: string;
  paginas: number;
  disponible: boolean;
  hrefCerrar: string;
  hrefDescarga?: string;
}) {
  const [pagina, setPagina] = useState(1);
  return (
    <Dialogo titulo={titulo} abierto hrefCerrar={hrefCerrar} detalle={detalle} ancho={640}>
      <div className="pn-documento pn-ct-visor">
        {!disponible ? (
          <p role="status">Este comprobante todavía no existe. Aparece cuando se complete el paso.</p>
        ) : pagina === 1 ? (
          <div className="pn-ct-hoja" role="group" aria-label={`Página 1 de ${paginas}`}>
            {marca}
            <h3>
              {titulo} {id}
            </h3>
            {descripcion && <p>{descripcion}.</p>}
            {fuentes && <p>{fuentes}.</p>}
            <Datos columnas={2} filas={[{ etiqueta: "Rifa", valor: id }, ...(fechaDocumento ? [{ etiqueta: "Fecha", valor: fechaDocumento }] : [])]} />
          </div>
        ) : (
          <div className="pn-documento__hoja" role="img" aria-label={`Página ${pagina} de ${paginas} (muestra)`}>
            {RENGLONES.map((x, i) => (
              <i key={i} className={x === 0 ? "is-linea" : i === 0 || i === RENGLONES.length - 1 ? "is-titulo" : undefined} style={x ? { width: `${x}%` } : undefined} />
            ))}
          </div>
        )}
      </div>
      {disponible && (
        <div className="pn-ct-paginas">
          <button type="button" className="cl-btn-icono" aria-label="Página anterior" disabled={pagina <= 1} onClick={() => setPagina((p) => p - 1)}>
            <Icono nombre="atras" tam={16} />
          </button>
          <span aria-live="polite">
            {pagina} de {paginas}
          </span>
          <button type="button" className="cl-btn-icono" aria-label="Página siguiente" disabled={pagina >= paginas} onClick={() => setPagina((p) => p + 1)}>
            <Icono nombre="adelante" tam={16} />
          </button>
        </div>
      )}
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
