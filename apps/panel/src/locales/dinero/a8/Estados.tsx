/**
 * Estados «Cargando» y «Error» de A8 y A9 (g2 §6): la cabecera de la página,
 * filas esqueleto en la cola y «Cargando…» en el detalle; o el error con su código.
 */
import { ErrorCarga, FilasEsqueleto } from "@/locales/bloques";

export function CargandoG2({ titulo, columnas, filas }: { titulo: string; columnas: string[]; filas: number }) {
  return (
    <div className="px-g2-pagina" aria-busy="true">
      <div className="cl-panel-cabecera px-g2-cabecera">
        <h1 className="cl-h2">{titulo}</h1>
        <p className="px-g2-resumen">Cargando…</p>
      </div>
      <div className="cl-panel-area">
        <section className="cl-panel-cola" aria-label={`Cola de ${titulo.toLowerCase()}`}>
          <div className="cl-tabla-envoltura">
            <table className="cl-tabla">
              <caption className="cl-oculto">Cargando la cola</caption>
              <thead>
                <tr>
                  {columnas.map((c) => (
                    <th key={c} scope="col">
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
            <p className="cl-cuerpo cl-texto-2" role="status">
              Cargando…
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

export function ErrorG2({ titulo, que, ruta }: { titulo: string; que: string; ruta: string }) {
  return (
    <div className="px-g2-pagina">
      <div className="cl-panel-cabecera px-g2-cabecera">
        <h1 className="cl-h2">{titulo}</h1>
      </div>
      <ErrorCarga que={que} hrefReintentar={ruta} />
    </div>
  );
}
