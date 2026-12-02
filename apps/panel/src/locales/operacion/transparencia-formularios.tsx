"use client";
/**
 * Formularios de TA1 y TA2 en la página (no en diálogo): armar, aprobar el armado, firmar
 * el acta, el procedimiento de falla y la prueba del canal alterno. Ninguno pide, repite
 * ni elige un número.
 */
import { useActionState, useState, type ReactNode } from "react";
import type { EstadoAccion } from "@/acciones/comun";
import type { OpcionMotivo } from "@/datos/tipos/comun";

const INICIAL: EstadoAccion = {};

type Accion = (previo: EstadoAccion, fd: FormData) => Promise<EstadoAccion>;

/** Formulario con un botón; `children` son los campos. Muestra el error del servidor. */
export function FormularioAccion({
  accion,
  ocultos,
  textoBoton,
  secundario = false,
  children,
  etiqueta,
}: {
  accion: Accion;
  ocultos: Record<string, string>;
  textoBoton: string;
  secundario?: boolean;
  children?: ReactNode;
  etiqueta: string;
}) {
  const [estado, enviar, enviando] = useActionState(accion, INICIAL);
  return (
    <form action={enviar} className="cl-pila" style={{ gap: 12 }} aria-label={etiqueta} noValidate>
      {Object.entries(ocultos).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {children}
      {estado.ok === false && (
        <p className="px-error-negativo" role="alert">
          {estado.mensaje}
        </p>
      )}
      <button type="submit" className={`cl-btn cl-btn--bloque${secundario ? " cl-btn--secundario" : ""}`} disabled={enviando}>
        {textoBoton}
      </button>
    </form>
  );
}

/** TA1e · «Qué hacer · con doble control». Reenviar es pregunta abierta: se ve, pero no se puede elegir. */
export function FormularioFalla({
  accion,
  ocultos,
  hasta,
  opciones,
  firmas,
}: {
  accion: Accion;
  ocultos: Record<string, string>;
  /** «20:30»: hasta cuándo se sigue esperando. */
  hasta: string;
  opciones: OpcionMotivo[];
  firmas: ReactNode;
}) {
  const [estado, enviar, enviando] = useActionState(accion, INICIAL);
  const [codigo, setCodigo] = useState(opciones[0]?.codigo ?? "");
  return (
    <form action={enviar} className="cl-pila" style={{ gap: 16 }} aria-label="Qué hacer con la falla" noValidate>
      {Object.entries(ocultos).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <fieldset className="px-ta-opciones">
        <legend className="cl-solo-lector">Qué hacer</legend>
        <label className="cl-casilla">
          <input type="radio" name="opcion" value="seguir_esperando" defaultChecked />
          <span className="cl-casilla__texto">
            <b>Seguir esperando</b> hasta las {hasta}. La solicitud original puede responder todavía.
          </span>
        </label>
        <label className="cl-casilla is-deshabilitada" title="Por definir con Coljuegos">
          <input type="radio" name="opcion" value="reenviar" disabled aria-describedby="ta-reenviar" />
          <span className="cl-casilla__texto">
            <b>Reenviar la misma solicitud</b> (más gas). Se publica que hubo un reenvío.{" "}
            <span id="ta-reenviar" className="cl-pie cl-texto-2">
              Por definir con Coljuegos: no se puede elegir.
            </span>
          </span>
        </label>
        <label className="cl-casilla">
          <input type="radio" name="opcion" value="suspender_reprogramar" />
          <span className="cl-casilla__texto">
            <b>Suspender y pedir reprogramación</b> a la autoridad.
          </span>
        </label>
      </fieldset>
      <div className="cl-campo">
        <label className="cl-campo__etiqueta" htmlFor="ta-motivo-codigo">
          Motivo (queda en el acta)
        </label>
        <span className="cl-entrada">
          <select id="ta-motivo-codigo" name="motivo_codigo" value={codigo} onChange={(e) => setCodigo(e.target.value)}>
            {opciones.map((o) => (
              <option key={o.codigo} value={o.codigo}>
                {o.texto}
              </option>
            ))}
          </select>
        </span>
      </div>
      <div className="cl-campo">
        <label className="cl-campo__etiqueta" htmlFor="ta-motivo-detalle">
          Detalle del motivo
        </label>
        <span className="cl-entrada">
          <input id="ta-motivo-detalle" name="motivo_detalle" defaultValue="" placeholder="Sin respuesta en 10 min; red congestionada" />
        </span>
      </div>
      {firmas}
      {estado.ok === false && (
        <p className="px-error-negativo" role="alert">
          {estado.mensaje}
        </p>
      )}
      <button type="submit" className="cl-btn cl-btn--bloque" disabled={enviando}>
        Proponer y pedir la segunda firma
      </button>
    </form>
  );
}

/** TA2c · lista de la prueba del canal alterno. */
export function FormularioPrueba({
  accion,
  ocultos,
  lista,
  notas,
}: {
  accion: Accion;
  ocultos: Record<string, string>;
  lista: { codigo: string; texto: string; ok: boolean }[];
  notas?: string;
}) {
  const [estado, enviar, enviando] = useActionState(accion, INICIAL);
  return (
    <form action={enviar} className="cl-pila" style={{ gap: 16 }} aria-label="Lista de la prueba" noValidate>
      {Object.entries(ocultos).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {lista.map((i) => (
        <label key={i.codigo} className="cl-casilla">
          <input type="checkbox" name="ok" value={i.codigo} defaultChecked={i.ok} />
          <span className="cl-casilla__texto">{i.texto}</span>
        </label>
      ))}
      <div className="cl-campo">
        <label className="cl-campo__etiqueta" htmlFor="ta-notas">
          Notas
        </label>
        <span className="cl-entrada">
          <input id="ta-notas" name="notas" defaultValue={notas ?? ""} placeholder="Todo en orden salvo el gráfico; repetir a las 16:00" />
        </span>
      </div>
      {estado.ok === false && (
        <p className="px-error-negativo" role="alert">
          {estado.mensaje}
        </p>
      )}
      <button type="submit" className="cl-btn cl-btn--bloque" disabled={enviando}>
        Guardar la prueba
      </button>
    </form>
  );
}
