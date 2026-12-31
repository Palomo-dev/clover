"use client";
/**
 * Formularios de la cabina y la transmisión en la página (no en diálogo): armar, aprobar el
 * armado, firmar el acta, el procedimiento de falla y la prueba del canal alterno. Ninguno
 * pide, repite ni elige un número.
 */
import { useActionState, useId, useState, type FormEvent } from "react";
import type { EstadoAccion } from "@/acciones/comun";
import type { OpcionMotivo } from "@/datos/tipos/comun";
import { QUITAR_AVISO } from "@/datos/tipos/operacion";
import { Icono } from "@/locales/Icono";
import { conservar } from "@/locales/envio";

const INICIAL: EstadoAccion = {};

type Accion = (previo: EstadoAccion, fd: FormData) => Promise<EstadoAccion>;

const Ocultos = ({ ocultos }: { ocultos: Record<string, string> }) => (
  <>
    {Object.entries(ocultos).map(([k, v]) => (
      <input key={k} type="hidden" name={k} value={v} />
    ))}
  </>
);

const ErrorForma = ({ texto }: { texto: string | undefined }) =>
  texto ? (
    <p className="cl-campo__error" role="alert">
      {texto}
    </p>
  ) : null;

/** Formulario con un botón Trébol y, si la pide, una casilla que hay que marcar. Muestra el error del servidor. */
export function FormularioAccion({
  accion,
  ocultos,
  textoBoton,
  casilla,
  etiqueta,
}: {
  accion: Accion;
  ocultos: Record<string, string>;
  textoBoton: string;
  casilla?: { nombre: string; texto: string; falta: string };
  etiqueta: string;
}) {
  const [estado, enviar, enviando] = useActionState(accion, INICIAL);
  const [falta, setFalta] = useState(false);
  const id = useId();
  function revisar(e: FormEvent<HTMLFormElement>) {
    const marcada = !casilla || new FormData(e.currentTarget).has(casilla.nombre);
    setFalta(!marcada);
    if (marcada) conservar(enviar)(e);
    else e.preventDefault();
  }
  const error = falta ? casilla?.falta : estado.ok === false ? estado.mensaje : undefined;
  return (
    <form action={enviar} onSubmit={revisar} className="pn-forma" aria-label={etiqueta} noValidate>
      <Ocultos ocultos={ocultos} />
      {casilla && (
        <label className="cl-casilla" htmlFor={id}>
          <input id={id} type="checkbox" name={casilla.nombre} aria-invalid={falta || undefined} onChange={() => setFalta(false)} />
          <span className="cl-casilla__texto">{casilla.texto}</span>
        </label>
      )}
      <ErrorForma texto={error} />
      <button type="submit" className="cl-btn cl-btn--compra" disabled={enviando}>
        {textoBoton}
      </button>
    </form>
  );
}

/** «Qué hacer, con doble control». Reenviar está por definir con la autoridad: se ve, pero no se puede elegir. */
export function FormularioFalla({ accion, ocultos, hasta, opciones }: {
  accion: Accion;
  ocultos: Record<string, string>;
  /** «10:50»: hasta cuándo se sigue esperando. */
  hasta: string;
  opciones: OpcionMotivo[];
}) {
  const [estado, enviar, enviando] = useActionState(accion, INICIAL);
  const [codigo, setCodigo] = useState(opciones[0]?.codigo ?? "");
  const [opcion, setOpcion] = useState("seguir_esperando");
  const caminos = [
    { valor: "seguir_esperando", titulo: `Seguir esperando hasta las ${hasta}`, detalle: "La solicitud original todavía puede responder." },
    { valor: "reenviar", titulo: "Reenviar la misma solicitud", detalle: "No disponible: falta que la autoridad diga si se permite el mismo día." },
    { valor: "suspender_reprogramar", titulo: "Suspender y pedir reprogramación", detalle: "La autoridad pone la nueva fecha." },
  ];
  return (
    <form action={enviar} onSubmit={conservar(enviar)} className="pn-forma" aria-label="Qué hacer con la falla" noValidate>
      <Ocultos ocultos={ocultos} />
      <fieldset className="pn-caminos">
        <legend className="cl-oculto">Qué hacer</legend>
        {caminos.map((c) => (
          <label key={c.valor}>
            <input type="radio" name="opcion" value={c.valor} checked={opcion === c.valor} disabled={c.valor === "reenviar"} onChange={() => setOpcion(c.valor)} />
            <span>
              <b>{c.titulo}</b>
              <small>{c.detalle}</small>
            </span>
            {c.valor === "reenviar" && <Icono nombre="candado" tam={16} />}
          </label>
        ))}
      </fieldset>
      <div className="cl-campo">
        <label className="cl-oculto" htmlFor="ta-motivo-codigo">
          Motivo
        </label>
        <span className="cl-entrada">
          <select id="ta-motivo-codigo" name="motivo_codigo" value={codigo} onChange={(e) => setCodigo(e.target.value)}>
            {opciones.map((o) => (
              <option key={o.codigo} value={o.codigo}>
                {o.texto}
              </option>
            ))}
          </select>
          <Icono nombre="abajo" tam={16} />
        </span>
      </div>
      <div className="cl-campo">
        <label className="cl-oculto" htmlFor="ta-motivo-detalle">
          Explica el motivo
        </label>
        <span className="cl-entrada">
          <input id="ta-motivo-detalle" name="motivo_detalle" defaultValue="" placeholder="Explica el motivo: queda en el acta" />
        </span>
      </div>
      <ErrorForma texto={estado.ok === false ? estado.mensaje : undefined} />
      <button type="submit" className="cl-btn cl-btn--compra" disabled={enviando}>
        Proponer y pedir la segunda firma
      </button>
    </form>
  );
}

