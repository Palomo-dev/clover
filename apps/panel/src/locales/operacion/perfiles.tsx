"use client";
/** A3 · Perfiles: imágenes, visor «Comparar lado a lado», rechazo con vista previa y documento completo. */
import { conservar } from "@/locales/envio";
import { useActionState, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Cifra, Detalle, SeccionDetalle } from "@clover/ui-web";
import type { EstadoAccion } from "@/acciones/comun";
import { MINIMO_NOTA_PERFIL, MOTIVOS_RECHAZO_PERFIL, MOTIVOS_SIN_NUEVO_INTENTO } from "@/datos/tipos/operacion";
import type { OpcionMotivo } from "@/datos/tipos/comun";
import type { ImagenVerificacion } from "@/datos/tipos/operacion";
import { CampoMotivo } from "@/locales/CampoMotivo";
import { Dialogo, PieDialogo } from "@/locales/Dialogo";
import { fechaCorta } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { BarraDecision, BotonEnlace } from "@/locales/marco";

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
    <Dialogo
      titulo="¿Rechazar este perfil?"
      detalle={`${nombre} recibe el motivo por correo y en la app. Puede seguir comprando boletos.`}
      abierto={abierto}
      hrefCerrar={hrefCerrar}
    >
      <form action={enviar} onSubmit={conservar(enviar)} className="pn-dialogo__forma" noValidate>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="volver" value={hrefCerrar} />
        <div className="cl-campo">
          <label className="cl-campo__etiqueta" htmlFor="a3-motivo">
            Motivo <span className="pn-rotulo-nota">(obligatorio)</span>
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
            <Icono nombre="abajo" tam={16} />
          </span>
        </div>
        <div className={`cl-campo${error ? " is-error" : ""}`}>
          <label className="cl-campo__etiqueta" htmlFor="a3-nota">
            Cuéntanos qué viste <span className="pn-rotulo-nota">(mínimo {MINIMO_NOTA_PERFIL} caracteres; la persona no lo ve)</span>
          </label>
          <span className="cl-entrada">
            <textarea
              id="a3-nota"
              name="motivo_detalle"
              rows={3}
              placeholder="Lo que te hizo dudar"
              required
              minLength={MINIMO_NOTA_PERFIL}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "a3-error" : undefined}
            />
          </span>
        </div>
        <label className="cl-casilla">
          <input
            type="checkbox"
            name="nuevo_intento"
            checked={permitir && !sinIntento}
            disabled={sinIntento}
            onChange={(e) => setPermitir(e.target.checked)}
          />
          <span className="cl-casilla__texto">
            Permitir un nuevo intento
            <small>{sinIntento && codigo ? "No aplica con este motivo" : `Le ${quedan === 1 ? "queda" : "quedan"} ${quedan} de ${maximo}`}</small>
          </span>
        </label>
        {vista && (
          <div className="pn-caja-gris" aria-live="polite">
            <span className="pn-etiqueta">Así lo verá {primerNombre}</span>
            <p>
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
        <PieDialogo hrefCerrar={hrefCerrar} texto="Rechazar" tono="rechazar" enviando={enviando} />
      </form>
    </Dialogo>
  );
}

// ───────────────────────────── Imágenes ─────────────────────────────

const RENGLONES = [90, 70, 80, 50];

/** Dibujo de muestra de una cédula: el panel de ejemplo no guarda fotos de personas. */
function Cedula({ reverso = false }: { reverso?: boolean }) {
  return (
    <span className="pn-cedula" role="img" aria-label={`Cédula, ${reverso ? "reverso" : "frente"} (muestra)`}>
      {!reverso && (
        <span className="pn-cedula__foto">
          <Icono nombre="perfil" tam={24} />
        </span>
      )}
      <span className="pn-cedula__renglones">
        {RENGLONES.map((x) => (
          <i key={x} style={{ width: `${x}%` }} />
        ))}
      </span>
      {reverso && <span className="pn-cedula__barras" />}
    </span>
  );
}

function Selfie() {
  return (
    <span className="pn-selfie" role="img" aria-label="Selfie en vivo (muestra)">
      <Icono nombre="perfil" tam={48} />
    </span>
  );
}

