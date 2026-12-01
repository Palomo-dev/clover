"use client";
/**
 * A5 · formularios del detalle: «Registrar la respuesta» (Autorizada · Con observaciones ·
 * Negada), «Simular la respuesta del operador» (ensayo) y el radicado en modo Propio.
 * El botón de la barra de acciones envía el formulario (`form=`); antes de enviar se
 * confirma en un diálogo con lo que va a pasar.
 */
import { useActionState, useRef, useState, type ReactNode } from "react";
import type { EstadoAccion } from "@/acciones/comun";
import type { RespuestaOperador } from "@/datos/tipos/operacion";
import { MOTIVOS_NEGACION, MOTIVOS_OBSERVACIONES } from "@/datos/tipos/operacion";
import { CampoMotivo } from "@/locales/CampoMotivo";
import { Dialogo } from "@/locales/Dialogo";
import { Icono } from "@/locales/Icono";
import { ConMono } from "./piezas";

type Accion = (previo: EstadoAccion, fd: FormData) => Promise<EstadoAccion>;

/** Formulario con confirmación: el primer envío abre el diálogo; «Confirmar» lo envía de verdad. */
function FormularioConfirmado({
  id,
  accion,
  confirmacion,
  children,
  textoConfirmar,
}: {
  id: string;
  accion: Accion;
  confirmacion: (fd: FormData) => { titulo: string; texto: ReactNode } | null;
  children: (estado: EstadoAccion) => ReactNode;
  textoConfirmar: (fd: FormData) => string;
}) {
  const [estado, enviar, enviando] = useActionState(accion, {});
  const ref = useRef<HTMLFormElement>(null);
  const [pendiente, setPendiente] = useState<{ titulo: string; texto: ReactNode; boton: string } | null>(null);
  const confirmado = useRef(false);
  return (
    <>
      <form
        id={id}
        ref={ref}
        action={enviar}
        className="px-formulario"
        noValidate
        onSubmit={(e) => {
          if (confirmado.current) {
            confirmado.current = false;
            return;
          }
          const fd = new FormData(e.currentTarget);
          const c = confirmacion(fd);
          if (!c) return;
          e.preventDefault();
          setPendiente({ ...c, boton: textoConfirmar(fd) });
        }}
      >
        {children(estado)}
        {estado.ok === false && !estado.campos?.motivo_detalle && (
          <p className="cl-campo__error" role="alert">
            {estado.mensaje}
          </p>
        )}
      </form>
      <Dialogo titulo={pendiente?.titulo ?? ""} abierto={!!pendiente} alCerrar={() => setPendiente(null)}>
        <div className="px-formulario-dialogo">
          <p className="cl-cuerpo cl-texto-2">{typeof pendiente?.texto === "string" ? <ConMono texto={pendiente.texto} /> : pendiente?.texto}</p>
          <div className="px-dialogo__botones">
            <button type="button" className="cl-btn cl-btn--secundario" onClick={() => setPendiente(null)}>
              Cancelar
            </button>
            <button
              type="button"
              className="cl-btn"
              disabled={enviando}
              onClick={() => {
                confirmado.current = true;
                setPendiente(null);
                ref.current?.requestSubmit();
              }}
            >
              {pendiente?.boton}
            </button>
          </div>
        </div>
      </Dialogo>
    </>
  );
}

const fechaCorta = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "");
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.split("-").reverse().join("/") : s;
};

