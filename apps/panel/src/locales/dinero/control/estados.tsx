/**
 * Estados «Cargando» y «Error» de A10, A11 y A12 (g2 §6 de cada pantalla):
 * filas esqueleto a todo el ancho, sin girar nada; el error con «Reintentar» y su código.
 */
import { ErrorCarga, FilasEsqueleto } from "@/locales/bloques";

export function CargandoTabla({ titulo, rotulo, columnas = 5 }: { titulo: string; rotulo?: string; columnas?: number }) {
  return (
    <div className="px-g2-pagina" aria-busy="true">
      <div className="cl-panel-cabecera px-g2-cabecera">
        <div className="px-g2-titulo">
          {rotulo && <span className="cl-rotulo">{rotulo}</span>}
          <h1 className="cl-h2">{titulo}</h1>
        </div>
      </div>
      <p className="cl-oculto" role="status">
        Cargando…
      </p>
      <div className="px-g2-tabla-ancha">
        <table className="cl-tabla">
          <caption className="cl-oculto">Cargando</caption>
          <FilasEsqueleto filas={8} columnas={columnas} />
        </table>
      </div>
    </div>
  );
}

/** A11: cada sección con 3 a 4 filas esqueleto; el aviso pendiente como bloque de 120 px. */
export function CargandoConfiguracion() {
  return (
    <div className="px-g2-pagina" aria-busy="true">
      <div className="cl-panel-cabecera px-g2-cabecera px-g2-cabecera--fila">
        <h1 className="cl-h2">Configuración</h1>
      </div>
      <p className="cl-oculto" role="status">
        Cargando…
      </p>
      <div className="px-g2-desplaza">
        <span className="cl-esqueleto" style={{ display: "block", height: 120, borderRadius: 16 }} />
        {[4, 4, 3, 4].map((n, i) => (
          <section key={i} className="px-g2-tarjeta" aria-hidden="true">
            <span className="cl-esqueleto" style={{ display: "block", height: 20, width: 240 }} />
            <table className="cl-tabla">
              <FilasEsqueleto filas={n} columnas={4} />
            </table>
          </section>
        ))}
      </div>
    </div>
  );
}

export function ErrorPantalla({ titulo, que, ruta, rotulo }: { titulo: string; que: string; ruta: string; rotulo?: string }) {
  return (
    <div className="px-g2-pagina">
      <div className="cl-panel-cabecera px-g2-cabecera">
        <div className="px-g2-titulo">
          {rotulo && <span className="cl-rotulo">{rotulo}</span>}
          <h1 className="cl-h2">{titulo}</h1>
        </div>
      </div>
      <div className="px-g2-tabla-ancha">
        <ErrorCarga que={que} hrefReintentar={ruta} />
      </div>
    </div>
  );
}
