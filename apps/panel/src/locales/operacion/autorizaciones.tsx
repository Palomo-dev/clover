"use client";
/**
 * A5 · «Registrar la respuesta» (Autorizada · Con observaciones · Negada), «Simular la respuesta»
 * (ensayo) y el radicado que Clover escribe a mano. En el detalle, el botón de la barra envía el
 * formulario (`form=`) y cambia con la respuesta elegida; antes de enviar se confirma en un diálogo.
 */
import { conservar } from "@/locales/envio";
import { createContext, useActionState, useContext, useRef, useState, type ReactNode } from "react";
import type { EstadoAccion } from "@/acciones/comun";
import type { Archivo, RespuestaOperador, TipoRespuesta } from "@/datos/tipos/operacion";
import { MOTIVOS_NEGACION, MOTIVOS_OBSERVACIONES } from "@/datos/tipos/operacion";
import { CampoMotivo, Rotulo } from "@/locales/CampoMotivo";
import { Dialogo, PieDialogo, type TonoBoton } from "@/locales/Dialogo";
import { EnlaceQuieto } from "@/locales/marco";
import { Icono } from "@/locales/Icono";

type Accion = (previo: EstadoAccion, fd: FormData) => Promise<EstadoAccion>;

const RESPUESTAS: [TipoRespuesta, string][] = [
  ["autorizada", "Autorizada"],
  ["con_observaciones", "Con observaciones"],
  ["negada", "Negada"],
];

const BOTON: Record<TipoRespuesta, { texto: string; tono: TonoBoton; clase: string }> = {
  autorizada: { texto: "Registrar la respuesta", tono: "aprobar", clase: "cl-btn cl-btn--compra" },
  con_observaciones: { texto: "Registrar y devolver", tono: "negro", clase: "cl-btn" },
  negada: { texto: "Registrar la negación", tono: "rechazar", clase: "cl-btn cl-btn--alerta" },
};

const Eleccion = createContext<{ tipo: TipoRespuesta; elegir: (t: TipoRespuesta) => void }>({ tipo: "autorizada", elegir: () => {} });

/** Envuelve el detalle: el formulario y el botón de la barra comparten la respuesta elegida. */
export function EleccionRespuesta({ inicial = "autorizada", children }: { inicial?: TipoRespuesta; children: ReactNode }) {
  const [tipo, elegir] = useState<TipoRespuesta>(inicial);
  return <Eleccion.Provider value={{ tipo, elegir }}>{children}</Eleccion.Provider>;
}

export function BotonRegistrar({ formId }: { formId: string }) {
  const { texto, clase } = BOTON[useContext(Eleccion).tipo];
  return (
    <button type="submit" form={formId} className={clase}>
      {texto}
    </button>
  );
}

/** Opciones en una pastilla gris; la elegida, en blanco. Son radios: se recorren con las flechas. */
function Segmentos<T extends string>({ etiqueta, opciones, valor, alElegir }: { etiqueta: string; opciones: [T, string][]; valor: T; alElegir: (v: T) => void }) {
  return (
    <fieldset className="pn-opciones">
      <legend className="cl-oculto">{etiqueta}</legend>
      {opciones.map(([v, t]) => (
        <label key={v}>
          <input type="radio" name="tipo" value={v} checked={valor === v} onChange={() => alElegir(v)} />
          <span>{t}</span>
        </label>
      ))}
    </fieldset>
  );
}

function Campo({ id, etiqueta, ayuda, children }: { id: string; etiqueta: string; ayuda?: string; children: ReactNode }) {
  return (
    <div className="cl-campo">
      <label className="cl-campo__etiqueta" htmlFor={id}>
        <Rotulo texto={etiqueta} />
      </label>
      <span className="cl-entrada">{children}</span>
      {ayuda && (
        <p className="cl-campo__ayuda" id={`${id}-ayuda`}>
          {ayuda}
        </p>
      )}
    </div>
  );
}

