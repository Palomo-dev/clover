import { FilasEsqueleto } from "@/locales/bloques";

/** A7 · Cargando: 8 filas esqueleto en la cola y «Cargando…» en el detalle, sin girar el símbolo. */
export default function Cargando() {
  return (
    <div className="px-g2-pagina px-a7" aria-busy="true">
      <div className="cl-panel-cabecera px-g2-cabecera">
        <h1 className="cl-h2">Finanzas</h1>
        <p className="px-g2-resumen">
          <span className="cl-esqueleto" style={{ display: "inline-block", width: 560, height: 14 }} />
        </p>
      </div>
      <div className="cl-pestanas px-g2-pestanas" aria-hidden="true" />
      <div className="cl-panel-area">
        <section className="cl-panel-cola" aria-label="Cola">
          <div className="cl-tabla-envoltura">
            <table className="cl-tabla px-a7-tabla">
              <caption className="cl-oculto">Cargando la cola</caption>
              <thead>
                <tr>
                  <th scope="col">Rifa</th>
                  <th scope="col" className="px-a7-col-estado">
                    Estado
                  </th>
                  <th scope="col" className="cl-tabla__num px-a7-col-valor">
                    Valor
                  </th>
                </tr>
              </thead>
              <FilasEsqueleto filas={8} columnas={3} />
            </table>
          </div>
        </section>
        <aside className="cl-detalle" aria-label="Detalle">
          <div className="px-a7-cargando" role="status">
            Cargando…
          </div>
        </aside>
      </div>
    </div>
  );
}
