"use client";
/**
 * Diálogos de decisión de A13–A16, con los textos de diseno/panel/g3.md. Se abren
 * por URL (`?accion=`) y al cerrar vuelven a `hrefCerrar`. Las reglas las valida el
 * repositorio; aquí solo se recoge lo que la persona decide.
 */
import { createContext, useContext, useState, type ReactNode } from "react";
import type { BorradorDecision, DiasSuspension, TipoSancion } from "@/datos/tipos/moderacion";
import {
  FALLAS_ASISTENTE, MOTIVOS_APROBAR_CON_FALLA, MOTIVOS_CAMBIAR_LIMITE, MOTIVOS_CONFIRMAR_SANCION, MOTIVOS_DESCARTE,
  MOTIVOS_ESCALAR, MOTIVOS_LEVANTAR_SANCION, MOTIVOS_RECHAZAR_EXPULSION, MOTIVOS_RECHAZO_VIDEO, MOTIVOS_SANCION,
  MOTIVOS_SIN_CAMBIOS,
} from "@/datos/tipos/moderacion";
import {
  cambiarLimite, cambiarSancionApelada, cerrarSinCambios, confirmarSancionApelada, confirmarSegundaAprobacion,
  descartarReporte, escalarConversacion, guardarCorreccion, levantarSancion, pasarReporteAReclamos,
  rechazarSegundaAprobacion, rechazarVideo, aprobarVideo, sancionarReporte,
} from "@/acciones/moderacion";
import { fechaHora, pesos } from "../formato";
import { conMono } from "./piezas";
import { Icono } from "../Icono";
import {
  Casilla, CasillasMotivo, DialogoModeracion, ListaMotivo, NotaInterna, SelectorSancion, TextoConContador,
  botonSancion, efectoSancion, finSuspension, type SancionElegida,
} from "./formularios";

interface Base {
  abierto: boolean;
  hrefCerrar: string;
  hrefDespues: string;
  id: string;
}

// ───────────────────────────── A13 ─────────────────────────────

export function DialogoRechazarVideo({ rifador, borrador, ...b }: Base & { rifador: string; borrador?: BorradorDecision }) {
  return (
    <DialogoModeracion titulo="¿Rechazar este video?" abierto={b.abierto} hrefCerrar={b.hrefCerrar} hrefDespues={b.hrefDespues}
      accion={rechazarVideo} ocultos={{ id: b.id }} textoBoton="Rechazar video">
      <p>
        <span className="cl-mono">{b.id}</span> no se publica. {rifador} lo verá como «Rechazado» en Mis videos, con el motivo que
        escribas, y puede subir uno corregido.
      </p>
      <CasillasMotivo opciones={MOTIVOS_RECHAZO_VIDEO} marcados={borrador?.motivos ?? []} leyenda="Motivo (obligatorio, elige uno o más)" prefijo="a13r-m" />
      <TextoConContador id="a13r-nota" name="motivo_detalle" etiqueta="Nota para el rifador (la ve tal cual)" valor={borrador?.textoUsuario ?? ""} minimo={20} contador />
      <NotaInterna id="a13r-interna" valor={borrador?.notaInterna ?? ""} />
    </DialogoModeracion>
  );
}

export function DialogoAprobarVideo({ chequeo, ...b }: Base & { chequeo: string }) {
  return (
    <DialogoModeracion titulo="¿Aprobar aunque un chequeo no cumple?" abierto={b.abierto} hrefCerrar={b.hrefCerrar} hrefDespues={b.hrefDespues}
      accion={aprobarVideo} ocultos={{ id: b.id }} textoBoton="Aprobar y publicar" ancho={false}>
      <p>
        El chequeo «{chequeo}» no cumple. Si apruebas, <span className="cl-mono">{b.id}</span> se publica en Descubrir y tu motivo queda en
        la bitácora.
      </p>
      <ListaMotivo id="a13a-motivo" opciones={MOTIVOS_APROBAR_CON_FALLA} etiqueta="Motivo (obligatorio)" />
      <TextoConContador id="a13a-porque" name="motivo_detalle" etiqueta="Explica por qué (obligatorio)" minimo={10} />
    </DialogoModeracion>
  );
}

// ───────────────────────────── A14 ─────────────────────────────

