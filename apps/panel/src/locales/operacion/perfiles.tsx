"use client";
/** A3 · Perfiles: rechazo con vista previa y documento completo. */
import { conservar } from "@/locales/envio";
import { useActionState, useEffect, useState } from "react";
import type { EstadoAccion } from "@/acciones/comun";
import { MINIMO_NOTA_PERFIL, MOTIVOS_RECHAZO_PERFIL, MOTIVOS_SIN_NUEVO_INTENTO } from "@/datos/tipos/operacion";
import type { OpcionMotivo } from "@/datos/tipos/comun";
import { CampoMotivo } from "@/locales/CampoMotivo";
import { Dialogo, PieDialogo } from "@/locales/Dialogo";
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
  persona_con_otra_cuenta: "Ya tienes otra cuenta de rifador en Clover. Ingresa con esa cuenta.",
  suplantacion: "No pudimos confirmar que esta identidad sea tuya.",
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
  motivo = "",
}: {
  abierto: boolean;
  hrefCerrar: string;
  accion: Accion;
  id: string;
  nombre: string;
  intento: number;
  maximo: number;
  /** Motivo ya elegido: se llega desde «Comparar» con otra cuenta. */
  motivo?: string;
}) {
  const [estado, enviar, enviando] = useActionState(accion, {});
  const [codigo, setCodigo] = useState(motivo);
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
        {codigo === "suplantacion" && <p className="pn-tenue">Cumplimiento recibe una alerta con las dos cuentas y decide cuál se bloquea.</p>}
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
