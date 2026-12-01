"use client";
/**
 * Piezas de formulario de A13–A16 (cliente): diálogo con acción del servidor,
 * casillas de motivo, texto con contador, selector de sanción y botón-formulario.
 */
import { useActionState, useId, useState, type ReactNode } from "react";
import type { OpcionMotivo } from "@/datos/tipos/comun";
import type { DiasSuspension, TipoSancion } from "@/datos/tipos/moderacion";
import { ESTADO_INICIAL, type EstadoAccion } from "@/acciones/estado";
import { BotonCancelar, Dialogo } from "../Dialogo";
import { fechaHora } from "../formato";
import { Icono } from "../Icono";

export type AccionServidor = (previo: EstadoAccion, fd: FormData) => Promise<EstadoAccion>;

/**
 * Diálogo de una decisión: formulario con `useActionState`, campos ocultos (id y
 * URL de vuelta), el contenido propio y el error que devuelva el repositorio.
 */
export function DialogoModeracion({
  titulo, abierto, hrefCerrar, alCerrar, hrefDespues, accion, ocultos, textoBoton, ancho = true, children, deshabilitado,
}: {
  titulo: string;
  abierto: boolean;
  hrefCerrar?: string;
  alCerrar?: () => void;
  /** A dónde vuelve si sale bien (sin `?accion=`; sin `?id=` si el elemento sale de la cola). */
  hrefDespues: string;
  accion: AccionServidor;
  ocultos: Record<string, string>;
  textoBoton: string;
  ancho?: boolean;
  children?: ReactNode;
  deshabilitado?: string;
}) {
  const [estado, enviar, enviando] = useActionState(accion, ESTADO_INICIAL);
  const idError = useId();
  return (
    <Dialogo titulo={titulo} abierto={abierto} ancho={ancho} {...(hrefCerrar ? { hrefCerrar } : {})} {...(alCerrar ? { alCerrar } : {})}>
      <form action={enviar} className="px-formulario-dialogo px-g3-denso" noValidate aria-describedby={estado.ok === false ? idError : undefined}>
        <input type="hidden" name="volver" value={hrefDespues} />
        {Object.entries(ocultos).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        {children}
        {estado.ok === false && estado.mensaje && (
          <p className="cl-campo__error" id={idError} role="alert">
            {estado.mensaje}
          </p>
        )}
        <div className="px-dialogo__botones">
          <BotonCancelar {...(hrefCerrar ? { hrefCerrar } : {})} {...(alCerrar ? { alCerrar } : {})} />
          <button type="submit" className="cl-btn" disabled={enviando || Boolean(deshabilitado)} aria-busy={enviando}>
            {enviando ? "Guardando…" : textoBoton}
          </button>
        </div>
        {deshabilitado && <p className="px-razon">{deshabilitado}</p>}
      </form>
    </Dialogo>
  );
}

/** Botón que envía una acción sin diálogo («Aprobar», «Soltar», «Deshacer»). */
export function BotonFormulario({
  accion, ocultos, texto, clase = "cl-btn", deshabilitado, descripcion,
}: { accion: AccionServidor; ocultos: Record<string, string>; texto: string; clase?: string; deshabilitado?: boolean; descripcion?: string }) {
  const [estado, enviar, enviando] = useActionState(accion, ESTADO_INICIAL);
  const id = useId();
  return (
    <form action={enviar} className="px-mod-boton">
      {Object.entries(ocultos).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <button type="submit" className={clase} disabled={enviando || deshabilitado} aria-describedby={descripcion ?? (estado.ok === false ? id : undefined)}>
        {texto}
      </button>
      {estado.ok === false && estado.mensaje && (
        <span className="px-mod-error" id={id} role="alert">
          {estado.mensaje}
        </span>
      )}
    </form>
  );
}

/** Casillas de motivo (se puede marcar más de uno). Envía `motivos`. */
export function CasillasMotivo({
  opciones, marcados = [], leyenda, prefijo,
}: { opciones: OpcionMotivo[]; marcados?: string[]; leyenda: string; prefijo: string }) {
  return (
    <fieldset className="cl-campo" style={{ border: 0, padding: 0, margin: 0 }}>
      <legend className="cl-campo__etiqueta" style={{ padding: 0, marginBottom: 2 }}>
        {leyenda}
      </legend>
      <div className="px-g3-casillas">
        {opciones.map((o, i) => (
          <label key={o.codigo} className="cl-casilla" htmlFor={`${prefijo}-${i}`}>
            <input id={`${prefijo}-${i}`} type="checkbox" name="motivos" value={o.codigo} defaultChecked={marcados.includes(o.codigo)} />
            <span className="cl-casilla__texto">{o.texto}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Lista desplegable de motivo (una opción). Envía `motivo_codigo`. */
export function ListaMotivo({ id, opciones, etiqueta, valor }: { id: string; opciones: OpcionMotivo[]; etiqueta: string; valor?: string }) {
  return (
    <label className="cl-campo" htmlFor={id}>
      <span className="cl-campo__etiqueta">{etiqueta}</span>
      <span className="cl-entrada">
        <select id={id} name="motivo_codigo" defaultValue={valor ?? ""} required>
          <option value="" disabled>
            Elige un motivo
          </option>
          {opciones.map((o) => (
            <option key={o.codigo} value={o.codigo}>
              {o.texto}
            </option>
          ))}
        </select>
        <Icono nombre="abajo" />
      </span>
    </label>
  );
}

/** Texto libre; con `contador`, muestra «212 / 500» (en el diseño, solo la nota de rechazo de A13). */
export function TextoConContador({
  id, name, etiqueta, valor = "", maximo = 500, minimo, filas = 3, requerido = true, ayuda, contador = false,
}: {
  id: string; name: string; etiqueta: string; valor?: string; maximo?: number; minimo?: number; filas?: number;
  requerido?: boolean; ayuda?: string; contador?: boolean;
}) {
  const [texto, setTexto] = useState(valor);
  return (
    <label className="cl-campo" htmlFor={id}>
      <span className="px-g3-contador">
        <span className="cl-campo__etiqueta">{etiqueta}</span>
        {contador && (
          <span className="cl-mono" aria-live="polite">
            {texto.length} / {maximo}
          </span>
        )}
      </span>
      <span className="cl-entrada">
        <textarea
          id={id}
          name={name}
          rows={filas}
          className="px-g3-3l"
          value={texto}
          maxLength={maximo}
          minLength={minimo}
          required={requerido}
          onChange={(e) => setTexto(e.target.value)}
        />
      </span>
      {ayuda && <span className="cl-campo__ayuda">{ayuda}</span>}
    </label>
  );
}

export function NotaInterna({ id, valor, opcional = true }: { id: string; valor?: string; opcional?: boolean }) {
  return (
    <label className="cl-campo" htmlFor={id}>
      <span className="cl-campo__etiqueta">Nota interna (solo el equipo{opcional ? ", opcional" : ""})</span>
      <span className="cl-entrada">
        <textarea id={id} name="nota_interna" rows={2} defaultValue={valor} maxLength={500} />
      </span>
    </label>
  );
}

export function Casilla({ id, name, texto, marcada = false }: { id: string; name: string; texto: ReactNode; marcada?: boolean }) {
  return (
    <label className="cl-casilla px-g3-casilla" htmlFor={id}>
      <input id={id} type="checkbox" name={name} defaultChecked={marcada} />
      <span className="cl-casilla__texto">{texto}</span>
    </label>
  );
}

// ───────────────────────────── Selector de sanción ─────────────────────────────

export type TipoElegido = TipoSancion | "ninguna";
export interface SancionElegida {
  tipo: TipoElegido;
  dias: DiasSuspension;
}

/** Fin de una suspensión que empieza `ahora`: «03/01/2027 10:42». */
export function finSuspension(ahora: string, dias: DiasSuspension): string {
  const d = new Date(new Date(ahora).getTime() + dias * 24 * 3600_000);
  const iso = new Date(d.getTime() - 5 * 3600_000).toISOString().slice(0, 19) + "-05:00";
  return fechaHora(iso);
}

/** Qué pasa con la sanción elegida (texto del diálogo «Sancionar»). */
export function efectoSancion(e: SancionElegida, alias: string, ahora: string, reportes: number): string {
  const cierra = reportes > 1 ? ` Este caso cierra los ${reportes} reportes agrupados.` : " Este caso cierra el reporte.";
  switch (e.tipo) {
    case "advertencia":
      return `${alias} recibe un aviso. No cambia lo que puede hacer y queda en su historial 180 días.${cierra}`;
    case "suspension":
      return `${alias} no podrá comprar, escribir, publicar ni entrar a grupos hasta el ${finSuspension(ahora, e.dias)}. Conserva sus boletos y puede ver sus sorteos. Puede apelar una vez en los próximos 15 días.${cierra}`;
    case "expulsion":
      return "Expulsar pide doble aprobación. Tu aprobación queda como 1 de 2 y la cuenta pasa a suspensión preventiva hasta que otra persona con permiso la confirme en Sanciones.";
    case "ninguna":
      return `No se pone una sanción nueva a ${alias}.${cierra}`;
  }
}

/** Texto del botón principal según la sanción elegida. */
export function botonSancion(e: SancionElegida, cerrarGrupo = false): string {
  switch (e.tipo) {
    case "advertencia":
      return "Advertir";
    case "suspension":
      return `Suspender ${e.dias} días`;
    case "expulsion":
      return "Pedir la expulsión";
    case "ninguna":
      return cerrarGrupo ? "Cerrar el grupo" : "Guardar";
  }
}

const TEXTO_TIPO: Record<TipoElegido, string> = { ninguna: "Ninguna", advertencia: "Advertencia", suspension: "Suspensión", expulsion: "Expulsión" };

/**
 * Selector de sanción (A14): segmentado Advertencia · Suspensión · Expulsión,
 * duración 7/30/90 días con la fecha de fin en Mono. Envía `sancion` y `dias`.
 */
export function SelectorSancion({
  valor, alCambiar, ahora, conNinguna = false, conExpulsion = true,
}: { valor: SancionElegida; alCambiar: (v: SancionElegida) => void; ahora: string; conNinguna?: boolean; conExpulsion?: boolean }) {
  const tipos: TipoElegido[] = [
    ...(conNinguna ? (["ninguna"] as const) : []),
    "advertencia", "suspension", ...(conExpulsion ? (["expulsion"] as const) : []),
  ];
  const idTipo = useId();
  const idDur = useId();
  return (
    <>
      <input type="hidden" name="sancion" value={valor.tipo === "ninguna" ? "" : valor.tipo} />
      <input type="hidden" name="dias" value={valor.dias} />
      <div className="cl-campo">
        <span className="cl-campo__etiqueta" id={idTipo}>Sanción</span>
        <div className="cl-segmentado" role="radiogroup" aria-labelledby={idTipo}>
          {tipos.map((t) => (
            <button key={t} type="button" role="radio" aria-checked={valor.tipo === t} aria-selected={valor.tipo === t} onClick={() => alCambiar({ ...valor, tipo: t })}>
              {TEXTO_TIPO[t]}
            </button>
          ))}
        </div>
      </div>
      {valor.tipo === "suspension" && (
        <div className="cl-campo">
          <span className="cl-campo__etiqueta" id={idDur}>Duración</span>
          <div className="px-g3-duracion">
            <div className="cl-segmentado px-g3-tipo" role="radiogroup" aria-labelledby={idDur}>
              {([7, 30, 90] as const).map((d) => (
                <button key={d} type="button" role="radio" aria-checked={valor.dias === d} aria-selected={valor.dias === d} onClick={() => alCambiar({ ...valor, dias: d })}>
                  {d} días
                </button>
              ))}
            </div>
            <span className="cl-dato" aria-live="polite">Termina el {finSuspension(ahora, valor.dias)}</span>
          </div>
        </div>
      )}
    </>
  );
}
