/** Finanzas · lo que necesita una persona: pagos sin confirmar y saldos de rifadores. Estados: ?pagos= · ?saldos= (página). */
import { redirect } from "next/navigation";
import { obtenerRepositorio } from "@/datos";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { fechaHora, numero, pesos } from "@/locales/formato";
import { BotonEnlace, EnlaceTexto, Pagina } from "@/locales/marco";
import { exigirPantalla } from "@/locales/sesion";

export const metadata = { title: "Por revisar" };

const RUTA = "/finanzas/por-revisar";

function Seguir({ p, clave, pagina, total, porPagina, que }: { p: Parametros; clave: string; pagina: number; total: number; porPagina: number; que: string }) {
  if (total <= porPagina) return null;
  const ultima = Math.ceil(total / porPagina);
  return (
    <p className="pn-ct-pie">
      {`Página ${numero(pagina)} de ${numero(ultima)} `}
      {pagina > 1 && <EnlaceTexto href={urlCon(RUTA, p, { [clave]: String(pagina - 1) })}>{`Anteriores ${que}`}</EnlaceTexto>}{" "}
      {pagina < ultima && <EnlaceTexto href={urlCon(RUTA, p, { [clave]: String(pagina + 1) })}>{`Más ${que}`}</EnlaceTexto>}
    </p>
  );
}

export default async function PorRevisar({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token } = await exigirPantalla("A7", "finanzas.ver");
  const hoja = (clave: string) => Math.max(1, Math.floor(Number(param(p, clave) ?? 1)) || 1);
  const x = await obtenerRepositorio().porRevisarFinanzas(token, { paginaPagos: hoja("pagos"), paginaDeudas: hoja("saldos") });
  if (!x.ok) {
    if (x.error === "sin_permiso") redirect("/sin-permiso");
    throw new Error(x.mensaje);
  }
  const { pagos, deudas, saldoDeudas, ordenesSinSalir } = x.valor;
  return (
    <Pagina titulo="Por revisar" descripcion="Dinero que necesita que lo mire una persona" acciones={<BotonEnlace href="/finanzas">Volver a Finanzas</BotonEnlace>}>
      <div className="pn-hoja-servidor">
        {ordenesSinSalir > 0 && (
          <p className="pn-aviso-paso" role="status">
            {ordenesSinSalir === 1 ? "1 pago no ha podido salir" : `${numero(ordenesSinSalir)} pagos no han podido salir`} hacia el banco o la pasarela tras varios intentos. Se siguen intentando.
          </p>
        )}
        <section className="pn-tarjeta" aria-label="Pagos sin confirmar">
          <div className="pn-tarjeta__cabeza">
            <h2 className="cl-h3">Pagos sin confirmar</h2>
          </div>
          {pagos.total === 0 ? (
            <p className="pn-tarjeta__vacia">La pasarela confirmó todos los pagos.</p>
          ) : (
            <div className="pn-tabla-ancha" tabIndex={0} role="group" aria-label="Tabla de pagos sin confirmar">
              <table className="cl-tabla cl-tabla--estatica">
                <caption className="cl-solo-lector">Pagos sin confirmar, primero el más antiguo</caption>
                <thead>
                  <tr>
                    <th scope="col">Comprador</th>
                    <th scope="col">Desde</th>
                    <th scope="col">Qué pasó</th>
                    <th scope="col" className="cl-tabla__num">Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {pagos.elementos.map((q) => (
                    <tr key={q.referencia}>
                      <td>
                        <span className="cl-tabla__principal">{q.usuario}</span>
                        <span className="cl-tabla__sub">{q.rifa ? `${q.rifa} · ${q.referencia}` : q.referencia}</span>
                      </td>
                      <td>{fechaHora(q.desde)}</td>
                      <td>{q.motivo}</td>
                      <td className="cl-tabla__num pn-fuerte">{pesos(q.valor)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Seguir p={p} clave="pagos" {...pagos} que="pagos" />
        </section>
        <section className="pn-tarjeta" aria-label="Saldos de rifadores">
          <div className="pn-tarjeta__cabeza">
            <h2 className="cl-h3">Saldos de rifadores</h2>
          </div>
          {deudas.total === 0 ? (
            <p className="pn-tarjeta__vacia">Ningún rifador tiene saldo por descontar.</p>
          ) : (
            <>
              <p className="pn-ct-pie">{`${pesos(saldoDeudas)} en total. Se descuentan solos del próximo pago de cada rifador.`}</p>
              <div className="pn-tabla-ancha" tabIndex={0} role="group" aria-label="Tabla de saldos de rifadores">
                <table className="cl-tabla cl-tabla--estatica">
                  <caption className="cl-solo-lector">Saldos por descontar, primero el más reciente</caption>
                  <thead>
                    <tr>
                      <th scope="col">Rifador</th>
                      <th scope="col">Desde</th>
                      <th scope="col">Por qué</th>
                      <th scope="col" className="cl-tabla__num">Falta</th>
                    </tr>
                  </thead>
                  <tbody>
                    {deudas.elementos.map((q) => (
                      <tr key={q.id}>
                        <td>
                          <span className="cl-tabla__principal">{q.rifador}</span>
                          <span className="cl-tabla__sub">{q.rifa}</span>
                        </td>
                        <td>{fechaHora(q.desde)}</td>
                        <td>{q.concepto}</td>
                        <td className="cl-tabla__num pn-fuerte">
                          {pesos(q.saldo)}
                          {q.saldo < q.valor && <span className="cl-tabla__sub">{`de ${pesos(q.valor)}`}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <Seguir p={p} clave="saldos" {...deudas} que="saldos" />
        </section>
      </div>
    </Pagina>
  );
}
