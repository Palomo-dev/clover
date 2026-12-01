"use client";
/** A3 · Perfiles: diálogo de rechazo con vista previa, visor «Comparar lado a lado» y «Ver completo». */
import { useActionState, useState } from "react";
import type { CSSProperties } from "react";
import type { EstadoAccion } from "@/acciones/comun";
import { MINIMO_NOTA_PERFIL, MOTIVOS_RECHAZO_PERFIL, MOTIVOS_SIN_NUEVO_INTENTO } from "@/datos/tipos/operacion";
import { BotonCancelar, Dialogo } from "@/locales/Dialogo";
import { Icono } from "@/locales/Icono";

type Accion = (previo: EstadoAccion, fd: FormData) => Promise<EstadoAccion>;

/** Lo que recibe el usuario según el motivo (vista previa «Así lo verá…»). */
export const MENSAJE_AL_USUARIO: Record<string, string> = {
  selfie_no_en_vivo: "No pudimos verificar tu identidad: tu selfie no parece tomada en vivo. Tómala de nuevo con buena luz, sin gafas y sin otra pantalla de por medio.",
  rostro_no_coincide: "No pudimos verificar tu identidad: tu rostro no coincide con el de la cédula. Tómate la selfie de nuevo, de frente y con buena luz.",
  cedula_borrosa: "No pudimos verificar tu identidad: la foto de tu cédula no se lee completa. Tómala de nuevo sobre una superficie plana, sin reflejos.",
  cedula_alterada: "No pudimos verificar tu identidad con la cédula que enviaste.",
  datos_no_coinciden: "No pudimos verificar tu identidad: los datos que escribiste no coinciden con los de tu cédula. Revísalos y envíalos de nuevo.",
  menor_de_edad: "Para usar Clover tienes que ser mayor de 18 años.",
  cedula_registrada: "Esa cédula ya está registrada en otra cuenta de Clover.",
  empresa_no_coincide: "No pudimos verificar que representas a la empresa. Envía el certificado de existencia y representación vigente.",
  otro: "No pudimos verificar tu identidad. Revisa el motivo en tu correo.",
};

export function DialogoRechazarPerfil({
  abierto,
  hrefCerrar,
  accion,
  id,
  nombre,
  intento,
  maximo,
}: {
  abierto: boolean;
  hrefCerrar: string;
  accion: Accion;
  id: string;
  nombre: string;
  intento: number;
  maximo: number;
}) {
  const [estado, enviar, enviando] = useActionState(accion, {});
  const [codigo, setCodigo] = useState("");
  const [permitir, setPermitir] = useState(intento < maximo);
  const sinIntento = MOTIVOS_SIN_NUEVO_INTENTO.includes(codigo) || intento >= maximo;
  const quedan = maximo - intento;
  const primerNombre = nombre.split(" ")[0] ?? nombre;
  const vista = codigo ? MENSAJE_AL_USUARIO[codigo] : undefined;
  const error = estado.ok === false ? estado.mensaje : undefined;
  return (
    <Dialogo titulo="¿Rechazar este perfil?" abierto={abierto} hrefCerrar={hrefCerrar}>
      <form action={enviar} className="px-formulario-dialogo" noValidate>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="volver" value={hrefCerrar} />
        <p className="cl-cuerpo cl-texto-2">{nombre} recibe el motivo por correo y en la app. Puede seguir comprando boletos.</p>
        <div className="cl-campo">
          <label className="cl-campo__etiqueta" htmlFor="a3-motivo">
            Motivo (obligatorio)
          </label>
          <span className="cl-entrada">
            <select id="a3-motivo" name="motivo_codigo" required value={codigo} onChange={(e) => setCodigo(e.target.value)}>
              <option value="" disabled>
                Elige un motivo
              </option>
              {MOTIVOS_RECHAZO_PERFIL.map((o) => (
                <option key={o.codigo} value={o.codigo}>
                  {o.texto}
                </option>
              ))}
            </select>
            <Icono nombre="abajo" />
          </span>
        </div>
        <div className={`cl-campo${error ? " is-error" : ""}`}>
          <label className="cl-campo__etiqueta" htmlFor="a3-nota">
            Cuéntanos qué viste (obligatorio, mínimo {MINIMO_NOTA_PERFIL} caracteres; el usuario no lo ve)
          </label>
          <span className="cl-entrada">
            <textarea
              id="a3-nota"
              name="motivo_detalle"
              rows={3}
              required
              minLength={MINIMO_NOTA_PERFIL}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "a3-error" : undefined}
            />
          </span>
        </div>
        <label className="cl-casilla" style={{ paddingBlock: 4, minHeight: 0 }}>
          <input
            type="checkbox"
            name="nuevo_intento"
            checked={permitir && !sinIntento}
            disabled={sinIntento}
            onChange={(e) => setPermitir(e.target.checked)}
          />
          <span className="cl-casilla__texto">
            Permitir un nuevo intento (le {quedan === 1 ? "queda" : "quedan"}{" "}
            <span className="cl-mono">
              {quedan} de {maximo}
            </span>
            ){sinIntento && codigo ? " · no aplica con este motivo" : ""}
          </span>
        </label>
        {vista && (
          <div className="px-vista-previa" aria-live="polite">
            <span className="cl-rotulo">Así lo verá {primerNombre}</span>
            <p className="cl-cuerpo">
              {vista}
              {permitir && !sinIntento ? ` Te ${quedan === 1 ? "queda 1 intento" : `quedan ${quedan} intentos`}.` : ""}
            </p>
          </div>
        )}
        {error && (
          <p className="cl-campo__error" id="a3-error" role="alert">
            {error}
          </p>
        )}
        <div className="px-dialogo__botones">
          <BotonCancelar hrefCerrar={hrefCerrar} />
          <button type="submit" className="cl-btn" disabled={enviando}>
            Rechazar
          </button>
        </div>
      </form>
    </Dialogo>
  );
}

