"use client";
/**
 * A16 · La respuesta corregida y las decisiones sobre una conversación del asistente. El texto
 * corregido vive en un contexto: lo escribe el campo del detalle y lo envía «Guardar corrección».
 */
import { createContext, useContext, useState, type ReactNode } from "react";
import { Pliegue } from "@clover/ui-web";
import type { BorradorDecision } from "@/datos/tipos/moderacion";
import { FALLAS_ASISTENTE, MOTIVOS_CAMBIAR_LIMITE, MOTIVOS_ESCALAR, MOTIVOS_SIN_CAMBIOS } from "@/datos/tipos/moderacion";
import { cambiarLimite, cerrarSinCambios, escalarConversacion, guardarCorreccion } from "@/acciones/moderacion";
import { Razon } from "@/locales/bloques";
import { CampoMotivo, Rotulo } from "@/locales/CampoMotivo";
import { fecha, hora, pesos } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { BotonConCandado, BotonEnlace } from "@/locales/marco";
import { NOMBRE_PERSONA } from "@/locales/operacion/piezas";
import { DialogoModeracion } from "./formularios";
import { textoFalla } from "./textos";

const MAXIMO = 600;

// ───────────────────────────── La respuesta corregida ─────────────────────────────

const Correccion = createContext<{ texto: string; escribir: (t: string) => void; igual: boolean } | null>(null);

export function ProveedorCorreccion({ inicial, original, children }: { inicial: string; original: string; children: ReactNode }) {
  const [texto, escribir] = useState(inicial);
  const igual = texto.trim() === "" || texto.trim() === original.trim();
  return <Correccion.Provider value={{ texto, escribir, igual }}>{children}</Correccion.Provider>;
}

function useCorreccion() {
  const c = useContext(Correccion);
  if (!c) throw new Error("Falta ProveedorCorreccion");
  return c;
}

export function CampoCorregida({ confianza, editable }: { confianza?: number; editable: boolean }) {
  const { texto, escribir } = useCorreccion();
  return (
    <>
      <label className="pn-etiqueta" htmlFor="a16-corregida">
        {editable ? "Corregida · puedes editarla" : "Corregida"}
      </label>
      <textarea id="a16-corregida" className="pn-corregida" value={texto} maxLength={MAXIMO} readOnly={!editable} aria-describedby="a16-pie" onChange={(e) => escribir(e.target.value)} />
      <p className="pn-corregida__pie" id="a16-pie">
        <span>Borrador del asistente{confianza !== undefined && ` · confianza ${confianza} %`}</span>
        <span>
          {texto.length} / {MAXIMO}
        </span>
      </p>
    </>
  );
}

/** «Guardar corrección»: con candado mientras el texto sea igual al que recibió la persona. */
export function BotonGuardar({ href }: { href: string }) {
  const { igual } = useCorreccion();
  return igual ? (
    <BotonConCandado id="a16-igual">Guardar corrección</BotonConCandado>
  ) : (
    <BotonEnlace tono="aprobar" href={href}>
      Guardar corrección
    </BotonEnlace>
  );
}

export function RazonIgual() {
  const { igual } = useCorreccion();
  return igual ? <Razon id="a16-igual-razon">Para guardar, la respuesta corregida tiene que ser distinta de la original.</Razon> : null;
}

// ───────────────────────────── Diálogos ─────────────────────────────

interface Base {
  abierto: boolean;
  hrefCerrar: string;
  hrefDespues: string;
  id: string;
}

function Marcar({ name, marcada, alCambiar, children }: { name: string; marcada: boolean; alCambiar: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="cl-casilla">
      <input type="checkbox" name={name} checked={marcada} onChange={(e) => alCambiar(e.target.checked)} />
      <span className="cl-casilla__texto">{children}</span>
    </label>
  );
}

/** El tipo de falla y, plegadas, las demás que también tenga la respuesta. */
function Fallas({ iniciales }: { iniciales: string[] }) {
  const [principal, setPrincipal] = useState(iniciales[0] ?? "");
  const [otras, setOtras] = useState(iniciales.slice(1));
  const sumadas = otras.filter((c) => c !== principal);
  return (
    <>
      <div className="cl-campo">
        <label className="cl-campo__etiqueta" htmlFor="a16g-falla">
          <Rotulo texto="Tipo de falla (obligatorio)" />
        </label>
        <span className="cl-entrada">
          <select id="a16g-falla" name="fallas" required value={principal} onChange={(e) => setPrincipal(e.target.value)}>
            <option value="" disabled>
              Elige una falla
            </option>
            {FALLAS_ASISTENTE.map((o) => (
              <option key={o.codigo} value={o.codigo}>
                {o.texto}
              </option>
            ))}
          </select>
          <Icono nombre="abajo" tam={16} />
        </span>
      </div>
      <Pliegue icono={null} titulo="Otras fallas" detalle={sumadas.length === 0 ? "Ninguna" : sumadas.length === 1 ? textoFalla(sumadas[0] ?? "") : `${sumadas.length} más`}>
        <fieldset className="cl-campo pn-casillas" aria-label="Otras fallas">
          {FALLAS_ASISTENTE.filter((o) => o.codigo !== principal).map((o) => (
            <label key={o.codigo} className="cl-casilla">
              <input
                type="checkbox"
                name="fallas"
                value={o.codigo}
                checked={otras.includes(o.codigo)}
                onChange={(e) => setOtras(e.target.checked ? [...otras, o.codigo] : otras.filter((c) => c !== o.codigo))}
              />
              <span className="cl-casilla__texto">{o.texto}</span>
            </label>
          ))}
        </fieldset>
      </Pliegue>
    </>
  );
}