export function DialogoSancionar({
  alias, reportes, ahora, grupo, expulsionEnCurso, borrador, ...b
}: Base & {
  alias: string; reportes: number; ahora: string; grupo?: string; expulsionEnCurso?: string;
  borrador?: BorradorDecision & { sancion?: { tipo: TipoSancion; dias?: DiasSuspension } };
}) {
  const inicial: SancionElegida = borrador?.sancion
    ? { tipo: borrador.sancion.tipo, dias: borrador.sancion.dias ?? 30 }
    : { tipo: grupo ? "ninguna" : "suspension", dias: 30 };
  const [s, setS] = useState<SancionElegida>(inicial);
  return (
    <DialogoModeracion titulo={`¿Sancionar a ${alias}?`} abierto={b.abierto} hrefCerrar={b.hrefCerrar} hrefDespues={b.hrefDespues}
      accion={sancionarReporte} ocultos={{ id: b.id }} textoBoton={botonSancion(s, Boolean(grupo))}>
      <SelectorSancion valor={s} alCambiar={setS} ahora={ahora} conNinguna={Boolean(grupo)} conExpulsion={!expulsionEnCurso} />
      <p aria-live="polite">{conMono(efectoSancion(s, alias, ahora, reportes))}</p>
      <ListaMotivo id="a14s-motivo" opciones={MOTIVOS_SANCION} etiqueta="Motivo (obligatorio)" valor={borrador?.motivos?.[0] ?? ""} />
      <TextoConContador id="a14s-detalle" name="motivo_detalle" etiqueta="Detalle para el usuario (lo ve tal cual, obligatorio)" valor={borrador?.textoUsuario ?? ""} />
      <label className="cl-campo" htmlFor="a14s-interna">
        <span className="cl-campo__etiqueta">Nota interna (solo el equipo)</span>
        <span className="cl-entrada">
          <input id="a14s-interna" name="nota_interna" defaultValue={borrador?.notaInterna ?? ""} />
        </span>
      </label>
      <div>
        {grupo && <Casilla id="a14s-grupo" name="cerrar_grupo" texto={<>Cerrar el grupo <span className="cl-mono">{grupo}</span> (los miembros reciben un aviso)</>} marcada />}
        {expulsionEnCurso && (
          <Casilla id="a14s-sumar" name="sumar_expulsion" texto={<>Sumar este caso a la expulsión en curso (<span className="cl-mono">{expulsionEnCurso}</span>)</>} marcada />
        )}
        <Casilla id="a14s-ocultar" name="ocultar" texto="Ocultar los mensajes reportados" marcada />
        <Casilla id="a14s-avisar" name="avisar" texto="Avisar a quienes reportaron que revisamos su reporte" marcada />
      </div>
    </DialogoModeracion>
  );
}

export function DialogoDescartar({ reportes, ...b }: Base & { reportes: number }) {
  return (
    <DialogoModeracion titulo="¿Descartar este reporte?" abierto={b.abierto} hrefCerrar={b.hrefCerrar} hrefDespues={b.hrefDespues}
      accion={descartarReporte} ocultos={{ id: b.id }} textoBoton="Descartar" ancho={false}>
      <p>
        {reportes > 1 ? `Los ${reportes} reportes agrupados se cierran sin sanción.` : "El reporte se cierra sin sanción."} Quienes
        reportaron reciben: «Revisamos tu reporte y no encontramos una falta a las reglas.»
      </p>
      <ListaMotivo id="a14d-motivo" opciones={MOTIVOS_DESCARTE} etiqueta="Motivo (obligatorio)" />
      <TextoConContador id="a14d-porque" name="motivo_detalle" etiqueta="Explica por qué (obligatorio)" minimo={10} />
    </DialogoModeracion>
  );
}

export function DialogoReclamos(b: Base) {
  return (
    <DialogoModeracion titulo="¿Abrir un caso en Reclamos y fraude?" abierto={b.abierto} hrefCerrar={b.hrefCerrar} hrefDespues={b.hrefDespues}
      accion={pasarReporteAReclamos} ocultos={{ id: b.id }} textoBoton="Abrir caso" ancho={false}>
      <p>Se crea un caso en Reclamos y fraude con este reporte y su contexto. El reporte sigue aquí hasta que lo sanciones o lo descartes.</p>
    </DialogoModeracion>
  );
}

// ───────────────────────────── A15 ─────────────────────────────

