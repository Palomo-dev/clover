/**
 * A7 Finanzas · diálogos de confirmación abiertos por `?accion=` (g2 §6). Componente de
 * servidor que arma `DialogoDinero` (cliente) con la acción del servidor que toca. Solo
 * se abre lo que la persona puede hacer (`presentar(...) === "boton"`); si no, nada.
 */
import {
  abrirCasoPartida, aceptarContracargo, anularBoleto, aprobarDesembolso, aprobarDevolucion, conciliarRifa, liberarDesembolso,
  marcarPartidaExplicada, pedirDesembolso, pedirDevolucionPartida, pedirSaldoDerechos, responderContracargo, retenerDesembolso,
  retenerDevolucion, verificarPagoDerechos,
} from "@/acciones/dinero";
import {
  MOTIVOS_DINERO, type DetalleConciliacion, type DetalleContracargo, type DetalleDerechos, type DetalleDesembolso,
  type DetalleDevolucion, type ListaMotivosDinero, type Partida,
} from "@/datos/tipos/dinero";
import { boleto, fechaHora, numero, pesos as pesosBase } from "@/locales/formato";
import { DialogoDinero, type MotivoDinero } from "../DialogoDinero";
import { accionesPartida } from "./detalles";
import type { ContextoA7 } from "./piezas-detalle";
import { dia, presentar } from "./util";

const motivoDe = (lista: ListaMotivosDinero, extra: Partial<MotivoDinero> = {}): MotivoDinero => ({ opciones: MOTIVOS_DINERO[lista], ...extra });

/** «$ 22.275.000» sin partirse entre el signo y la cifra (títulos de dos líneas). */
const pesos = (v: number) => pesosBase(v).replace(" ", String.fromCharCode(160));

const UMBRAL = pesos(20_000_000);

// ───────────────────────────── Desembolsos ─────────────────────────────

export function DialogosDesembolso({ d, c, accion, volver }: { d: DetalleDesembolso; c: ContextoA7; accion?: string; volver: string }) {
  const puede = (a: keyof DetalleDesembolso["acciones"]) => presentar(d.acciones[a], c.yo, c.equipo).tipo === "boton";
  const cuenta = d.cuenta.terminacion
    ? `la cuenta de ${d.cuenta.tipo === "ahorros" ? "ahorros" : "corriente"} terminada en ${d.cuenta.terminacion} de ${d.cuenta.titular}`
    : `la cuenta de ${d.cuenta.titular}`;
  const mv = d.movimiento ?? "";
  const motivoElegido = typeof c.p.motivo === "string" ? c.p.motivo : undefined;
  const completaLasDos = d.aprobacionesRequeridas === 2 && !!d.doble;
  return (
    <>
      {d.movimiento && (
        <DialogoDinero
          titulo={`¿Aprobar el desembolso de ${pesos(d.valor)}?`}
          abierto={accion === "aprobar" && puede("aprobar")}
          hrefCerrar={volver}
          accion={aprobarDesembolso}
          ocultos={{ id: mv }}
          textoBoton="Aprobar"
          texto={
            d.aprobacionesRequeridas === 2
              ? completaLasDos
                ? `Con tu aprobación se completan las dos que pide un desembolso de más de ${UMBRAL}. El dinero sale hoy a ${cuenta} y no se puede deshacer desde el panel.`
                : `Es la primera de las dos aprobaciones que pide un desembolso de más de ${UMBRAL}. El dinero sale a ${cuenta} cuando otra persona dé la segunda.`
              : `El dinero sale hoy a ${cuenta} y no se puede deshacer desde el panel.`
          }
          {...(d.aprobacionesRequeridas === 2
            ? {
                motivo: motivoDe("aprobar_desembolso", {
                  detalleOpcional: true,
                  etiquetaDetalle: "Agrega un comentario (opcional)",
                  ayuda: "Si eliges «Otro motivo», explícalo. Queda en la bitácora.",
                  filas: 3,
                  valorCodigo: motivoElegido ?? MOTIVOS_DINERO.aprobar_desembolso[0]?.codigo ?? "",
                }),
              }
            : {})}
          casilla={{ nombre: "revisado", texto: "Revisé el desglose y la cuenta de destino." }}
        />
      )}
      <DialogoDinero
        titulo={`¿Pedir el desembolso de ${pesos(d.valor)}?`}
        abierto={accion === "pedir" && puede("pedir")}
        hrefCerrar={volver}
        accion={pedirDesembolso}
        ocultos={{ rifa: d.rifa.id }}
        textoBoton="Pedir desembolso"
        texto={`Queda por aprobar en Finanzas, con plazo de 3 días hábiles. Quien lo pide no lo aprueba: ${d.aprobacionesRequeridas === 2 ? "lo aprueban otras dos personas" : "lo aprueba otra persona"}.`}
      />
      {d.movimiento && (
        <>
          <DialogoDinero
            titulo="¿Retener este desembolso?"
            abierto={accion === "retener" && puede("retener")}
            hrefCerrar={volver}
            accion={retenerDesembolso}
            ocultos={{ id: mv }}
            textoBoton="Retener"
            texto="El desembolso no sale hasta que alguien lo libere. Le avisamos al rifador que hay una revisión, sin darle el detalle."
            motivo={motivoDe("retener_desembolso")}
          />
          <DialogoDinero
            titulo="¿Liberar este desembolso?"
            abierto={accion === "liberar" && puede("liberar")}
            hrefCerrar={volver}
            accion={liberarDesembolso}
            ocultos={{ id: mv }}
            textoBoton="Liberar"
            texto="El desembolso vuelve a quedar por aprobar. Le avisamos al rifador que terminó la revisión."
            motivo={motivoDe("liberar_desembolso")}
          />
        </>
      )}
    </>
  );
}

