/** Finanzas · los cortes de la pasarela, con lo que trajo cada uno, y leer otro. Estados: ?desde= · ?hasta= · ?accion=leer · ?pagina=. */
import { redirect } from "next/navigation";
import { obtenerRepositorio } from "@/datos";
import { leerCorte } from "@/acciones/servidor";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { fecha, fechaHora, numero, pesos } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { BotonEnlace, EnlaceTexto, Pagina, Paginacion } from "@/locales/marco";
import { CamposRango, ErrorRango, rangoDe } from "@/locales/servidor/CamposRango";
import { DialogoServidor } from "@/locales/servidor/DialogoServidor";
import { exigirPantalla } from "@/locales/sesion";
import { tienePermiso } from "@/reglas/permisos";

export const metadata = { title: "Cortes de la pasarela" };

const RUTA = "/finanzas/cortes";

/** «$ 4.380.000» y debajo cuántos; en cero no se escribe nada debajo. */
function Suma({ de, uno, varios, resta = false }: { de: { cantidad: number; valor: number }; uno: string; varios: string; resta?: boolean }) {
  return (
    <td className="cl-tabla__num">
      {de.valor > 0 && resta ? `− ${pesos(de.valor)}` : pesos(de.valor)}
      {de.cantidad > 0 && <span className="cl-tabla__sub">{`${numero(de.cantidad)} ${de.cantidad === 1 ? uno : varios}`}</span>}
    </td>
  );
}

export default async function CortesPasarela({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A7", "finanzas.ver");
  const rango = rangoDe(p);
  const { desde, hasta, alReves } = rango;
  const filtrado = !!param(p, "desde") || !!param(p, "hasta");
  const x = await obtenerRepositorio().cortesLeidos(token, {
    ...(desde && !alReves ? { desde } : {}),
    ...(hasta && !alReves ? { hasta } : {}),
    pagina: Math.max(1, Math.floor(Number(param(p, "pagina") ?? 1)) || 1),
  });
  if (!x.ok) {
    if (x.error === "sin_permiso") redirect("/sin-permiso");
    throw new Error(x.mensaje);
  }
  const c = x.valor;
  const puede = tienePermiso(sesion, "finanzas.aprobar");
  const hoy = sesion.ahora.slice(0, 10);
  return (
    <Pagina
      titulo="Cortes de la pasarela"
      descripcion="Se leen solos cada día"
      acciones={
        <>
          <BotonEnlace href="/finanzas?pestana=conciliacion">Volver a Finanzas</BotonEnlace>
          {c.total > 0 && (
            <a className="cl-btn cl-btn--secundario" href="/finanzas/corte" download>
              <Icono nombre="descargar" tam={16} />
              Descargar el último
            </a>
          )}
          {puede && (
            <BotonEnlace tono="negro" href={urlCon(RUTA, p, { accion: "leer" })}>
              Leer un corte
            </BotonEnlace>
          )}
        </>
      }
    >
      <div className="pn-hoja-servidor">
        <section className="pn-tarjeta" aria-label="Cortes leídos">
          <div className="pn-barra-filtros">
            <form className="pn-herramientas" action={RUTA} method="get" role="search" aria-label="Fechas del corte">
              <CamposRango p={p} rango={rango} de="Corte" />
              <button type="submit" className="cl-btn cl-btn--secundario cl-btn--compacto">
                Ver
              </button>
              {filtrado && <EnlaceTexto href={RUTA}>Quitar fechas</EnlaceTexto>}
            </form>
            <ErrorRango rango={rango} />
          </div>
          {c.total === 0 ? (
            <p className="pn-tarjeta__vacia">{filtrado ? "No se leyó ningún corte en esas fechas." : "Todavía no se ha leído ningún corte."}</p>
          ) : (
            <>
              <div className="pn-tabla-ancha" tabIndex={0} role="group" aria-label="Cortes leídos">
              <table className="cl-tabla cl-tabla--estatica">
                <caption className="cl-solo-lector">Cortes leídos, primero el más reciente</caption>
                <thead>
                  <tr>
                    <th scope="col">Corte del</th>
                    <th scope="col">Se leyó</th>
                    <th scope="col" className="cl-tabla__num">Cobros</th>
                    <th scope="col" className="cl-tabla__num">Devoluciones</th>
                    <th scope="col" className="cl-tabla__num">Contracargos</th>
                    <th scope="col" className="cl-tabla__num">Neto</th>
                  </tr>
                </thead>
                <tbody>
                  {c.elementos.map((q) => (
                    <tr key={q.fecha}>
                      <td>
                        <span className="cl-tabla__principal">{fecha(`${q.fecha}T12:00:00-05:00`)}</span>
                        <span className="cl-tabla__sub">{q.rifas === 1 ? "1 rifa" : `${numero(q.rifas)} rifas`}</span>
                      </td>
                      <td>
                        {fechaHora(q.leido)}
                        <span className="cl-tabla__sub">{q.quien ?? "El sistema"}</span>
                      </td>
                      <Suma de={q.cobros} uno="pago" varios="pagos" />
                      <Suma de={q.devoluciones} uno="devolución" varios="devoluciones" resta />
                      <Suma de={q.contracargos} uno="contracargo" varios="contracargos" resta />
                      <td className="cl-tabla__num pn-fuerte">{pesos(q.neto)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
              {c.total > c.porPagina ? (
                <Paginacion total={c.total} pagina={c.pagina} porPagina={c.porPagina} ruta={RUTA} parametros={p} />
              ) : (
                <p className="pn-ct-pie">Cada lectura queda en la bitácora.</p>
              )}
            </>
          )}
        </section>
      </div>
      <DialogoServidor
        titulo="¿Leer un corte ahora?"
        detalle="Compara lo que cobró la pasarela con lo que tiene Clover. Las diferencias quedan en Conciliación."
        abierto={param(p, "accion") === "leer" && puede}
        hrefCerrar={urlCon(RUTA, p, { accion: undefined })}
        accion={leerCorte}
        ocultos={{ id: "corte" }}
        textoBoton="Leer el corte"
        campos={[{ nombre: "fecha", tipo: "fecha", etiqueta: "Día del corte", valor: hoy, max: hoy }]}
      />
    </Pagina>
  );
}
