"use client";
/**
 * A11 · pedir la segunda aprobación de un cambio: porcentaje o límite, lotería, tamaño de rifa
 * o reanudar las ventas. Queda «1 de 2» hasta que otra persona con permiso lo apruebe;
 * mientras tanto sigue el valor actual. Pide motivo.
 */
import { useActionState, useId, useState, type ReactNode } from "react";
import type { OpcionMotivo } from "@/datos/tipos/comun";
import type { DiaSemana, ObjetoCambio } from "@/datos/tipos/dinero";
import { MOTIVOS_DINERO } from "@/datos/tipos/dinero";
import { proponerCambioConfiguracion } from "@/acciones/dinero";
import type { EstadoAccion } from "@/acciones/comun";
import { CampoMotivo } from "@/locales/CampoMotivo";
import { Dialogo, PieDialogo } from "@/locales/Dialogo";
import { conservar } from "@/locales/envio";
import { Icono } from "@/locales/Icono";
import { Nota } from "@/locales/dinero/piezas";
import { aDia, aIso } from "./filtros";

const DIAS: [DiaSemana, string][] = [
  ["lunes", "Lunes"], ["martes", "Martes"], ["miercoles", "Miércoles"], ["jueves", "Jueves"], ["viernes", "Viernes"], ["sabado", "Sábado"], ["domingo", "Domingo"],
];

export interface PropsProponer {
  abierto: boolean;
  hrefCerrar: string;
  objeto: ObjetoCambio;
  titulo: string;
  /** Qué pasa mientras otra persona aprueba. */
  detalle: ReactNode;
  /** Valor propuesto, como se escribe («3,1», «false», «habilitado»). En un ajuste, sin él se pide. */
  nuevo?: string;
  /** El valor ya está decidido (encender o apagar): no se vuelve a pedir. */
  fijo?: boolean;
  vigente: string;
  /** Para ajustes: «%», «días», «rifas» o «$». */
  sufijo?: string;
  /** Para loterías: día y hora actuales. */
  loteria?: { dia: DiaSemana; hora: string };
  /** Lo que hay que confirmar antes de poder enviar. */
  confirmar?: string;
  /** Lista de motivos; sin ella, la de configuración. */
  motivos?: OpcionMotivo[];
  /** Nadie más puede aprobar lo que se pida. */
  aviso?: string;
}

const INICIAL: EstadoAccion = {};
const FECHA_MAL = "Escribe la fecha como DD/MM/AAAA.";
const mal = (campo: string, mensaje: string): EstadoAccion => ({ ok: false, error: "estado_invalido", mensaje, campos: { [campo]: mensaje } });

