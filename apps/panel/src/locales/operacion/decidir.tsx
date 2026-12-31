"use client";
/**
 * A6 · Decidir una duda del resultado. Toda la hoja es un solo formulario: el número se elige arriba y el botón de la
 * barra dice exactamente qué va a pasar. Lo escrito no se pierde si el servidor devuelve un error.
 */
import { createContext, startTransition, useActionState, useContext, useId, useState, type ReactNode } from "react";
import type { EstadoAccion } from "@/acciones/comun";
import { cambiarFechaSorteo, decidirSorteo } from "@/acciones/lectura";
import type { OpcionResultado } from "@/datos/tipos/lectura";
import { Dialogo, PieDialogo } from "@/locales/Dialogo";
import { conservar } from "@/locales/envio";
import { Icono, type NombreIcono } from "@/locales/Icono";
import { diaLargo } from "@/locales/operacion/fechas-sorteo";

type Accion = (previo: EstadoAccion, fd: FormData) => Promise<EstadoAccion>;

interface Decision {
  estado: EstadoAccion;
  enviando: boolean;
  opciones: OpcionResultado[];
  eleccion: string;
  elegir: (v: string) => void;
  numero: string;
  serie: string;
  escribir: (campo: "numero" | "serie", v: string) => void;
}

const Contexto = createContext<Decision | null>(null);
const useDecision = (): Decision => {
  const c = useContext(Contexto);
  if (!c) throw new Error("Falta <FormaDecision>.");
  return c;
};

/** `inicial`: la fuente que ya viene elegida, o «escribir» si hay que escribir el resultado. */
export function FormaDecision({ id, volver, opciones, inicial, pasaDia, children }: { id: string; volver: string; opciones: OpcionResultado[]; inicial: string; /** La rifa pasa al día en que jugó la lotería. */ pasaDia: boolean; children: ReactNode }) {
  const [estado, enviar, enviando] = useActionState(decidirSorteo, {} as EstadoAccion);
  const [eleccion, elegir] = useState(inicial);
  const [escrito, setEscrito] = useState({ numero: "", serie: "" });
  return (
    <Contexto
      value={{ estado, enviando, opciones, eleccion, elegir, ...escrito, escribir: (campo, v) => setEscrito((e) => ({ ...e, [campo]: v })) }}
    >
      <form action={enviar} onSubmit={conservar(enviar)} className="pn-decidir" noValidate>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="volver" value={volver} />
        <input type="hidden" name="fuente" value={eleccion} />
        {pasaDia && <input type="hidden" name="pasar_fecha" value="si" />}
        {children}
      </form>
    </Contexto>
  );
}

const quienGana = (o: OpcionResultado) => `Gana el boleto ${o.boleto} · ${o.titular ?? "nadie lo compró"}`;

function Falla({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p className="cl-campo__error" role="alert" {...(id ? { id } : {})}>
      {children}
    </p>
  );
}

/** «¿Cuál es el número?». `ninguno`: se puede escribir otro. */
export function OpcionesNumero({ opciones, ninguno }: { opciones: { valor: string; numero: string; titulo: string; detalle?: string }[]; ninguno?: string }) {
  const d = useDecision();
  const nombre = useId();
  const todas = [
    ...opciones.map((o) => {
      const op = d.opciones.find((x) => String(x.fuente) === o.valor);
      return { ...o, detalle: o.detalle ?? (op ? quienGana(op) : "") };
    }),
    ...(ninguno ? [{ valor: "escribir", numero: "····", titulo: ninguno, detalle: "Lo escribes tú y lo confirma otra persona" }] : []),
  ];
  const error = d.estado.campos?.fuente;
  return (
    <fieldset className="pn-elige" {...(error ? { "aria-describedby": `${nombre}-error` } : {})}>
      <legend className="cl-oculto">¿Cuál es el número?</legend>
      {todas.map((o) => (
        <label key={o.valor} className="pn-elige__op">
          <input type="radio" name={`opcion-${nombre}`} value={o.valor} checked={d.eleccion === o.valor} onChange={() => d.elegir(o.valor)} />
          <b className="pn-elige__num" aria-hidden={o.valor === "escribir"}>
            {o.numero}
          </b>
          <span>
            <b>{o.titulo}</b>
            <small>{o.detalle}</small>
          </span>
        </label>
      ))}
      {error && <Falla id={`${nombre}-error`}>{error}</Falla>}
    </fieldset>
  );
}

