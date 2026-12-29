/** Entregas · el reporte de premios que pide la autoridad: cada premio, quién ganó y si ya se entregó. ?desde= · ?hasta= · ?pagina=. */
import { obtenerRepositorio } from "@/datos";
import { param, type Parametros } from "@/locales/cola";
import { aDia, aIso } from "@/locales/dinero/control/filtros";
import { fecha, NOMBRE_LOTERIA, numero, pesos } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { BotonEnlace, EnlaceTexto, Pagina, Paginacion } from "@/locales/marco";
import { Etiq } from "@/locales/operacion/piezas";
import { NoDisponible } from "@/locales/servidor/NoDisponible";
import { exigirPantalla } from "@/locales/sesion";

export const metadata = { title: "Reporte de premios" };

const RUTA = "/entregas/premios";
const TONO: Record<string, "exito" | "activa" | "neutra"> = { Pagado: "exito", "Por pagar": "activa" };

export default async function ReportePremios({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token } = await exigirPantalla("A8", "entregas.ver");
  const desde = aIso(param(p, "desde"));
  const hasta = aIso(param(p, "hasta"));
  const alReves = !!desde && !!hasta && desde > hasta;
  const x = await obtenerRepositorio().reportePremios(token, {
    pagina: Math.max(1, Number(param(p, "pagina") ?? 1) || 1),
    ...(desde && !alReves ? { desde } : {}),
    ...(hasta && !alReves ? { hasta } : {}),
  });
  if (!x.ok) return <NoDisponible titulo="Reporte de premios" mensaje={x.mensaje} />;
  const r = x.valor;
  const filtrado = !!desde || !!hasta;
  return (
    <Pagina titulo="Reporte de premios" descripcion="Lo que la autoridad revisa de cada premio" acciones={<BotonEnlace href="/entregas">Volver a Entregas</BotonEnlace>}>
      <div className="pn-hoja-servidor">
        <section className="pn-tarjeta" aria-label="Premios">
          <div className="pn-barra-filtros">
            <form className="pn-herramientas" action={RUTA} method="get">
              {(
                [
                  ["desde", "Sorteo desde", desde],
                  ["hasta", "Sorteo hasta", hasta],
                ] as const
              ).map(([nombre, etiqueta, valor]) => (
                <span key={nombre} className={`cl-entrada${alReves ? " is-error" : ""}`}>
                  <input
                    name={nombre}
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder={`${etiqueta} DD/MM/AAAA`}
                    aria-label={`${etiqueta}, día, mes y año`}
                    defaultValue={valor ? aDia(valor) : (param(p, nombre) ?? "")}
                    {...(alReves ? { "aria-invalid": true, "aria-describedby": "rp-error" } : {})}
                  />
                  <Icono nombre="fecha" tam={16} />
                </span>
              ))}
              <button type="submit" className="cl-btn cl-btn--secundario cl-btn--compacto">
                Ver
              </button>
              {(filtrado || param(p, "desde") || param(p, "hasta")) && <EnlaceTexto href={RUTA}>Quitar fechas</EnlaceTexto>}
            </form>
            {alReves && (
              <p className="cl-campo__error" id="rp-error" role="alert">
                La fecha final va después de la inicial.
              </p>
            )}
          </div>
          {r.total === 0 ? (
            <p className="pn-tarjeta__vacia">{filtrado ? "Ningún sorteo de esas fechas tiene premio." : "Todavía no hay premios. Aparecen cuando se confirma el primer sorteo."}</p>
          ) : (
            <>
              <table className="cl-tabla cl-tabla--estatica">
                <caption className="cl-solo-lector">Premios, con su sorteo, el número que ganó y su estado</caption>
                <thead>
                  <tr>
                    <th scope="col">Premio</th>
                    <th scope="col">Sorteo</th>
                    <th scope="col">Número que ganó</th>
                    <th scope="col">Se vendió</th>
                    <th scope="col" className="cl-tabla__num">
                      Valor
                    </th>
                    <th scope="col">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {r.elementos.map((q, i) => (
                    <tr key={`${q.rifa}-${q.premio}-${i}`}>
                      <td>
                        <span className="cl-tabla__principal">{q.premio}</span>
                        <span className="cl-tabla__sub">
                          <EnlaceTexto href={`/entregas?pestana=todas&id=${q.rifa}`}>{q.rifa}</EnlaceTexto>
                          {q.intento > 1 && ` · intento ${q.intento}`}
                        </span>
                      </td>
                      <td>
                        {q.sorteo ? fecha(q.sorteo) : "Sin fecha"}
                        <span className="cl-tabla__sub">{[NOMBRE_LOTERIA[q.loteria as keyof typeof NOMBRE_LOTERIA] ?? "Número al azar", q.numeroSorteo && `sorteo ${q.numeroSorteo}`].filter(Boolean).join(" · ")}</span>
                      </td>
                      <td>
                        <b>{q.ganador}</b>
                      </td>
                      <td>
                        {q.venta ? fecha(q.venta) : "Sin fecha"}
                        <span className="cl-tabla__sub">{q.huellaVenta ? "Boleto sellado" : "Sin sello"}</span>
                      </td>
                      <td className="cl-tabla__num">{pesos(q.valor)}</td>
                      <td>
                        <Etiq texto={q.estado === "Pagado" ? "Entregado" : q.estado === "Por pagar" ? "Por entregar" : q.estado} tono={TONO[q.estado] ?? "neutra"} />
                        <span className="cl-tabla__sub">{q.pagado ? fecha(q.pagado) : q.plazo ? `Se reclama hasta el ${fecha(q.plazo)}` : ""}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {r.total > r.porPagina ? (
                <Paginacion total={r.total} pagina={r.pagina} porPagina={r.porPagina} ruta={RUTA} parametros={p} />
              ) : (
                <p className="pn-ct-pie">{r.total === 1 ? "1 premio" : `${numero(r.total)} premios`}</p>
              )}
            </>
          )}
        </section>
      </div>
    </Pagina>
  );
}
