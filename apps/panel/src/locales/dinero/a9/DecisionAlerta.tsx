"use client";
/**
 * A9 · alerta de fraude: «Qué hacemos» (a quién se bloquea y si se pausa la entrega), la barra
 * y los diálogos «¿Bloquear la cuenta …?» y «¿Descartar la alerta?», cada uno con su motivo.
 * Lo que sugiere el asistente llega elegido; nada se aplica sin que una persona lo confirme.
 * Los diálogos se abren por la URL (`?accion=bloquear|descartar`).
 * Campos que envía: `id`, `decision`, `cuenta`, `pausar` con `entrega` y el motivo (ver `decidirAlerta`).
 */
import { useState, type ReactNode } from "react";
import { SeccionDetalle } from "@clover/ui-web";
import type { EstadoAccion } from "@/acciones/comun";
import { MOTIVOS_DINERO, type DecisionAlerta as TDecision } from "@/datos/tipos/dinero";
import { BarraDecision, BotonEnlace } from "@/locales/marco";
import { DialogoDinero } from "../DialogoDinero";
import { Nota } from "../piezas";

type Accion = (previo: EstadoAccion, fd: FormData) => Promise<EstadoAccion>;

export interface CuentaDecision {
  id: string;
  alias: string;
}

/** Una opción de la decisión: «todas», «una:US-…» o «descartar». */
type Opcion = { valor: string; texto: string; decision: TDecision; cuenta?: string; ayuda?: string };

/** Lo sugerido va primero. Si se sugiere bloquear una sola cuenta, las demás no se ofrecen por separado. */
export function opcionesDecision(cuentas: CuentaDecision[], sugerida?: { decision: TDecision; cuenta?: string }): Opcion[] {
  const soloUna = sugerida?.decision === "bloquear_una" && sugerida.cuenta;
  const una: Opcion[] = (soloUna ? cuentas.filter((c) => c.id === soloUna) : cuentas).map((c) => ({
    valor: `una:${c.id}`,
    decision: "bloquear_una",
    cuenta: c.id,
    texto: cuentas.length > 1 ? `Bloquear solo ${c.alias}` : `Bloquear la cuenta ${c.alias}`,
  }));
  const todas: Opcion[] =
    cuentas.length > 1
      ? [{ valor: "todas", decision: "bloquear_todas", texto: cuentas.length === 2 ? "Bloquear las dos cuentas" : `Bloquear las ${cuentas.length} cuentas` }]
      : [];
  return [...(soloUna ? [...una, ...todas] : [...todas, ...una]), { valor: "descartar", decision: "descartar", texto: "Descartar la alerta", ayuda: "Pide motivo" }];
}

function valorSugerido(sugerida?: { decision: TDecision; cuenta?: string }): string | undefined {
  if (!sugerida) return undefined;
  if (sugerida.decision === "bloquear_todas") return "todas";
  if (sugerida.decision === "bloquear_una" && sugerida.cuenta) return `una:${sugerida.cuenta}`;
  return sugerida.decision === "descartar" ? "descartar" : undefined;
}

