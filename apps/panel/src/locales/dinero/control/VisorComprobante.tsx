"use client";
/**
 * A12 · visor de un comprobante (6.b): modal de 960 × 720 sobre <dialog> nativo
 * (foco atrapado, Escape). Marcador sobrio del PDF con paginación, fuentes y
 * «Descargar PDF». Si el comprobante todavía no existe, lo dice.
 */
import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icono } from "@/locales/Icono";
import { BotonDescarga } from "./BotonDescarga";

const LINEAS: (string | undefined)[][] = [
  ["70%", "12px"], [], [], ["85%"], ["40%", undefined, "16px"], [], ["92%"], ["60%"], ["30%", undefined, "24px"], ["50%"],
];

export function VisorComprobante({
  titulo,
  id,
  descripcion,
  fuentes,
  paginas,
  disponible,
  hrefCerrar,
  hrefDescarga,
}: {
  titulo: string;
  /** Id de la rifa («RF-00144»). */
  id: string;
  descripcion?: string;
  fuentes?: string;
  paginas: number;
  disponible: boolean;
  hrefCerrar: string;
  hrefDescarga?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const idTitulo = useId();
  const [pagina, setPagina] = useState(1);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  const cerrar = () => router.replace(hrefCerrar, { scroll: false });
  return (
    <dialog
      ref={ref}
      className="px-g2-visor px-dialogo-nativo"
      aria-labelledby={idTitulo}
      onCancel={(e) => {
        e.preventDefault();
        cerrar();
      }}
    >
      <div className="px-dialogo__cabeza">
        <div className="px-g2-titulo">
          <h2 className="cl-h3" id={idTitulo}>
            {titulo} · <span className="cl-mono">{id}</span>
          </h2>
          {descripcion && <p className="px-g2-ids">{descripcion}</p>}
        </div>
        <button type="button" className="cl-btn-icono px-g2-dialogo-cerrar" aria-label="Cerrar" onClick={cerrar}>
          <Icono nombre="cerrar" />
        </button>
      </div>
      <div className="px-g2-visor__hoja">
        {disponible ? (
          <div className="px-g2-visor__pagina" role="img" aria-label={`Vista del PDF, página ${pagina} de ${paginas}`}>
            <span className="cl-rotulo">
              Vista del PDF · {pagina} de {paginas}
            </span>
            {LINEAS.map(([ancho, alto, margen], i) => (
              <i key={i} style={{ ...(ancho ? { width: ancho } : {}), ...(alto ? { height: alto } : {}), ...(margen ? { marginTop: margen } : {}) }} />
            ))}
          </div>
        ) : (
          <p className="cl-cuerpo" role="status">
            Este comprobante todavía no existe. Aparece cuando se complete el paso.
          </p>
        )}
      </div>
      <div className="px-g2-visor__barra">
        <div className="cl-fila">
          <button type="button" className="cl-btn-icono" aria-label="Página anterior" disabled={!disponible || pagina <= 1} onClick={() => setPagina((p) => p - 1)}>
            <Icono nombre="atras" />
          </button>
          <span className="cl-dato" aria-live="polite">
            {disponible ? `${pagina} de ${paginas}` : "0 de 0"}
          </span>
          <button
            type="button"
            className="cl-btn-icono"
            aria-label="Página siguiente"
            disabled={!disponible || pagina >= paginas}
            onClick={() => setPagina((p) => p + 1)}
          >
            <Icono nombre="adelante" />
          </button>
        </div>
        {fuentes && <p className="px-g2-nota">{fuentes}</p>}
        <div className="cl-grupo-botones">
          <button type="button" className="cl-btn cl-btn--texto" onClick={cerrar}>
            Cerrar
          </button>
          {disponible && hrefDescarga && <BotonDescarga href={hrefDescarga}>Descargar PDF</BotonDescarga>}
        </div>
      </div>
    </dialog>
  );
}
