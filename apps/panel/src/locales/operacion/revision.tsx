"use client";
/** A4 · «¿Devolver esta rifa?»: casillas de motivos (las del chequeo, marcadas) y mensaje para el rifador. */
import { conservar } from "@/locales/envio";
import { useErrores } from "@/locales/errores";
import { useActionState, useState } from "react";
import type { EstadoAccion } from "@/acciones/comun";
import type { OpcionMotivo } from "@/datos/tipos/comun";
import { Dialogo, PieDialogo } from "@/locales/Dialogo";
import { Icono } from "@/locales/Icono";

/** Cuántos motivos se ven antes de «Ver los otros». */
const A_LA_VISTA = 4;

export function DialogoDevolver({
  abierto,
  hrefCerrar,
  accion,
  id,
  rifador,
  texto,
  motivos,
  delChequeo,
  redaccion,
}: {
  abierto: boolean;
  hrefCerrar: string;
  accion: (previo: EstadoAccion, fd: FormData) => Promise<EstadoAccion>;
  id: string;
  rifador: string;
  /** Qué pasa al devolver, con los derechos pagados. */
  texto: string;
  /** Los que aplican al nivel de la rifa. */
  motivos: OpcionMotivo[];
  delChequeo: string[];
  redaccion?: string;
}) {
  const [estado, enviar, enviando] = useActionState(accion, {});
  const [todos, setTodos] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const [delAsistente, setDelAsistente] = useState(false);
  const visibles = todos ? motivos : motivos.filter((m, i) => i < A_LA_VISTA || delChequeo.includes(m.codigo));
  const ocultos = motivos.length - visibles.length;
  const errores = useErrores(estado, ["motivos", "motivo_detalle"]);
  const errorMotivos = errores.de("motivos");
  const error = errores.de("motivo_detalle");
  return (
    <Dialogo titulo={`¿Devolver esta rifa a ${rifador}?`} detalle={texto} abierto={abierto} hrefCerrar={hrefCerrar} ancho={580}>
      <form action={enviar} onSubmit={conservar(enviar)} onChange={errores.alCambiar} className="pn-dialogo__forma" noValidate>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="volver" value={hrefCerrar} />
        {delAsistente && <input type="hidden" name="asistente" value="si" />}
        <fieldset className="pn-lista-casillas" aria-describedby={errorMotivos ? "a4-motivos-error" : undefined}>
          <legend className="cl-campo__etiqueta">
            Qué debe corregir <span className="pn-rotulo-nota">(elige uno o más)</span>
          </legend>
          {visibles.map((m) => (
            <label key={m.codigo} className="cl-casilla">
              <input type="checkbox" name="motivos" value={m.codigo} defaultChecked={delChequeo.includes(m.codigo)} />
              <span className="cl-casilla__texto">
                {m.texto}
                {delChequeo.includes(m.codigo) && <small>Lo encontró el chequeo de reglas</small>}
              </span>
            </label>
          ))}
          {ocultos > 0 && (
            <button type="button" className="cl-enlace pn-boton-enlace" onClick={() => setTodos(true)}>
              {ocultos === 1 ? "Ver el otro motivo" : `Ver los otros ${ocultos} motivos`}
            </button>
          )}
          {errorMotivos && (
            <p className="cl-campo__error" id="a4-motivos-error" role="alert">
              {errorMotivos}
            </p>
          )}
        </fieldset>
        <div className={`cl-campo${error ? " is-error" : ""}`}>
          <label className="cl-campo__etiqueta" htmlFor="a4-mensaje">
            Mensaje para el rifador <span className="pn-rotulo-nota">(obligatorio)</span>
          </label>
          <span className="cl-entrada">
            <textarea
              id="a4-mensaje"
              name="motivo_detalle"
              rows={delAsistente ? 6 : 3}
              required
              minLength={10}
              value={mensaje}
              onChange={(e) => setMensaje(e.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "a4-error" : "a4-ayuda"}
            />
          </span>
          <div className="pn-campo-pie">
            {error ? (
              <p className="cl-campo__error" id="a4-error" role="alert">
                {error}
              </p>
            ) : (
              <p className="cl-campo__ayuda" id="a4-ayuda">
                Lo recibe por correo y en la app. Queda en la bitácora.
              </p>
            )}
            {redaccion && !delAsistente && (
              <button
                type="button"
                className="cl-enlace pn-boton-enlace"
                onClick={() => {
                  setMensaje(redaccion);
                  setDelAsistente(true);
                  errores.corregir("motivo_detalle");
                }}
              >
                Usar la redacción del asistente
              </button>
            )}
          </div>
        </div>
        {delAsistente && (
          <p className="pn-nota" role="note">
            <Icono nombre="asistente" />
            <span>Texto propuesto por el asistente: revísalo antes de enviarlo.</span>
          </p>
        )}
        {errores.general && (
          <p className="cl-campo__error" role="alert">
            {errores.general}
          </p>
        )}
        <PieDialogo hrefCerrar={hrefCerrar} texto="Devolver" enviando={enviando} />
      </form>
    </Dialogo>
  );
}
