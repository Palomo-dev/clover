"use client";
/**
 * A11 · «¿Guardar y pedir la segunda aprobación?»: proponer un cambio de porcentaje,
 * límite, lotería o tamaño de rifa. Queda «Aprobación 1 de 2» hasta que otra persona
 * con permiso lo apruebe; mientras tanto sigue el valor actual. Pide motivo.
 */
import { useActionState, useId, useState } from "react";
import type { Loteria } from "@/datos/tipos/comun";
import type { DiaSemana, ObjetoCambio } from "@/datos/tipos/dinero";
import { MOTIVOS_DINERO } from "@/datos/tipos/dinero";
import { proponerCambioConfiguracion } from "@/acciones/dinero";
import type { EstadoAccion } from "@/acciones/comun";
import { CampoMotivo } from "@/locales/CampoMotivo";
import { BotonCancelar, Dialogo } from "@/locales/Dialogo";
import { Icono } from "@/locales/Icono";
import { aDia, aIso } from "./filtros";

const DIAS: [DiaSemana, string][] = [
  ["lunes", "Lunes"], ["martes", "Martes"], ["miercoles", "Miércoles"], ["jueves", "Jueves"], ["viernes", "Viernes"], ["sabado", "Sábado"], ["domingo", "Domingo"],
];

export interface PropsProponer {
  abierto: boolean;
  hrefCerrar: string;
  objeto: ObjetoCambio;
  /** «Costo de pasarela», «Lotería de Boyacá», «Tamaño de rifa de 100.000 boletos». */
  nombre: string;
  /** Valor actual en texto («2,9 %», «Viernes · 23:00», «Por validar»). */
  actual: string;
  /** Valor propuesto inicial, como se escribe («3,1», «false», «habilitado»). */
  nuevo?: string;
  vigente: string;
  /** Para ajustes: sufijo («%», «días») o prefijo («$»). */
  sufijo?: string;
  prefijo?: string;
  /** Para loterías: día y hora actuales. */
  loteria?: { dia: DiaSemana; hora: string };
}

const INICIAL: EstadoAccion = {};

