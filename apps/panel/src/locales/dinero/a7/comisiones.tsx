/**
 * A7 Finanzas · pestaña «Comisiones» (g2 §4): sin cola ni detalle. Selector de periodo,
 * cuatro cifras y una tabla a todo el ancho con la fila «Total».
 */
import { ETIQUETA_DESEMBOLSO, type InformeComisiones } from "@/datos/tipos/dinero";
import { fecha, numero, porcentaje, pesos } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { EtiquetaA7 } from "./cola";
import { RUTA, textoPeriodo } from "./util";

export function Comisiones({ informe }: { informe: InformeComisiones }) {
  const t = informe.totales;
  const com = porcentaje(informe.comisionPorcentaje);
  const pas = porcentaje(informe.pasarelaPorcentaje);
  const cifras = [
    { nombre: "Vendido", valor: t.vendido },
    { nombre: `Comisión de Clover ${com}`, valor: t.comision },
    { nombre: `Costo de pasarela ${pas}`, valor: t.pasarela },
    { nombre: "Neto para rifadores", valor: t.neto },
  ];
  return (
    <section className="px-a7-informe" aria-label="Comisiones">
      <form action={RUTA} method="get" className="px-a7-periodo">
        <input type="hidden" name="pestana" value="comisiones" />
        <label className="cl-oculto" htmlFor="a7-periodo">
          Periodo
        </label>
        <span className="cl-entrada">
          <select id="a7-periodo" name="periodo" defaultValue={informe.periodo}>
            {(informe.periodos.includes(informe.periodo) ? informe.periodos : [informe.periodo, ...informe.periodos]).map((x) => (
              <option key={x} value={x}>
                {textoPeriodo(x)}
              </option>
            ))}
          </select>
          <Icono nombre="abajo" />
        </span>
        <button type="submit" className="cl-btn cl-btn--secundario">
          Ver
        </button>
      </form>
      <ul className="px-a7-cifras" aria-label="Totales del periodo">
        {cifras.map((x) => (
          <li key={x.nombre} className="cl-cifra">
            <span className="cl-cifra__nombre">{x.nombre}</span>
            <span className="cl-cifra__valor">{pesos(x.valor)}</span>
          </li>
        ))}
      </ul>
      <div className="px-g2-tabla-ancha">
        <table className="cl-tabla px-a7-comisiones">
          <caption className="cl-oculto">Comisiones de los {textoPeriodo(informe.periodo).toLowerCase()}</caption>
          <colgroup>
            <col style={{ width: 120 }} />
            <col style={{ width: 232 }} />
            <col style={{ width: 152 }} />
            <col style={{ width: 136 }} />
            <col style={{ width: 120 }} />
            <col style={{ width: 128 }} />
            <col style={{ width: 136 }} />
            <col />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">Id</th>
              <th scope="col">Rifa</th>
              <th scope="col">Fecha del sorteo</th>
              <th scope="col" className="cl-tabla__num">
                Vendido
              </th>
              <th scope="col" className="cl-tabla__num">
                Comisión {com}
              </th>
              <th scope="col" className="cl-tabla__num">
                Pasarela {pas}
              </th>
              <th scope="col" className="cl-tabla__num">
                Neto
              </th>
              <th scope="col">Estado</th>
            </tr>
          </thead>
          <tbody>
            {informe.filas.length === 0 ? (
              <tr className="cl-tabla__vacia">
                <td colSpan={8}>No hay sorteos en este periodo.</td>
              </tr>
            ) : (
              informe.filas.map((f) => (
                <tr key={f.rifa.id}>
                  <td className="cl-tabla__dato">{f.rifa.id}</td>
                  <td>
                    <span className="px-g2-nombre">{f.rifa.nombre}</span>
                    <span className="cl-tabla__sub">{f.rifa.rifador}</span>
                  </td>
                  <td className="cl-tabla__dato">{fecha(f.rifa.sorteo)}</td>
                  <td className="cl-tabla__num cl-tabla__dato">{pesos(f.vendido)}</td>
                  <td className="cl-tabla__num cl-tabla__dato">{pesos(f.comision)}</td>
                  <td className="cl-tabla__num cl-tabla__dato">{pesos(f.pasarela)}</td>
                  <td className="cl-tabla__num cl-tabla__dato">{pesos(f.neto)}</td>
                  <td>
                    <EtiquetaA7 etiqueta={ETIQUETA_DESEMBOLSO[f.estadoDesembolso]} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
          <tfoot>
            <tr className="px-a7-total">
              <th scope="row">Total</th>
              <td>{numero(t.rifas)} {t.rifas === 1 ? "rifa" : "rifas"}</td>
              <td />
              <td className="cl-tabla__num cl-tabla__dato">{pesos(t.vendido)}</td>
              <td className="cl-tabla__num cl-tabla__dato">{pesos(t.comision)}</td>
              <td className="cl-tabla__num cl-tabla__dato">{pesos(t.pasarela)}</td>
              <td className="cl-tabla__num cl-tabla__dato">{pesos(t.neto)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="px-g2-ayuda">
        La comisión y la pasarela se calculan sobre lo vendido. Los derechos de explotación (14 % del total emitido) los paga el rifador por adelantado y no se descuentan aquí.
      </p>
    </section>
  );
}