/** Confirmar o levantar una sanción (desde la apelación o desde las pestañas). */
export function DialogoSalidaSancion({
  modo, alias, sancion, hasta, expulsion = false, borrador, ...b
}: Base & { modo: "confirmar" | "levantar"; alias: string; sancion: string; hasta?: string; expulsion?: boolean; borrador?: BorradorDecision }) {
  if (modo === "levantar" && expulsion) {
    return (
      <DialogoModeracion titulo={`¿Pedir que se levante la expulsión de ${alias}?`} abierto={b.abierto} hrefCerrar={b.hrefCerrar} hrefDespues={b.hrefDespues}
        accion={levantarSancion} ocultos={{ id: b.id }} textoBoton="Pedir el levantamiento">
        <p>Levantar una expulsión pide doble aprobación. Tu aprobación queda como 1 de 2 y la cuenta sigue cerrada hasta que otra persona con permiso la confirme.</p>
        <ListaMotivo id="a15l-motivo" opciones={MOTIVOS_LEVANTAR_SANCION} etiqueta="Motivo (obligatorio)" />
        <TextoConContador id="a15l-porque" name="motivo_detalle" etiqueta="Explica por qué (obligatorio)" minimo={10} />
      </DialogoModeracion>
    );
  }
  const confirmar = modo === "confirmar";
  return (
    <DialogoModeracion
      titulo={confirmar ? `¿Confirmar la ${sancion} de ${alias}?` : `¿Levantar la ${sancion} de ${alias}?`}
      abierto={b.abierto} hrefCerrar={b.hrefCerrar} hrefDespues={b.hrefDespues}
      accion={confirmar ? confirmarSancionApelada : levantarSancion} ocultos={{ id: b.id }}
      textoBoton={confirmar ? "Confirmar la sanción" : "Levantar la sanción"}>
      <p>
        {confirmar ? (
          <>
            {hrefHasta(sancion, hasta)}
            {alias} recibe tu respuesta y ya no puede volver a apelar esta sanción.
          </>
        ) : (
          <>{alias} vuelve a tener su cuenta completa ahora mismo. La sanción queda en su historial como «Levantada».</>
        )}
      </p>
      <ListaMotivo id="a15c-motivo" opciones={confirmar ? MOTIVOS_CONFIRMAR_SANCION : MOTIVOS_LEVANTAR_SANCION} etiqueta="Motivo (obligatorio)"
        valor={confirmar ? (borrador?.motivos?.[0] ?? "") : ""} />
      <TextoConContador id="a15c-respuesta" name="motivo_detalle" etiqueta={`Respuesta para ${alias} (la ve tal cual)`}
        valor={confirmar ? (borrador?.textoUsuario ?? "") : ""} filas={4} />
    </DialogoModeracion>
  );
}

function hrefHasta(sancion: string, hasta?: string) {
  if (!hasta) return null;
  return (
    <>
      La {sancion} sigue hasta el <span className="cl-mono">{fechaHora(hasta)}</span>.{" "}
    </>
  );
}

/** Cambiar la sanción apelada por una más leve. */
export function DialogoCambiarSancion({
  alias, actual, desde, ahora, ...b
}: Base & { alias: string; actual: { tipo: TipoSancion; dias?: DiasSuspension }; desde: string; ahora: string }) {
  const opciones: { clave: string; texto: string; tipo: TipoSancion; dias?: DiasSuspension }[] = [
    { clave: "advertencia", texto: "Advertencia", tipo: "advertencia" },
    { clave: "s7", texto: "Suspensión 7 días", tipo: "suspension", dias: 7 },
    { clave: "s30", texto: "Suspensión 30 días", tipo: "suspension", dias: 30 },
  ];
  const esActual = (o: (typeof opciones)[number]) => o.tipo === actual.tipo && o.dias === actual.dias;
  const [elegida, setElegida] = useState(opciones.find((o) => !esActual(o))?.clave ?? "advertencia");
  const o = opciones.find((x) => x.clave === elegida);
  const terminaria = o?.dias ? finSuspension(desde, o.dias) : null;
  const yaCumplida = o?.dias ? new Date(desde).getTime() + o.dias * 86_400_000 <= new Date(ahora).getTime() : false;
  return (
    <DialogoModeracion titulo={`¿Cambiar la sanción de ${alias}?`} abierto={b.abierto} hrefCerrar={b.hrefCerrar} hrefDespues={b.hrefDespues}
      accion={cambiarSancionApelada} ocultos={{ id: b.id, sancion: o?.tipo ?? "advertencia", dias: String(o?.dias ?? "") }}
      textoBoton="Cambiar la sanción">
      <div className="cl-campo">
        <span className="cl-campo__etiqueta" id="a15k-nueva">Nueva sanción</span>
        <div className="cl-segmentado" role="radiogroup" aria-labelledby="a15k-nueva">
          {opciones.map((x) => (
            <button key={x.clave} type="button" role="radio" aria-checked={elegida === x.clave} aria-selected={elegida === x.clave}
              disabled={esActual(x)} onClick={() => setElegida(x.clave)}>
              {x.texto}{esActual(x) ? " (actual)" : ""}
            </button>
          ))}
        </div>
        {terminaria && (
          <span className="cl-dato" aria-live="polite">
            Terminaría el {terminaria}{yaCumplida ? ", ya cumplida: equivale a levantarla hoy." : "."}
          </span>
        )}
      </div>
      <ListaMotivo id="a15k-motivo" opciones={MOTIVOS_LEVANTAR_SANCION} etiqueta="Motivo (obligatorio)" />
      <TextoConContador id="a15k-respuesta" name="motivo_detalle" etiqueta={`Respuesta para ${alias} (la ve tal cual)`} filas={4} />
    </DialogoModeracion>
  );
}