/** «Abrí las dos copias y comparé…»: solo si el número se elige; si se escribe, la evidencia es la foto. */
export function CasillaRevise({ texto }: { texto: string }) {
  const d = useDecision();
  if (d.eleccion === "escribir") return null;
  return (
    <div className="cl-campo">
      <input type="hidden" name="pide_revise" value="si" />
      <label className="cl-casilla">
        <input type="checkbox" name="revise" />
        <span className="cl-casilla__texto">{texto}</span>
      </label>
      {d.estado.campos?.revise && <Falla>{d.estado.campos.revise}</Falla>}
    </div>
  );
}

function Campo({
  nombre, etiqueta, inicial = "", cifras, tipo = "text", icono, ayuda, placeholder, valor, alCambiar, error, minimo, bloqueado = false,
}: {
  nombre: string;
  etiqueta: string;
  inicial?: string;
  cifras?: number;
  tipo?: "text" | "date";
  icono?: NombreIcono;
  ayuda?: string;
  placeholder?: string;
  valor?: string;
  alCambiar?: (v: string) => void;
  error?: string;
  minimo?: string;
  /** Se ve, pero no se cambia ni se envía. */
  bloqueado?: boolean;
}) {
  const id = useId();
  const [propio, setPropio] = useState(inicial);
  const pie = error ? `${id}-error` : ayuda ? `${id}-ayuda` : undefined;
  return (
    <div className={`cl-campo${error ? " is-error" : ""}`}>
      <label className="cl-campo__etiqueta" htmlFor={id}>
        {etiqueta}
      </label>
      <span className="cl-entrada">
        {icono && <Icono nombre={icono} />}
        <input
          id={id}
          type={tipo}
          autoComplete="off"
          value={valor ?? propio}
          onChange={(e) => {
            const v = cifras ? e.target.value.replace(/\D/g, "").slice(0, cifras) : e.target.value;
            (alCambiar ?? setPropio)(v);
          }}
          {...(bloqueado ? { readOnly: true } : { name: nombre })}
          {...(cifras ? { inputMode: "numeric" as const } : {})}
          {...(minimo ? { min: minimo } : {})}
          {...(placeholder ? { placeholder } : {})}
          {...(pie ? { "aria-describedby": pie } : {})}
          {...(error ? { "aria-invalid": true as const } : {})}
        />
      </span>
      {error ? <Falla id={`${id}-error`}>{error}</Falla> : ayuda && (
        <p className="cl-campo__ayuda" id={`${id}-ayuda`}>
          {ayuda}
        </p>
      )}
    </div>
  );
}

function CampoFoto({ etiqueta, error }: { etiqueta: string; error?: string }) {
  const [nombre, setNombre] = useState("");
  const id = useId();
  return (
    <div className={`cl-campo${error ? " is-error" : ""}`}>
      <span className="cl-campo__etiqueta" id={id}>
        {etiqueta}
      </span>
      <span className="pn-foto">
        <Icono nombre={nombre ? (/\.pdf$/i.test(nombre) ? "documento" : "imagen") : "subir"} />
        <span aria-live="polite">{nombre || "Sin archivo"}</span>
        <label className="cl-btn cl-btn--secundario cl-btn--compacto pn-subir">
          <input type="file" name="evidencia" className="cl-oculto" accept="application/pdf,image/jpeg,image/png" aria-labelledby={id} onChange={(e) => setNombre(e.target.files?.[0]?.name ?? "")} />
          {nombre ? "Cambiar" : "Subir"}
        </label>
      </span>
      {error && <Falla>{error}</Falla>}
    </div>
  );
}

/**
 * Lo que la persona ve en la fuente que Clover no pudo leer, o el resultado completo si no se pudo leer ninguna.
 * `pagina`: esa fuente tiene su página y alcanza con el enlace. `soloSi`: solo sale al elegir «Ninguno».
 */