export function DecisionAlerta({
  id,
  cuentas,
  sugerida,
  entregaPausable,
  pausarSugerido,
  antes,
  despues,
  accion,
  hrefCerrar,
  hrefs,
  escalar,
  responsable,
  decidirAlerta,
}: {
  id: string;
  /** Cuentas que todavía no están bloqueadas. */
  cuentas: CuentaDecision[];
  sugerida?: { decision: TDecision; cuenta?: string };
  entregaPausable?: string;
  pausarSugerido: boolean;
  antes: ReactNode;
  despues: ReactNode;
  accion?: string;
  hrefCerrar: string;
  /** URL de cada diálogo. */
  hrefs: { bloquear: string; descartar: string };
  escalar?: string;
  /** A la izquierda de la barra: quién la tiene y «Reasignar». */
  responsable?: ReactNode;
  decidirAlerta: Accion;
}) {
  const opciones = opcionesDecision(cuentas, sugerida);
  const [valor, setValor] = useState<string>(valorSugerido(sugerida) ?? opciones[0]?.valor ?? "descartar");
  const [pausar, setPausar] = useState(pausarSugerido);
  const elegida = opciones.find((o) => o.valor === valor) ?? opciones[opciones.length - 1];
  const descartar = elegida?.decision === "descartar";

  // Diálogo por la URL: «descartar» manda; «bloquear» usa la cuenta elegida (o la primera opción de bloqueo).
  const bloqueo = descartar ? opciones.find((o) => o.decision !== "descartar") : elegida;
  const dialogo = accion === "descartar" ? "descartar" : accion === "bloquear" && bloqueo ? "bloquear" : null;
  const aBloquear = bloqueo?.decision === "bloquear_todas" ? cuentas : cuentas.filter((c) => c.id === bloqueo?.cuenta);
  const ocultosBloqueo: Record<string, string> = { id, decision: bloqueo?.decision ?? "" };
  if (bloqueo?.cuenta) ocultosBloqueo.cuenta = bloqueo.cuenta;
  if (pausar && entregaPausable) {
    ocultosBloqueo.pausar = "on";
    ocultosBloqueo.entrega = entregaPausable;
  }
  const nombres = aBloquear.map((c) => c.alias).join(" y ");
  const varias = aBloquear.length > 1;

  return (
    <>
      {antes}
      <SeccionDetalle titulo="Qué hacemos">
        <fieldset className="pn-revision">
          <legend className="cl-oculto">Elige qué se hace con la alerta</legend>
          {opciones.map((o) => (
            <label key={o.valor} className="cl-casilla">
              <input type="radio" name={`decision-${id}`} value={o.valor} checked={valor === o.valor} onChange={() => setValor(o.valor)} />
              <span className="cl-casilla__texto">
                {o.texto}
                {o.ayuda && <small>{o.ayuda}</small>}
              </span>
            </label>
          ))}
        </fieldset>
        {entregaPausable && (
          <div className="pn-revision">
            <label className={`cl-casilla${descartar ? " is-deshabilitado" : ""}`}>
              <input type="checkbox" checked={pausar && !descartar} disabled={descartar} onChange={(e) => setPausar(e.target.checked)} />
              <span className="cl-casilla__texto">Además, pausar la entrega de la {entregaPausable}</span>
            </label>
          </div>
        )}
      </SeccionDetalle>
      {despues}

      <BarraDecision responsable={responsable}>
        {escalar && <BotonEnlace href={escalar}>Escalar a Cumplimiento</BotonEnlace>}
        <BotonEnlace tono="negro" href={descartar ? hrefs.descartar : hrefs.bloquear}>
          Aplicar la decisión
        </BotonEnlace>
      </BarraDecision>

      <DialogoDinero
        titulo={varias ? `¿Bloquear las cuentas ${nombres}?` : `¿Bloquear la cuenta ${nombres}?`}
        abierto={dialogo === "bloquear"}
        hrefCerrar={hrefCerrar}
        accion={decidirAlerta}
        ocultos={ocultosBloqueo}
        textoBoton="Bloquear"
        tono="rechazar"
        texto={
          varias
            ? "No podrán comprar, chatear ni reclamar premios. Sus boletos siguen a su nombre hasta que Finanzas decida. Pueden apelar."
            : "No podrá comprar, chatear ni reclamar premios. Sus boletos siguen a su nombre hasta que Finanzas decida. Puede apelar."
        }
        motivo={{ opciones: MOTIVOS_DINERO.bloquear_cuenta }}
      >
        {pausar && entregaPausable && <Nota icono="pausa">También queda en pausa la entrega de la {entregaPausable}.</Nota>}
      </DialogoDinero>
      <DialogoDinero
        titulo="¿Descartar la alerta?"
        abierto={dialogo === "descartar"}
        hrefCerrar={hrefCerrar}
        accion={decidirAlerta}
        ocultos={{ id, decision: "descartar" }}
        textoBoton="Descartar"
        texto="No se bloquea ninguna cuenta. El asistente aprende de tu motivo."
        motivo={{ opciones: MOTIVOS_DINERO.descartar_alerta }}
      />
    </>
  );
}