// ───────────────────────────── Conciliación ─────────────────────────────

/** Lista de motivos para «Abrir caso» según el tipo de partida (el repositorio acepta cualquier código). */
const LISTA_CASO: Record<Partida["tipo"], ListaMotivosDinero> = {
  pago_sin_boleto: "devolucion",
  cobro_duplicado: "devolucion",
  boleto_sin_pago: "anular_boleto",
  contracargo: "aceptar_contracargo",
};

const ASUNTO_CASO: Record<Partida["tipo"], string> = {
  pago_sin_boleto: "Pago aprobado sin boleto",
  cobro_duplicado: "Cobro duplicado",
  boleto_sin_pago: "Boleto emitido sin pago",
  contracargo: "Contracargo",
};

export function DialogosConciliacion({ d, c, accion, partidaId, volver }: { d: DetalleConciliacion; c: ContextoA7; accion?: string; partidaId?: string; volver: string }) {
  const p = d.lista.find((x) => x.id === partidaId);
  const puedeP = (a: Partida["acciones"][number]) => !!p && accionesPartida(p, c).includes(a);
  const ocultosP: Record<string, string> = p ? { rifa: d.rifa.id, partida: p.id } : { rifa: d.rifa.id };
  const valor = p ? pesos(Math.abs(p.valor)) : "";
  const n = p?.boleto !== undefined ? boleto(p.boleto, d.rifa.boletos) : "";
  return (
    <>
      <DialogoDinero
        titulo="¿Conciliar esta rifa?"
        abierto={accion === "conciliar" && presentar(d.acciones.conciliar, c.yo, c.equipo).tipo === "boton"}
        hrefCerrar={volver}
        accion={conciliarRifa}
        ocultos={{ rifa: d.rifa.id }}
        textoBoton="Conciliar rifa"
        texto={`${d.rifa.nombre} (${d.rifa.id}) queda conciliada con el corte de la pasarela del ${fechaHora(d.corte)}: cada pago tiene su boleto y cada diferencia, su explicación.`}
      />
      {p && (
        <>
          <DialogoDinero
            titulo={n ? `¿Anular el boleto N.º ${n}?` : "¿Anular el boleto?"}
            abierto={accion === "anular-boleto" && puedeP("anular_boleto")}
            hrefCerrar={volver}
            accion={anularBoleto}
            ocultos={ocultosP}
            textoBoton="Anular boleto"
            texto={`El boleto de ${p.usuario.alias} queda anulado y vuelve a estar libre. La partida de ${valor} se cierra y le avisamos al comprador.`}
            motivo={motivoDe("anular_boleto")}
          />
          <DialogoDinero
            titulo="¿Marcar la partida como explicada?"
            abierto={accion === "explicar" && puedeP("marcar_explicada")}
            hrefCerrar={volver}
            accion={marcarPartidaExplicada}
            ocultos={ocultosP}
            textoBoton="Marcar como explicada"
            texto={`La partida ${p.movimientos.join(" y ")} de ${p.usuario.alias} por ${valor} deja de contar como abierta. La explicación queda en la bitácora.`}
            motivo={motivoDe("partida_explicada")}
          />
          <DialogoDinero
            titulo={`¿Pedir la devolución de ${valor} a ${p.usuario.alias}?`}
            abierto={accion === "pedir-devolucion" && puedeP("pedir_devolucion")}
            hrefCerrar={volver}
            accion={pedirDevolucionPartida}
            ocultos={{ ...ocultosP, usuario: p.usuario.id, valor: String(Math.abs(p.valor)) }}
            textoBoton="Pedir devolución"
            texto="Se devuelve al mismo medio de pago. Toda devolución pide dos aprobaciones en Finanzas y quien la pide no la aprueba."
            motivo={motivoDe("devolucion", { valorCodigo: p.tipo === "cobro_duplicado" ? "cobro_duplicado" : p.tipo === "pago_sin_boleto" ? "pago_sin_boleto" : "" })}
          />
          <DialogoDinero
            titulo={`¿Abrir un caso para ${p.usuario.alias}?`}
            abierto={accion === "abrir-caso" && puedeP("abrir_caso")}
            hrefCerrar={volver}
            accion={abrirCasoPartida}
            ocultos={{ ...ocultosP, usuario: p.usuario.id }}
            textoBoton="Abrir caso"
            texto="El caso queda en Reclamos y fraude, ligado a esta partida, para que lo resuelva Operaciones."
            motivo={motivoDe(LISTA_CASO[p.tipo])}
          >
            <div className="cl-campo">
              <label className="cl-campo__etiqueta" htmlFor="a7-asunto">
                Asunto
              </label>
              <span className="cl-entrada">
                <input id="a7-asunto" name="asunto" required maxLength={120} defaultValue={`${ASUNTO_CASO[p.tipo]} · ${p.id}`} />
              </span>
            </div>
          </DialogoDinero>
        </>
      )}
    </>
  );
}

