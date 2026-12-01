/** A2 · Tablero cargando (A02-2): cifras, filas y tarjetas con esqueleto. */
const COLAS = [
  ["Operación", 4],
  ["Dinero", 3],
  ["Moderación", 4],
] as const;

function Linea({ ancho, derecha = false }: { ancho: number | string; derecha?: boolean }) {
  return <span className="cl-esqueleto cl-esqueleto--texto" style={{ width: ancho, ...(derecha ? { marginLeft: "auto" } : {}) }} />;
}

export default function Cargando() {
  return (
    <div className="px-tablero" aria-busy="true">
      <div className="px-tablero__cabecera">
        <div className="px-titulo-cola">
          <h1 className="cl-h2">Tablero</h1>
          <span className="cl-dato cl-texto-2">Cargando los pendientes…</span>
        </div>
        <div className="cl-fila">
          <span className="cl-pie cl-mono cl-texto-2">Actualizando…</span>
        </div>
      </div>
      <div className="px-tablero__cifras">
        {["Pendientes", "Vencen hoy", "Sorteos de hoy", "Alertas abiertas"].map((n) => (
          <div className="cl-cifra" key={n}>
            <span className="cl-esqueleto" style={{ width: 64, height: 32 }} />
            <span className="cl-cifra__nombre">{n}</span>
            <span className="cl-esqueleto cl-esqueleto--texto" style={{ width: 120, marginTop: 4 }} />
          </div>
        ))}
      </div>
      <div className="px-tablero__cols">
        <section className="px-tarjeta" aria-label="Pendientes por cola">
          <div className="px-tarjeta__cabeza">
            <h2 className="cl-h3">Pendientes por cola</h2>
          </div>
          <table className="px-tabla-colas">
            <thead>
              <tr>
                <th scope="col">Cola</th>
                <th scope="col" className="cl-tabla__num">
                  Pendientes
                </th>
                <th scope="col" className="cl-tabla__num">
                  Vencen hoy
                </th>
                <th scope="col">Más antiguo</th>
                <th scope="col" className="cl-tabla__num">
                  Riesgo alto
                </th>
              </tr>
            </thead>
            <tbody aria-hidden="true">
              {COLAS.flatMap(([grupo, n]) => [
                <tr className="px-grupo" key={grupo}>
                  <td colSpan={5}>{grupo}</td>
                </tr>,
                ...Array.from({ length: n }, (_, i) => (
                  <tr key={`${grupo}-${i}`}>
                    <td>
                      <Linea ancho={160} />
                    </td>
                    <td className="cl-tabla__num">
                      <Linea ancho={32} derecha />
                    </td>
                    <td className="cl-tabla__num">
                      <Linea ancho={24} derecha />
                    </td>
                    <td>
                      <Linea ancho={136} />
                    </td>
                    <td className="cl-tabla__num">
                      <Linea ancho={24} derecha />
                    </td>
                  </tr>
                )),
              ])}
              <tr className="px-total">
                <td>Total</td>
                <td className="cl-tabla__num">
                  <Linea ancho={32} derecha />
                </td>
                <td className="cl-tabla__num">
                  <Linea ancho={24} derecha />
                </td>
                <td></td>
                <td></td>
              </tr>
            </tbody>
          </table>
        </section>
        <div className="px-tablero__lado">
          {["Sorteos del día", "Alertas"].map((t) => (
            <section key={t} className={`px-tarjeta${t === "Alertas" ? " px-tarjeta--alertas" : ""}`} aria-label={t} aria-busy="true">
              <div className="px-tarjeta__cabeza">
                <h2 className="cl-h3">{t}</h2>
              </div>
              <p className="cl-pie cl-mono cl-texto-2">Cargando…</p>
              <Linea ancho="80%" />
              <Linea ancho="60%" />
              <Linea ancho="70%" />
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
