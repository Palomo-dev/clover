"use client";
/** El diálogo de una decisión de moderación (A13 a A16) y la sanción que se elige en él. */
import { conservar } from "@/locales/envio";
import { useActionState, useId, type ReactNode } from "react";
import type { DiasSuspension, TipoSancion } from "@/datos/tipos/moderacion";
import { ESTADO_INICIAL, type EstadoAccion } from "@/acciones/estado";
import { Dialogo, PieDialogo, type TonoBoton } from "../Dialogo";
import { ErroresDelDialogo, useErrores } from "../errores";
import { fechaHora } from "../formato";

export type AccionServidor = (previo: EstadoAccion, fd: FormData) => Promise<EstadoAccion>;

/**
 * Diálogo de una decisión: formulario con `useActionState`, campos ocultos (id y
 * URL de vuelta), el contenido propio y el error que devuelva el repositorio.
 */
export function DialogoModeracion({
  titulo, abierto, hrefCerrar, alCerrar, hrefDespues, accion, ocultos, textoBoton, tono, detalle, ancho, campos = [], children, deshabilitado,
}: {
  titulo: string;
  abierto: boolean;
  hrefCerrar?: string;
  alCerrar?: () => void;
  /** A dónde vuelve si sale bien (sin `?accion=`; sin `?id=` si el elemento sale de la cola). */
  hrefDespues: string;
  accion: AccionServidor;
  ocultos: Record<string, string>;
  textoBoton: string;
  /** «rechazar» en rojo, «aprobar» en Trébol; el resto en negro. */
  tono?: TonoBoton;
  /** Una frase bajo el título: qué pasa al confirmar. */
  detalle?: ReactNode;
  /** Ancho en px. Por defecto 540. */
  ancho?: number;
  /** Los campos de `children` que muestran su propio error (con `useErrorDe`). */
  campos?: string[];
  children?: ReactNode;
  deshabilitado?: string;
}) {
  const [estado, enviar, enviando] = useActionState(accion, ESTADO_INICIAL);
  const idError = useId();
  const errores = useErrores(estado, campos);
  return (
    <Dialogo titulo={titulo} abierto={abierto} {...(detalle ? { detalle } : {})} {...(ancho ? { ancho } : {})} {...(hrefCerrar ? { hrefCerrar } : {})} {...(alCerrar ? { alCerrar } : {})}>
      <form action={enviar} onSubmit={conservar(enviar)} className="pn-dialogo__forma" noValidate onChange={errores.alCambiar} aria-describedby={errores.general ? idError : undefined}>
        <input type="hidden" name="volver" value={hrefDespues} />
        {Object.entries(ocultos).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <ErroresDelDialogo value={errores.de}>{children}</ErroresDelDialogo>
        {errores.general && (
          <p className="cl-campo__error" id={idError} role="alert">
            {errores.general}
          </p>
        )}
        {deshabilitado && <p className="pn-tenue">{deshabilitado}</p>}
        <PieDialogo
          texto={textoBoton}
          enviando={enviando}
          bloqueado={Boolean(deshabilitado)}
          {...(tono ? { tono } : {})}
          {...(hrefCerrar ? { hrefCerrar } : {})}
          {...(alCerrar ? { alCerrar } : {})}
        />
      </form>
    </Dialogo>
  );
}

export type TipoElegido = TipoSancion | "ninguna";
export interface SancionElegida {
  tipo: TipoElegido;
  dias: DiasSuspension;
}

/** Fin de una suspensión que empieza `ahora`: «03/01/2027 10:42». */
export function finSuspension(ahora: string, dias: DiasSuspension): string {
  const d = new Date(new Date(ahora).getTime() + dias * 24 * 3600_000);
  const iso = new Date(d.getTime() - 5 * 3600_000).toISOString().slice(0, 19) + "-05:00";
  return fechaHora(iso);
}

/** Texto del botón principal según la sanción elegida. */
export function botonSancion(e: SancionElegida, cerrarGrupo = false): string {
  switch (e.tipo) {
    case "advertencia":
      return "Advertir";
    case "suspension":
      return `Suspender ${e.dias} días`;
    case "expulsion":
      return "Pedir la expulsión";
    case "ninguna":
      return cerrarGrupo ? "Cerrar el grupo" : "Guardar";
  }
}