export function DialogoProponer(props: PropsProponer) {
  const { abierto, hrefCerrar, objeto, nombre, actual, vigente, sufijo, prefijo, loteria } = props;
  const id = useId();
  const [campo, setCampo] = useState<"dia" | "hora" | "habilitada">(objeto.tipo === "loteria" ? objeto.campo : "habilitada");
  const objetoFinal: ObjetoCambio = objeto.tipo === "loteria" ? { tipo: "loteria", loteria: objeto.loteria as Loteria, campo } : objeto;
  const [estado, enviar, enviando] = useActionState(async (previo: EstadoAccion, fd: FormData) => {
    const crudo = String(fd.get("nuevo_visible") ?? "").trim();
    fd.set("nuevo", objeto.tipo === "ajuste" ? crudo.replace(/\./g, "") : crudo);
    const v = aIso(String(fd.get("vigente_visible") ?? ""));
    if (!v) return { ok: false, error: "estado_invalido", mensaje: "Escribe la fecha como DD/MM/AAAA.", campos: { vigente: "Escribe la fecha como DD/MM/AAAA." } } satisfies EstadoAccion;
    fd.set("vigente", v);
    return proponerCambioConfiguracion(previo, fd);
  }, INICIAL);

  const errorMotivo = estado.campos?.motivo_detalle;
  const errorVigente = estado.campos?.vigente ?? (estado.ok === false && /fecha|vigencia/i.test(estado.mensaje ?? "") ? estado.mensaje : undefined);
  const errorNuevo =
    estado.campos?.nuevo ?? (estado.ok === false && !errorMotivo && !errorVigente && estado.error !== "sin_permiso" ? estado.mensaje : undefined);
  const errorGeneral = estado.ok === false && estado.error === "sin_permiso" ? estado.mensaje : undefined;
  const ventas = objeto.tipo === "ventas";
  const tipoValor = objeto.tipo === "ajuste" ? "numero" : ventas || (objeto.tipo === "loteria" && campo === "habilitada") ? "booleano" : "texto";
  const nuevoInicial =
    props.nuevo ??
    (objeto.tipo === "loteria" ? (campo === "dia" ? loteria?.dia : campo === "hora" ? loteria?.hora : "false") : objeto.tipo === "tamano" ? "habilitado" : "") ??
    "";

  const idNuevo = `${id}-nuevo`;
  const errNuevo = errorNuevo ? (
    <p className="cl-campo__error" id={`${idNuevo}-error`} role="alert">
      {errorNuevo}
    </p>
  ) : null;
  const describe = errorNuevo ? `${idNuevo}-error` : undefined;

  return (
    <Dialogo titulo={ventas ? "¿Pedir la reanudación de las ventas?" : "¿Guardar y pedir la segunda aprobación?"} abierto={abierto} hrefCerrar={hrefCerrar}>
      <form action={enviar} className="px-formulario-dialogo" noValidate>
        <input type="hidden" name="volver" value={hrefCerrar} />
        <input type="hidden" name="objeto" value={JSON.stringify(objetoFinal)} />
        <input type="hidden" name="tipo_valor" value={tipoValor} />
        <p className="cl-cuerpo">
          {ventas
            ? "Las ventas siguen suspendidas hasta que otra persona con permiso apruebe la reanudación. Desde ese momento se puede volver a reservar y pagar en todas las rifas."
            : "El cambio queda pendiente hasta que otra persona con permiso lo apruebe. Mientras tanto sigue vigente el valor actual."}
        </p>
        {/* A-14: reanudar = «ventas suspendidas» pasa a false. */}
        {ventas && <input type="hidden" name="nuevo_visible" value="false" />}
        <p className="px-g2-huella" style={{ gridTemplateColumns: "1fr" }}>
          {nombre} · Actual: {actual}
        </p>

        {objeto.tipo === "ajuste" && (
          <div className={`cl-campo${errorNuevo ? " is-error" : ""}`}>
            <label className="cl-campo__etiqueta" htmlFor={idNuevo}>
              Nuevo valor
            </label>
            <span className="cl-entrada cl-entrada--mono">
              {prefijo && <span className="cl-entrada__prefijo">{prefijo}</span>}
              <input id={idNuevo} name="nuevo_visible" defaultValue={nuevoInicial} inputMode="decimal" aria-invalid={errorNuevo ? true : undefined} aria-describedby={describe} />
              {sufijo && <span className="cl-entrada__sufijo">{sufijo}</span>}
            </span>
            {errNuevo}
          </div>
        )}

        {objeto.tipo === "loteria" && campo === "habilitada" && (
          <fieldset className="cl-campo" aria-describedby={describe}>
            <legend className="cl-campo__etiqueta">Nuevo estado</legend>
            <div className="px-g2-opciones px-g2-opciones--2">
              {[
                ["true", "Habilitada"],
                ["false", "Deshabilitada"],
              ].map(([v, t]) => (
                <label key={v} className="cl-casilla">
                  <input type="radio" name="nuevo_visible" value={v} defaultChecked={nuevoInicial === v} />
                  <span className="cl-casilla__texto">{t}</span>
                </label>
              ))}
            </div>
            {errNuevo}
          </fieldset>
        )}

        {objeto.tipo === "loteria" && campo !== "habilitada" && (
          <>
            <div className="cl-campo">
              <label className="cl-campo__etiqueta" htmlFor={`${id}-campo`}>
                Qué cambias
              </label>
              <span className="cl-entrada">
                <select id={`${id}-campo`} value={campo} onChange={(e) => setCampo(e.target.value as "dia" | "hora")}>
                  <option value="dia">Día de juego</option>
                  <option value="hora">Hora</option>
                </select>
                <Icono nombre="abajo" />
              </span>
            </div>
            <div className={`cl-campo${errorNuevo ? " is-error" : ""}`}>
              <label className="cl-campo__etiqueta" htmlFor={idNuevo}>
                {campo === "dia" ? "Nuevo día de juego" : "Nueva hora (HH:MM)"}
              </label>
              {campo === "dia" ? (
                <span className="cl-entrada">
                  <select key="dia" id={idNuevo} name="nuevo_visible" defaultValue={loteria?.dia} aria-describedby={describe}>
                    {DIAS.map(([v, t]) => (
                      <option key={v} value={v}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <Icono nombre="abajo" />
                </span>
              ) : (
                <span className="cl-entrada cl-entrada--mono">
                  <input key="hora" id={idNuevo} name="nuevo_visible" defaultValue={loteria?.hora} placeholder="23:00" aria-invalid={errorNuevo ? true : undefined} aria-describedby={describe} />
                </span>
              )}
              {errNuevo}
            </div>
          </>
        )}

        {objeto.tipo === "tamano" && (
          <fieldset className="cl-campo" aria-describedby={describe}>
            <legend className="cl-campo__etiqueta">Nuevo estado</legend>
            <div className="px-g2-opciones px-g2-opciones--2">
              {[
                ["habilitado", "Habilitado"],
                ["por_validar", "Por validar"],
              ].map(([v, t]) => (
                <label key={v} className="cl-casilla">
                  <input type="radio" name="nuevo_visible" value={v} defaultChecked={nuevoInicial === v} />
                  <span className="cl-casilla__texto">{t}</span>
                </label>
              ))}
            </div>
            {errNuevo}
          </fieldset>
        )}

        <div className={`cl-campo${errorVigente ? " is-error" : ""}`} style={{ maxWidth: 240 }}>
          <label className="cl-campo__etiqueta" htmlFor={`${id}-vigente`}>
            Vigente desde
          </label>
          <span className="cl-entrada cl-entrada--mono">
            <Icono nombre="fecha" />
            <input
              id={`${id}-vigente`}
              name="vigente_visible"
              defaultValue={aDia(vigente)}
              placeholder="DD/MM/AAAA"
              inputMode="numeric"
              aria-invalid={errorVigente ? true : undefined}
              aria-describedby={errorVigente ? `${id}-vigente-error` : undefined}
            />
          </span>
          {errorVigente && (
            <p className="cl-campo__error" id={`${id}-vigente-error`} role="alert">
              {errorVigente}
            </p>
          )}
        </div>

        <CampoMotivo
          id={`${id}-motivo`}
          opciones={MOTIVOS_DINERO.configuracion}
          etiquetaLista="Motivo (obligatorio)"
          etiquetaDetalle="Detalle del motivo"
          filas={2}
          {...(errorMotivo ? { error: errorMotivo } : {})}
        />
        {errorGeneral && (
          <p className="cl-campo__error" role="alert">
            {errorGeneral}
          </p>
        )}
        <div className="px-dialogo__botones">
          <BotonCancelar hrefCerrar={hrefCerrar} />
          <button type="submit" className="cl-btn" disabled={enviando} aria-busy={enviando}>
            {enviando ? "Guardando…" : "Guardar y pedir aprobación"}
          </button>
        </div>
      </form>
    </Dialogo>
  );
}