/** Lista de la prueba del canal alterno y sus notas: dos piezas de un mismo formulario. */
export function FormularioPrueba({ accion, ocultos, lista, notas }: {
  accion: Accion;
  ocultos: Record<string, string>;
  lista: { codigo: string; texto: string; ok: boolean }[];
  notas?: string;
}) {
  const [estado, enviar, enviando] = useActionState(accion, INICIAL);
  const [ok, setOk] = useState(() => new Set(lista.filter((i) => i.ok).map((i) => i.codigo)));
  return (
    <form action={enviar} onSubmit={conservar(enviar)} className="pn-escena__pila" aria-label="Lista de la prueba" noValidate>
      <Ocultos ocultos={ocultos} />
      <section className="pn-pieza" aria-label="Lista de la prueba">
        <div className="pn-pieza__cabeza">
          <h2>Lista de la prueba</h2>
          <span className="pn-tenue" aria-live="polite">
            {ok.size} de {lista.length}
          </span>
        </div>
        <div className="pn-lista-prueba">
          {lista.map((i) => (
            <label key={i.codigo} className="cl-casilla">
              <input
                type="checkbox"
                name="ok"
                value={i.codigo}
                checked={ok.has(i.codigo)}
                onChange={(e) => {
                  const nueva = new Set(ok);
                  if (e.target.checked) nueva.add(i.codigo);
                  else nueva.delete(i.codigo);
                  setOk(nueva);
                }}
              />
              <span className="cl-casilla__texto">{i.texto}</span>
            </label>
          ))}
        </div>
      </section>
      <section className="pn-pieza" aria-label="Notas">
        <div className="pn-pieza__cabeza">
          <h2 id="ta-notas-titulo">Notas</h2>
        </div>
        <div className="pn-forma">
          <span className="cl-entrada">
            <input id="ta-notas" name="notas" aria-labelledby="ta-notas-titulo" defaultValue={notas ?? ""} placeholder="Todo en orden salvo el gráfico; repetir a las 16:00" />
          </span>
          <ErrorForma texto={estado.ok === false ? estado.mensaje : undefined} />
          <button type="submit" className="cl-btn cl-btn--compra" disabled={enviando}>
            Guardar la prueba
          </button>
        </div>
      </section>
    </form>
  );
}

/** Se elige de la lista: así nadie puede escribir un número ganador en pantalla. */
export function CampoAviso({ avisos, puesto }: { avisos: readonly string[]; /** El que ya se está mostrando. */ puesto?: string }) {
  const opciones = [...avisos.map((x) => ({ valor: x, texto: x === puesto ? `${x} (en pantalla)` : x })), ...(puesto ? [{ valor: QUITAR_AVISO, texto: "Quitar el aviso" }] : [])];
  return (
    <fieldset className="pn-lista-casillas">
      <legend className="cl-campo__etiqueta">Aviso</legend>
      {opciones.map((o) => (
        <label key={o.valor} className="cl-casilla">
          <input type="radio" name="aviso" value={o.valor} required />
          <span className="cl-casilla__texto">{o.texto}</span>
        </label>
      ))}
    </fieldset>
  );
}
