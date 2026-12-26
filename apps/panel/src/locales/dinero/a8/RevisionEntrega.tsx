"use client";
/**
 * A8 · la lista de revisión que marca la persona y el diálogo «¿Cerrar esta entrega?»,
 * que avisa «Dejaste sin marcar: …» con lo que quedó sin marcar en la lista.
 * Las casillas viven aquí (estado del cliente) y viajan al cerrar como
 * `hay_<código>` y `revision_<código>` (ver `cerrarEntrega` en acciones/dinero.ts).
 */
import { useState, type ReactNode } from "react";
import { SeccionDetalle } from "@clover/ui-web";
import type { EstadoAccion } from "@/acciones/comun";
import type { RevisionEntrega as TRevision } from "@/datos/tipos/dinero";
import { DialogoDinero } from "../DialogoDinero";
import { Nota } from "../piezas";

export interface CierreEntrega {
  abierto: boolean;
  hrefCerrar: string;
  rifa: string;
  premio?: string;
  texto: ReactNode;
  accion: (previo: EstadoAccion, fd: FormData) => Promise<EstadoAccion>;
}

/** Códigos que quedaron sin marcar, en el orden de la lista. */
export function sinMarcar(revision: TRevision[], marcadas: Record<string, boolean>): TRevision[] {
  return revision.filter((r) => !marcadas[r.codigo]);
}

const minuscula = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export function RevisionEntrega({
  revision,
  cierre,
}: {
  revision: TRevision[];
  /** Solo si la persona puede cerrar esta entrega; si no, la lista se ve pero no se marca. */
  cierre: CierreEntrega | null;
}) {
  const [marcadas, setMarcadas] = useState<Record<string, boolean>>(() => Object.fromEntries(revision.map((r) => [r.codigo, r.marcado])));
  const faltan = sinMarcar(revision, marcadas);
  const ocultos: Record<string, string> = cierre ? { rifa: cierre.rifa, ...(cierre.premio ? { premio: cierre.premio } : {}) } : {};
  for (const r of revision) {
    ocultos[`hay_${r.codigo}`] = "1";
    if (marcadas[r.codigo]) ocultos[`revision_${r.codigo}`] = "on";
  }

  return (
    <>
      {revision.length > 0 && (
        <SeccionDetalle titulo="Lista de revisión" accion={<span className="pn-tenue">{`${revision.length - faltan.length} de ${revision.length}`}</span>}>
          <fieldset className="pn-revision">
            <legend className="cl-oculto">Lista de revisión</legend>
            {revision.map((r) => (
              <label key={r.codigo} className={`cl-casilla${cierre ? "" : " is-deshabilitado"}`}>
                <input
                  type="checkbox"
                  checked={!!marcadas[r.codigo]}
                  disabled={!cierre}
                  onChange={(e) => setMarcadas((m) => ({ ...m, [r.codigo]: e.target.checked }))}
                />
                <span className="cl-casilla__texto">{r.texto}</span>
              </label>
            ))}
          </fieldset>
        </SeccionDetalle>
      )}
      {cierre && (
        <DialogoDinero
          titulo="¿Cerrar esta entrega?"
          abierto={cierre.abierto}
          hrefCerrar={cierre.hrefCerrar}
          accion={cierre.accion}
          ocultos={ocultos}
          textoBoton="Cerrar la entrega"
          tono="aprobar"
          texto={cierre.texto}
          casilla={{ nombre: "revisado", texto: "Revisé el acta, la declaración juramentada y la foto." }}
        >
          {faltan.length > 0 && (
            <Nota>
              Dejaste sin marcar: {faltan.map((r) => minuscula(r.texto)).join("; ")}. Puedes cerrar si lo revisaste por otro medio.
            </Nota>
          )}
        </DialogoDinero>
      )}
    </>
  );
}