/** «Comparar lado a lado»: los controles cambian solo la vista (no hay fotos reales en el panel de ejemplo). */
export function VisorComparar({ tomada, puntajes }: { tomada: string; puntajes: { rotulo: string; valor: number; umbral: number }[] }) {
  const [zoom, setZoom] = useState(1);
  const [giro, setGiro] = useState(0);
  const [grises, setGrises] = useState(false);
  const estilo: CSSProperties = { transform: `scale(${zoom}) rotate(${giro}deg)`, filter: grises ? "grayscale(1)" : undefined, transition: "transform .2s" };
  return (
    <>
      <div className="px-comparar">
        <figure className="px-visor">
          <div className="cl-foto px-visor__marco">
            <span style={estilo}>
              <Icono nombre="cedula" tam={48} />
            </span>
          </div>
          <figcaption className="cl-pie cl-texto-2">Rostro en la cédula</figcaption>
        </figure>
        <figure className="px-visor">
          <div className="cl-foto px-visor__marco">
            <span style={estilo}>
              <Icono nombre="camara" tam={48} />
            </span>
          </div>
          <figcaption className="cl-pie cl-texto-2">
            Selfie en vivo · <span className="cl-mono">{tomada}</span>
          </figcaption>
        </figure>
      </div>
      <div className="cl-chips" role="toolbar" aria-label="Controles de imagen" style={{ flexShrink: 0 }}>
        <button type="button" className="cl-chip" onClick={() => setZoom((z) => Math.min(3, z + 0.25))}>
          <Icono nombre="mas" />
          Acercar
        </button>
        <button type="button" className="cl-chip" onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}>
          <Icono nombre="menos" />
          Alejar
        </button>
        <button type="button" className="cl-chip" onClick={() => setGiro((g) => (g + 90) % 360)}>
          Girar
        </button>
        <button type="button" className="cl-chip" aria-pressed={grises} onClick={() => setGrises((v) => !v)}>
          Ver en escala de grises
        </button>
      </div>
      <ul className="px-lista-simple">
        {puntajes.map((p) => (
          <li key={p.rotulo}>
            <span>{p.rotulo}</span>
            <span className="px-puntaje" style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <span className="px-medidor" style={{ "--valor": `${p.valor}%`, "--umbral": `${p.umbral}%` } as CSSProperties} aria-hidden="true">
                <span></span>
                <i></i>
              </span>
              <span className="cl-dato">
                {p.valor}&nbsp;% · umbral {p.umbral}&nbsp;%
              </span>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** «Ver completo» del documento: lo pide al servidor (queda en la bitácora) y lo muestra en su lugar. */
export function VerDocumento({ accion, id, final }: { accion: Accion; id: string; final: string }) {
  const [estado, enviar, enviando] = useActionState(accion, {});
  if (estado.ok && estado.mensaje) {
    return (
      <dd>
        <span className="cl-mono">{estado.mensaje}</span>
        <span className="cl-tabla__sub">Quedó en la bitácora que lo viste</span>
      </dd>
    );
  }
  return (
    <dd>
      <form action={enviar} style={{ display: "inline" }}>
        <input type="hidden" name="id" value={id} />
        C.C. terminada en <span className="cl-mono">{final}</span> ·{" "}
        <button type="submit" className="px-boton-enlace" disabled={enviando}>
          Ver completo
        </button>
      </form>
      <span className="cl-tabla__sub">{estado.ok === false ? estado.mensaje : "Verlo queda en la bitácora"}</span>
    </dd>
  );
}
