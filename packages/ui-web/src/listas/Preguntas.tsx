import type { HTMLAttributes } from "react";
import { cx } from "../utilidades/cx";
import { Icono } from "../base/Icono";

export interface PreguntaRespuesta {
  clave: string;
  pregunta: string;
  respuesta: string;
}

export interface PreguntasProps extends HTMLAttributes<HTMLDivElement> {
  /** El texto se muestra como llega, sin traducir. */
  preguntas: readonly PreguntaRespuesta[];
}

/** Preguntas que se abren para leer la respuesta (cl-preguntas). Puede haber varias abiertas. */
export function Preguntas({ preguntas, className, ...resto }: PreguntasProps) {
  return (
    <div className={cx("cl-preguntas", className)} {...resto}>
      {preguntas.map((p) => (
        <details key={p.clave}>
          <summary>
            {p.pregunta}
            <Icono nombre="abajo" tamano={20} />
          </summary>
          <p>{p.respuesta}</p>
        </details>
      ))}
    </div>
  );
}
