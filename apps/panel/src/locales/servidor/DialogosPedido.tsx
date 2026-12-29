/** Aprobar o rechazar un pedido que espera a la segunda persona. */
import type { OpcionMotivo } from "@/datos/tipos/comun";
import type { PedidoAprobacion } from "@/datos/tipos/servidor";
import { aprobarPedido, rechazarPedido } from "@/acciones/servidor";
import { DialogoServidor } from "./DialogoServidor";
import { DatosGiro } from "./finanzas";

export function DialogosPedido({ pedido, accion, volver, motivos = [] }: { pedido: PedidoAprobacion | undefined; accion: string | undefined; volver: string; /** Sin lista, el motivo se escribe y ya. */ motivos?: OpcionMotivo[] }) {
  if (!pedido) return null;
  return (
    <>
      <DialogoServidor
        titulo="¿Aprobar este pedido?"
        detalle={[pedido.titulo, pedido.motivo].filter(Boolean).join(". ")}
        abierto={accion === "pedido-si" && pedido.puedeAprobar}
        hrefCerrar={volver}
        accion={aprobarPedido}
        ocultos={{ id: pedido.codigo }}
        textoBoton="Aprobar"
        tono="aprobar"
      >
        {pedido.giro && <DatosGiro giro={pedido.giro} {...(pedido.objeto ? { rifa: pedido.objeto } : {})} />}
      </DialogoServidor>
      <DialogoServidor
        titulo="¿Rechazar este pedido?"
        detalle="Todo sigue como está. Le avisamos a quien lo pidió."
        abierto={accion === "pedido-no" && pedido.puedeRechazar}
        hrefCerrar={volver}
        accion={rechazarPedido}
        ocultos={{ id: pedido.codigo }}
        textoBoton="Rechazar"
        tono="rechazar"
        {...(motivos.length > 0 ? { motivo: { opciones: motivos } } : { campos: [{ nombre: "motivo_detalle", tipo: "area", etiqueta: "Por qué lo rechazas", minimo: 10, ayuda: "Queda en la bitácora." }] })}
      />
    </>
  );
}