function NotaInterna({ valor = "" }: { valor?: string | undefined }) {
  return (
    <div className="cl-campo">
      <label className="cl-campo__etiqueta" htmlFor="a16g-interna">
        <Rotulo texto="Nota interna (opcional)" />
      </label>
      <span className="cl-entrada">
        <input id="a16g-interna" name="nota_interna" defaultValue={valor} maxLength={500} />
      </span>
    </div>
  );
}

type Borrador = BorradorDecision & { aviso?: string };

/** Una conversación con el asistente: se puede avisar a la persona, con la respuesta corregida. */
export function DialogoGuardar({ alias, respondida, seQuejo, falla, borrador, ...b }: Base & {
  alias: string;
  /** Cuándo recibió la respuesta original. */
  respondida: string;
  seQuejo: boolean;
  falla: string;
  borrador?: Borrador;
}) {
  const { texto, igual } = useCorreccion();
  const [avisar, setAvisar] = useState(true);
  const saludo =
    borrador?.aviso ??
    `Hola. Revisamos lo que te respondió el asistente el ${fecha(respondida)} a las ${hora(respondida)} y lo corregimos.${seQuejo ? " Gracias por avisarnos." : ""} Equipo de Clover.`;
  // Sin tocar el mensaje, sigue a la respuesta corregida.
  const [propio, setPropio] = useState<string | null>(null);
  const mensaje = propio ?? `${saludo}\n\nLa respuesta corregida:\n${texto.trim()}`;
  return (
    <DialogoModeracion
      titulo="¿Guardar la corrección?"
      detalle={`Entra a los ejemplos con los que se evalúa el asistente. La conversación de ${alias} no cambia sin tu aviso.`}
      tono="aprobar"
      abierto={b.abierto && !igual}
      hrefCerrar={b.hrefCerrar}
      hrefDespues={b.hrefDespues}
      accion={guardarCorreccion}
      ocultos={{ id: b.id, texto }}
      textoBoton="Guardar"
      {...(avisar && !mensaje.trim() ? { deshabilitado: `Escribe el mensaje para ${alias} o quita el aviso.` } : {})}
    >
      <Fallas iniciales={borrador?.motivos ?? [falla]} />
      <NotaInterna valor={borrador?.notaInterna} />
      <Marcar name="enviar_aviso" marcada={avisar} alCambiar={setAvisar}>
        Avisarle a {alias} y enviarle la respuesta corregida
      </Marcar>
      {avisar && (
        <Pliegue icono={null} titulo={`Mensaje para ${alias}`} detalle="Léelo o cámbialo">
          <span className="cl-entrada">
            <textarea name="aviso" rows={8} aria-label={`Mensaje para ${alias}`} value={mensaje} maxLength={1200} onChange={(e) => setPropio(e.target.value)} />
          </span>
        </Pliegue>
      )}
    </DialogoModeracion>
  );
}

/** Una respuesta automática: es del rifador, así que se pausa el tema y se le propone el texto. */
export function DialogoGuardarTema({ rifador, tema, reportante, falla, borrador, ...b }: Base & { rifador: string; tema?: string; reportante?: string; falla: string; borrador?: Borrador }) {
  const { texto, igual } = useCorreccion();
  const [pausar, setPausar] = useState(Boolean(tema));
  const [enviar, setEnviar] = useState(true);
  const [avisar, setAvisar] = useState(true);
  return (
    <DialogoModeracion
      titulo={pausar ? "¿Guardar y pausar el tema?" : "¿Guardar la corrección?"}
      detalle={
        <span aria-live="polite">
          {pausar
            ? `Las respuestas automáticas sobre «${tema}» paran hasta que ${rifador} acepte el texto nuevo.`
            : `Entra a los ejemplos con los que se evalúa el asistente. La respuesta automática de ${rifador} no cambia sola.`}
        </span>
      }
      tono={pausar ? "negro" : "aprobar"}
      abierto={b.abierto && !igual}
      hrefCerrar={b.hrefCerrar}
      hrefDespues={b.hrefDespues}
      accion={guardarCorreccion}
      ocultos={{ id: b.id, texto }}
      textoBoton={pausar ? "Guardar y pausar" : "Guardar"}
    >
      <Fallas iniciales={borrador?.motivos ?? [falla]} />
      <NotaInterna valor={borrador?.notaInterna} />
      <div className="pn-marcas">
        {tema && (
          <Marcar name="pausar_tema" marcada={pausar} alCambiar={setPausar}>
            Pausar el tema
          </Marcar>
        )}
        <Marcar name="enviar_rifador" marcada={enviar} alCambiar={setEnviar}>
          Enviarle el texto corregido al rifador
        </Marcar>
        {reportante && (
          <Marcar name="avisar_reportante" marcada={avisar} alCambiar={setAvisar}>
            Avisarle a {reportante} que revisamos su reporte
          </Marcar>
        )}
      </div>
    </DialogoModeracion>
  );
}

