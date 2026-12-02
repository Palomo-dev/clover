/**
 * A8 · cola de entregas (cl-tabla, filas de 64 px): Rifa · Estado · Vence.
 * La fila elegida lleva aria-selected y el enlace va en la primera celda.
 */
import { ETIQUETA_ENTREGA, type FilaEntrega } from "@/datos/tipos/dinero";
import { EnlaceFila, urlCon, type Parametros } from "@/locales/cola";
import { boleto, fecha, fechaHora } from "@/locales/formato";
import { EtiquetaG2, fechaDia } from "./piezas";

/** Línea 2 de «Rifa»: «RF-00146 · andres.m · N.º 0030» o «RF-00139 · Ganador por confirmar». */
export function lineaRifa(f: FilaEntrega): string {
  if (!f.ganador || f.boleto === undefined) return `${f.rifa.id} · Ganador por confirmar`;
  return `${f.rifa.id} · ${f.ganador.alias} · N.º ${boleto(f.boleto, f.rifa.boletos)}`;
}

/** Línea 2 de «Estado» (Coljuegos): la declaración vencida (A-19) o el premio prescrito (A-17). Lo demás no la lleva. */
export function lineaEstado(f: FilaEntrega): string | undefined {
  if (f.declaracionVencida) return "Declaración vencida";
  if (f.estadoPremio === "prescrito") return "Premio prescrito";
  return undefined;
}

/** Línea 2 de «Vence»: pausa, cita agendada, alerta abierta, «Se fija al confirmar» o el rifador. */
function lineaVence(f: FilaEntrega): { texto: string; mono: boolean } {
  if (f.estado === "cerrada" && f.cerrada) return { texto: `Cerrada ${fecha(f.cerrada)}`, mono: true };
  if (f.estado === "esperando_resultado") return { texto: "Se fija al confirmar", mono: false };
  if (f.pausada) return { texto: "Entrega pausada", mono: false };
  if (f.agendada) return { texto: `Agendada ${fechaHora(f.agendada)}`, mono: true };
  if (f.alerta) return { texto: `Alerta abierta ${f.alerta}`, mono: true };
  return { texto: f.rifa.rifador, mono: false };
}

export function ColaEntregas({ filas, elegida, ruta, parametros }: { filas: FilaEntrega[]; elegida?: string; ruta: string; parametros: Parametros }) {
  return (
    <div className="cl-tabla-envoltura">
      <table className="cl-tabla px-g2-fija px-g2-cola-a8">
        <caption className="cl-oculto">Entregas, de la más urgente a la menos urgente</caption>
        <thead>
          <tr>
            <th scope="col">Rifa</th>
            <th scope="col" className="px-g2-col-estado">
              Estado
            </th>
            <th scope="col" className="cl-tabla__num px-g2-col-vence">
              Vence
            </th>
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => {
            const sub = lineaVence(f);
            return (
              <tr key={f.rifa.id} aria-selected={f.rifa.id === elegida}>
                <td>
                  <EnlaceFila href={urlCon(ruta, parametros, { id: f.rifa.id, accion: undefined, motivo: undefined })}>
                    <span className="px-g2-nombre">{f.rifa.nombre}</span>
                  </EnlaceFila>
                  <span className="px-g2-sub-mono px-una-linea">{lineaRifa(f)}</span>
                </td>
                <td>
                  <EtiquetaG2 etiqueta={ETIQUETA_ENTREGA[f.estado]} />
                  {lineaEstado(f) && <span className="cl-tabla__sub px-g2-sub-estado">{lineaEstado(f)}</span>}
                </td>
                <td className="cl-tabla__num">
                  <span className="cl-tabla__dato">{f.vence ? fechaDia(f.vence) : "—"}</span>
                  <span className={`${sub.mono ? "px-g2-sub-mono" : "cl-tabla__sub"} px-g2-sub-vence`}>{sub.texto}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
