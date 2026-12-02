/**
 * A7 Finanzas · liquidación de Coljuegos A-21 sobre los derechos de explotación:
 * gastos de administración e impuesto de timbre (RQ-094, RQ-127). Los porcentajes y el
 * umbral salen de `repo.parametros()` (o de `Liquidacion.derechos.cargos`); nada va a mano.
 * Estos cargos se liquidan aparte, al cierre: no cambian «Falta» ni lo consignado.
 */
import type { Parametros as ParametrosOperacion } from "@/datos/tipos/comun";
import type { CargosDerechos } from "@/datos/tipos/dinero";
import { numero, pesos } from "@/locales/formato";

const numeroParametro = (p: ParametrosOperacion, clave: string): number | undefined => {
  const v = p[clave]?.valor;
  return typeof v === "number" ? v : undefined;
};

/**
 * Misma regla que `cargosDerechos` de la capa de datos (src/datos/ejemplo/dinero/util.ts),
 * para el detalle de Derechos, que no trae `cargos`. Porcentajes en puntos básicos (100 = 1 %).
 */
export function cargosDerechos(p: ParametrosOperacion, derechos: number): CargosDerechos {
  const gastosPb = numeroParametro(p, "gastos_administracion_pb") ?? 0;
  const timbrePb = numeroParametro(p, "timbre_pb") ?? 0;
  const umbralUvt = numeroParametro(p, "timbre_umbral_uvt") ?? 0;
  const uvt = numeroParametro(p, "uvt_valor");
  const gastos = Math.round((derechos * gastosPb) / 10_000);
  const c: CargosDerechos = {
    gastosAdministracion: { pb: gastosPb, valor: gastos },
    timbre: { pb: timbrePb, umbralUvt, estado: "pendiente_uvt" },
    total: derechos + gastos,
  };
  const tg = p.gastos_administracion_pb?.texto;
  if (tg) c.gastosAdministracion.texto = tg;
  const tt = p.timbre_pb?.texto;
  if (tt) c.timbre.texto = tt;
  if (uvt !== undefined) {
    const umbral = umbralUvt * uvt;
    c.timbre.uvt = uvt;
    c.timbre.umbral = umbral;
    if (derechos > umbral) {
      const valor = Math.round((derechos * timbrePb) / 10_000);
      c.timbre.estado = "aplica";
      c.timbre.valor = valor;
      c.total += valor;
    } else c.timbre.estado = "no_aplica";
  }
  return c;
}

/** Texto del timbre cuando no hay monto. */
export function textoTimbre(t: CargosDerechos["timbre"]): string | undefined {
  if (t.estado === "no_aplica") return `No aplica: los derechos no superan ${numero(t.umbralUvt)} UVT`;
  if (t.estado === "pendiente_uvt") return "Pendiente: falta el valor de la UVT del año (lo da el contador)";
  return undefined;
}

/** Desglose corto de lo que se liquida sobre los derechos: derechos, gastos, timbre y total. */
export function LiquidacionDerechos({ derechos, cargos }: { derechos: number; cargos: CargosDerechos }) {
  const t = cargos.timbre;
  const sinMonto = textoTimbre(t);
  return (
    <section className="px-g2-seccion" aria-label="Liquidación de los derechos">
      <h3 className="cl-cuerpo-fuerte">Liquidación de los derechos</h3>
      <dl className="cl-resumen px-g2-desglose">
        <div className="cl-resumen__fila">
          <dt>Derechos de explotación</dt>
          <dd>{pesos(derechos)}</dd>
        </div>
        <div className="cl-resumen__fila">
          <dt>
            Gastos de administración
            {cargos.gastosAdministracion.texto && <small>{cargos.gastosAdministracion.texto}</small>}
          </dt>
          <dd>{pesos(cargos.gastosAdministracion.valor)}</dd>
        </div>
        <div className="cl-resumen__fila">
          <dt>
            Impuesto de timbre
            {t.texto && t.estado === "aplica" && <small>{t.texto}</small>}
            {sinMonto && <small className="px-a7-timbre">{sinMonto}</small>}
          </dt>
          <dd>{t.estado === "aplica" && t.valor !== undefined ? pesos(t.valor) : "—"}</dd>
        </div>
        <div className="cl-resumen__fila cl-resumen__total">
          <dt>Total a liquidar</dt>
          <dd>{pesos(cargos.total)}</dd>
        </div>
      </dl>
      <p className="px-g2-nota">
        Se liquidan aparte, al cierre{t.estado === "pendiente_uvt" ? ", sin el timbre mientras falte la UVT" : ""}. No cambian lo consignado ni lo que falta.
      </p>
    </section>
  );
}