export function ImagenesPerfil({ imagenes }: { imagenes: ImagenVerificacion[] }) {
  return (
    <div className="pn-imagenes">
      {imagenes.map((im) => (
        <figure key={im.codigo}>
          {!im.disponible ? (
            <span className="pn-sin-imagen">El proveedor no devolvió {im.codigo === "selfie" ? "la selfie" : "la imagen"}.</span>
          ) : im.codigo === "selfie" ? (
            <Selfie />
          ) : (
            <Cedula reverso={im.codigo === "cedula_reverso"} />
          )}
          <figcaption>
            {im.codigo === "cedula_frente"
              ? "Cédula · frente"
              : im.codigo === "cedula_reverso"
                ? "Cédula · reverso"
                : `Selfie en vivo${im.tomada ? ` · ${fechaCorta(im.tomada)}` : ""}`}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

/** «Comparar lado a lado», en el lugar del detalle. Los controles cambian solo la vista. */
export function VisorComparar({
  nombre,
  volver,
  tomada,
  puntajes,
  children,
}: {
  nombre: string;
  volver: string;
  tomada: string;
  puntajes: { rotulo: string; valor: number; umbral: number }[];
  /** Los botones de decidir. */
  children?: ReactNode;
}) {
  const [zoom, setZoom] = useState(1);
  const [giro, setGiro] = useState(0);
  const [grises, setGrises] = useState(false);
  const estilo: CSSProperties = { transform: `scale(${zoom}) rotate(${giro}deg)`, filter: grises ? "grayscale(1)" : undefined };
  return (
    <Detalle
      inicio={
        <BotonEnlace compacto icono="atras" href={volver}>
          Volver al detalle
        </BotonEnlace>
      }
      titulo={nombre}
      acciones={<BarraDecision responsable="Mira ojos, distancia entre cejas y forma de la oreja: no cambian con la barba ni el peso.">{children}</BarraDecision>}
    >
      <SeccionDetalle>
        <div className="pn-comparar">
          <figure>
            <span className="pn-comparar__marco">
              <span style={estilo}>
                <Cedula />
              </span>
            </span>
            <figcaption>Rostro de la cédula</figcaption>
          </figure>
          <figure>
            <span className="pn-comparar__marco is-oscuro">
              <span style={estilo}>
                <Selfie />
              </span>
            </span>
            <figcaption>Selfie en vivo · {tomada}</figcaption>
          </figure>
        </div>
        <div className="pn-botones pn-comparar__controles" role="toolbar" aria-label="Controles de imagen">
          <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" disabled={zoom >= 3} onClick={() => setZoom((z) => Math.min(3, z + 0.25))}>
            <Icono nombre="mas" tam={16} />
            Acercar
          </button>
          <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" disabled={zoom <= 0.5} onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}>
            <Icono nombre="menos" tam={16} />
            Alejar
          </button>
          <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" onClick={() => setGiro((g) => g + 90)}>
            <Icono nombre="voltear" tam={16} />
            Girar
          </button>
          <button type="button" className={`cl-btn cl-btn--compacto${grises ? "" : " cl-btn--secundario"}`} aria-pressed={grises} onClick={() => setGrises((v) => !v)}>
            Ver en grises
          </button>
        </div>
      </SeccionDetalle>
      {puntajes.map((x) => (
        <SeccionDetalle key={x.rotulo}>
          <Cifra etiqueta={x.rotulo} valor={`${x.valor} %`} detalle={`El mínimo es ${x.umbral} %`} medida={{ valor: x.valor, limite: x.umbral, cumple: x.valor >= x.umbral }} />
        </SeccionDetalle>
      ))}
    </Detalle>
  );
}

const PARA_QUE = ["Comparar con la foto de la cédula", "Confirmar que no hay otra cuenta con el mismo número", "Responder a una autoridad"];
const SEGUNDOS = 30;

/** «Ver completo»: pide para qué, lo muestra 30 segundos y lo vuelve a ocultar. Queda en la bitácora. */
export function DialogoDocumento({
  abierto, hrefCerrar, accion, id, tipo, final, motivos,
}: {
  abierto: boolean; hrefCerrar: string; accion: Accion; id: string; tipo: string; final: string;
  /** Con el servidor, el motivo sale de su lista y se explica. */
  motivos?: OpcionMotivo[];
}) {
  const [estado, enviar, enviando] = useActionState(accion, {});
  // El estado que ya se ocultó: al pedirlo de nuevo llega otro y se vuelve a ver.
  const [oculto, setOculto] = useState<EstadoAccion | null>(null);
  const visible = abierto && estado.ok === true && estado !== oculto;
  useEffect(() => {
    if (!visible) return;
    const t = window.setTimeout(() => setOculto(estado), SEGUNDOS * 1000);
    return () => {
      window.clearTimeout(t);
      setOculto(estado);
    };
  }, [visible, estado]);
  return (
    <Dialogo
      titulo="Ver el número completo"
      detalle={`Mostrarlo queda en la bitácora con tu usuario. Se vuelve a ocultar en ${SEGUNDOS} segundos.`}
      abierto={abierto}
      hrefCerrar={hrefCerrar}
    >
      <form action={enviar} onSubmit={conservar(enviar)} className="pn-dialogo__forma">
        <input type="hidden" name="id" value={id} />
        <div className="pn-caja-gris" aria-live="polite">
          <span className="pn-etiqueta">{tipo === "C.E." ? "Cédula de extranjería" : "Cédula de ciudadanía"}</span>
          <p className="pn-numero">{visible ? estado.mensaje : `${tipo} •• ••• ${final}`}</p>
        </div>
        {motivos ? (
          <CampoMotivo id="a3-documento" opciones={motivos} filas={2} />
        ) : (
          <div className="cl-campo">
            <label className="cl-campo__etiqueta" htmlFor="a3-para">
              Para qué lo necesitas <span className="pn-rotulo-nota">(obligatorio)</span>
            </label>
            <span className="cl-entrada">
              <select id="a3-para" name="para" required defaultValue="">
                <option value="" disabled>
                  Elige una razón
                </option>
                {PARA_QUE.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
              <Icono nombre="abajo" tam={16} />
            </span>
          </div>
        )}
        {estado.ok === false && (
          <p className="cl-campo__error" role="alert">
            {estado.mensaje}
          </p>
        )}
        <PieDialogo hrefCerrar={hrefCerrar} cancelar="Cerrar" texto={`Mostrar ${SEGUNDOS} segundos`} enviando={enviando} bloqueado={visible} />
      </form>
    </Dialogo>
  );
}
