/**
 * A9 · cola de casos (cl-tabla, filas de 64 px): Id · Estado (o Riesgo con su confianza) · Vence.
 * Línea 2 de «Id»: «CS-0418 · juanca88 · RF-00151», «CS-0424 · karen.h y k.hoyos22 · RF-00142»
 * o, en los bloqueos, «CS-0428 · Electro Antioquia S.A.S. → juanca88 · RF-00150».
 */
import { ETIQUETA_CASO, type FilaCaso } from "@/datos/tipos/dinero";
import { EnlaceFila, urlCon, type Parametros } from "@/locales/cola";
import { fecha, hora } from "@/locales/formato";
import { ETIQUETA_RIESGO, EtiquetaG2 } from "../a8/piezas";
import { textoCanal } from "../a8/coljuegos";

/** Canal y motivo de una alerta de ingreso bloqueado (A-07), para su línea 2. */
export type IngresoFila = { canal: "app" | "panel"; motivo: string };

export function participantesTexto(f: FilaCaso): string {
  const alias = f.participantes.map((p) => p.usuario.alias);
  return f.tipo === "bloqueo" ? alias.join(" → ") : alias.join(" y ");
}

export function lineaCaso(f: FilaCaso, ingreso?: IngresoFila): string {
  if (f.clase === "ingreso_bloqueado") {
    return [f.id, ingreso ? textoCanal(ingreso.canal) : undefined, ingreso?.motivo ?? participantesTexto(f)].filter(Boolean).join(" · ");
  }
  return [f.id, participantesTexto(f), f.rifa?.id].filter(Boolean).join(" · ");
}

export function ColaReclamos({
  filas,
  elegida,
  ruta,
  parametros,
  cerrados,
  ingresos = {},
}: {
  filas: FilaCaso[];
  elegida?: string;
  ruta: string;
  parametros: Parametros;
  cerrados: boolean;
  /** Canal y motivo de las alertas de ingreso bloqueado de la página, por id. */
  ingresos?: Record<string, IngresoFila>;
}) {
  const conRiesgo = !cerrados && filas.some((f) => f.tipo !== "soporte");
  return (
    <div className="cl-tabla-envoltura">
      <table className="cl-tabla px-g2-fija px-g2-cola-a9">
        <caption className="cl-oculto">{cerrados ? "Casos cerrados, del más reciente al más antiguo" : "Casos abiertos, del más urgente al menos urgente"}</caption>
        <thead>
          <tr>
            <th scope="col">Id</th>
            <th scope="col" className="px-g2-col-estado">
              {conRiesgo ? "Riesgo" : "Estado"}
            </th>
            <th scope="col" className="cl-tabla__num px-g2-col-vence">
              {cerrados ? "Cerrado" : "Vence"}
            </th>
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => {
            const cuando = cerrados ? (f.cerrado ?? f.vence) : f.vence;
            return (
              <tr key={f.id} aria-selected={f.id === elegida}>
                <td>
                  <EnlaceFila href={urlCon(ruta, parametros, { id: f.id, accion: undefined, usuario: undefined })}>
                    <span className="px-g2-nombre">{f.asunto}</span>
                  </EnlaceFila>
                  <span className="px-g2-sub-mono px-una-linea">{lineaCaso(f, ingresos[f.id])}</span>
                </td>
                {conRiesgo && f.riesgo ? (
                  <td className="px-g2-celda-etiqueta">
                    <EtiquetaG2 etiqueta={ETIQUETA_RIESGO[f.riesgo]} />
                    {f.confianza !== undefined && (
                      <span className="px-g2-sub-mono" style={{ marginTop: 4 }}>
                        Confianza {f.confianza} %
                      </span>
                    )}
                  </td>
                ) : (
                  <td>
                    <EtiquetaG2 etiqueta={ETIQUETA_CASO[f.estado]} />
                  </td>
                )}
                <td className="cl-tabla__num">
                  <span className="cl-tabla__dato">{fecha(cuando)}</span>
                  <span className="px-g2-sub-mono">{hora(cuando)}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
