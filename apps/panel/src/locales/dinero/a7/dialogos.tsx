/**
 * A7 Finanzas · diálogos de confirmación abiertos por `?accion=`. Componente de servidor que
 * arma `DialogoDinero` (cliente) con la acción del servidor que toca. Solo se abre lo que la
 * persona puede hacer (`presentar(...) === "boton"`); si no, nada.
 */
import { Datos } from "@clover/ui-web";
import {
  abrirCasoPartida, aceptarContracargo, anularBoleto, aprobarDesembolso, aprobarDevolucion, conciliarRifa, liberarDesembolso,
  marcarPartidaExplicada, pedirDesembolso, pedirDevolucionPartida, pedirSaldoDerechos, responderContracargo, retenerDesembolso,
  retenerDevolucion, verificarPagoDerechos,
} from "@/acciones/dinero";
import {
  MOTIVOS_DINERO, type DetalleConciliacion, type DetalleContracargo, type DetalleDerechos, type DetalleDesembolso,
  type DetalleDevolucion, type ListaMotivosDinero, type Partida,
} from "@/datos/tipos/dinero";
import { param, urlCon } from "@/locales/cola";
import { Dialogo, PieDialogo } from "@/locales/Dialogo";
import { boleto, cuando, fecha, numero, pesos as pesosBase } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { EnlaceQuieto } from "@/locales/marco";
import { reintentarDevolucion, revisarContracargo } from "@/acciones/servidor";
import { DialogoServidor } from "@/locales/servidor/DialogoServidor";
import { DialogoDinero, type MotivoDinero } from "../DialogoDinero";
import { conPunto, dia } from "../piezas";
import { accionesPartida, TablaCompradores } from "./detalles";
import { boletosDe, presentar, puedeReintentar, RUTA, type ContextoA7 } from "./util";

const motivoDe = (lista: ListaMotivosDinero, extra: Partial<MotivoDinero> = {}): MotivoDinero => ({ opciones: MOTIVOS_DINERO[lista], ...extra });

/** «$ 22.275.000» sin partirse entre el signo y la cifra (títulos de dos líneas). */
const pesos = (v: number, moneda?: string) => pesosBase(v, moneda).replace(" ", String.fromCharCode(160));

// ───────────────────────────── Desembolsos ─────────────────────────────

