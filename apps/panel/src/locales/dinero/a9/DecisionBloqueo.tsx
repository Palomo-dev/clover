"use client";
/**
 * A9 · bloqueo en un chat: «Qué hacemos» (mantener o levantar el bloqueo, escribirle a quien ganó
 * con el texto ya puesto, proponer una advertencia al rifador), la barra y los diálogos
 * «¿Resolver el bloqueo?» y «¿Levantar el bloqueo?» (este pide motivo). Se abren por la URL
 * (`?accion=resolver|levantar`).
 * Campos que envía: `id`, casillas `levantar`, `escribir` (con `mensaje`) y `advertencia` (ver `resolverBloqueoChat`).
 */
import { useState, type ReactNode } from "react";
import { SeccionDetalle } from "@clover/ui-web";
import type { EstadoAccion } from "@/acciones/comun";
import { MOTIVOS_DINERO } from "@/datos/tipos/dinero";
import { BarraDecision, BotonEnlace, EnlaceTexto } from "@/locales/marco";
import { DialogoDinero } from "../DialogoDinero";
import { enumerar } from "../a8/util";

const PENDIENTES = "/sanciones?pestana=pendientes";

type Accion = (previo: EstadoAccion, fd: FormData) => Promise<EstadoAccion>;

export function DecisionBloqueo({
  id,
  dato,
  destinatario,
  mensajeSugerido,
  bloqueoVigente,
  antes,
  despues,
  accion,
  hrefCerrar,
  hrefs,
  escalar,
  responsable,
  resolverBloqueoChat,
}: {
  id: string;
  dato: "enlace_pago" | "telefono";
  /** Quien recibe el mensaje, y si ganó o compró. */
  destinatario?: { nombre: string; papel: "ganador" | "comprador" };
  mensajeSugerido: string;
  bloqueoVigente: boolean;
  antes: ReactNode;
  despues: ReactNode;
  accion?: string;
  hrefCerrar: string;
  hrefs: { resolver: string; levantar: string };
  escalar?: string;
  /** A la izquierda de la barra: quién lo tiene y «Reasignar». */
  responsable?: ReactNode;
  resolverBloqueoChat: Accion;
}) {
  const [levantar, setLevantar] = useState(!bloqueoVigente);
  const [escribir, setEscribir] = useState(!!destinatario);
  const [mensaje, setMensaje] = useState(mensajeSugerido);
  const [advertencia, setAdvertencia] = useState(true);
  const que = dato === "telefono" ? "El teléfono" : "El enlace";
  const quien = destinatario?.papel ?? "comprador";

  const efectivaLevantar = accion === "levantar" || (accion === "resolver" && levantar);
  const ocultos: Record<string, string> = { id };
  if (efectivaLevantar) ocultos.levantar = "on";
  if (escribir && destinatario) {
    ocultos.escribir = "on";
    ocultos.mensaje = mensaje;
  }
  if (advertencia) ocultos.advertencia = "on";

  // «El enlace sigue bloqueado, le escribimos a Juan Carlos y la advertencia al rifador espera a otra persona en Sanciones.»
  const consecuencias = [
    ...(escribir && destinatario && mensaje.trim() ? [`le escribimos a ${destinatario.nombre}`] : []),
    ...(advertencia ? ["la advertencia al rifador espera a otra persona en Sanciones"] : []),
  ];
  const comun = { hrefCerrar, accion: resolverBloqueoChat, ocultos };

  return (
    <>
      {antes}
      <SeccionDetalle titulo="Qué hacemos">
        <div className="pn-revision">
          <label className="cl-casilla">
            <input type="checkbox" checked={!levantar} onChange={(e) => setLevantar(!e.target.checked)} />
            <span className="cl-casilla__texto">Mantener el bloqueo</span>
          </label>
          {destinatario && (
            <label className="cl-casilla">
              <input type="checkbox" checked={escribir} onChange={(e) => setEscribir(e.target.checked)} />
              <span className="cl-casilla__texto">Escribirle al {quien}</span>
            </label>
          )}
          {destinatario && escribir && (
            <div className="cl-campo">
              <span className="cl-entrada">
                <textarea
                  id={`a9-mensaje-${id}`}
                  aria-label={`Mensaje para ${destinatario.nombre}`}
                  rows={3}
                  value={mensaje}
                  maxLength={1000}
                  onChange={(e) => setMensaje(e.target.value)}
                />
              </span>
            </div>
          )}
          <label className="cl-casilla">
            <input type="checkbox" checked={advertencia} onChange={(e) => setAdvertencia(e.target.checked)} />
            <span className="cl-casilla__texto">
              Proponer una advertencia al rifador
              <small>
                Otra persona la aprueba en <EnlaceTexto href={PENDIENTES}>Sanciones, Pendientes</EnlaceTexto>
              </small>
            </span>
          </label>
          <label className="cl-casilla">
            <input type="checkbox" checked={levantar} onChange={(e) => setLevantar(e.target.checked)} />
            <span className="cl-casilla__texto">
              Levantar el bloqueo<small>Pide motivo</small>
            </span>
          </label>
        </div>
      </SeccionDetalle>
      {despues}

      <BarraDecision responsable={responsable}>
        {escalar && <BotonEnlace href={escalar}>Escalar a Cumplimiento</BotonEnlace>}
        <BotonEnlace tono="negro" href={levantar ? hrefs.levantar : hrefs.resolver}>
          Resolver
        </BotonEnlace>
      </BarraDecision>

      {efectivaLevantar ? (
        <DialogoDinero
          {...comun}
          titulo="¿Levantar el bloqueo?"
          abierto
          textoBoton="Levantar"
          texto={`El ${quien} podrá ver el dato. Hazlo solo si es legítimo, como la línea de garantía del fabricante.${consecuencias.length > 0 ? ` Además, ${enumerar(consecuencias)}.` : ""}`}
          motivo={{ opciones: MOTIVOS_DINERO.levantar_bloqueo_chat }}
        />
      ) : (
        <DialogoDinero
          {...comun}
          titulo="¿Resolver el bloqueo?"
          abierto={accion === "resolver"}
          textoBoton="Resolver"
          ancho={460}
          texto={`${enumerar([`${que} sigue bloqueado`, ...consecuencias])}. El caso queda cerrado.`}
        />
      )}
    </>
  );
}