export function CamposEscritos({ origen, pagina, fecha, soloSi = false }: { origen?: string; pagina?: string; fecha?: string; soloSi?: boolean }) {
  const d = useDecision();
  if (soloSi && d.eleccion !== "escribir") return null;
  const e = d.estado.campos ?? {};
  const err = (k: string) => (e[k] ? { error: e[k] as string } : {});
  const igual = d.opciones.find((o) => o.numero === d.numero && o.serie === d.serie);
  const completo = d.numero.length === 4 && d.serie.length === 3;
  return (
    <>
      <div className="pn-campos">
        <Campo nombre="numero" etiqueta="Premio mayor" cifras={4} valor={d.numero} alCambiar={(v) => d.escribir("numero", v)} {...err("numero")} />
        <Campo nombre="serie" etiqueta="Serie" cifras={3} valor={d.serie} alCambiar={(v) => d.escribir("serie", v)} {...err("serie")} />
        <Campo nombre="numero_sorteo" etiqueta="Número de sorteo" cifras={6} placeholder="Si aparece" {...err("numero_sorteo")} />
      </div>
      <div className="pn-campos is-dos">
        {origen ? (
          <>
            <input type="hidden" name="origen" value={origen} />
            <Campo nombre="enlace_fuente" etiqueta="Enlace de la página" icono="enlace" inicial={pagina ?? ""} placeholder="https://" {...err("enlace_fuente")} />
          </>
        ) : (
          <Campo nombre="origen" etiqueta="De dónde lo sacaste" placeholder="Transmisión en vivo, acta, publicación" {...err("origen")} />
        )}
        <CampoFoto etiqueta={origen ? "Foto o captura" : "Foto, captura o acta"} {...err("evidencia")} />
      </div>
      {fecha && (
        <div className="pn-campos is-dos">
          <Campo nombre="fecha_sorteo" etiqueta="Día en que jugó la lotería" tipo="date" inicial={fecha} ayuda="Cámbialo solo si jugó otro día" {...err("fecha_sorteo")} />
        </div>
      )}
      {completo && d.opciones.length > 0 && (
        <p className={`pn-ok${igual ? "" : " is-no"}`} role="status">
          <Icono nombre={igual ? "check" : "alerta"} />
          {igual ? `Coincide con lo que ya teníamos: ${minusculaInicial(quienGana(igual))}` : "No coincide con lo que ya teníamos: lo confirma otra persona"}
        </p>
      )}
    </>
  );
}
const minusculaInicial = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** El porqué del cambio de día: lo leen los compradores. */
export function CamposDelCambio({ motivo }: { motivo: string }) {
  const { estado } = useDecision();
  const e = estado.campos ?? {};
  return (
    <div className="pn-campos is-dos">
      <Campo nombre="motivo" etiqueta="Motivo" inicial={motivo} ayuda="Lo leen los compradores" {...(e.motivo ? { error: e.motivo } : {})} />
      <Campo nombre="enlace" etiqueta="Enlace del aviso de la lotería (opcional)" icono="enlace" placeholder="https://" {...(e.enlace ? { error: e.enlace } : {})} />
    </div>
  );
}

const CON_CAMPO = ["fuente", "revise", "numero", "serie", "numero_sorteo", "origen", "enlace_fuente", "fecha_sorteo", "evidencia", "motivo", "enlace"];

/** Un error que no es de ningún campo a la vista. */
export function ErrorDecision() {
  const { estado } = useDecision();
  if (estado.ok !== false || Object.keys(estado.campos ?? {}).some((k) => CON_CAMPO.includes(k))) return null;
  return <Falla>{estado.mensaje}</Falla>;
}

/** El botón dice el número y, si la rifa cambia de día, el día. Verde si confirma; negro si falta otra persona. */
export function BotonDecidir({ alDia }: { /** «sábado 26». */ alDia?: string }) {
  const d = useDecision();
  const escribe = d.eleccion === "escribir";
  const elegida = escribe ? d.opciones.find((o) => o.numero === d.numero && o.serie === d.serie) : d.opciones.find((o) => String(o.fuente) === d.eleccion);
  const texto = elegida ? (alDia ? `Pasar al ${alDia} y confirmar ${elegida.numero}` : `Confirmar ${elegida.numero}`) : "Guardar y pedir confirmación";
  return (
    <button type="submit" className={`cl-btn${elegida ? " cl-btn--compra" : ""}`} disabled={d.enviando || (!escribe && !elegida)} aria-busy={d.enviando}>
      {d.enviando ? "Guardando…" : texto}
    </button>
  );
}