export function DialogosDesembolso({ d, c, accion, volver }: { d: DetalleDesembolso; c: ContextoA7; accion?: string; volver: string }) {
  const puede = (a: keyof DetalleDesembolso["acciones"]) => presentar(d.acciones[a], c.yo, c.equipo).tipo === "boton";
  const cuenta = conPunto(d.cuenta.terminacion ? `a la cuenta •••• ${d.cuenta.terminacion} de ${d.cuenta.titular}` : `a la cuenta de ${d.cuenta.titular || d.rifa.rifador}`);
  const mv = d.movimiento ?? "";
  const doble = d.aprobacionesRequeridas === 2;
  return (
    <>
      {d.movimiento && (
        <DialogoDinero
          titulo={`¿Aprobar el pago de ${pesos(d.valor, d.rifa.moneda)}?`}
          abierto={accion === "aprobar" && puede("aprobar")}
          hrefCerrar={volver}
          accion={aprobarDesembolso}
          ocultos={{ id: mv }}
          textoBoton="Aprobar"
          tono="aprobar"
          texto={
            !doble
              ? `El dinero sale hoy ${cuenta} No se puede deshacer.`
              : d.doble
                ? `Con tu aprobación se completan las dos. El dinero sale hoy ${cuenta} No se puede deshacer.`
                : `Es la primera de las dos aprobaciones. Cuando otra persona dé la segunda, el dinero sale ${cuenta}`
          }
          {...(doble
            ? {
                motivo: motivoDe("aprobar_desembolso", {
                  detalleOpcional: true,
                  etiquetaDetalle: "Explícalo (opcional)",
                  ayuda: "Si eliges «Otro motivo», explícalo. Queda en la bitácora.",
                  filas: 2,
                  valorCodigo: param(c.p, "motivo") ?? MOTIVOS_DINERO.aprobar_desembolso[0]?.codigo ?? "",
                }),
              }
            : {})}
          casilla={{ nombre: "revisado", texto: "Revisé el desglose y la cuenta de destino." }}
        />
      )}
      <DialogoDinero
        titulo={`¿Pedir el desembolso de ${pesos(d.valor, d.rifa.moneda)}?`}
        abierto={accion === "pedir" && puede("pedir")}
        hrefCerrar={volver}
        accion={pedirDesembolso}
        ocultos={{ rifa: d.rifa.id }}
        textoBoton="Pedir"
        texto={`Queda por aprobar en Finanzas, con plazo de 3 días hábiles. Quien lo pide no lo aprueba${doble ? ": lo aprueban otras dos personas" : ""}.`}
      >
        <Datos
          columnas={2}
          filas={[
            { etiqueta: "Rifa", valor: d.rifa.nombre },
            { etiqueta: "Cuenta", valor: d.cuenta.terminacion ? `${d.cuenta.tipo === "ahorros" ? "Ahorros" : "Corriente"} •••• ${d.cuenta.terminacion}` : "Sin cuenta registrada" },
          ]}
        />
      </DialogoDinero>
      {d.movimiento && (
        <>
          <DialogoDinero
            titulo="¿Retener este desembolso?"
            abierto={accion === "retener" && puede("retener")}
            hrefCerrar={volver}
            accion={retenerDesembolso}
            ocultos={{ id: mv }}
            textoBoton="Retener"
            texto="No sale hasta que alguien lo libere. Le avisamos al rifador que hay una revisión, sin darle el detalle."
            motivo={motivoDe("retener_desembolso")}
          />
          <DialogoDinero
            titulo="¿Liberar este desembolso?"
            abierto={accion === "liberar" && puede("liberar")}
            hrefCerrar={volver}
            accion={liberarDesembolso}
            ocultos={{ id: mv }}
            textoBoton="Liberar"
            texto="Vuelve a la cola de aprobación con su plazo."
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
  valor_distinto: "devolucion",
};

const ASUNTO_CASO: Record<Partida["tipo"], string> = {
  pago_sin_boleto: "Pago aprobado sin boleto",
  cobro_duplicado: "Cobro duplicado",
  boleto_sin_pago: "Boleto emitido sin pago",
  contracargo: "Contracargo",
  valor_distinto: "La pasarela cobró otro valor",
};

export function DialogosConciliacion({ d, c, accion, partidaId, volver }: { d: DetalleConciliacion; c: ContextoA7; accion?: string; partidaId?: string; volver: string }) {
  const p = d.lista.find((x) => x.id === partidaId);
  const puedeP = (a: Partida["acciones"][number]) => !!p && accionesPartida(p, c).includes(a);
  const ocultosP: Record<string, string> = p ? { rifa: d.rifa.id, partida: p.id } : { rifa: d.rifa.id };
  const n = p?.boleto !== undefined ? boleto(p.boleto, d.rifa.boletos) : "";
  const deHoy = cuando(d.corte, `${c.hoy}T23:00:00-05:00`).startsWith("hoy");
  return (
    <>
      <DialogoDinero
        titulo={`¿Conciliar la rifa ${d.rifa.id}?`}
        abierto={accion === "conciliar" && presentar(d.acciones.conciliar, c.yo, c.equipo).tipo === "boton"}
        hrefCerrar={volver}
        accion={conciliarRifa}
        ocultos={{ rifa: d.rifa.id }}
        textoBoton="Conciliar"
        tono="aprobar"
        texto={`Se cierra el corte ${deHoy ? "de hoy" : `del ${fecha(d.corte)}`}. Cada diferencia tiene su explicación.`}
      >
        <Datos
          columnas={2}
          filas={[
            { etiqueta: "Boletos emitidos", valor: numero(d.clover.boletos) },
            { etiqueta: "Pagos aprobados", valor: numero(d.pasarela.pagos) },
          ]}
        />
      </DialogoDinero>
      {p && (
        <>
          <DialogoDinero
            titulo={n ? `¿Anular el boleto ${n}?` : "¿Anular el boleto?"}
            abierto={accion === "anular-boleto" && puedeP("anular_boleto")}
            hrefCerrar={volver}
            accion={anularBoleto}
            ocultos={ocultosP}
            textoBoton="Anular el boleto"
            tono="rechazar"
            texto={`Queda anulado y vuelve a estar libre. La partida se cierra y le avisamos a ${conPunto(p.usuario.alias)}`}
            motivo={motivoDe("anular_boleto")}
          />
          <DialogoDinero
            titulo="¿Marcar esta partida como explicada?"
            abierto={accion === "explicar" && puedeP("marcar_explicada")}
            hrefCerrar={volver}
            accion={marcarPartidaExplicada}
            ocultos={ocultosP}
            textoBoton="Marcar"
            texto="Deja de contar como diferencia. La explicación queda en la partida y en la bitácora."
            motivo={motivoDe("partida_explicada")}
          />
          <DialogoDinero
            titulo={`¿Pedir la devolución de ${pesos(Math.abs(p.valor), d.rifa.moneda)}?`}
            abierto={accion === "pedir-devolucion" && puedeP("pedir_devolucion")}
            hrefCerrar={volver}
            accion={pedirDevolucionPartida}
            ocultos={{ ...ocultosP, usuario: p.usuario.id, valor: String(Math.abs(p.valor)) }}
            textoBoton="Pedir la devolución"
            texto={`Vuelve al mismo medio de pago de ${conPunto(p.usuario.alias)} Toda devolución pide dos aprobaciones en Finanzas y quien la pide no la aprueba.`}
            motivo={motivoDe("devolucion", { valorCodigo: p.tipo === "cobro_duplicado" ? "cobro_duplicado" : p.tipo === "pago_sin_boleto" ? "pago_sin_boleto" : "" })}
          />
          <DialogoDinero
            titulo="¿Abrir un caso con esta partida?"
            abierto={accion === "abrir-caso" && puedeP("abrir_caso")}
            hrefCerrar={volver}
            accion={abrirCasoPartida}
            ocultos={{ ...ocultosP, usuario: p.usuario.id }}
            textoBoton="Abrir el caso"
            texto="Queda en Reclamos y fraude, ligado a esta partida, para que lo resuelva Operaciones."
            motivo={motivoDe(LISTA_CASO[p.tipo], { etiquetaDetalle: "Qué pasó" })}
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
        titulo={`¿Pedir el saldo de ${pesos(d.falta, d.rifa.moneda)}?`}
        abierto={accion === "pedir-saldo" && presentar(d.acciones.pedirSaldo, c.yo, c.equipo).tipo === "boton"}
        hrefCerrar={volver}
        accion={pedirSaldoDerechos}
        ocultos={{ rifa: d.rifa.id }}
        textoBoton="Pedir el saldo"
        texto={`Le escribimos a ${d.rifa.rifador} con el valor que falta. La rifa sigue sin radicar hasta que pague.`}
        motivo={motivoDe("pedir_saldo_derechos", { valorCodigo: "pago_incompleto" })}
      />
      <DialogoDinero
        titulo="¿Verificar este pago?"
        abierto={accion === "verificar" && presentar(d.acciones.verificar, c.yo, c.equipo).tipo === "boton"}
        hrefCerrar={volver}
        accion={verificarPagoDerechos}
        ocultos={{ rifa: d.rifa.id }}
        textoBoton="Verificar"
        tono="aprobar"
        texto={`Los derechos de la ${d.rifa.id} quedan pagados completos y se giran el ${dia(d.proximoGiro)}.`}
        casilla={{ nombre: "comprobante", texto: "El comprobante coincide con el movimiento del banco." }}
      />
    </>
  );
}

// ───────────────────────────── Devoluciones ─────────────────────────────

const POR_HOJA = 8;

/** «37 compradores»: la lista completa, con buscador y de a ocho, dentro del diálogo. */
function DialogoCompradores({ d, c, abierto, volver }: { d: DetalleDevolucion; c: ContextoA7; abierto: boolean; volver: string }) {
  const q = (param(c.p, "comprador") ?? "").trim();
  const sinTilde = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const lista = q
    ? d.lista.filter((x) => sinTilde(`${x.usuario.nombre ?? ""} ${x.usuario.alias} ${x.boleto !== undefined ? boleto(x.boleto, d.rifa.boletos) : ""}`).includes(sinTilde(q)))
    : d.lista;
  const hojas = Math.max(1, Math.ceil(lista.length / POR_HOJA));
  const hoja = Math.min(hojas, Math.max(1, Math.floor(Number(param(c.p, "hoja") ?? 1)) || 1));
  const desde = (hoja - 1) * POR_HOJA;
  const ir = (n: number) => urlCon(RUTA, c.p, { accion: "compradores", hoja: n === 1 ? undefined : n });
  const cadaUno = new Set(d.lista.map((x) => x.valor)).size === 1 ? pesos(d.lista[0]?.valor ?? 0, d.rifa.moneda) : "lo que pagó";
  return (
    <Dialogo titulo={`${numero(d.lista.length)} compradores`} abierto={abierto} hrefCerrar={volver} ancho={600} detalle={`Cada uno recibe ${cadaUno} en el medio con el que pagó.`}>
      <div className="pn-dialogo__forma">
        <form role="search" action={RUTA} method="get">
          {Object.entries({ ...c.p, accion: "compradores" }).map(([k, v]) => {
            const s = Array.isArray(v) ? v[0] : v;
            return s && !["comprador", "hoja"].includes(k) ? <input key={k} type="hidden" name={k} value={s} /> : null;
          })}
          <span className="cl-entrada cl-entrada--buscar">
            <Icono nombre="buscar" tam={16} />
            <input name="comprador" type="search" placeholder="Nombre o boleto" aria-label="Buscar por nombre o boleto" defaultValue={q} />
          </span>
        </form>
        {lista.length === 0 ? (
          <p role="status">Nadie coincide con «{q}».</p>
        ) : (
          <TablaCompradores d={d} lista={lista.slice(desde, desde + POR_HOJA)} titulo="Compradores que reciben la devolución" />
        )}
        <nav className="cl-paginacion pn-hojas" aria-label="Páginas de compradores">
          <span>{lista.length === 0 ? "0 de 0" : `${numero(desde + 1)} a ${numero(Math.min(lista.length, desde + POR_HOJA))} de ${numero(lista.length)}`}</span>
          <span className="cl-fila">
            {hoja > 1 && (
              <EnlaceQuieto className="cl-btn-icono" href={ir(hoja - 1)} aria-label="Anterior">
                <Icono nombre="atras" />
              </EnlaceQuieto>
            )}
            {hoja < hojas && (
              <EnlaceQuieto className="cl-btn-icono" href={ir(hoja + 1)} aria-label="Siguiente">
                <Icono nombre="adelante" />
              </EnlaceQuieto>
            )}
          </span>
        </nav>
        <PieDialogo hrefCerrar={volver} cancelar="Cerrar" />
      </div>
    </Dialogo>
  );
}

export function DialogosDevolucion({ d, c, accion, volver }: { d: DetalleDevolucion; c: ContextoA7; accion?: string; volver: string }) {
  const varios = d.destinatarios > 1;
  const recibe = varios ? `${numero(d.destinatarios)} compradores reciben todo lo que pagaron` : `${d.primerDestinatario.nombre ?? d.primerDestinatario.alias} recibe ${pesos(d.valor, d.rifa.moneda)} en el medio con el que pagó`;
  return (
    <>
      <DialogoCompradores d={d} c={c} abierto={accion === "compradores"} volver={volver} />
      <DialogoDinero
        titulo={`¿Aprobar la devolución de ${pesos(d.valor, d.rifa.moneda)}?`}
        abierto={accion === "aprobar" && presentar(d.acciones.aprobar, c.yo, c.equipo).tipo === "boton"}
        hrefCerrar={volver}
        accion={aprobarDevolucion}
        ocultos={{ id: d.id }}
        textoBoton="Aprobar"
        tono="aprobar"
        texto={
          d.doble
            ? `Con tu aprobación se completan las dos. ${recibe}.${d.motivo.codigo === "rifa_suspendida" ? " Sus boletos quedan anulados." : ""}`
            : `Es la primera de las dos aprobaciones. Cuando otra persona dé la segunda, ${recibe}.`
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
        texto="No sale hasta que alguien la libere."
        motivo={motivoDe("retener_devolucion")}
      />
      <DialogoServidor
        titulo="¿Volver a enviar esta devolución?"
        detalle={`La pasarela no pudo entregarla. ${recibe} si esta vez sale bien.`}
        abierto={accion === "reintentar" && puedeReintentar(d, c)}
        hrefCerrar={volver}
        accion={reintentarDevolucion}
        ocultos={{ id: d.id }}
        textoBoton="Volver a enviar"
      />
    </>
  );
}

// ───────────────────────────── Contracargos ─────────────────────────────

function quePasaAlAceptar(d: DetalleContracargo): string {
  if (d.revision === "parcial_sin_numero") return ". Ningún boleto se anula: el banco no dijo cuál era.";
  return (d.boletos?.length ?? 1) > 1 ? ` y los boletos ${boletosDe(d)} quedan anulados.` : ` y el boleto ${boletosDe(d)} queda anulado.`;
}

export function DialogosContracargo({ d, c, accion, volver }: { d: DetalleContracargo; c: ContextoA7; accion?: string; volver: string }) {
  return (
    <>
      <DialogoDinero
        titulo="¿Responder con evidencia?"
        abierto={accion === "responder" && presentar(d.acciones.responder, c.yo, c.equipo).tipo === "boton"}
        hrefCerrar={volver}
        accion={responderContracargo}
        ocultos={{ id: d.id }}
        textoBoton={d.respuestaLlegaAlBanco ? "Enviar al banco" : "Guardar respuesta"}
        texto={
          d.respuestaLlegaAlBanco
            ? `Le enviamos al banco lo que marques. El banco decide; el plazo vence el ${dia(d.vence)}.`
            : `Guardamos lo que marques. Todavía no le llega al banco: falta conectar la pasarela de pagos. El plazo vence el ${dia(d.vence)}.`
        }
      >
        <fieldset className="pn-revision">
          <legend className="cl-oculto">Evidencia de la respuesta</legend>
          {d.evidencias.map((e) => (
            <label key={e.codigo} className={`cl-casilla${e.disponible ? "" : " is-deshabilitado"}`}>
              <input type="checkbox" name="evidencia" value={e.codigo} defaultChecked={e.disponible} disabled={!e.disponible} />
              <span className="cl-casilla__texto">{e.texto}</span>
            </label>
          ))}
        </fieldset>
      </DialogoDinero>
      <DialogoDinero
        titulo="¿Aceptar el contracargo?"
        abierto={accion === "aceptar" && presentar(d.acciones.aceptar, c.yo, c.equipo).tipo === "boton"}
        hrefCerrar={volver}
        accion={aceptarContracargo}
        ocultos={{ id: d.id }}
        textoBoton={d.revision === "parcial_sin_numero" ? "Aceptar" : "Aceptar y anular"}
        tono="rechazar"
        texto={`El banco le devuelve ${pesos(d.valor, d.rifa.moneda)} a ${d.usuario.alias} ${quePasaAlAceptar(d)} No se puede deshacer.`}
        motivo={motivoDe("aceptar_contracargo")}
      />
      <DialogoServidor
        titulo="¿Marcar como revisado?"
        detalle="No mueve dinero. Queda en la bitácora con tu nota."
        abierto={accion === "revisar" && !!d.revision && c.permisos.includes("finanzas.aprobar")}
        hrefCerrar={volver}
        accion={revisarContracargo}
        ocultos={{ id: d.id }}
        textoBoton="Marcar como revisado"
        campos={[{ nombre: "nota", tipo: "area", etiqueta: "Qué encontraste", minimo: 10, maximo: 500 }]}
      />
    </>
  );
}
