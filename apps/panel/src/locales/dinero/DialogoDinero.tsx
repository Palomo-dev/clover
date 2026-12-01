"use client";
/**
 * Diálogo de una acción del grupo «Dinero y control» (A7–A11): formulario con
 * `useActionState` dentro de `Dialogo` (foco atrapado, Escape, vuelve a `hrefCerrar`).
 * - `texto`: qué va a pasar, en una o dos frases (COMUN §7).
 * - `motivo`: `CampoMotivo` con la lista de `MOTIVOS_DINERO`.
 * - `casilla`: casilla obligatoria («Revisé el desglose y la cuenta de destino.»).
 * - `children`: contenido propio entre el texto y el motivo (resumen, lista, aviso).
 * Los errores del repositorio salen con role="alert"; el de la casilla, junto a ella.
 */
import { useActionState, useId, type ReactNode } from "react";
import type { OpcionMotivo } from "@/datos/tipos/comun";
import type { EstadoAccion } from "@/acciones/comun";
import { CampoMotivo } from "@/locales/CampoMotivo";
import { BotonCancelar, Dialogo } from "@/locales/Dialogo";

const INICIAL: EstadoAccion = {};

export interface MotivoDinero {
  opciones: OpcionMotivo[];
  etiquetaLista?: string;
  etiquetaDetalle?: string;
  ayuda?: string;
  valorCodigo?: string;
  valorDetalle?: string;
  /** Aprobaciones: el comentario es opcional (g2 §6, «Agrega un comentario (opcional)»). */
  detalleOpcional?: boolean;
  filas?: number;
}

export function DialogoDinero({
  titulo,
  abierto,
  hrefCerrar,
  accion,
  ocultos,
  textoBoton,
  texto,
  motivo,
  casilla,
  ancho = false,
  children,
  despues,
}: {
  titulo: string;
  abierto: boolean;
  hrefCerrar: string;
  accion: (previo: EstadoAccion, fd: FormData) => Promise<EstadoAccion>;
  ocultos: Record<string, string>;
  textoBoton: string;
  texto?: ReactNode;
  motivo?: MotivoDinero;
  casilla?: { nombre: string; texto: string; marcada?: boolean };
  ancho?: boolean;
  children?: ReactNode;
  despues?: ReactNode;
}) {
  const [estado, enviar, enviando] = useActionState(accion, INICIAL);
  const idCasilla = useId();
  const errorMotivo = motivo ? estado.campos?.motivo_detalle : undefined;
  const errorCasilla = casilla ? estado.campos?.[casilla.nombre] : undefined;
  const errorGeneral = estado.ok === false && !errorMotivo && !errorCasilla ? estado.mensaje : undefined;
  return (
    <Dialogo titulo={titulo} abierto={abierto} hrefCerrar={hrefCerrar} ancho={ancho}>
      <form action={enviar} className="px-formulario-dialogo" noValidate>
        <input type="hidden" name="volver" value={hrefCerrar} />
        {Object.entries(ocultos).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        {texto && <p className="cl-cuerpo cl-texto-2">{texto}</p>}
        {children}
        {motivo && (
          <CampoMotivo
            id="dlg-dinero-motivo"
            opciones={motivo.opciones}
            {...(motivo.etiquetaLista ? { etiquetaLista: motivo.etiquetaLista } : {})}
            {...(motivo.etiquetaDetalle ? { etiquetaDetalle: motivo.etiquetaDetalle } : {})}
            {...(motivo.ayuda ? { ayuda: motivo.ayuda } : {})}
            {...(motivo.valorCodigo ? { valorCodigo: motivo.valorCodigo } : {})}
            {...(motivo.valorDetalle ? { valorDetalle: motivo.valorDetalle } : {})}
            {...(motivo.filas ? { filas: motivo.filas } : {})}
            detalleOpcional={motivo.detalleOpcional ?? false}
            {...(errorMotivo ? { error: errorMotivo } : {})}
          />
        )}
        {casilla && (
          <div className={`cl-campo${errorCasilla ? " is-error" : ""}`}>
            <label className="cl-casilla" htmlFor={idCasilla}>
              <input
                id={idCasilla}
                type="checkbox"
                name={casilla.nombre}
                defaultChecked={casilla.marcada}
                aria-invalid={errorCasilla ? true : undefined}
                aria-describedby={errorCasilla ? `${idCasilla}-error` : undefined}
              />
              <span>{casilla.texto}</span>
            </label>
            {errorCasilla && (
              <p className="cl-campo__error" id={`${idCasilla}-error`} role="alert">
                {errorCasilla}
              </p>
            )}
          </div>
        )}
        {despues}
        {errorGeneral && (
          <p className="cl-campo__error" role="alert">
            {errorGeneral}
          </p>
        )}
        <div className="px-dialogo__botones">
          <BotonCancelar hrefCerrar={hrefCerrar} />
          <button type="submit" className="cl-btn" disabled={enviando} aria-busy={enviando}>
            {enviando ? "Guardando…" : textoBoton}
          </button>
        </div>
      </form>
    </Dialogo>
  );
}
