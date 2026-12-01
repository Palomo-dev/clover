/**
 * Estados «Cargando» y «Error» de las colas de A13–A16 (g3.md §6 de cada pantalla):
 * filas esqueleto de 64 px en la cola y «Cargando…» en el detalle, sin girar nada.
 */
import { ErrorCarga, FilasEsqueleto } from "../bloques";
import { CabeceraG3 } from "./piezas";

export function CargandoCola({ titulo, filas = 8, ancho = false }: { titulo: string; filas?: number; ancho?: boolean }) {
  return (
    <div className="cl-panel-area" style={ancho ? ({ "--cl-detalle-ancho": "640px" } as React.CSSProperties) : undefined} aria-busy="true">
      <section className="cl-panel-cola" aria-label={`Cargando ${titulo}`}>
        <CabeceraG3 titulo={titulo} />
        <div className="cl-tabla-envoltura">
          <table className="cl-tabla px-g3-tabla">
            <caption className="cl-oculto">Cargando</caption>
            <FilasEsqueleto filas={filas} columnas={4} />
          </table>
        </div>
      </section>
      <aside className="cl-detalle" aria-label="Detalle">
        <div className="px-g3-detalle-vacio">
          <p role="status">Cargando…</p>
        </div>
      </aside>
    </div>
  );
}

export function ErrorCola({ titulo, que, ruta }: { titulo: string; que: string; ruta: string }) {
  return (
    <div className="cl-panel-area">
      <section className="cl-panel-cola" aria-label={titulo}>
        <CabeceraG3 titulo={titulo} />
        <div className="px-g3-vacio">
          <ErrorCarga que={que} hrefReintentar={ruta} />
        </div>
      </section>
      <aside className="cl-detalle" aria-label="Detalle" />
    </div>
  );
}
