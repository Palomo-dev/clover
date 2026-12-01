"use client";
/**
 * A8 · «Documentos de la entrega»: miniaturas, lista de revisión que marca la
 * persona y declaración juramentada; y el diálogo «¿Cerrar esta entrega?»,
 * que avisa «Dejaste sin marcar: …» con lo que quedó sin marcar en la lista.
 * Las casillas viven aquí (estado del cliente) y viajan al cerrar como
 * `hay_<código>` y `revision_<código>` (ver `cerrarEntrega` en acciones/dinero.ts).
 */
import { useState, type ReactNode } from "react";
import type { EstadoAccion } from "@/acciones/comun";
import type { RevisionEntrega as TRevision } from "@/datos/tipos/dinero";
import { Icono } from "@/locales/Icono";
import { DialogoDinero } from "../DialogoDinero";
import { ConMono } from "./piezas";

export interface CierreEntrega {
  abierto: boolean;
  hrefCerrar: string;
  rifa: string;
  texto: ReactNode;
  accion: (previo: EstadoAccion, fd: FormData) => Promise<EstadoAccion>;
}

/** Códigos que quedaron sin marcar, en el orden de la lista. */
export function sinMarcar(revision: TRevision[], marcadas: Record<string, boolean>): TRevision[] {
  return revision.filter((r) => !marcadas[r.codigo]);
}

export function RevisionEntrega({
  documentos,
  declaracion,
  revision,
  cierre,
}: {
  documentos: ReactNode;
  declaracion?: ReactNode;
  revision: TRevision[];
  /** Solo si la persona puede cerrar esta entrega; si no, la lista se ve pero no se marca. */
  cierre: CierreEntrega | null;
}) {
  const [marcadas, setMarcadas] = useState<Record<string, boolean>>(() => Object.fromEntries(revision.map((r) => [r.codigo, r.marcado])));
  const faltan = sinMarcar(revision, marcadas);
  const ocultos: Record<string, string> = cierre ? { rifa: cierre.rifa } : {};
  for (const r of revision) {
    ocultos[`hay_${r.codigo}`] = "1";
    if (marcadas[r.codigo]) ocultos[`revision_${r.codigo}`] = "on";
  }

  return (
    <section className="px-g2-seccion" aria-label="Documentos de la entrega">
      <h3 className="cl-cuerpo-fuerte">Documentos de la entrega</h3>
      {documentos}
      {revision.length > 0 && (
        <fieldset className="px-g2-opciones px-g2-revision">
          <legend className="cl-oculto">Lista de revisión</legend>
          {revision.map((r) => (
            <label key={r.codigo} className={`cl-casilla${cierre ? "" : " is-deshabilitado"}`}>
              <input
                type="checkbox"
                checked={!!marcadas[r.codigo]}
                disabled={!cierre}
                onChange={(e) => setMarcadas((m) => ({ ...m, [r.codigo]: e.target.checked }))}
              />
              <span className="cl-casilla__texto">
                <ConMono texto={r.texto} />
              </span>
            </label>
          ))}
        </fieldset>
      )}
      {declaracion}
      {cierre && (
        <DialogoDinero
          titulo="¿Cerrar esta entrega?"
          abierto={cierre.abierto}
          hrefCerrar={cierre.hrefCerrar}
          accion={cierre.accion}
          ocultos={ocultos}
          textoBoton="Cerrar entrega"
          texto={cierre.texto}
          casilla={{ nombre: "revisado", texto: "Revisé el acta, la declaración juramentada y la foto." }}
        >
          {faltan.length > 0 && (
            <div className="cl-aviso cl-aviso--alerta" role="note">
              <Icono nombre="alerta" />
              <p>
                Dejaste sin marcar: <b>{faltan.map((r) => r.texto).join("; ")}.</b> Puedes cerrar igual si lo revisaste por otro medio.
              </p>
            </div>
          )}
        </DialogoDinero>
      )}
    </section>
  );
}
