"use client";
/**
 * Diálogo de una acción: un formulario con `useActionState` dentro de `Dialogo` (foco
 * atrapado, Escape). Campos ocultos con el id y la URL de vuelta; motivo con `CampoMotivo`
 * y casilla obligatoria si la acción los pide; errores con role="alert", junto a su campo.
 */
import { conservar } from "@/locales/envio";
import { ErroresDelDialogo, useErrores } from "@/locales/errores";
import { useActionState, useId, type ReactNode } from "react";
import type { OpcionMotivo } from "@/datos/tipos/comun";
import type { EstadoAccion } from "@/acciones/comun";
import { CampoMotivo } from "@/locales/CampoMotivo";
import { Dialogo, PieDialogo, type TonoBoton } from "@/locales/Dialogo";

const ESTADO_INICIAL: EstadoAccion = {};

export interface MotivoDialogo {
  opciones: OpcionMotivo[];
  etiquetaLista?: string;
  etiquetaDetalle?: string;
  ayuda?: string;
  minimo?: number;
  detalleOpcional?: boolean;
  valorCodigo?: string;
  valorDetalle?: string;
  filas?: number;
}

export function DialogoAccion({
  titulo,
  abierto,
  hrefCerrar,
  accion,
  ocultos,
  textoBoton,
  tono = "negro",
  detalle,
  ancho,
  motivo,
  casilla,
  campos = [],
  children,
  despues,
}: {
  titulo: string;
  abierto: boolean;
  hrefCerrar: string;
  accion: (previo: EstadoAccion, fd: FormData) => Promise<EstadoAccion>;
  ocultos: Record<string, string>;
  textoBoton: string;
  /** «rechazar» en rojo, «aprobar» en Trébol; el resto en negro. */
  tono?: TonoBoton;
  /** Una frase bajo el título: qué pasa al confirmar. */
  detalle?: ReactNode;
  ancho?: number;
  motivo?: MotivoDialogo;
  /** Casilla obligatoria: «Revisé el desglose y la cuenta de destino.» */
  casilla?: { nombre: string; texto: string; marcada?: boolean };
  /** Los campos que van en `children` y muestran su propio error (`CamposDialogo`). */
  campos?: string[];
  children?: ReactNode;
  despues?: ReactNode;
}) {
  const [estado, enviar, enviando] = useActionState(accion, ESTADO_INICIAL);
  const errores = useErrores(estado, [...campos, ...(motivo ? ["motivo_detalle"] : []), ...(casilla ? [casilla.nombre] : [])]);
  const errorMotivo = errores.de("motivo_detalle");
  const idCasilla = useId();
  const errorCasilla = casilla ? errores.de(casilla.nombre) : undefined;
  return (
    <Dialogo titulo={titulo} abierto={abierto} hrefCerrar={hrefCerrar} {...(detalle ? { detalle } : {})} {...(ancho ? { ancho } : {})}>
      <form action={enviar} onSubmit={conservar(enviar)} onChange={errores.alCambiar} className="pn-dialogo__forma" noValidate>
        <input type="hidden" name="volver" value={hrefCerrar} />
        {Object.entries(ocultos).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <ErroresDelDialogo value={errores.de}>{children}</ErroresDelDialogo>
        {motivo && (
          <CampoMotivo
            id="dlg-motivo"
            opciones={motivo.opciones}
            {...(motivo.etiquetaLista ? { etiquetaLista: motivo.etiquetaLista } : {})}
            {...(motivo.etiquetaDetalle ? { etiquetaDetalle: motivo.etiquetaDetalle } : {})}
            {...(motivo.ayuda ? { ayuda: motivo.ayuda } : {})}
            {...(motivo.minimo ? { minimo: motivo.minimo } : {})}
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
              <span className="cl-casilla__texto">{casilla.texto}</span>
            </label>
            {errorCasilla && (
              <p className="cl-campo__error" id={`${idCasilla}-error`} role="alert">
                {errorCasilla}
              </p>
            )}
          </div>
        )}
        {despues}
        {errores.general && (
          <p className="cl-campo__error" role="alert">
            {errores.general}
          </p>
        )}
        <PieDialogo hrefCerrar={hrefCerrar} texto={textoBoton} tono={tono} enviando={enviando} />
      </form>
    </Dialogo>
  );
}
