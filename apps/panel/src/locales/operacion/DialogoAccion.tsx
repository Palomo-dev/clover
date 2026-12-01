"use client";
/**
 * Diálogo de una acción del grupo «Operación»: un formulario con `useActionState`
 * dentro de `Dialogo` (foco atrapado, Escape). Campos ocultos con el id y la URL de
 * vuelta; motivo con `CampoMotivo` si la acción lo pide; errores con role="alert".
 */
import { useActionState, type ReactNode } from "react";
import type { OpcionMotivo } from "@/datos/tipos/comun";
import type { EstadoAccion } from "@/acciones/comun";

const ESTADO_INICIAL: EstadoAccion = {};
import { CampoMotivo } from "@/locales/CampoMotivo";
import { BotonCancelar, Dialogo } from "@/locales/Dialogo";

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
  ancho = false,
  motivo,
  children,
  despues,
}: {
  titulo: string;
  abierto: boolean;
  hrefCerrar: string;
  accion: (previo: EstadoAccion, fd: FormData) => Promise<EstadoAccion>;
  ocultos: Record<string, string>;
  textoBoton: string;
  ancho?: boolean;
  motivo?: MotivoDialogo;
  children?: ReactNode;
  despues?: ReactNode;
}) {
  const [estado, enviar, enviando] = useActionState(accion, ESTADO_INICIAL);
  const errorMotivo = motivo ? estado.campos?.motivo_detalle : undefined;
  const errorGeneral = estado.ok === false && !errorMotivo ? estado.mensaje : undefined;
  return (
    <Dialogo titulo={titulo} abierto={abierto} hrefCerrar={hrefCerrar} ancho={ancho}>
      <form action={enviar} className="px-formulario-dialogo" noValidate>
        <input type="hidden" name="volver" value={hrefCerrar} />
        {Object.entries(ocultos).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        {children}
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