// ───────────────────────────── Derechos ─────────────────────────────

export function DialogosDerechos({ d, c, accion, volver }: { d: DetalleDerechos; c: ContextoA7; accion?: string; volver: string }) {
  return (
    <>
      <DialogoDinero
        titulo={`¿Pedir el saldo de ${pesos(d.falta)} a ${d.rifa.rifador}?`}
        abierto={accion === "pedir-saldo" && presentar(d.acciones.pedirSaldo, c.yo, c.equipo).tipo === "boton"}
        hrefCerrar={volver}
        accion={pedirSaldoDerechos}
        ocultos={{ rifa: d.rifa.id }}
        textoBoton="Pedir el saldo"
        texto={`Le escribimos al rifador con el valor que falta. La rifa ${d.rifa.id} sigue sin radicar hasta que pague.`}
        motivo={motivoDe("pedir_saldo_derechos", { valorCodigo: "pago_incompleto" })}
      />
      <DialogoDinero
        titulo={`¿Verificar el pago de ${pesos(d.consignado)}?`}
        abierto={accion === "verificar" && presentar(d.acciones.verificar, c.yo, c.equipo).tipo === "boton"}
        hrefCerrar={volver}
        accion={verificarPagoDerechos}
        ocultos={{ rifa: d.rifa.id }}
        textoBoton="Verificar pago"
        texto={`Los derechos de ${d.rifa.nombre} (${d.rifa.id}) quedan pagados completos y se giran al operador el ${dia(d.proximoGiro)}.`}
      />
    </>
  );
}

