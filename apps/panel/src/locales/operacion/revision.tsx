"use client";
/** A4 · «¿Devolver esta rifa?»: casillas de motivos (las del chequeo, marcadas) y mensaje para el rifador. */
import { useActionState, useState } from "react";
import type { EstadoAccion } from "@/acciones/comun";
import { MOTIVOS_DEVOLVER_RIFA } from "@/datos/tipos/operacion";
import { BotonCancelar, Dialogo } from "@/locales/Dialogo";
import { ConMono } from "./piezas";

export function DialogoDevolver({
  abierto,
  hrefCerrar,
  accion,
  id,
  rifador,
  texto,
  delChequeo,
  redaccion,
}: {
  abierto: boolean;
  hrefCerrar: string;
  accion: (previo: EstadoAccion, fd: FormData) => Promise<EstadoAccion>;
  id: string;
  rifador: string;
  /** Qué pasa al devolver (texto del diseño, con los derechos pagados). */
  texto: string;
  delChequeo: string[];
  redaccion?: string;
}) {
  const [estado, enviar, enviando] = useActionState(accion, {});
  const [todos, setTodos] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const [delAsistente, setDelAsistente] = useState(false);
  const visibles = todos ? MOTIVOS_DEVOLVER_RIFA : MOTIVOS_DEVOLVER_RIFA.filter((m, i) => i < 4 || delChequeo.includes(m.codigo));
  const ocultos = MOTIVOS_DEVOLVER_RIFA.length - visibles.length;
  const primerNombre = rifador.includes("S.A.S.") ? rifador : (rifador.split(" ")[0] ?? rifador);
  const error = estado.ok === false ? estado.mensaje : undefined;
  return (
    <Dialogo titulo={`¿Devolver esta rifa a ${rifador}?`} abierto={abierto} hrefCerrar={hrefCerrar} ancho>
      <form action={enviar} className="px-formulario-dialogo" noValidate>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="volver" value={hrefCerrar} />
        {delAsistente && <input type="hidden" name="asistente" value="si" />}
        <p className="cl-cuerpo cl-texto-2"><ConMono texto={texto} /></p>
        <fieldset className="px-grupo-casillas">
          <legend className="cl-campo__etiqueta">Qué debe corregir (elige uno o más)</legend>
          {visibles.map((m) => (
            <label key={m.codigo} className="cl-casilla px-casilla-compacta">
              <input type="checkbox" name="motivos" value={m.codigo} defaultChecked={delChequeo.includes(m.codigo)} />
              <span className="cl-casilla__texto">{m.texto}</span>
              {delChequeo.includes(m.codigo) && <span className="cl-etiqueta px-derecha">Del chequeo de reglas</span>}
            </label>
          ))}
          {ocultos > 0 && (
            <button type="button" className="px-boton-enlace" style={{ alignSelf: "flex-start" }} onClick={() => setTodos(true)}>
              Ver los otros {ocultos} motivos
            </button>
          )}
        </fieldset>
        <div className={`cl-campo${error ? " is-error" : ""}`}>
          <div className="px-bloque__titulo">
            <label className="cl-campo__etiqueta" htmlFor="a4-mensaje">
              Mensaje para el rifador (obligatorio)
            </label>
            {redaccion && (
              <button
                type="button"
                className="px-boton-enlace"
                onClick={() => {
                  setMensaje(redaccion);
                  setDelAsistente(true);
                }}
              >
                Usar la redacción del asistente
              </button>
            )}
          </div>
          {delAsistente && <span className="cl-etiqueta">Texto propuesto por el asistente: revísalo antes de enviar</span>}
          <span className="cl-entrada">
            <textarea
              id="a4-mensaje"
              name="motivo_detalle"
              rows={6}
              style={{ minHeight: 168 }}
              required
              minLength={10}
              value={mensaje}
              onChange={(e) => setMensaje(e.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "a4-error" : "a4-ayuda"}
            />
          </span>
          {error ? (
            <p className="cl-campo__error" id="a4-error" role="alert">
              {error}
            </p>
          ) : (
            <p className="cl-campo__ayuda" id="a4-ayuda">
              {primerNombre} lo recibe por correo y en la app. Queda en la bitácora.
            </p>
          )}
        </div>
        <div className="px-dialogo__botones">
          <BotonCancelar hrefCerrar={hrefCerrar} />
          <button type="submit" className="cl-btn" disabled={enviando}>
            Devolver
          </button>
        </div>
      </form>
    </Dialogo>
  );
}
