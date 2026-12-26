/**
 * Campo de motivo (COMUN §8.2): opción de una lista + texto libre obligatorio.
 * Envía `motivo_codigo` y `motivo_detalle`; las acciones lo leen con `leerMotivo`.
 * `error` viene del estado de la acción (useActionState) y se pinta en rojo funcional.
 */
import type { OpcionMotivo } from "@/datos/tipos/comun";
import { MAXIMO_DETALLE, MINIMO_DETALLE } from "@/reglas/motivo";
import { Icono } from "./Icono";

/** «Motivo (obligatorio)»: lo que va entre paréntesis sale en gris. */
export function Rotulo({ texto }: { texto: string }) {
  const [, antes = texto, nota] = /^(.*?)\s*(\([^)]*\))$/.exec(texto) ?? [];
  return nota ? (
    <>
      {antes} <span className="pn-rotulo-nota">{nota}</span>
    </>
  ) : (
    <>{texto}</>
  );
}

export function CampoMotivo({
  id,
  opciones,
  etiquetaLista = "Motivo (obligatorio)",
  etiquetaDetalle = "Explícalo (obligatorio)",
  ayuda = "Queda en la bitácora.",
  valorCodigo,
  valorDetalle,
  error,
  filas = 3,
  minimo = MINIMO_DETALLE,
  detalleOpcional = false,
}: {
  id: string;
  opciones: OpcionMotivo[];
  etiquetaLista?: string;
  etiquetaDetalle?: string;
  ayuda?: string;
  valorCodigo?: string;
  valorDetalle?: string;
  error?: string;
  filas?: number;
  /** Mínimo de caracteres del texto libre (A3 pide 20). */
  minimo?: number;
  /** Solo donde el diseño lo marca como opcional (descartar una alerta en A2). */
  detalleOpcional?: boolean;
}) {
  const idError = `${id}-error`;
  return (
    <>
      <div className={`cl-campo${error && !valorCodigo ? " is-error" : ""}`}>
        <label className="cl-campo__etiqueta" htmlFor={`${id}-lista`}>
          <Rotulo texto={etiquetaLista} />
        </label>
        <span className="cl-entrada">
          <select id={`${id}-lista`} name="motivo_codigo" defaultValue={valorCodigo ?? ""} required aria-describedby={error ? idError : undefined}>
            <option value="" disabled>
              Elige un motivo
            </option>
            {opciones.map((o) => (
              <option key={o.codigo} value={o.codigo}>
                {o.texto}
              </option>
            ))}
          </select>
          <Icono nombre="abajo" tam={16} />
        </span>
      </div>
      <div className={`cl-campo${error ? " is-error" : ""}`}>
        <label className="cl-campo__etiqueta" htmlFor={`${id}-detalle`}>
          <Rotulo texto={etiquetaDetalle} />
        </label>
        <span className="cl-entrada">
          <textarea
            id={`${id}-detalle`}
            name="motivo_detalle"
            rows={filas}
            required={!detalleOpcional}
            minLength={detalleOpcional ? undefined : minimo}
            maxLength={MAXIMO_DETALLE}
            defaultValue={valorDetalle}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? idError : `${id}-ayuda`}
          />
        </span>
        {error ? (
          <p className="cl-campo__error" id={idError} role="alert">
            {error}
          </p>
        ) : (
          <p className="cl-campo__ayuda" id={`${id}-ayuda`}>
            {ayuda}
          </p>
        )}
      </div>
    </>
  );
}
