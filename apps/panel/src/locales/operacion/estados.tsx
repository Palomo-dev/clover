/** Estados «Cargando» y «Error» de las colas de A3–A6 (COMUN §7). */
import type { CSSProperties } from "react";
import { ErrorCarga, FilasEsqueleto } from "@/locales/bloques";

export function CargandoCola({ titulo, columnas, filas = 8 }: { titulo: string; columnas: string[]; filas?: number }) {
  return (
    <div className="cl-panel-area" style={{ "--cl-detalle-ancho": "640px" } as CSSProperties} aria-busy="true">
      <section className="cl-panel-cola" aria-label={`Cola de ${titulo.toLowerCase()}`}>
        <div className="cl-panel-cabecera">
          <div className="px-titulo-cola">
            <span className="cl-rotulo">Cola</span>
            <h1 className="cl-h2">{titulo}</h1>
            <span className="cl-esqueleto cl-esqueleto--texto" style={{ width: 280 }} />
          </div>
        </div>
        <div className="cl-tabla-envoltura">
          <table className="cl-tabla px-tabla">
            <thead>
              <tr>
                {columnas.map((c) => (
                  <th scope="col" key={c}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <FilasEsqueleto filas={filas} columnas={columnas.length} />
          </table>
        </div>
      </section>
      <aside className="cl-detalle" aria-label="Detalle">
        <div className="cl-detalle__cuerpo">
          <p className="cl-pie cl-mono cl-texto-2" role="status">
            Cargando…
          </p>
          <span className="cl-esqueleto" style={{ display: "block", height: 120 }} />
          <span className="cl-esqueleto" style={{ display: "block", height: 120 }} />
        </div>
      </aside>
    </div>
  );
}

export function ErrorCola({ que, ruta }: { que: string; ruta: string }) {
  return (
    <div className="cl-panel-area" style={{ "--cl-detalle-ancho": "640px" } as CSSProperties}>
      <section className="cl-panel-cola" aria-label="Error">
        <ErrorCarga que={que} hrefReintentar={ruta} />
      </section>
    </div>
  );
}
