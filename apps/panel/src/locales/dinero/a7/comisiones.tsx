/**
 * A7 Finanzas · pestaña «Comisiones»: sin cola ni detalle. Cuatro cifras del mes, el selector
 * del mes y una tabla a todo el ancho con la fila «Total».
 */
import { Cifra } from "@clover/ui-web";
import type { EstadoDesembolso, InformeComisiones } from "@/datos/tipos/dinero";
import { ETIQUETA_DESEMBOLSO } from "@/datos/tipos/dinero";
import { fecha, porcentaje, pesos } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { Etiq } from "@/locales/operacion/piezas";
import { sinSigla } from "../piezas";
import { EtiquetaA7 } from "./cola";
import { nombreMes, plural, RUTA, textoPeriodo } from "./util";

function Estado({ estado }: { estado: EstadoDesembolso }) {
  if (estado === "aprobacion_1") return <Etiq texto="1 de 2" tono="activa" />;
  if (estado === "retenido") return <Etiq texto="Retenido" tono="base" />;
  if (estado === "pagado") return <Etiq texto="Pagado" tono="exito" icono="check" />;
  if (estado === "por_aprobar") return <Etiq texto="Por aprobar" />;
  return <EtiquetaA7 etiqueta={ETIQUETA_DESEMBOLSO[estado]} />;
}

export function Comisiones({ informe }: { informe: InformeComisiones }) {
  const t = informe.totales;
  const com = porcentaje(informe.comisionPorcentaje);
  const pas = porcentaje(informe.pasarelaPorcentaje);
  const periodos = informe.periodos.includes(informe.periodo) ? informe.periodos : [informe.periodo, ...informe.periodos];
  return (
    <div className="pn-comisiones">
      <div className="pn-cifras">
        <Cifra etiqueta="Vendido" valor={pesos(t.vendido)} detalle={plural(t.rifas, "rifa", "rifas")} />
        <Cifra etiqueta="Comisión de Clover" valor={pesos(t.comision)} detalle={`${com} de lo vendido`} />
        <Cifra etiqueta="Pasarela" valor={pesos(t.pasarela)} detalle={`${pas} de lo vendido`} />
        <Cifra className="pn-cifra-menta" etiqueta="Neto para rifadores" valor={pesos(t.neto)} />
      </div>
      <section className="pn-tarjeta" aria-labelledby="comisiones-titulo">
        <div className="pn-tarjeta__cabeza">
          <h2 className="cl-h3" id="comisiones-titulo">
            {textoPeriodo(informe.periodo)}
          </h2>
          <form action={RUTA} method="get" className="pn-botones">
            <input type="hidden" name="pestana" value="comisiones" />
            <label className="pn-mes">
              <span className="cl-oculto">Mes de los sorteos</span>
              <Icono nombre="fecha" tam={16} />
              <select name="periodo" defaultValue={informe.periodo}>
                {periodos.map((x) => (
                  <option key={x} value={x}>
                    {nombreMes(x)}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="cl-btn cl-btn--secundario cl-btn--compacto">
              Ver el mes
            </button>
          </form>
        </div>
        <table className="cl-tabla cl-tabla--estatica">
          <caption className="cl-oculto">Comisiones de los {textoPeriodo(informe.periodo).toLowerCase()}</caption>
          <thead>
            <tr>
              <th scope="col">Rifa</th>
              <th scope="col">Sorteo</th>
              <th scope="col" className="cl-tabla__num">Vendido</th>
              <th scope="col" className="cl-tabla__num">Comisión {com}</th>
              <th scope="col" className="cl-tabla__num">Pasarela {pas}</th>
              <th scope="col" className="cl-tabla__num">Neto</th>
              <th scope="col">Estado</th>
            </tr>
          </thead>
          <tbody>
            {informe.filas.length === 0 ? (
              <tr>
                <td colSpan={7}>No hay sorteos en este periodo.</td>
              </tr>
            ) : (
              informe.filas.map((f) => (
                <tr key={f.rifa.id}>
                  <td>
                    <b className="pn-fuerte">{f.rifa.nombre}</b>
                    <p className="pn-pequeno pn-tenue">
                      {f.rifa.id} · {sinSigla(f.rifa.rifador)}
                    </p>
                  </td>
                  <td>{fecha(f.rifa.sorteo).slice(0, 5)}</td>
                  <td className="cl-tabla__num">{pesos(f.vendido)}</td>
                  <td className="cl-tabla__num">{pesos(f.comision)}</td>
                  <td className="cl-tabla__num">{pesos(f.pasarela)}</td>
                  <td className="cl-tabla__num">{pesos(f.neto)}</td>
                  <td>
                    <Estado estado={f.estadoDesembolso} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Total</th>
              <td />
              <td className="cl-tabla__num">{pesos(t.vendido)}</td>
              <td className="cl-tabla__num">{pesos(t.comision)}</td>
              <td className="cl-tabla__num">{pesos(t.pasarela)}</td>
              <td className="cl-tabla__num">{pesos(t.neto)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
        <p className="pn-tarjeta__texto">
          La comisión y la pasarela se calculan sobre lo vendido. Los derechos los paga el rifador por adelantado y no se descuentan aquí.
        </p>
      </section>
    </div>
  );
}