// ───────────────────────────── Devoluciones ─────────────────────────────

export function DialogosDevolucion({ d, c, accion, volver }: { d: DetalleDevolucion; c: ContextoA7; accion?: string; volver: string }) {
  const varios = d.destinatarios > 1;
  const a = varios ? `${numero(d.destinatarios)} compradores` : d.primerDestinatario.alias;
  return (
    <>
      <DialogoDinero
        titulo={`¿Aprobar la devolución de ${pesos(d.valor)}?`}
        abierto={accion === "aprobar" && presentar(d.acciones.aprobar, c.yo, c.equipo).tipo === "boton"}
        hrefCerrar={volver}
        accion={aprobarDevolucion}
        ocultos={{ id: d.id }}
        textoBoton="Aprobar devolución"
        texto={
          d.doble
            ? `Con tu aprobación se completan las dos. Se devuelve a ${a} el valor completo de ${varios ? "sus boletos" : "su pago"} al mismo medio de pago.${d.motivo.codigo === "rifa_suspendida" ? " Los boletos quedan anulados." : ""}`
            : `Es la primera de las dos aprobaciones que pide toda devolución. El dinero sale a ${a} cuando otra persona dé la segunda.`
        }
        motivo={motivoDe("devolucion", { valorCodigo: d.motivo.codigo })}
      />
      <DialogoDinero
        titulo="¿Retener esta devolución?"
        abierto={accion === "retener" && presentar(d.acciones.retener, c.yo, c.equipo).tipo === "boton"}
        hrefCerrar={volver}
        accion={retenerDevolucion}
        ocultos={{ id: d.id }}
        textoBoton="Retener"
        texto={`La devolución a ${a} no sale hasta que alguien la libere.`}
        motivo={motivoDe("retener_devolucion")}
      />
    </>
  );
}

// ───────────────────────────── Contracargos ─────────────────────────────

export function DialogosContracargo({ d, c, accion, volver }: { d: DetalleContracargo; c: ContextoA7; accion?: string; volver: string }) {
  return (
    <>
      <DialogoDinero
        titulo="¿Responder el contracargo con evidencia?"
        abierto={accion === "responder" && presentar(d.acciones.responder, c.yo, c.equipo).tipo === "boton"}
        hrefCerrar={volver}
        accion={responderContracargo}
        ocultos={{ id: d.id }}
        textoBoton="Responder con evidencia"
        texto={`Le enviamos al banco la evidencia que marques. El banco decide; el plazo vence el ${dia(d.vence)}.`}
      >
        <fieldset className="px-a7-evidencias">
          <legend className="cl-campo__etiqueta">Evidencia que se envía</legend>
          {d.evidencias.map((e) => (
            <label key={e.codigo} className={`cl-casilla${e.disponible ? "" : " is-deshabilitado"}`}>
              <input type="checkbox" name="evidencia" value={e.codigo} defaultChecked={e.disponible} disabled={!e.disponible} />
              <span>{e.texto}</span>
            </label>
          ))}
        </fieldset>
      </DialogoDinero>
      <DialogoDinero
        titulo="¿Aceptar el contracargo y anular el boleto?"
        abierto={accion === "aceptar" && presentar(d.acciones.aceptar, c.yo, c.equipo).tipo === "boton"}
        hrefCerrar={volver}
        accion={aceptarContracargo}
        ocultos={{ id: d.id }}
        textoBoton="Aceptar contracargo"
        texto={`El banco le devuelve ${pesos(d.valor)} a ${d.usuario.alias} y el boleto N.º ${boleto(d.boleto, d.rifa.boletos)} de ${d.rifa.nombre} queda anulado. No se puede deshacer.`}
        motivo={motivoDe("aceptar_contracargo")}
      />
    </>
  );
}
