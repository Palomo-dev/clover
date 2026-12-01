/**
 * A7 Finanzas · piezas del detalle (componentes sin estado, marcado de fuente/A07*.html):
 * cabeza, doble aprobación, sugerencia, historial y barra de acciones.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import type { Actor, ClavePersona, DobleAprobacion, EventoHistorial, Permiso, Persona, Sugerencia } from "@/datos/tipos/comun";
import { textoMotivo } from "@/datos/tipos/dinero";
import { nombreActor } from "@/locales/bloques";
import type { Parametros } from "@/locales/cola";
import { fechaHora } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { nombrePersona } from "../piezas";

/** Lo que cada detalle necesita saber de la sesión y de la URL. */
export interface ContextoA7 {
  yo: ClavePersona;
  equipo: Persona[];
  /** Parámetros de la URL con el `id` elegido (aunque haya llegado por omisión). */
  p: Parametros;
  /** Día de la historia, «2026-12-04». */
  hoy: string;
  permisos: Permiso[];
}

export function CabezaDetalle({ ids, titulo, monto, vence, etiquetas }: { ids: string; titulo: string; monto?: string; vence?: ReactNode; etiquetas?: ReactNode }) {
  return (
    <div className="cl-detalle__cabeza">
      <span className="px-g2-ids">{ids}</span>
      <h2 className="cl-h3">{titulo}</h2>
      {monto && (
        <div className="px-g2-fila-monto">
          <p className="px-g2-monto">{monto}</p>
          {vence}
        </div>
      )}
      {etiquetas && <div className="px-g2-etiquetas">{etiquetas}</div>}
    </div>
  );
}

/** «Vence 07/12/2026»: gris si falta tiempo; con borde negro si vence hoy o ya venció. */
export function EtiquetaVence({ fecha, texto, urgente }: { fecha: string; texto?: string; urgente: boolean }) {
  return (
    <span className={`cl-etiqueta cl-etiqueta--${urgente ? "alerta" : "pendiente"}`}>
      {texto ?? "Vence"} <span className="cl-mono">{fecha}</span>
    </span>
  );
}

/**
 * Tarjeta «Doble aprobación» del diseño: paso 1 con su motivo, paso 2 pendiente y, al pie,
 * quién no puede dar la segunda (quien pidió y quien dio la primera).
 */
export function DobleA7({
  doble,
  equipo,
  quienes,
  pie,
}: {
  doble?: DobleAprobacion;
  equipo: Persona[];
  /** «Finanzas o superadministrador». */
  quienes: string;
  pie?: ReactNode;
}) {
  const nombre = (c: ClavePersona) => nombrePersona(c, equipo);
  return (
    <div className="px-doble" role="group" aria-label="Doble aprobación">
      <span className="cl-rotulo">Doble aprobación</span>
      {doble ? (
        <div className="px-doble__paso">
          <Icono nombre="check-circulo" />
          <div>
            Aprobación 1 de 2 · {nombre(doble.primera.quien)} · <span className="cl-dato">{fechaHora(doble.primera.cuando)}</span>
            <span className="cl-pie px-g2-bloque">
              Motivo: {textoMotivo(doble.motivo.codigo)}
              {doble.motivo.detalle ? ` · ${doble.motivo.detalle}` : ""}
            </span>
          </div>
        </div>
      ) : (
        <div className="px-doble__paso is-pendiente">
          <Icono nombre="reloj" />
          <div>Falta la primera aprobación · {quienes}</div>
        </div>
      )}
      {doble?.segunda ? (
        <div className="px-doble__paso">
          <Icono nombre="check-circulo" />
          <div>
            Aprobación 2 de 2 · {nombre(doble.segunda.quien)} · <span className="cl-dato">{fechaHora(doble.segunda.cuando)}</span>
          </div>
        </div>
      ) : (
        <div className="px-doble__paso is-pendiente">
          <Icono nombre="reloj" />
          <div>Falta la segunda aprobación · {quienes}</div>
        </div>
      )}
      {pie && (
        <p className="px-razon">
          <Icono nombre="candado" />
          <span>{pie}</span>
        </p>
      )}
    </div>
  );
}

/** «Sugerencia del asistente» con el pie del diseño. Nunca lleva botones: los de decidir van en la barra de acciones. */
export function SugerenciaA7({ sugerencia }: { sugerencia: Sugerencia }) {
  return (
    <div className="px-sugerencia" role="note" aria-label="Sugerencia del asistente">
      <Icono nombre="asistente" />
      <div className="px-sugerencia__cuerpo">
        <div className="px-sugerencia__cabeza">
          <span className="cl-cuerpo-fuerte">Sugerencia del asistente</span>
        </div>
        <p className="cl-cuerpo">{sugerencia.motivo}</p>
        <p className="px-sugerencia__pie px-g2-sugerencia-pie">
          <span className="cl-dato">Confianza {sugerencia.confianza} %</span>
          <span>Es una sugerencia. Decide una persona.</span>
        </p>
      </div>
    </div>
  );
}

function actorTexto(a: Actor, equipo: Persona[]): string {
  return a.tipo === "persona" ? nombrePersona(a.clave, equipo) : nombreActor(a, equipo);
}

export function HistorialA7({ eventos, equipo, hrefBitacora }: { eventos: EventoHistorial[]; equipo: Persona[]; hrefBitacora: string }) {
  return (
    <section className="px-g2-seccion" aria-label="Historial">
      <h3 className="cl-cuerpo-fuerte">Historial</h3>
      {eventos.length === 0 ? (
        <p className="px-g2-nota">Todavía no hay acciones.</p>
      ) : (
        <ul className="px-historial">
          {eventos.map((e, i) => (
            <li key={`${e.cuando}-${i}`}>
              <time dateTime={e.cuando}>{fechaHora(e.cuando)}</time>
              <span>
                {actorTexto(e.actor, equipo)} · {e.accion}
                {e.detalle ? ` · ${e.detalle}` : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
      <Link className="px-g2-enlace" href={hrefBitacora}>
        Ver todo en la bitácora
      </Link>
    </section>
  );
}

/** Aviso gris con ícono (separación de funciones, retención, pago incompleto). */
export function AvisoDetalle({ children, icono = "candado" }: { children: ReactNode; icono?: "candado" | "info" | "alerta" | "reloj" }) {
  return (
    <div className="cl-aviso">
      <Icono nombre={icono} />
      <p>{children}</p>
    </div>
  );
}

/** Enlace con aspecto de botón que abre un diálogo por la URL (`?accion=`). */
export function BotonEnlace({ href, children, secundario = false }: { href: string; children: ReactNode; secundario?: boolean }) {
  return (
    <Link className={`cl-btn${secundario ? " cl-btn--secundario" : ""}`} href={href} scroll={false}>
      {children}
    </Link>
  );
}

/** Botón deshabilitado ligado a su razón (la razón va arriba, en `px-razon`, como en el diseño). */
export function BotonDeshabilitado({ texto, idRazon }: { texto: string; idRazon: string }) {
  return (
    <button type="button" className="cl-btn" disabled aria-describedby={idRazon}>
      {texto}
    </button>
  );
}

export function RazonA7({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p className="px-razon" id={id}>
      <Icono nombre="candado" tam={16} />
      <span>{children}</span>
    </p>
  );
}

/** Ruta a la bitácora filtrada por un objeto (movimiento o rifa). */
export const hrefBitacora = (q: string) => `/bitacora?q=${encodeURIComponent(q)}`;
