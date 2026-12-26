"use client";
/**
 * Aprobar una rifa o uno de sus premios marcando lo que se comprobó, una casilla por comprobación, con nota
 * donde el servidor la pide. Si la revisión automática frenó algo, además pide explicar por qué se aprueba.
 */
import { useActionState, type ReactNode } from "react";
import type { EstadoAccion } from "@/acciones/comun";
import { MINIMO_EXPLICACION } from "@/datos/tipos/automatica";
import type { ComprobacionRifa } from "@/datos/tipos/servidor";
import { Dialogo, PieDialogo } from "@/locales/Dialogo";
import { conservar } from "@/locales/envio";

export function DialogoAprobarConPruebas({
  titulo, detalle, abierto, hrefCerrar, accion, ocultos, comprobaciones, frenada, children,
}: {
  titulo: string;
  detalle: ReactNode;
  abierto: boolean;
  hrefCerrar: string;
  accion: (previo: EstadoAccion, fd: FormData) => Promise<EstadoAccion>;
  ocultos: Record<string, string>;
  comprobaciones: ComprobacionRifa[];
  frenada: boolean;
  children?: ReactNode;
}) {
  const [estado, enviar, enviando] = useActionState(accion, {} as EstadoAccion);
  const errores = estado.campos ?? {};
  const grupos = new Map<string, ComprobacionRifa[]>();
  for (const c of comprobaciones) grupos.set(c.premio ?? "", [...(grupos.get(c.premio ?? "") ?? []), c]);
  return (
    <Dialogo titulo={titulo} detalle={detalle} abierto={abierto} hrefCerrar={hrefCerrar} ancho={600}>
      <form action={enviar} onSubmit={conservar(enviar)} className="pn-dialogo__forma" noValidate>
        <input type="hidden" name="volver" value={hrefCerrar} />
        <input type="hidden" name="claves" value={comprobaciones.map((c) => c.clave).join(",")} />
        {Object.entries(ocultos).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        {children}
        {[...grupos].map(([premio, cs]) => (
          <fieldset key={premio} className="pn-lista-casillas">
            <legend className="cl-campo__etiqueta">{premio || "Lo que comprobaste"}</legend>
            {cs.map((c) => {
              const error = errores[`c_${c.clave}`] ?? errores[`n_${c.clave}`];
              const idError = `error-${c.clave}`;
              return (
                <div key={c.clave}>
                  <label className="cl-casilla">
                    <input type="checkbox" name={`c_${c.clave}`} aria-invalid={error ? true : undefined} aria-describedby={error ? idError : undefined} />
                    <span className="cl-casilla__texto">
                      {c.texto}
                      {c.evidencias.length > 0 && <small>{c.evidencias.join(", ")}</small>}
                    </span>
                  </label>
                  {c.exigeNota && (
                    <span className="cl-entrada">
                      <input type="hidden" name={`m_${c.clave}`} value={c.notaMinima} />
                      <textarea name={`n_${c.clave}`} rows={2} minLength={c.notaMinima} maxLength={500} aria-label={`Qué viste: ${c.texto}`} placeholder="Qué viste" />
                    </span>
                  )}
                  {error && (
                    <p className="cl-campo__error" id={idError} role="alert">
                      {error}
                    </p>
                  )}
                </div>
              );
            })}
          </fieldset>
        ))}
        {frenada && (
          <div className={`cl-campo${errores.explicacion ? " is-error" : ""}`}>
            <label className="cl-campo__etiqueta" htmlFor="ap-explicacion">
              Por qué la apruebas aunque el sistema la frenó <span className="pn-rotulo-nota">(obligatorio)</span>
            </label>
            <span className="cl-entrada">
              <textarea id="ap-explicacion" name="explicacion" rows={3} required minLength={MINIMO_EXPLICACION} maxLength={500} aria-describedby="ap-explicacion-ayuda" {...(errores.explicacion ? { "aria-invalid": true as const } : {})} />
            </span>
            {errores.explicacion ? (
              <p className="cl-campo__error" id="ap-explicacion-ayuda" role="alert">
                {errores.explicacion}
              </p>
            ) : (
              <p className="cl-campo__ayuda" id="ap-explicacion-ayuda">
                Al menos {MINIMO_EXPLICACION} letras.
              </p>
            )}
          </div>
        )}
        {estado.ok === false && !Object.keys(errores).some((k) => /^[cn]_/.test(k) || (frenada && k === "explicacion")) && (
          <p className="cl-campo__error" role="alert">
            {estado.mensaje}
          </p>
        )}
        <PieDialogo hrefCerrar={hrefCerrar} texto="Aprobar" tono="aprobar" enviando={enviando} />
      </form>
    </Dialogo>
  );
}