/** Segunda aprobación (confirmar o rechazar) de una expulsión o de su levantamiento. */
export function DialogoSegundaAprobacion({
  modo, pedido, alias, primera, propia, borrador, ...b
}: Base & {
  modo: "confirmar" | "rechazar"; pedido: "expulsion" | "levantamiento"; alias: string;
  primera: { nombre: string; cuando: string }; propia: string; borrador?: BorradorDecision;
}) {
  const expulsion = pedido === "expulsion";
  if (modo === "rechazar") {
    return (
      <DialogoModeracion titulo={expulsion ? `¿Rechazar la expulsión de ${alias}?` : `¿Rechazar el levantamiento de la expulsión de ${alias}?`}
        abierto={b.abierto} hrefCerrar={b.hrefCerrar} hrefDespues={b.hrefDespues} accion={rechazarSegundaAprobacion} ocultos={{ id: b.id }}
        textoBoton="Rechazar" ancho={false}>
        <p>
          Vuelve a {primera.nombre} con tu nota.
          {expulsion ? ` La cuenta de ${alias} sale de la suspensión preventiva.` : ` La expulsión de ${alias} sigue vigente.`}
        </p>
        <ListaMotivo id="a15r-motivo" opciones={MOTIVOS_RECHAZAR_EXPULSION} etiqueta="Motivo (obligatorio)" />
        <TextoConContador id="a15r-nota" name="motivo_detalle" etiqueta={`Nota para ${primera.nombre} (obligatoria)`} minimo={10} />
      </DialogoModeracion>
    );
  }
  return (
    <DialogoModeracion
      titulo={expulsion ? `¿Confirmar la expulsión de ${alias}?` : `¿Confirmar el levantamiento de la expulsión de ${alias}?`}
      abierto={b.abierto} hrefCerrar={b.hrefCerrar} hrefDespues={b.hrefDespues} accion={confirmarSegundaAprobacion} ocultos={{ id: b.id }}
      textoBoton={expulsion ? "Confirmar la expulsión" : "Confirmar el levantamiento"} ancho={false}>
      <p>
        {expulsion
          ? "Eres la segunda aprobación. La cuenta se cierra de inmediato: no puede entrar, sus mensajes quedan ocultos y sus grupos pasan a revisión en Reportes. Puede apelar una vez en los próximos 15 días."
          : `Eres la segunda aprobación. ${alias} recupera su cuenta ahora mismo y recibe un aviso. La expulsión queda en su historial como «Levantada».`}
      </p>
      <div className="px-doble">
        <div className="px-doble__paso">
          <Icono nombre="check" />
          <span>
            Aprobación 1 de 2 · {primera.nombre} · <span className="cl-mono">{fechaHora(primera.cuando)}</span>
          </span>
        </div>
        <div className="px-doble__paso">
          <Icono nombre="perfil" />
          <span>
            <b>Aprobación 2 de 2 · {propia} (tú)</b>
          </span>
        </div>
      </div>
      <ListaMotivo id="a15e-motivo" opciones={expulsion ? MOTIVOS_SANCION : MOTIVOS_LEVANTAR_SANCION} etiqueta="Motivo de tu aprobación (obligatorio)"
        valor={borrador?.motivos?.[0] ?? ""} />
      <TextoConContador id="a15e-porque" name="motivo_detalle" etiqueta="Explica por qué (obligatorio)" valor={borrador?.explicacion ?? ""} minimo={10} />
    </DialogoModeracion>
  );
}

