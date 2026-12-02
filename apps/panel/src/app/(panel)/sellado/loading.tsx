import { FilasEsqueleto } from "@/locales/bloques";

/** TA3 · Cargando: filas esqueleto en la cola y «Cargando…» en el detalle. */
export default function Cargando() {
  return (
    <div className="cl-panel-area px-ta3" aria-busy="true">
      <section className="cl-panel-cola" aria-label="Cola de lotes">
        <div className="cl-panel-cabecera">
          <div className="cl-pila px-ta3-titulo">
            <span className="cl-rotulo">Cola</span>
            <h1 className="cl-h2">Sellado de boletos</h1>
          </div>
        </div>
        <div className="cl-tabla-envoltura">
          <table className="cl-tabla">
            <caption className="cl-oculto">Cargando los lotes</caption>
            <thead>
              <tr>
                <th scope="col">Lote</th>
                <th scope="col">Boletos</th>
                <th scope="col">Bitcoin (OpenTimestamps)</th>
                <th scope="col">Estado</th>
              </tr>
            </thead>
            <FilasEsqueleto filas={8} columnas={4} />
          </table>
        </div>
      </section>
      <aside className="cl-detalle" aria-label="Detalle del lote">
        <div className="px-ta3-cargando" role="status">
          Cargando…
        </div>
      </aside>
    </div>
  );
}
