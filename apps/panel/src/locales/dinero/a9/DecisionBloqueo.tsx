"use client";
/**
 * A9 · bloqueo en un chat: «Decisión» con casillas (mantener o levantar el
 * bloqueo, escribir al ganador con el texto precargado, proponer advertencia al
 * rifador), barra y diálogos «¿Resolver el bloqueo?» y «¿Levantar el bloqueo?»
 * (este pide motivo). Se abren por la URL (`?accion=resolver|levantar`).
 * Campos que envía: `id`, casillas `levantar`, `escribir` (con `mensaje`) y `advertencia` (ver `resolverBloqueoChat`).
 */
import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { EstadoAccion } from "@/acciones/comun";
import { MOTIVOS_DINERO } from "@/datos/tipos/dinero";
import { DialogoDinero } from "../DialogoDinero";

type Accion = (previo: EstadoAccion, fd: FormData) => Promise<EstadoAccion>;

export function DecisionBloqueo({
  id,
  dato,
  destinatario,
  rifa,
  mensajeSugerido,
  bloqueoVigente,
  antes,
  despues,
  accion,
  hrefCerrar,
  hrefs,
  escalar,
  resolverBloqueoChat,
}: {
  id: string;
  dato: "enlace_pago" | "telefono";
  /** Alias del ganador o comprador que recibe el mensaje. */
  destinatario?: string;
  rifa?: string;
  mensajeSugerido: string;
  bloqueoVigente: boolean;
  antes: ReactNode;
  despues: ReactNode;
  accion?: string;
  hrefCerrar: string;
  hrefs: { resolver: string; levantar: string };
  escalar?: string;
  resolverBloqueoChat: Accion;
}) {
  const [levantar, setLevantar] = useState(!bloqueoVigente);
  const [escribir, setEscribir] = useState(!!destinatario);
  const [mensaje, setMensaje] = useState(mensajeSugerido);
  const [advertencia, setAdvertencia] = useState(true);
  const que = dato === "telefono" ? "El teléfono" : "El enlace de pago";

  const efectivaLevantar = accion === "levantar" || (accion === "resolver" && levantar);
  const ocultos: Record<string, string> = { id };
  if (efectivaLevantar) ocultos.levantar = "on";
  if (escribir && destinatario) {
    ocultos.escribir = "on";
    ocultos.mensaje = mensaje;
  }
  if (advertencia) ocultos.advertencia = "on";

  const resumen: string[] = [efectivaLevantar ? `${que} deja de estar bloqueado en el chat${rifa ? ` de ${rifa}` : ""}.` : `${que} sigue bloqueado.`];
  if (escribir && destinatario) resumen.push(`Le escribimos a ${destinatario} con tu mensaje.`);
  if (advertencia) resumen.push("La advertencia al rifador queda propuesta en Sanciones; allá se decide.");
  resumen.push("El caso queda cerrado.");

  return (
    <>
      <div className="cl-detalle__cuerpo">
        {antes}
        <section className="px-g2-seccion" aria-label="Decisión">
          <h3 className="cl-cuerpo-fuerte">Decisión</h3>
          <div className="px-g2-opciones">
            <label className="cl-casilla">
              <input type="checkbox" checked={!levantar} onChange={(e) => setLevantar(!e.target.checked)} />
              <span className="cl-casilla__texto">Mantener el bloqueo</span>
            </label>
            {destinatario && (
              <label className="cl-casilla">
                <input type="checkbox" checked={escribir} onChange={(e) => setEscribir(e.target.checked)} />
                <span className="cl-casilla__texto">Escribir al ganador</span>
              </label>
            )}
          </div>
          {destinatario && escribir && (
            <div className="cl-campo">
              <label className="cl-campo__etiqueta" htmlFor={`a9-mensaje-${id}`}>
                Mensaje para {destinatario}
              </label>
              <span className="cl-entrada">
                <textarea id={`a9-mensaje-${id}`} rows={4} value={mensaje} maxLength={1000} onChange={(e) => setMensaje(e.target.value)} />
              </span>
            </div>
          )}
          <div className="px-g2-opciones">
            <label className="cl-casilla">
              <input type="checkbox" checked={advertencia} onChange={(e) => setAdvertencia(e.target.checked)} />
              <span className="cl-casilla__texto">
                Proponer advertencia al rifador<small>Va a Sanciones; allá se decide.</small>
              </span>
            </label>
            <label className="cl-casilla">
              <input type="checkbox" checked={levantar} onChange={(e) => setLevantar(e.target.checked)} />
              <span className="cl-casilla__texto">
                Levantar el bloqueo<small>Pide motivo.</small>
              </span>
            </label>
          </div>
        </section>
        {despues}
      </div>

      <div className="cl-acciones">
        <div className="px-g2-acciones-fila">
          <Link className="cl-btn" href={levantar ? hrefs.levantar : hrefs.resolver} scroll={false}>
            Resolver bloqueo
          </Link>
          {escalar && (
            <Link className="cl-btn cl-btn--secundario" href={escalar} scroll={false}>
              Escalar a Cumplimiento
            </Link>
          )}
        </div>
      </div>

      {efectivaLevantar ? (
        <DialogoDinero
          titulo="¿Levantar el bloqueo?"
          abierto
          hrefCerrar={hrefCerrar}
          accion={resolverBloqueoChat}
          ocultos={ocultos}
          textoBoton="Levantar bloqueo"
          texto={resumen.join(" ")}
          motivo={{ opciones: MOTIVOS_DINERO.levantar_bloqueo_chat }}
        />
      ) : (
        <DialogoDinero
          titulo="¿Resolver el bloqueo?"
          abierto={accion === "resolver"}
          hrefCerrar={hrefCerrar}
          accion={resolverBloqueoChat}
          ocultos={ocultos}
          textoBoton="Resolver bloqueo"
          texto={resumen.join(" ")}
        />
      )}
    </>
  );
}