/** Un botón que hace una sola cosa, sin diálogo. Sirve dentro y fuera de otro formulario. */
export function BotonAccion({ accion, datos, children }: { accion: Accion; datos: Record<string, string>; children: ReactNode }) {
  const [estado, enviar, enviando] = useActionState(accion, {} as EstadoAccion);
  return (
    <>
      <button
        type="button"
        className="cl-btn cl-btn--secundario"
        disabled={enviando}
        aria-busy={enviando}
        onClick={() => {
          const fd = new FormData();
          for (const [k, v] of Object.entries(datos)) fd.set(k, v);
          startTransition(() => enviar(fd));
        }}
      >
        {enviando ? "Un momento…" : children}
      </button>
      {estado.ok === false && (
        <p className="cl-campo__error pn-error-barra" role="alert">
          {estado.mensaje}
        </p>
      )}
    </>
  );
}

/** «Cambiar la fecha del sorteo»: la fecha, por qué y lo que le pasa a cada quien. */
export function DialogoFecha({
  id, abierto, hrefCerrar, detalle, inicial, minima, hora, loteria, diasDeJuego, motivo, deClover, conAutorizacion, efectos,
}: {
  id: string;
  abierto: boolean;
  hrefCerrar: string;
  detalle: string;
  inicial: string;
  minima: string;
  hora: string;
  loteria: string;
  /** Los días en que juega. Otro se puede (un sorteo extraordinario), con advertencia. */
  diasDeJuego: string[];
  motivo: string;
  /** La fecha la propuso Clover. */
  deClover: boolean;
  conAutorizacion: boolean;
  efectos: { fuerte: string; resto: string; icono: NombreIcono }[];
}) {
  const [estado, enviar, enviando] = useActionState(cambiarFechaSorteo, {} as EstadoAccion);
  const [fecha, setFecha] = useState(inicial);
  const noJuega = fecha !== "" && diasDeJuego.length > 0 && !diasDeJuego.includes(fecha);
  const e = estado.campos ?? {};
  const err = (k: string) => (e[k] ? { error: e[k] as string } : {});
  const conocido = ["fecha", "motivo", "enlace", "acto"].some((k) => e[k]);
  return (
    <Dialogo titulo="Cambiar la fecha del sorteo" abierto={abierto} hrefCerrar={hrefCerrar} detalle={detalle} ancho={600}>
      <form action={enviar} onSubmit={conservar(enviar)} className="pn-dialogo__forma" noValidate>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="volver" value={hrefCerrar} />
        <input type="hidden" name="con_autorizacion" value={conAutorizacion ? "si" : "no"} />
        <div className="pn-campos is-dos">
          <Campo nombre="fecha" etiqueta="Nueva fecha" tipo="date" valor={fecha} alCambiar={setFecha} minimo={minima} ayuda={deClover ? "La propuso Clover" : "El día en que juega la lotería"} {...err("fecha")} />
          <Campo nombre="hora" etiqueta="Hora" icono="reloj" inicial={hora} ayuda="La de la lotería" bloqueado />
        </div>
        {noJuega && (
          <p className="pn-nota is-mal" role="status">
            <Icono nombre="alerta" />
            <span>
              Según el calendario, la {loteria} no juega el {diaLargo(fecha)}. Revisa su aviso antes de cambiar la fecha.
            </span>
          </p>
        )}
        <Campo nombre="motivo" etiqueta="Motivo" inicial={motivo} ayuda="Lo leen los compradores" {...err("motivo")} />
        {conAutorizacion && <Campo nombre="acto" etiqueta="Acto que autoriza el cambio" placeholder="Acto 0412 de 2026" {...err("acto")} />}
        <Campo nombre="enlace" etiqueta="Enlace del aviso de la lotería (opcional)" icono="enlace" placeholder="https://" {...err("enlace")} />
        <ul className="pn-efectos">
          {efectos.map((x) => (
            <li key={x.fuerte}>
              <Icono nombre={x.icono} />
              <span>
                <b>{x.fuerte}</b> {x.resto}
              </span>
            </li>
          ))}
        </ul>
        {estado.ok === false && !conocido && <Falla>{estado.mensaje}</Falla>}
        <PieDialogo hrefCerrar={hrefCerrar} texto={conAutorizacion ? "Pedir el cambio" : "Cambiar la fecha"} tono="aprobar" enviando={enviando} />
      </form>
    </Dialogo>
  );
}