const MAXIMO = 10 * 1024 * 1024;
const pesoDe = (bytes: number) => (bytes >= 1_048_576 ? `${(bytes / 1_048_576).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** Un documento por subir o cambiar. Envía el archivo, su nombre y su peso (`nombre_archivo`, `nombre` y `nombre_peso`). */
function CampoArchivo({ nombre, rotulo, detalle, actual, hrefVer }: { nombre: string; rotulo: string; detalle: string; actual?: Archivo; hrefVer?: string }) {
  const [archivo, setArchivo] = useState<Archivo | undefined>(actual);
  const [pesado, setPesado] = useState(false);
  const nuevo = archivo !== actual;
  return (
    <ul role="list" className="cl-documentos">
      <li>
        <Icono nombre={archivo ? "documento" : "subir"} />
        <span className="cl-documentos__nombre">
          {archivo?.nombre ?? rotulo}
          <span> · {pesado ? "Pesa más de 10 MB. Elige otro." : (archivo?.peso ?? detalle)}</span>
        </span>
        {archivo && !nuevo && hrefVer && (
          <EnlaceQuieto className="cl-btn cl-btn--secundario cl-btn--compacto" href={hrefVer} aria-label={`Ver ${archivo.nombre}`}>
            Ver
          </EnlaceQuieto>
        )}
        <label className="cl-btn cl-btn--secundario cl-btn--compacto pn-subir">
          <input
            type="file"
            name={`${nombre}_archivo`}
            className="cl-oculto"
            accept="application/pdf,image/jpeg,image/png"
            aria-label={`${archivo ? "Cambiar" : "Subir"}: ${rotulo.toLowerCase()}`}
            onChange={(e) => {
              const f = e.target.files?.[0];
              const pesado = !!f && f.size > MAXIMO;
              setPesado(pesado);
              if (pesado) e.target.value = "";
              else if (f) setArchivo({ nombre: f.name, peso: pesoDe(f.size) });
            }}
          />
          {archivo ? "Cambiar" : "Subir"}
        </label>
        <input type="hidden" name={nombre} value={archivo?.nombre ?? ""} />
        <input type="hidden" name={`${nombre}_peso`} value={archivo?.peso ?? ""} />
      </li>
    </ul>
  );
}

/** Los campos de cada respuesta. */
function CamposRespuesta({
  id,
  tipo,
  elegir,
  rifador,
  respuesta,
  derechos,
  hrefDocumento,
  estado,
}: {
  id: string;
  tipo: TipoRespuesta;
  elegir: (t: TipoRespuesta) => void;
  rifador: string;
  respuesta?: RespuestaOperador;
  derechos?: string;
  hrefDocumento?: string;
  estado: EstadoAccion;
}) {
  const documento = respuesta?.documento;
  return (
    <>
      <Segmentos etiqueta="Qué respondió la autoridad" opciones={RESPUESTAS} valor={tipo} alElegir={elegir} />
      {tipo === "autorizada" && (
        <>
          <Campo id={`${id}-numero`} etiqueta="Número de autorización" ayuda="Cópialo tal como aparece. Es el que ven los compradores en la ficha, el boleto y los videos.">
            <input id={`${id}-numero`} name="numero" defaultValue={respuesta?.numero ?? ""} placeholder="Como aparece en la resolución" aria-describedby={`${id}-numero-ayuda`} required />
          </Campo>
          <div className="pn-par">
            <Campo id={`${id}-fecha`} etiqueta="Fecha de la resolución">
              <input id={`${id}-fecha`} name="fecha_resolucion" type="date" defaultValue={respuesta?.fechaResolucion ?? ""} required />
            </Campo>
            <Campo id={`${id}-vigente`} etiqueta="Vigente hasta">
              <input id={`${id}-vigente`} name="vigente_hasta" type="date" defaultValue={respuesta?.vigenteHasta ?? ""} required />
            </Campo>
          </div>
          <CampoArchivo
            nombre="documento"
            rotulo="Documento de respuesta"
            detalle="PDF o foto"
            {...(documento ? { actual: documento } : {})}
            {...(hrefDocumento ? { hrefVer: hrefDocumento } : {})}
          />
          <Campo id={`${id}-nota`} etiqueta="Nota interna (opcional)">
            <input id={`${id}-nota`} name="nota" placeholder="Solo la ve el equipo" />
          </Campo>
        </>
      )}
      {tipo === "con_observaciones" && (
        <Campo id={`${id}-observacion`} etiqueta="Observación de la autoridad (cópiala tal como llegó)">
          <textarea id={`${id}-observacion`} name="observacion" rows={3} defaultValue={respuesta?.observacion ?? ""} required minLength={10} />
        </Campo>
      )}
      {tipo !== "autorizada" && (
        <>
          <CampoMotivo
            key={tipo}
            id={`${id}-motivo`}
            opciones={tipo === "negada" ? MOTIVOS_NEGACION : MOTIVOS_OBSERVACIONES}
            etiquetaLista={tipo === "negada" ? "Motivo de la negación (obligatorio)" : "Motivo (obligatorio)"}
            etiquetaDetalle={tipo === "negada" ? "Explicación de la autoridad (cópiala tal como llegó; el rifador la ve)" : "Qué debe corregir el rifador (obligatorio)"}
            {...(estado.campos?.motivo_detalle ? { error: estado.campos.motivo_detalle } : {})}
          />
          {documento && (
            <ul role="list" className="cl-documentos">
              <li>
                <Icono nombre="documento" />
                <span className="cl-documentos__nombre">
                  {documento.nombre}
                  <span> · {documento.peso}</span>
                </span>
                {hrefDocumento && (
                  <EnlaceQuieto className="cl-btn cl-btn--secundario cl-btn--compacto" href={hrefDocumento} aria-label={`Ver ${documento.nombre}`}>
                    Ver
                  </EnlaceQuieto>
                )}
              </li>
            </ul>
          )}
        </>
      )}
      {tipo === "negada" && (
        <p className="pn-nota">
          <Icono nombre="banco" />
          <span>
            La rifa no sale a la venta.{derechos ? ` Los derechos pagados (${derechos}) se devuelven a ${rifador} con doble aprobación en Finanzas.` : ""}
          </span>
        </p>
      )}
      {estado.ok === false && !estado.campos?.motivo_detalle && (
        <p className="cl-campo__error" role="alert">
          {estado.mensaje}
        </p>
      )}
    </>
  );
}

const lleno = (fd: FormData, ...campos: string[]) => campos.every((c) => String(fd.get(c) ?? "").trim());

interface Confirmacion {
  titulo: string;
  detalle: string;
  nota?: string;
  tipo: TipoRespuesta;
}

/** «Registrar la respuesta» en el detalle: el primer envío abre la confirmación; con datos incompletos, va directo y salen los errores. */
export function RegistrarRespuesta({
  formId,
  accion,
  id,
  volver,
  rifador,
  respuesta,
  derechos,
  hrefDocumento,
}: {
  formId: string;
  accion: Accion;
  id: string;
  volver: string;
  rifador: string;
  respuesta?: RespuestaOperador;
  derechos?: string;
  hrefDocumento?: string;
}) {
  const { tipo, elegir } = useContext(Eleccion);
  const [estado, enviar, enviando] = useActionState(accion, {});
  const forma = useRef<HTMLFormElement>(null);
  const confirmado = useRef(false);
  const [pendiente, setPendiente] = useState<Confirmacion | null>(null);

  const confirmar = (fd: FormData): Confirmacion | null => {
    if (tipo === "autorizada") {
      if (!lleno(fd, "numero", "fecha_resolucion", "vigente_hasta")) return null;
      return {
        tipo,
        titulo: "¿Registrar la autorización?",
        detalle: `La ${id} queda autorizada con el número ${String(fd.get("numero"))}. El rifador recibe el aviso y la venta empieza sola. El número aparece en la ficha, los boletos y los videos.`,
      };
    }
    if (!lleno(fd, "motivo_codigo", "motivo_detalle")) return null;
    if (tipo === "negada") {
      return {
        tipo,
        titulo: "¿Registrar la negación?",
        detalle: `La rifa pasa a Rechazada y no se puede vender.${derechos ? ` Se abre la devolución de los derechos (${derechos}) en Finanzas, que pide doble aprobación.` : ""}`,
      };
    }
    if (!lleno(fd, "observacion")) return null;
    return {
      tipo,
      titulo: "¿Registrar y devolver al rifador?",
      detalle: `La ${id} pasa a Devuelta. ${rifador} recibe la observación y lo que debe corregir. Cuando la corrija, se radica de nuevo.`,
      nota: String(fd.get("motivo_detalle")),
    };
  };

  return (
    <>
      <form
        id={formId}
        ref={forma}
        action={enviar}
        className="pn-forma"
        noValidate
        onSubmit={(e) => {
          if (confirmado.current) {
            confirmado.current = false;
            conservar(enviar)(e);
            return;
          }
          const c = confirmar(new FormData(e.currentTarget));
          if (!c) {
            conservar(enviar)(e);
            return;
          }
          e.preventDefault();
          setPendiente(c);
        }}
      >
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="volver" value={volver} />
        <CamposRespuesta
          id="a5"
          tipo={tipo}
          elegir={elegir}
          rifador={rifador}
          estado={estado}
          {...(respuesta ? { respuesta } : {})}
          {...(derechos ? { derechos } : {})}
          {...(hrefDocumento ? { hrefDocumento } : {})}
        />
      </form>
      <Dialogo titulo={pendiente?.titulo ?? ""} detalle={pendiente?.detalle} abierto={!!pendiente} alCerrar={() => setPendiente(null)}>
        <form
          className="pn-dialogo__forma"
          onSubmit={(e) => {
            e.preventDefault();
            confirmado.current = true;
            setPendiente(null);
            forma.current?.requestSubmit();
          }}
        >
          {pendiente?.nota && (
            <p className="pn-nota">
              <Icono nombre="mensajes" />
              <span>{pendiente.nota}</span>
            </p>
          )}
          {pendiente && <PieDialogo alCerrar={() => setPendiente(null)} texto={BOTON[pendiente.tipo].texto} tono={BOTON[pendiente.tipo].tono} enviando={enviando} />}
        </form>
      </Dialogo>
    </>
  );
}

/** «Registra la respuesta» mientras se espera: llegó por ventanilla o por correo. */
export function DialogoRegistrar({
  abierto,
  hrefCerrar,
  accion,
  id,
  rifador,
  derechos,
}: {
  abierto: boolean;
  hrefCerrar: string;
  accion: Accion;
  id: string;
  rifador: string;
  derechos?: string;
}) {
  const [estado, enviar, enviando] = useActionState(accion, {});
  const [tipo, setTipo] = useState<TipoRespuesta>("autorizada");
  const [listo, setListo] = useState(false);
  return (
    <Dialogo titulo="Registra la respuesta" detalle="Úsalo si llegó por ventanilla o por correo de la autoridad." abierto={abierto} hrefCerrar={hrefCerrar} ancho={580}>
      <form
        action={enviar} onSubmit={conservar(enviar)}
        className="pn-dialogo__forma"
        noValidate
        onChange={(e) => setListo(lleno(new FormData(e.currentTarget), "numero", "fecha_resolucion", "vigente_hasta"))}
      >
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="volver" value={hrefCerrar} />
        <CamposRespuesta id="a5-otro" tipo={tipo} elegir={setTipo} rifador={rifador} estado={estado} {...(derechos ? { derechos } : {})} />
        <PieDialogo hrefCerrar={hrefCerrar} texto={BOTON[tipo].texto} tono={BOTON[tipo].tono} enviando={enviando} bloqueado={tipo === "autorizada" && !listo} />
      </form>
    </Dialogo>
  );
}

type Simulada = TipoRespuesta | "sin_respuesta";

export function SimularRespuesta({ formId, accion, id, volver }: { formId: string; accion: Accion; id: string; volver: string }) {
  const [estado, enviar] = useActionState(accion, {});
  const [tipo, setTipo] = useState<Simulada>("autorizada");
  return (
    <form id={formId} action={enviar} onSubmit={conservar(enviar)} className="pn-forma">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="volver" value={volver} />
      <Segmentos etiqueta="Respuesta simulada" opciones={[...RESPUESTAS, ["sin_respuesta", "Sin respuesta"]]} valor={tipo} alElegir={setTipo} />
      <Campo id="a5-demora" etiqueta="Demora">
        <select id="a5-demora" name="demora" defaultValue="0">
          <option value="0">0 días hábiles</option>
          <option value="5">5 días hábiles</option>
          <option value="15">15 días hábiles</option>
          <option value="16">16 días hábiles (vence el plazo)</option>
        </select>
        <Icono nombre="abajo" tam={16} />
      </Campo>
      <p className="pn-nota">
        <Icono nombre="info" />
        <span>Es una simulación: no se envía nada y la rifa no puede salir a la venta con este número.</span>
      </p>
      {estado.ok === false && (
        <p className="cl-campo__error" role="alert">
          {estado.mensaje}
        </p>
      )}
    </form>
  );
}

/** Lo que escribe quien radicó en la ventanilla: número, fecha, hora y sello. Van dentro de `DialogoAccion`. */
export function CamposRadicado({ ahora }: { ahora: string }) {
  const [dia, setDia] = useState(ahora.slice(0, 10));
  const [hora, setHora] = useState(ahora.slice(11, 16));
  return (
    <>
      <Campo id="a5-radicado-numero" etiqueta="Número de radicado">
        <input id="a5-radicado-numero" name="radicado" placeholder="RAD-2026-00000, como aparece en el sello" required />
      </Campo>
      <div className="pn-par">
        <Campo id="a5-radicado-dia" etiqueta="Fecha">
          <input id="a5-radicado-dia" type="date" value={dia} onChange={(e) => setDia(e.target.value)} required />
        </Campo>
        <Campo id="a5-radicado-hora" etiqueta="Hora">
          <input id="a5-radicado-hora" type="time" value={hora} onChange={(e) => setHora(e.target.value)} required />
        </Campo>
      </div>
      <input type="hidden" name="fecha" value={dia && hora ? `${dia}T${hora}` : ""} />
      <CampoArchivo nombre="comprobante" rotulo="Sello de recibido" detalle="PDF o foto" />
    </>
  );
}
