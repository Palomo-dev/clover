/**
 * Bloques que se repiten en varias pantallas: etiqueta de estado, sugerencia del asistente,
 * doble aprobación, decisión bloqueada e historial. Componen las piezas de @clover/ui-web.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { SeccionDetalle, SugerenciaAsistente } from "@clover/ui-web";
import type { Actor, DobleAprobacion, Etiqueta as TEtiqueta, EventoHistorial, Persona, Sugerencia as TSugerencia } from "@/datos/tipos/comun";
import { ConMono } from "./ConMono";
import { Icono, type NombreIcono } from "./Icono";
import { fechaCorta } from "./formato";

export { ColaVacia, ErrorCarga } from "./estados";

/** Etiqueta de estado con su tono. Siempre dice con palabras lo que marca el color. */
export function Etiqueta({ etiqueta, className }: { etiqueta: TEtiqueta; className?: string }) {
  return <span className={`cl-etiqueta cl-etiqueta--${etiqueta.tono}${className ? ` ${className}` : ""}`}>{etiqueta.texto}</span>;
}

/** Lo que propone el asistente. Nunca es una decisión: los botones de decidir van aparte. */
export function Sugerencia({ sugerencia, accion }: { sugerencia: TSugerencia; accion?: ReactNode }) {
  return (
    <SugerenciaAsistente role="note" aria-label="Sugerencia del asistente" titulo={sugerencia.accion} confianza={sugerencia.confianza} accion={accion}>
      <p>
        <ConMono texto={sugerencia.motivo} />
      </p>
      {sugerencia.senales && sugerencia.senales.length > 0 && (
        <ul className="pn-senales">
          {sugerencia.senales.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      )}
    </SugerenciaAsistente>
  );
}

/** «Aprobación 1 de 2 · Camila Ríos · 04/12 09:15», y quién falta. */
export function BloqueDobleAprobacion({ doble, equipo }: { doble: DobleAprobacion; equipo: Persona[] }) {
  const nombre = (clave: string) => equipo.find((p) => p.clave === clave)?.nombre ?? clave;
  const paso = (estado: string, icono: NombreIcono, titulo: string, detalle?: string) => (
    <li className={estado}>
      <span className="pn-linea__marca">
        <Icono nombre={icono} tam={16} />
      </span>
      <div>
        <b>{titulo}</b>
        {detalle && <p>{detalle}</p>}
      </div>
    </li>
  );
  const quien = (a: { quien: string; cuando: string }) => `${nombre(a.quien)} · ${fechaCorta(a.cuando)}`;
  return (
    <ol className="pn-linea" aria-label="Doble aprobación">
      {paso("is-hecho", "check", "Aprobación 1 de 2", quien(doble.primera))}
      {doble.segunda
        ? paso("is-hecho", "check", "Aprobación 2 de 2", quien(doble.segunda))
        : doble.rechazo
          ? paso("is-falla", "cerrar", "Rechazada", quien(doble.rechazo))
          : paso("is-falta", "reloj", "Falta la segunda aprobación", "Debe darla otra persona.")}
    </ol>
  );
}

/** Nota con ícono bajo las acciones: por qué algo está bloqueado, o qué pasa al decidir. */
export function Razon({ children, icono = "candado", id }: { children: ReactNode; icono?: NombreIcono; id?: string }) {
  return (
    <p className="pn-razon" id={id}>
      <Icono nombre={icono} />
      <span>{children}</span>
    </p>
  );
}

/** Botón que la persona no puede usar, con la razón escrita debajo y enlazada para el lector. */
export function BotonBloqueado({ texto, razon, id }: { texto: string; razon: ReactNode; id: string }) {
  return (
    <>
      <button type="button" className="cl-btn" disabled aria-describedby={`${id}-razon`}>
        <Icono nombre="candado" tam={16} />
        {texto}
      </button>
      <Razon id={`${id}-razon`}>{razon}</Razon>
    </>
  );
}

export function nombreActor(actor: Actor, equipo: Persona[]): string {
  switch (actor.tipo) {
    case "persona":
      return equipo.find((p) => p.clave === actor.clave)?.nombre ?? actor.clave;
    case "usuario":
      return actor.id;
    case "asistente":
      return "Asistente";
    case "sistema":
      return "Sistema";
    case "externo":
      return actor.nombre;
    case "regla":
      return `Regla: ${actor.nombre}`;
  }
}

/** «Aprobó el perfil» → «aprobó el perfil»: sigue al nombre. Las siglas quedan igual. */
const enFrase = (s: string) => (/^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);

/** Sección «Historial» del detalle: cuándo, quién y qué hizo, con enlace a la bitácora. */
export function Historial({
  eventos,
  equipo = [],
  hrefBitacora,
}: {
  eventos: (EventoHistorial & { quien?: string })[];
  /** Para resolver el nombre de cada persona. Sobra si los eventos ya traen `quien`. */
  equipo?: Persona[];
  hrefBitacora?: string;
}) {
  return (
    <SeccionDetalle
      titulo="Historial"
      accion={
        hrefBitacora && (
          <Link className="cl-enlace" href={hrefBitacora}>
            Ver todo en la bitácora
          </Link>
        )
      }
    >
      <ol className="pn-historial">
        {eventos.map((e, i) => (
          <li key={`${e.cuando}-${i}`}>
            <time dateTime={e.cuando}>{fechaCorta(e.cuando)}</time>
            <span>
              <b>{e.quien ?? nombreActor(e.actor, equipo)}</b> <ConMono texto={enFrase(e.accion)} />
              {e.detalle ? ` · ${e.detalle}` : ""}
            </span>
          </li>
        ))}
      </ol>
    </SeccionDetalle>
  );
}