export function DialogoProponer({ abierto, hrefCerrar, objeto, titulo, detalle, nuevo, fijo, vigente, sufijo, loteria, confirmar, motivos = MOTIVOS_DINERO.configuracion, aviso }: PropsProponer) {
  const id = useId();
  const [confirmado, setConfirmado] = useState(false);
  const ventas = objeto.tipo === "ventas";
  const diaUHora = objeto.tipo === "loteria" && objeto.campo !== "habilitada";
  const [estado, enviar, enviando] = useActionState(async (previo: EstadoAccion, fd: FormData) => {
    const crudo = String(fd.get("nuevo_visible") ?? "").trim();
    fd.set("nuevo", objeto.tipo === "ajuste" ? crudo.replace(/\./g, "") : crudo);
    const v = ventas ? vigente : aIso(String(fd.get("vigente_visible") ?? ""));
    if (!v) return mal("vigente", FECHA_MAL);
    fd.set("vigente", v);
    if (diaUHora) {
      const dia = String(fd.get("dia_visible") ?? "");
      const hora = String(fd.get("hora_visible") ?? "").trim();
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) return mal("nuevo", "Escribe la hora como HH:MM.");
      const cambiaDia = dia !== loteria?.dia;
      const cambiaHora = hora !== loteria?.hora;
      if (!cambiaDia && !cambiaHora) return mal("nuevo", "Cambia el día o la hora.");
      fd.set("objeto", JSON.stringify({ ...objeto, campo: cambiaDia ? "dia" : "hora" }));
      fd.set("nuevo", cambiaDia ? dia : hora);
      if (cambiaDia && cambiaHora) fd.set("hora_nueva", hora);
    }
    return proponerCambioConfiguracion(previo, fd);
  }, INICIAL);

  const errorMotivo = estado.campos?.motivo_detalle;
  const errorVigente = !ventas && (estado.campos?.vigente ?? (estado.ok === false && /fecha|vigencia/i.test(estado.mensaje ?? "") ? estado.mensaje : undefined));
  const conCampo = (objeto.tipo === "ajuste" && !fijo) || diaUHora;
  const errorNuevo =
    estado.campos?.nuevo ?? (conCampo && estado.ok === false && !errorMotivo && !errorVigente && estado.error !== "sin_permiso" ? estado.mensaje : undefined);
  const errorGeneral = estado.ok === false && !errorMotivo && !errorVigente && !errorNuevo ? estado.mensaje : undefined;
  const tipoValor = objeto.tipo === "ajuste" ? "numero" : ventas || (objeto.tipo === "loteria" && objeto.campo === "habilitada") ? "booleano" : "texto";
  // El valor ya se escribió en la tabla: aquí solo se vuelve a pedir si falta o si no se aceptó.
  const pedirValor = objeto.tipo === "ajuste" && !fijo && (!nuevo || Boolean(errorNuevo));

  const idNuevo = `${id}-nuevo`;
  const errNuevo = errorNuevo ? (
    <p className="cl-campo__error" id={`${idNuevo}-error`} role="alert">
      {errorNuevo}
    </p>
  ) : null;
  const invalido = errorNuevo ? { "aria-invalid": true, "aria-describedby": `${idNuevo}-error` } : {};

  return (
    <Dialogo titulo={titulo} detalle={detalle} abierto={abierto} hrefCerrar={hrefCerrar}>
      <form action={enviar} onSubmit={conservar(enviar)} className="pn-dialogo__forma" noValidate>
        <input type="hidden" name="volver" value={hrefCerrar} />
        <input type="hidden" name="objeto" value={JSON.stringify(objeto)} />
        <input type="hidden" name="tipo_valor" value={tipoValor} />
        {aviso && <Nota>{aviso}</Nota>}
        {!pedirValor && !diaUHora && <input type="hidden" name="nuevo_visible" value={nuevo ?? ""} />}

        {pedirValor && (
          <div className={`cl-campo${errorNuevo ? " is-error" : ""}`}>
            <label className="cl-campo__etiqueta" htmlFor={idNuevo}>
              Nuevo valor
            </label>
            <span className="cl-entrada">
              <input id={idNuevo} name="nuevo_visible" defaultValue={nuevo ?? ""} inputMode="decimal" autoComplete="off" {...invalido} />
              {sufijo && <span className="pn-tenue">{sufijo}</span>}
            </span>
            {errNuevo}
          </div>
        )}

        {diaUHora && (
          <div className={`cl-campo${errorNuevo ? " is-error" : ""}`}>
            <div className="pn-rejilla-2">
              <div className="cl-campo">
                <label className="cl-campo__etiqueta" htmlFor={`${id}-dia`}>
                  Nuevo día
                </label>
                <span className="cl-entrada">
                  <select id={`${id}-dia`} name="dia_visible" defaultValue={loteria?.dia}>
                    {DIAS.map(([v, t]) => (
                      <option key={v} value={v}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <Icono nombre="abajo" tam={16} />
                </span>
              </div>
              <div className="cl-campo">
                <label className="cl-campo__etiqueta" htmlFor={`${id}-hora`}>
                  Hora
                </label>
                <span className="cl-entrada">
                  <input id={`${id}-hora`} name="hora_visible" defaultValue={loteria?.hora} placeholder="23:00" autoComplete="off" {...invalido} />
                </span>
              </div>
            </div>
            {errNuevo}
          </div>
        )}

        {!ventas && (
          <div className={`cl-campo${errorVigente ? " is-error" : ""}`}>
            <label className="cl-campo__etiqueta" htmlFor={`${id}-vigente`}>
              Desde
            </label>
            <span className="cl-entrada">
              <input
                id={`${id}-vigente`}
                name="vigente_visible"
                defaultValue={aDia(vigente)}
                placeholder="DD/MM/AAAA"
                inputMode="numeric"
                autoComplete="off"
                aria-invalid={errorVigente ? true : undefined}
                aria-describedby={errorVigente ? `${id}-vigente-error` : undefined}
              />
              <Icono nombre="fecha" tam={16} />
            </span>
            {errorVigente && (
              <p className="cl-campo__error" id={`${id}-vigente-error`} role="alert">
                {errorVigente}
              </p>
            )}
          </div>
        )}

        {confirmar && (
          <label className="cl-casilla">
            <input type="checkbox" checked={confirmado} onChange={(e) => setConfirmado(e.target.checked)} />
            <span className="cl-casilla__texto">{confirmar}</span>
          </label>
        )}

        <CampoMotivo id={`${id}-motivo`} opciones={motivos} filas={2} {...(errorMotivo ? { error: errorMotivo } : {})} />
        {errorGeneral && (
          <p className="cl-campo__error" role="alert">
            {errorGeneral}
          </p>
        )}
        <PieDialogo hrefCerrar={hrefCerrar} texto={ventas ? "Pedirlo" : "Pedir aprobación"} enviando={enviando} bloqueado={Boolean(confirmar) && !confirmado} />
      </form>
    </Dialogo>
  );
}