export function RegistrarRespuesta({
  formId,
  accion,
  id,
  volver,
  rifador,
  respuesta,
  derechos,
}: {
  formId: string;
  accion: Accion;
  id: string;
  volver: string;
  rifador: string;
  respuesta?: RespuestaOperador;
  derechos?: string;
}) {
  const inicial = respuesta?.tipo ?? "autorizada";
  const [tipo, setTipo] = useState<string>(inicial);
  return (
    <FormularioConfirmado
      id={formId}
      accion={accion}
      textoConfirmar={(fd) => (fd.get("tipo") === "con_observaciones" ? "Devolver" : "Registrar")}
      confirmacion={(fd) => {
        const t = fd.get("tipo");
        if (t === "con_observaciones") {
          return {
            titulo: "¿Devolver la rifa con estas observaciones?",
            texto: `La ${id} pasa a Devuelta. ${rifador} recibe la observación y, cuando la corrija, se radica de nuevo.`,
          };
        }
        if (t === "negada") {
          return {
            titulo: "¿Registrar la negación?",
            texto: `La rifa pasa a Rechazada y no se puede vender.${derechos ? ` Se abre la devolución de los derechos (${derechos}) en Finanzas, que pide doble aprobación.` : ""}`,
          };
        }
        return {
          titulo: "¿Registrar la autorización?",
          texto: `La ${id} pasa a Autorizada con el número ${String(fd.get("numero") ?? "")}. El rifador recibe el aviso y puede publicar la rifa. El número aparece en la ficha, los boletos y los videos.`,
        };
      }}
    >
      {(estado) => (
        <>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="volver" value={volver} />
          <fieldset className="px-radios">
            <legend className="cl-campo__etiqueta">Respuesta del operador</legend>
            {[
              ["autorizada", "Autorizada"],
              ["con_observaciones", "Con observaciones"],
              ["negada", "Negada"],
            ].map(([v, t]) => (
              <label className="cl-casilla" key={v}>
                <input type="radio" name="tipo" value={v} checked={tipo === v} onChange={() => setTipo(v ?? "autorizada")} />
                <span className="cl-casilla__texto">{t}</span>
              </label>
            ))}
          </fieldset>
          {tipo === "autorizada" && (
            <>
              <div className="cl-campo">
                <label className="cl-campo__etiqueta" htmlFor="a5-numero">
                  Número de autorización
                </label>
                <span className="cl-entrada cl-entrada--mono">
                  <input id="a5-numero" name="numero" defaultValue={respuesta?.numero ?? ""} aria-describedby="a5-numero-ayuda" required />
                </span>
                <p className="cl-campo__ayuda" id="a5-numero-ayuda">
                  Cópialo tal como aparece en la resolución. Es el que verán los compradores en la ficha, el boleto y los videos.
                </p>
              </div>
              <div className="px-campos-2">
                <div className="cl-campo">
                  <label className="cl-campo__etiqueta" htmlFor="a5-fecha">
                    Fecha de la resolución
                  </label>
                  <span className="cl-entrada cl-entrada--mono">
                    <input id="a5-fecha" name="fecha_resolucion" type="date" defaultValue={respuesta?.fechaResolucion ?? ""} required />
                  </span>
                </div>
                <div className="cl-campo">
                  <label className="cl-campo__etiqueta" htmlFor="a5-vigente">
                    Vigente hasta
                  </label>
                  <span className="cl-entrada cl-entrada--mono">
                    <input id="a5-vigente" name="vigente_hasta" type="date" defaultValue={respuesta?.vigenteHasta ?? ""} required />
                  </span>
                </div>
              </div>
            </>
          )}
          {tipo === "con_observaciones" && (
            <div className="cl-campo">
              <label className="cl-campo__etiqueta" htmlFor="a5-observacion">
                Observación del operador (cópiala tal como llegó)
              </label>
              <span className="cl-entrada">
                <textarea id="a5-observacion" name="observacion" rows={3} defaultValue={respuesta?.observacion ?? ""} required minLength={10} />
              </span>
            </div>
          )}
          {(tipo === "con_observaciones" || tipo === "negada") && (
            <CampoMotivo
              id="a5-motivo"
              opciones={tipo === "negada" ? MOTIVOS_NEGACION : MOTIVOS_OBSERVACIONES}
              etiquetaLista="Motivo (obligatorio)"
              etiquetaDetalle={tipo === "negada" ? "Texto de la resolución (obligatorio)" : "Qué debe corregir el rifador (obligatorio)"}
              filas={3}
              {...(estado.campos?.motivo_detalle ? { error: estado.campos.motivo_detalle } : {})}
            />
          )}
          {respuesta?.documento && (
            <div className="cl-campo">
              <span className="cl-campo__etiqueta">Documento de respuesta</span>
              <div className="px-archivos">
                <div className="cl-archivo">
                  <span className="cl-icono-caja">
                    <Icono nombre="documento" />
                  </span>
                  <span className="px-archivo__texto">
                    <span className="cl-archivo__nombre cl-mono">{respuesta.documento.nombre}</span>
                    <span className="cl-pie cl-mono cl-texto-2">{respuesta.documento.peso}</span>
                  </span>
                  <a className="px-enlace-pie" href="#">
                    Cambiar
                  </a>
                </div>
              </div>
            </div>
          )}
          {tipo === "autorizada" && (
            <div className="cl-campo">
              <label className="cl-campo__etiqueta" htmlFor="a5-nota">
                Nota interna (opcional)
              </label>
              <span className="cl-entrada">
                <input id="a5-nota" name="nota" placeholder="Solo la ve el equipo" />
              </span>
            </div>
          )}
        </>
      )}
    </FormularioConfirmado>
  );
}

