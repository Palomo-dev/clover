/**
 * Bloques del panel que se repiten en varias pantallas (COMUN §7 y §8, FALTAN.md).
 * Componentes de servidor y cliente a la vez (sin estado). El marcado es el del
 * diseño aprobado (diseno/panel/fuente/*.html), con las clases cl- y px-.
 */
import type { ReactNode } from "react";
import type { Actor, DobleAprobacion, Etiqueta as TEtiqueta, EventoHistorial, Persona, Sugerencia as TSugerencia } from "@/datos/tipos/comun";
import { ConMono } from "./ConMono";
import { Icono, type NombreIcono } from "./Icono";
import { fechaHora } from "./formato";

/** Etiqueta de estado con su tono (CONSTRUIR §4). Las de alerta llevan ícono. */
export function Etiqueta({ etiqueta, className }: { etiqueta: TEtiqueta; className?: string }) {
  return (
    <span className={`cl-etiqueta cl-etiqueta--${etiqueta.tono}${className ? ` ${className}` : ""}`}>
      {etiqueta.tono === "alerta" && <Icono nombre="alerta" tam={16} />}
      {etiqueta.texto}
    </span>
  );
}

/** «Sugerencia del asistente»: nunca es una decisión. Los botones de decidir van aparte. */
export function Sugerencia({ sugerencia, pie }: { sugerencia: TSugerencia; pie?: string }) {
  return (
    <div className="px-sugerencia" role="note" aria-label="Sugerencia del asistente">
      <Icono nombre="asistente" />
      <div className="px-sugerencia__cuerpo">
        <div className="px-sugerencia__cabeza">
          <span className="cl-pie">Sugerencia del asistente</span>
          <span className="cl-pie cl-mono">Confianza {sugerencia.confianza} %</span>
        </div>
        <p className="cl-cuerpo-fuerte">{sugerencia.accion}</p>
        <p className="cl-cuerpo">
          <ConMono texto={sugerencia.motivo} />
        </p>
        {sugerencia.senales && sugerencia.senales.length > 0 && (
          <ul className="cl-pie cl-texto-2" style={{ listStyle: "disc", paddingLeft: 18 }}>
            {sugerencia.senales.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        )}
        <p className="px-sugerencia__pie">{pie ?? "Es una sugerencia. Decide una persona."}</p>
      </div>
    </div>
  );
}

/** «Aprobación 1 de 2 · Camila Ríos · 04/12/2026 09:15 · Falta la segunda aprobación». */
export function BloqueDobleAprobacion({ doble, equipo }: { doble: DobleAprobacion; equipo: Persona[] }) {
  const nombre = (clave: string) => equipo.find((p) => p.clave === clave)?.nombre ?? clave;
  return (
    <div className="px-doble" role="group" aria-label="Doble aprobación">
      <div className="px-doble__paso">
        <Icono nombre="check-circulo" />
        <span>
          <b>Aprobación 1 de 2</b> · {nombre(doble.primera.quien)} ·{" "}
          <span className="cl-mono">{fechaHora(doble.primera.cuando)}</span>
        </span>
      </div>
      {doble.segunda ? (
        <div className="px-doble__paso">
          <Icono nombre="check-circulo" />
          <span>
            <b>Aprobación 2 de 2</b> · {nombre(doble.segunda.quien)} ·{" "}
            <span className="cl-mono">{fechaHora(doble.segunda.cuando)}</span>
          </span>
        </div>
      ) : doble.rechazo ? (
        <div className="px-doble__paso">
          <Icono nombre="error-circulo" />
          <span>
            <b>Rechazada</b> · {nombre(doble.rechazo.quien)} ·{" "}
            <span className="cl-mono">{fechaHora(doble.rechazo.cuando)}</span>
          </span>
        </div>
      ) : (
        <div className="px-doble__paso is-pendiente">
          <Icono nombre="reloj" />
          <span>
            <b className="px-texto-tinta">Falta la segunda aprobación</b>
          </span>
        </div>
      )}
    </div>
  );
}

/** Razón de un botón bloqueado (separación de funciones) o nota bajo las acciones. */
export function Razon({ children, icono = "candado", id }: { children: ReactNode; icono?: NombreIcono; id?: string }) {
  return (
    <p className="px-razon" id={id}>
      <Icono nombre={icono} tam={16} />
      <span>{children}</span>
    </p>
  );
}

/** Botón que la persona no puede usar, con la razón escrita debajo y enlazada para el lector. */
export function BotonBloqueado({ texto, razon, id }: { texto: string; razon: ReactNode; id: string }) {
  return (
    <>
      <button type="button" className="cl-btn" disabled aria-describedby={`${id}-razon`}>
        <Icono nombre="candado" />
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

/** Historial compacto: fecha hora · persona · acción, con enlace a la bitácora. */
export function Historial({
  eventos,
  equipo,
  hrefBitacora,
}: {
  eventos: EventoHistorial[];
  equipo: Persona[];
  hrefBitacora?: string;
}) {
  return (
    <section className="px-bloque" aria-label="Historial">
      <div className="px-bloque__titulo">
        <h3 className="cl-cuerpo-fuerte">Historial</h3>
        {hrefBitacora && (
          <a className="px-enlace-pie" href={hrefBitacora}>
            Ver todo en la bitácora
          </a>
        )}
      </div>
      <ol className="px-historial">
        {eventos.map((e, i) => (
          <li key={`${e.cuando}-${i}`}>
            <time dateTime={e.cuando}>{fechaHora(e.cuando)}</time>
            <span>
              {nombreActor(e.actor, equipo)} · {e.accion}
              {e.detalle ? ` · ${e.detalle}` : ""}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Cola vacía (COMUN §7): «No hay [perfiles] por revisar.» */
export function ColaVacia({ titulo, texto = "Lo nuevo aparece aquí apenas llegue." }: { titulo: string; texto?: string }) {
  return (
    <div className="cl-estado" role="status">
      <span className="cl-icono-caja cl-icono-caja--l">
        <Icono nombre="verificado" tam={32} />
      </span>
      <h2 className="cl-estado__titulo">{titulo}</h2>
      <p className="cl-estado__texto">{texto}</p>
    </div>
  );
}

/** Error de carga (COMUN §7) con el código en Mono y «Reintentar». */
export function ErrorCarga({ que, codigo = "ERR-503", hrefReintentar }: { que: string; codigo?: string; hrefReintentar: string }) {
  return (
    <div className="cl-estado" role="alert">
      <span className="cl-icono-caja cl-icono-caja--l">
        <Icono nombre="alerta" tam={32} />
      </span>
      <h2 className="cl-estado__titulo">No pudimos cargar {que}.</h2>
      <p className="cl-estado__texto">Revisa tu conexión e inténtalo de nuevo.</p>
      <p className="cl-estado__codigo">{codigo}</p>
      <div className="cl-grupo-botones">
        <a className="cl-btn cl-btn--secundario" href={hrefReintentar}>
          Reintentar
        </a>
      </div>
    </div>
  );
}

/** Filas esqueleto de una cola mientras carga. */
export function FilasEsqueleto({ filas = 8, columnas = 4 }: { filas?: number; columnas?: number }) {
  return (
    <tbody aria-hidden="true">
      {Array.from({ length: filas }, (_, i) => (
        <tr key={i}>
          {Array.from({ length: columnas }, (_, j) => (
            <td key={j}>
              <span className="cl-esqueleto" style={{ display: "block", height: 14, width: j === 0 ? "80%" : "60%" }} />
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  );
}

/** Banda fija del entorno de ensayo (COMUN §9). */
export function BandaEnsayo() {
  return (
    <div className="cl-banda-ensayo px-banda-panel" role="note">
      <b>ENSAYO</b>
      <span>Entorno de ensayo · Nada de lo que hagas aquí mueve dinero ni tiene efecto legal</span>
    </div>
  );
}