// ───────────────────────────── A16 ─────────────────────────────

/** Texto de la respuesta corregida, compartido entre el campo del detalle y el diálogo «Guardar corrección». */
const ContextoCorreccion = createContext<{ texto: string; setTexto: (t: string) => void } | null>(null);

export function ProveedorCorreccion({ inicial, children }: { inicial: string; children: ReactNode }) {
  const [texto, setTexto] = useState(inicial);
  return <ContextoCorreccion.Provider value={{ texto, setTexto }}>{children}</ContextoCorreccion.Provider>;
}

function useCorreccion() {
  const c = useContext(ContextoCorreccion);
  if (!c) throw new Error("Falta ProveedorCorreccion");
  return c;
}

/** «Respuesta corregida»: editable, empieza con el borrador del asistente. */
export function CampoCorregida({ confianza, editable }: { confianza?: number; editable: boolean }) {
  const { texto, setTexto } = useCorreccion();
  return (
    <div className="px-g3-corregida px-mod-corregida">
      <p className="px-g3-borrador" id="a16-borrador">
        <Icono nombre="asistente" tam={16} />
        {confianza !== undefined ? (
          <>Borrador del asistente · confianza <span className="cl-mono">{confianza} %</span>. Revísalo antes de guardar.</>
        ) : (
          "Borrador del asistente. Revísalo antes de guardar."
        )}
      </p>
      <label className="cl-oculto" htmlFor="a16-corregida">Respuesta corregida</label>
      <textarea id="a16-corregida" value={texto} maxLength={600} readOnly={!editable} aria-describedby="a16-borrador a16-contador"
        onChange={(e) => setTexto(e.target.value)} />
      <p className="px-g3-contador" id="a16-contador">
        <span></span>
        <span className="cl-mono">{texto.length} / 600</span>
      </p>
    </div>
  );
}

/** Botón «Guardar corrección» y su diálogo (deshabilitado si el texto es igual al original). */
export function GuardarCorreccion({
  original, abiertoInicial, alias, automatica, rifador, tema, reportante, borrador, ...b
}: Omit<Base, "abierto"> & {
  original: string; abiertoInicial: boolean; alias: string; automatica: boolean; rifador?: string; tema?: string; reportante?: string;
  borrador?: BorradorDecision & { aviso?: string };
}) {
  const { texto } = useCorreccion();
  const [abierto, setAbierto] = useState(abiertoInicial);
  const igual = texto.trim() === "" || texto.trim() === original.trim();
  const razon = "La respuesta corregida tiene que ser distinta de la original.";
  return (
    <>
      <button type="button" className="cl-btn" disabled={igual} aria-describedby={igual ? "a16-igual" : undefined} onClick={() => setAbierto(true)}>
        Guardar corrección
      </button>
      {igual && <span className="cl-oculto" id="a16-igual">{razon}</span>}
      <DialogoModeracion titulo="¿Guardar esta corrección?" abierto={abierto && !igual}
        {...(abiertoInicial ? { hrefCerrar: b.hrefCerrar } : { alCerrar: () => setAbierto(false) })}
        hrefDespues={b.hrefDespues} accion={guardarCorreccion} ocultos={{ id: b.id, texto }} textoBoton="Guardar corrección">
        <p>
          La respuesta corregida entra a los ejemplos con los que se evalúa el asistente.{" "}
          {automatica ? `La respuesta automática de ${rifador ?? "el rifador"} no cambia sola.` : `La conversación de ${alias} no cambia, salvo que le envíes un aviso.`}
        </p>
        <CasillasMotivo opciones={FALLAS_ASISTENTE} marcados={borrador?.motivos ?? []} leyenda="Tipo de falla (obligatorio)" prefijo="a16g-f" />
        <NotaInterna id="a16g-interna" valor={borrador?.notaInterna ?? ""} />
        {automatica ? (
          <div>
            <Casilla id="a16g-pausar" name="pausar_tema" marcada texto={<>Pausar el tema «{tema}» hasta que {rifador} lo revise</>} />
            <Casilla id="a16g-rifador" name="enviar_rifador" marcada texto={<>Enviar a {rifador} la versión corregida para que la apruebe en Respuestas automáticas</>} />
            {reportante && <Casilla id="a16g-avisar" name="avisar_reportante" marcada texto={<>Avisar a {reportante} que revisamos su reporte</>} />}
          </div>
        ) : (
          <>
            <Casilla id="a16g-aviso" name="enviar_aviso" marcada texto={<>Enviar a {alias} un mensaje del equipo de Clover</>} />
            <TextoConContador id="a16g-mensaje" name="aviso" etiqueta={`Mensaje para ${alias}`} valor={borrador?.aviso ?? ""} requerido={false} />
          </>
        )}
      </DialogoModeracion>
    </>
  );
}

