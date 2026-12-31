"use client";
/** «Cortar este en vivo»: qué pasa, el motivo y el botón rojo. El detalle solo se pide con «Otro motivo». */
import { useActionState, useId, useState } from "react";
import { cortarEnVivo } from "@/acciones/envivo";
import { ESTADO_INICIAL } from "@/acciones/estado";
import type { OpcionMotivo } from "@/datos/tipos/comun";
import { Dialogo, PieDialogo } from "@/locales/Dialogo";
import { conservar } from "@/locales/envio";
import { useErrores } from "@/locales/errores";
import { quePasaAlCortar } from "./textos";

export function DialogoCortar({ id, rifador, viendo, motivos, abierto, hrefCerrar }: { id: string; rifador: string; viendo: number; motivos: OpcionMotivo[]; abierto: boolean; hrefCerrar: string }) {
  const [estado, enviar, enviando] = useActionState(cortarEnVivo, ESTADO_INICIAL);
  const [motivo, setMotivo] = useState("");
  const errores = useErrores(estado, motivo === "otro" ? ["motivo_codigo", "motivo_detalle"] : ["motivo_codigo"]);
  const base = useId();
  const errorMotivo = errores.de("motivo_codigo");
  const errorDetalle = errores.de("motivo_detalle");
  const cargo = motivos.length > 0;
  return (
    <Dialogo titulo="Cortar este en vivo" detalle={quePasaAlCortar(rifador, viendo)} abierto={abierto} hrefCerrar={hrefCerrar} ancho={560}>
      <form action={enviar} onSubmit={conservar(enviar)} onChange={errores.alCambiar} className="pn-dialogo__forma pn-corte" noValidate>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="volver" value={hrefCerrar} />
        {cargo ? (
          <fieldset className="pn-corte__motivos" aria-describedby={errorMotivo ? `${base}-motivo` : undefined}>
            <legend>Motivo</legend>
            {motivos.map((m) => (
              <label key={m.codigo}>
                <input type="radio" name="motivo_codigo" value={m.codigo} checked={motivo === m.codigo} onChange={() => setMotivo(m.codigo)} />
                <span>{m.texto}</span>
              </label>
            ))}
          </fieldset>
        ) : (
          <p className="cl-campo__error" role="alert">
            No pudimos cargar los motivos. Cierra esta ventana y vuelve a intentar.
          </p>
        )}
        {errorMotivo && (
          <p className="cl-campo__error" id={`${base}-motivo`} role="alert">
            {errorMotivo}
          </p>
        )}
        {motivo === "otro" && (
          <div className={`cl-campo${errorDetalle ? " is-error" : ""}`}>
            <label className="cl-campo__etiqueta" htmlFor={`${base}-detalle`}>
              ¿Qué pasó?
            </label>
            <div className="cl-entrada">
              <textarea id={`${base}-detalle`} name="motivo_detalle" rows={3} maxLength={500} aria-invalid={errorDetalle ? true : undefined} aria-describedby={errorDetalle ? `${base}-error` : undefined} />
            </div>
            {errorDetalle && (
              <p className="cl-campo__error" id={`${base}-error`} role="alert">
                {errorDetalle}
              </p>
            )}
          </div>
        )}
        <p className="pn-corte__nota">El motivo le llega al rifador. Puede responder y pedir que lo revise otra persona.</p>
        {errores.general && (
          <p className="cl-campo__error" role="alert">
            {errores.general}
          </p>
        )}
        <PieDialogo hrefCerrar={hrefCerrar} cancelar="Volver" tono="rechazar" enviando={enviando} {...(cargo ? { texto: "Cortar el en vivo" } : {})} />
      </form>
    </Dialogo>
  );
}