export function SimularRespuesta({ formId, accion, id, volver }: { formId: string; accion: Accion; id: string; volver: string }) {
  return (
    <FormularioConfirmado
      id={formId}
      accion={accion}
      textoConfirmar={() => "Simular respuesta"}
      confirmacion={() => null}
    >
      {() => (
        <>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="volver" value={volver} />
          <fieldset className="px-radios">
            <legend className="cl-campo__etiqueta">Respuesta simulada</legend>
            {[
              ["autorizada", "Autorizada"],
              ["con_observaciones", "Con observaciones"],
              ["negada", "Negada"],
              ["sin_respuesta", "Sin respuesta"],
            ].map(([v, t], i) => (
              <label className="cl-casilla" key={v}>
                <input type="radio" name="tipo" value={v} defaultChecked={i === 0} />
                <span className="cl-casilla__texto">{t}</span>
              </label>
            ))}
          </fieldset>
          <div className="cl-campo">
            <label className="cl-campo__etiqueta" htmlFor="a5-demora">
              Demora simulada
            </label>
            <span className="cl-entrada">
              <select id="a5-demora" name="demora" defaultValue="0">
                <option value="0">0 días hábiles</option>
                <option value="5">5 días hábiles</option>
                <option value="15">15 días hábiles</option>
                <option value="16">16 días hábiles (vence el plazo)</option>
              </select>
            </span>
          </div>
        </>
      )}
    </FormularioConfirmado>
  );
}

/** Radicar: en Aliado y Simulado solo confirma; en Propio pide radicado, fecha y comprobante. */
export function Radicar({
  formId,
  accion,
  id,
  volver,
  propio,
  confirmar,
}: {
  formId: string;
  accion: Accion;
  id: string;
  volver: string;
  propio: boolean;
  confirmar: { titulo: string; texto: string };
}) {
  return (
    <FormularioConfirmado
      id={formId}
      accion={accion}
      textoConfirmar={() => (propio ? "Registrar el radicado" : "Radicar")}
      confirmacion={(fd) =>
        propio
          ? {
              titulo: `¿Registrar el radicado de la ${id}?`,
              texto: `Queda el radicado ${String(fd.get("radicado") ?? "")} del ${fechaCorta(String(fd.get("fecha") ?? "").slice(0, 10))}. Desde ahí cuentan 15 días hábiles para la respuesta.`,
            }
          : confirmar
      }
    >
      {() => (
        <>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="volver" value={volver} />
          {propio && (
            <>
              <div className="cl-campo">
                <label className="cl-campo__etiqueta" htmlFor="a5-radicado">
                  Número de radicado
                </label>
                <span className="cl-entrada cl-entrada--mono">
                  <input id="a5-radicado" name="radicado" placeholder="RAD-2026-00000" pattern="RAD-\d{4}-\d{5}" required />
                </span>
              </div>
              <div className="px-campos-2">
                <div className="cl-campo">
                  <label className="cl-campo__etiqueta" htmlFor="a5-fecha-radicado">
                    Fecha y hora de radicación
                  </label>
                  <span className="cl-entrada cl-entrada--mono">
                    <input id="a5-fecha-radicado" name="fecha" type="datetime-local" required />
                  </span>
                </div>
                <div className="cl-campo">
                  <label className="cl-campo__etiqueta" htmlFor="a5-comprobante">
                    Comprobante de radicación (PDF)
                  </label>
                  <span className="cl-entrada">
                    <input id="a5-comprobante" name="comprobante" placeholder="radicacion.pdf" required />
                  </span>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </FormularioConfirmado>
  );
}
