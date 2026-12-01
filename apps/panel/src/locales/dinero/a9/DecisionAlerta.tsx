"use client";
/**
 * A9 · alerta de fraude: «Decisión» (radios y casilla de pausar la entrega),
 * barra con el motivo y los diálogos «¿Bloquear la cuenta …?» y «¿Descartar la alerta?».
 * Lo sugerido por el asistente llega preseleccionado; nada se aplica sin que una
 * persona lo confirme. Los diálogos se abren por la URL (`?accion=bloquear|descartar`).
 * Campos que envía: `id`, `decision`, `cuenta`, `pausar` con `entrega` y el motivo (ver `decidirAlerta`).
 */
import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { EstadoAccion } from "@/acciones/comun";
import { MOTIVOS_DINERO, type DecisionAlerta as TDecision } from "@/datos/tipos/dinero";
import { Icono } from "@/locales/Icono";
import { DialogoDinero } from "../DialogoDinero";

type Accion = (previo: EstadoAccion, fd: FormData) => Promise<EstadoAccion>;

export interface CuentaDecision {
  id: string;
  alias: string;
}

/** Una opción de la decisión: «todas», «una:US-…» o «descartar». */
type Opcion = { valor: string; texto: ReactNode; decision: TDecision; cuenta?: string; ayuda?: string };

export function opcionesDecision(cuentas: CuentaDecision[], sugerida?: { decision: TDecision; cuenta?: string }): Opcion[] {
  const lista: Opcion[] = [];
  if (cuentas.length > 1) {
    lista.push({ valor: "todas", decision: "bloquear_todas", texto: cuentas.length === 2 ? "Bloquear las dos cuentas" : `Bloquear las ${cuentas.length} cuentas` });
  }
  const una = sugerida?.decision === "bloquear_una" && sugerida.cuenta ? cuentas.filter((c) => c.id === sugerida.cuenta) : cuentas;
  for (const c of una) {
    lista.push({ valor: `una:${c.id}`, decision: "bloquear_una", cuenta: c.id, texto: cuentas.length > 1 ? `Bloquear solo ${c.alias}` : `Bloquear la cuenta ${c.alias}` });
  }
  lista.push({ valor: "descartar", decision: "descartar", texto: "Descartar la alerta", ayuda: "Pide motivo." });
  return lista;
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
  reasignar,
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
  /** URL de cada diálogo (sin el motivo elegido). */
  hrefs: { bloquear: string; descartar: string };
  escalar?: string;
  reasignar?: string;
  decidirAlerta: Accion;
}) {
  const opciones = opcionesDecision(cuentas, sugerida);
  const [valor, setValor] = useState<string>(valorSugerido(sugerida) ?? opciones[0]?.valor ?? "descartar");
  const [pausar, setPausar] = useState(pausarSugerido);
  const elegida = opciones.find((o) => o.valor === valor) ?? opciones[opciones.length - 1];
  const descartar = elegida?.decision === "descartar";
  const lista = descartar ? MOTIVOS_DINERO.descartar_alerta : MOTIVOS_DINERO.bloquear_cuenta;
  const [motivos, setMotivos] = useState<{ bloquear: string; descartar: string }>({
    bloquear: MOTIVOS_DINERO.bloquear_cuenta[0]?.codigo ?? "",
    descartar: MOTIVOS_DINERO.descartar_alerta[0]?.codigo ?? "",
  });
  const motivo = descartar ? motivos.descartar : motivos.bloquear;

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

  return (
    <>
      <div className="cl-detalle__cuerpo">
        {antes}
        <section className="px-g2-seccion" aria-label="Decisión">
          <h3 className="cl-cuerpo-fuerte">Decisión</h3>
          <fieldset className="px-g2-opciones px-g2-revision">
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
            {entregaPausable && (
              <label className={`cl-casilla${descartar ? " is-deshabilitado" : ""}`}>
                <input type="checkbox" checked={pausar && !descartar} disabled={descartar} onChange={(e) => setPausar(e.target.checked)} />
                <span className="cl-casilla__texto">Además, pausar la entrega de {entregaPausable}</span>
              </label>
            )}
          </fieldset>
        </section>
        {despues}
      </div>

      <div className="cl-acciones">
        <div className="cl-campo px-g2-motivo">
          <label className="cl-campo__etiqueta" htmlFor={`a9-motivo-${id}`}>
            {descartar ? "Motivo para descartar (obligatorio)" : "Motivo del bloqueo (obligatorio)"}
          </label>
          <span className="cl-entrada">
            <select
              id={`a9-motivo-${id}`}
              value={motivo}
              onChange={(e) => setMotivos((m) => (descartar ? { ...m, descartar: e.target.value } : { ...m, bloquear: e.target.value }))}
            >
              {lista.map((o) => (
                <option key={o.codigo} value={o.codigo}>
                  {o.texto}
                </option>
              ))}
            </select>
            <Icono nombre="abajo" />
          </span>
        </div>
        <div className="px-g2-acciones-fila">
          <Link className="cl-btn" href={descartar ? hrefs.descartar : hrefs.bloquear} scroll={false}>
            Aplicar decisión
          </Link>
          {escalar && (
            <Link className="cl-btn cl-btn--secundario" href={escalar} scroll={false}>
              Escalar a Cumplimiento
            </Link>
          )}
        </div>
        {reasignar && (
          <Link className="px-g2-enlace" href={reasignar} scroll={false}>
            Reasignar
          </Link>
        )}
      </div>

      <DialogoDinero
        titulo={aBloquear.length > 1 ? `¿Bloquear las cuentas ${nombres}?` : `¿Bloquear la cuenta ${nombres}?`}
        abierto={dialogo === "bloquear"}
        hrefCerrar={hrefCerrar}
        accion={decidirAlerta}
        ocultos={ocultosBloqueo}
        textoBoton="Bloquear"
        texto={
          <>
            {aBloquear.length > 1
              ? "Las cuentas no podrán comprar, chatear ni reclamar premios. Sus boletos siguen a su nombre hasta que Finanzas decida. Pueden apelar en Sanciones."
              : "La cuenta no podrá comprar, chatear ni reclamar premios. Sus boletos siguen a su nombre hasta que Finanzas decida. El usuario puede apelar en Sanciones."}
            {pausar && entregaPausable ? (
              <>
                {" "}
                La entrega de <span className="cl-dato">{entregaPausable}</span> queda pausada.
              </>
            ) : null}
          </>
        }
        motivo={{ opciones: MOTIVOS_DINERO.bloquear_cuenta, valorCodigo: motivos.bloquear }}
      />
      <DialogoDinero
        titulo="¿Descartar la alerta?"
        abierto={dialogo === "descartar"}
        hrefCerrar={hrefCerrar}
        accion={decidirAlerta}
        ocultos={{ id, decision: "descartar" }}
        textoBoton="Descartar alerta"
        texto={`La alerta ${id} se cierra sin bloquear ninguna cuenta.`}
        motivo={{ opciones: MOTIVOS_DINERO.descartar_alerta, valorCodigo: motivos.descartar }}
      />
    </>
  );
}