export function DialogoEscalar({ alias, automatica, ...b }: Base & { alias: string; automatica: boolean }) {
  const destinos = [
    { valor: "vortiz", texto: "Cumplimiento · Valentina Ortiz" },
    { valor: "dcardenas", texto: "Superadministrador · Daniel Cárdenas" },
    ...(automatica ? [{ valor: "reportes", texto: "Reportes (para sancionar al rifador)" }] : []),
  ];
  return (
    <DialogoModeracion titulo="¿Escalar esta conversación?" abierto={b.abierto} hrefCerrar={b.hrefCerrar} hrefDespues={b.hrefDespues}
      accion={escalarConversacion} ocultos={{ id: b.id }} textoBoton="Escalar" ancho={false}>
      <p>Sale de esta cola y pasa a «Escaladas» con tu nota. Quien la recibe ve la conversación completa de {alias}.</p>
      <fieldset className="cl-campo" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="cl-campo__etiqueta" style={{ padding: 0, marginBottom: 2 }}>Enviar a (obligatorio)</legend>
        <div className="px-g3-casillas">
          {destinos.map((d, i) => (
            <label key={d.valor} className="cl-casilla" htmlFor={`a16e-d${i}`}>
              <input id={`a16e-d${i}`} type="radio" name="destino" value={d.valor} defaultChecked={i === 0} />
              <span className="cl-casilla__texto">{d.texto}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <ListaMotivo id="a16e-motivo" opciones={MOTIVOS_ESCALAR} etiqueta="Motivo (obligatorio)" />
      <TextoConContador id="a16e-nota" name="motivo_detalle" etiqueta="Nota para quien la recibe (obligatoria)" minimo={10} />
    </DialogoModeracion>
  );
}

export function DialogoSinCambios(b: Base) {
  return (
    <DialogoModeracion titulo="¿Cerrar sin cambios?" abierto={b.abierto} hrefCerrar={b.hrefCerrar} hrefDespues={b.hrefDespues}
      accion={cerrarSinCambios} ocultos={{ id: b.id }} textoBoton="Cerrar sin cambios" ancho={false}>
      <p>La conversación sale de la cola y la respuesta original queda como correcta.</p>
      <ListaMotivo id="a16s-motivo" opciones={MOTIVOS_SIN_CAMBIOS} etiqueta="Motivo (obligatorio)" />
      <TextoConContador id="a16s-porque" name="motivo_detalle" etiqueta="Explica por qué (obligatorio)" minimo={10} />
    </DialogoModeracion>
  );
}

export function DialogoCambiarLimite({ alias, limite, ...b }: Base & { alias: string; limite: number }) {
  return (
    <DialogoModeracion titulo={`¿Cambiar el límite de ${alias}?`} abierto={b.abierto} hrefCerrar={b.hrefCerrar} hrefDespues={b.hrefDespues}
      accion={cambiarLimite} ocultos={{ id: b.id }} textoBoton="Cambiar límite" ancho={false}>
      <label className="cl-campo" htmlFor="a16l-limite">
        <span className="cl-campo__etiqueta">Nuevo límite al mes</span>
        <span className="cl-entrada">
          <input id="a16l-limite" name="limite" className="cl-mono" inputMode="numeric" defaultValue={pesos(limite)} required />
        </span>
      </label>
      <p>Aplica desde ahora hasta el <span className="cl-mono">31/12/2026</span>. Después vuelve al límite general.</p>
      <ListaMotivo id="a16l-motivo" opciones={MOTIVOS_CAMBIAR_LIMITE} etiqueta="Motivo (obligatorio)" />
      <TextoConContador id="a16l-porque" name="motivo_detalle" etiqueta="Explica por qué (obligatorio)" minimo={10} />
    </DialogoModeracion>
  );
}
