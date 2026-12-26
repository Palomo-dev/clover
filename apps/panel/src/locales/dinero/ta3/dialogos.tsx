/**
 * TA3 · diálogos de un lote, abiertos por `?accion=reintentar|revision`. Solo se abren
 * si la persona puede hacerlo (`acciones` del detalle) y si existe la acción del servidor.
 */
import type { EstadoAccion } from "@/acciones/comun";
import { MOTIVOS_DINERO, TEXTO_ANCLA, type DetalleLote } from "@/datos/tipos/dinero";
import { numero } from "@/locales/formato";
import { DialogoDinero } from "../DialogoDinero";
import { presentar } from "../a7/util";
import type { ContextoTa3 } from "./detalle";

export type AccionLote = (previo: EstadoAccion, fd: FormData) => Promise<EstadoAccion>;

export function DialogosLote({
  d,
  c,
  accion,
  volver,
  acciones,
}: {
  d: DetalleLote;
  c: ContextoTa3;
  accion?: string;
  volver: string;
  acciones: { reintentar?: AccionLote; marcarRevision?: AccionLote };
}) {
  const puede = (a: keyof DetalleLote["acciones"]) => presentar(d.acciones[a], c.yo, c.equipo).tipo === "boton";
  const boletos = `${numero(d.boletos)} ${d.boletos === 1 ? "boleto" : "boletos"}`;
  return (
    <>
      {acciones.reintentar && (
        <DialogoDinero
          titulo={`¿Reintentar ahora el sellado de ${d.id}?`}
          abierto={accion === "reintentar" && puede("reintentar")}
          hrefCerrar={volver}
          accion={acciones.reintentar}
          ocultos={{ id: d.id }}
          textoBoton="Reintentar"
          ancho={460}
          texto={`Enviamos otra vez la raíz del lote a ${TEXTO_ANCLA[d.ancla]}. Es el intento ${d.intentos + 1} de ${d.maxIntentos}. Los ${boletos} siguen válidos mientras tanto.`}
        />
      )}
      {acciones.marcarRevision && (
        <DialogoDinero
          titulo="¿Marcar el lote para revisión?"
          abierto={accion === "revision" && puede("marcarRevision")}
          hrefCerrar={volver}
          accion={acciones.marcarRevision}
          ocultos={{ id: d.id }}
          textoBoton="Marcar"
          texto="Lo ve el equipo técnico. El sellado sigue solo mientras tanto."
          motivo={{ opciones: MOTIVOS_DINERO.revision_lote, etiquetaDetalle: "Qué viste (obligatorio)" }}
        />
      )}
    </>
  );
}