/** Reportes solo recibe respuestas automáticas: ahí hay un rifador a quien sancionar. */
export function DialogoEscalar({ automatica, ...b }: Base & { automatica: boolean }) {
  const destinos = [
    { valor: "dcardenas", texto: "Superadministrador", nota: NOMBRE_PERSONA.dcardenas },
    { valor: "vortiz", texto: "Cumplimiento", nota: NOMBRE_PERSONA.vortiz },
    ...(automatica ? [{ valor: "reportes", texto: "Reportes", nota: "Si hay que sancionar al rifador" }] : []),
  ];
  return (
    <DialogoModeracion
      titulo="¿Escalar esta conversación?"
      detalle="La recibe la persona que elijas y sale de tu cola."
      tono="negro"
      abierto={b.abierto}
      hrefCerrar={b.hrefCerrar}
      hrefDespues={b.hrefDespues}
      accion={escalarConversacion}
      ocultos={{ id: b.id }}
      textoBoton="Escalar"
    >
      <fieldset className="pn-revision" aria-label="Quién la recibe">
        {destinos.map((d, i) => (
          <label key={d.valor} className="cl-casilla">
            <input type="radio" name="destino" value={d.valor} defaultChecked={i === 0} />
            <span className="cl-casilla__texto">
              {d.texto}
              <small>{d.nota}</small>
            </span>
          </label>
        ))}
      </fieldset>
      <CampoMotivo id="a16e" opciones={MOTIVOS_ESCALAR} etiquetaDetalle="Nota (obligatorio)" ayuda="Qué tiene que revisar. Queda en la bitácora." />
    </DialogoModeracion>
  );
}

export function DialogoSinCambios(b: Base) {
  const [otro, setOtro] = useState(false);
  return (
    <DialogoModeracion
      titulo="¿Cerrar sin cambios?"
      detalle="La respuesta queda como correcta y sale de la cola."
      tono="negro"
      abierto={b.abierto}
      hrefCerrar={b.hrefCerrar}
      hrefDespues={b.hrefDespues}
      accion={cerrarSinCambios}
      ocultos={{ id: b.id }}
      textoBoton="Cerrar sin cambios"
    >
      <div
        className="pn-dialogo__campos"
        onChange={(e) => {
          if (e.target instanceof HTMLSelectElement) setOtro(e.target.value === "otro");
        }}
      >
        <CampoMotivo id="a16s" opciones={MOTIVOS_SIN_CAMBIOS} detalleOpcional={!otro} etiquetaDetalle={otro ? "Explícalo (obligatorio)" : "Explícalo (opcional)"} />
      </div>
    </DialogoModeracion>
  );
}

export function DialogoLimite({ alias, limite, general, hasta, ...b }: Base & { alias: string; limite: number; /** El límite al que vuelve después. */ general: number; hasta: string }) {
  return (
    <DialogoModeracion
      titulo={`¿Cambiar el límite de ${alias}?`}
      detalle={`Aplica desde ahora hasta el ${fecha(hasta)}. Después vuelve a ${pesos(general)}.`}
      tono="negro"
      abierto={b.abierto}
      hrefCerrar={b.hrefCerrar}
      hrefDespues={b.hrefDespues}
      accion={cambiarLimite}
      ocultos={{ id: b.id }}
      textoBoton="Cambiar límite"
    >
      <div className="cl-campo">
        <label className="cl-campo__etiqueta" htmlFor="a16l-limite">
          Nuevo límite al mes
        </label>
        <span className="cl-entrada">
          <input id="a16l-limite" name="limite" inputMode="numeric" defaultValue={pesos(limite)} required />
        </span>
      </div>
      <CampoMotivo id="a16l" opciones={MOTIVOS_CAMBIAR_LIMITE} />
    </DialogoModeracion>
  );
}
