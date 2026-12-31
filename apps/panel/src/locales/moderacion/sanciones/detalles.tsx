/**
 * A15 · Detalle de Sanciones: una apelación, una segunda aprobación o una sanción ya puesta.
 * Una sola tarjeta con la barra de decisión al pie; lo que la persona no puede decidir sale
 * con candado y su razón.
 */
import type { ReactNode } from "react";
import { Avatar, Cifra, Datos, Detalle, Pliegue, SeccionDetalle } from "@clover/ui-web";
import type { EventoHistorial, Persona, Sesion } from "@/datos/tipos/comun";
import type { BloqueoRevision, DetalleSancion, FichaUsuarioModeracion, Hilo, Responsable, ResumenSancion, Sancion } from "@/datos/tipos/moderacion";
import { soltarElemento, tomarElemento } from "@/acciones/moderacion";
import { Historial, Razon, Sugerencia } from "@/locales/bloques";
import { urlCon, type Parametros } from "@/locales/cola";
import { conNombres, conPunto, dia, nombrePersona, Nota, Pasos } from "@/locales/dinero/piezas";
import { cuando, fecha, fechaHora, hora, numero } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { BarraDecision, BotonConCandado, BotonEnlace, EnlaceQuieto, EnlaceTexto } from "@/locales/marco";
import { esHoy, Etiq } from "@/locales/operacion/piezas";
import { tienePermiso } from "@/reglas/permisos";
import { burbujasDe, conArroba, Conversacion, fotoDe, MensajeDe, plazo } from "../conversacion";
import { EnlaceAccion } from "../EnlaceAccion";
import { motivoSancion, textoMotivo, TIPO_USUARIO } from "../textos";
import { DialogoCambiar, DialogoConfirmar, DialogoLevantar, DialogoPedirLevantar, DialogoRechazar, DialogoSegunda } from "./dialogos";
import { anterioresComoDatos, DIAS_ADVERTENCIA, estadoSancion, masDias, nombreEnFrase, nombreLargo, RUTA } from "./util";

export interface Contexto {
  sesion: Sesion;
  equipo: Persona[];
  parametros: Parametros;
  /** Alias de quienes salen en el historial, por id. */
  alias: Record<string, string>;
  accion?: string;
}

type Apelada = Extract<DetalleSancion, { clase: "apelacion" }>;
type Doble = Extract<DetalleSancion, { clase: "doble_aprobacion" }>;
type Puesta = Extract<DetalleSancion, { clase: "sancion" }>;

export function DetalleDeSancion({ d, ...x }: { d: DetalleSancion } & Contexto) {
  if (d.clase === "apelacion") return <DetalleApelacion d={d} {...x} />;
  if (d.clase === "doble_aprobacion") return <DetalleDoble d={d} {...x} />;
  return <DetallePuesta d={d} {...x} />;
}

const enlaces = (x: Contexto) => ({
  volver: urlCon(RUTA, x.parametros, { accion: undefined }),
  /** Lo que se decide sale de la cola: se vuelve sin elegido. */
  despues: urlCon(RUTA, x.parametros, { accion: undefined, id: undefined }),
  con: (id: string, accion: string) => urlCon(RUTA, x.parametros, { id, accion }),
});

// ───────────────────────────── Secciones ─────────────────────────────

const hrefOrigen = (id: string) => (id.startsWith("CS-") ? `/reclamos?id=${id}` : `/reportes?pestana=todos&id=${id}`);

/** La sanción: nombre y código, sus datos y lo que leyó la persona. */
function LaSancion({ s, equipo, apelacion }: { s: Sancion; equipo: Persona[]; apelacion?: { valor: ReactNode; nota?: string } }) {
  const doble = s.tipo === "expulsion" ? s.aprobacion : undefined;
  return (
    <SeccionDetalle titulo="Sanción">
      <div className="pn-sancion__cabeza">
        <b>{nombreLargo(s.tipo, s.dias)}</b>
        <span>{s.id}</span>
      </div>
      <Datos
        filas={[
          { etiqueta: "Desde", valor: fechaHora(s.desde) },
          ...(s.hasta ? [{ etiqueta: "Hasta", valor: fechaHora(s.hasta) }] : []),
          ...(doble
            ? [
                { etiqueta: "Pidió", valor: nombrePersona(doble.primera.quien, equipo) },
                ...(doble.segunda ? [{ etiqueta: "Confirmó", valor: nombrePersona(doble.segunda.quien, equipo) }] : []),
              ]
            : [{ etiqueta: "Decidió", valor: nombrePersona(s.decidio, equipo) }]),
          { etiqueta: "Motivo", valor: s.motivos.map(motivoSancion).join(" · ") },
          ...(s.origen ? [{ etiqueta: "Origen", valor: <EnlaceTexto href={hrefOrigen(s.origen)}>{s.origen}</EnlaceTexto> }] : []),
          ...(apelacion ? [{ etiqueta: "Apelación", valor: apelacion.valor, ...(apelacion.nota ? { nota: apelacion.nota } : {}) }] : []),
        ]}
      />
      <p className="pn-cuerpo">«{s.detalleUsuario}»</p>
    </SeccionDetalle>
  );
}

const boletos = (b: NonNullable<FichaUsuarioModeracion["boletos"]>) =>
  b.rifas > 0 || b.clase === "comprados" ? `${numero(b.cantidad)} en ${numero(b.rifas)} ${b.rifas === 1 ? "rifa" : "rifas"}` : numero(b.cantidad);

function estadoCuenta(u: FichaUsuarioModeracion): string {
  if (u.preventivaDesde) return "Suspensión preventiva";
  const texto: Partial<Record<FichaUsuarioModeracion["estado"], string>> = { suspendido: "Suspendido", expulsado: "Expulsado", en_verificacion: "En verificación" };
  return texto[u.estado] ?? "Activo";
}

function anterior(s: ResumenSancion, equipo: Persona[]) {
  const periodo = s.tipo === "suspension" && s.hasta ? `${fecha(s.desde)} a ${fecha(s.hasta)}` : fechaHora(s.desde);
  return (
    <li key={s.id}>
      <b>{nombreLargo(s.tipo, s.dias)}</b> · {motivoSancion(s.motivo)}
      <p className="pn-pequeno">
        {[s.id, periodo, nombrePersona(s.decidio, equipo), ...(s.estado === "pendiente_segunda" ? ["falta la segunda aprobación"] : s.estado === "levantada" ? ["levantada"] : s.apelada ? ["apelada"] : [])].join(" · ")}
      </p>
    </li>
  );
}

/** Quién es y qué sanciones ha tenido. */
function LaPersona({ u, antes, motivos, nota, equipo }: { u: FichaUsuarioModeracion; antes: ResumenSancion[]; motivos: string[]; nota?: string; equipo: Persona[] }) {
  return (
    <SeccionDetalle titulo="Persona">
      <div className="pn-quien">
        <Avatar nombre={u.nombre ?? u.alias} iniciales={u.iniciales} decorativo {...fotoDe(u.id)} />
        <div>
          <b>{conArroba(u.alias)}</b>
          {u.nombre && u.nombre !== u.alias && <p>{u.nombre}</p>}
        </div>
      </div>
      <Datos
        filas={[
          ...(u.desde ? [{ etiqueta: "Cuenta desde", valor: dia(u.desde) }] : []),
          ...(u.boletos
            ? [
                {
                  etiqueta: u.boletos.clase === "comprados" ? "Boletos comprados" : "Boletos vigentes",
                  valor: boletos(u.boletos),
                  ...(u.boletos.destacado ? { nota: `Entre ellos el ${String(u.boletos.destacado.numero).padStart(4, "0")} de ${u.boletos.destacado.rifa}` } : {}),
                },
              ]
            : []),
          ...anterioresComoDatos(antes, motivos),
          { etiqueta: "Código", valor: u.id },
          { etiqueta: "Tipo", valor: TIPO_USUARIO[u.tipo] },
          { etiqueta: "Estado", valor: estadoCuenta(u) },
        ]}
      />
      {antes.length > 0 && (
        <Pliegue icono="reloj" titulo={antes.length === 1 ? "1 sanción más" : `${antes.length} sanciones más`}>
          {nota && <p className="pn-cuerpo">{nota}</p>}
          <ul className="pn-anteriores">{antes.map((s) => anterior(s, equipo))}</ul>
        </Pliegue>
      )}
    </SeccionDetalle>
  );
}

function LoSancionado({ hilo }: { hilo: Hilo }) {
  return (
    <SeccionDetalle titulo="Lo que se sancionó">
      <p className="pn-pequeno pn-tenue pn-sobre-chat">
        {hilo.grupo ? `Grupo «${hilo.grupo.nombre}» · ${hilo.grupo.id}` : `Conversación entre ${hilo.participantes.join(" y ")}`}
      </p>
      <Conversacion mensajes={burbujasDe(hilo)} />
    </SeccionDetalle>
  );
}

function ElHistorial({ eventos, id, x }: { eventos: EventoHistorial[]; id: string; x: Contexto }) {
  const conQuien = conNombres(eventos, x.alias).map((e) => (e.actor.tipo === "regla" ? { ...e, quien: "Regla automática" } : e));
  return <Historial eventos={conQuien} equipo={x.equipo} hrefBitacora={`/bitacora?q=${id}`} />;
}

const razonBloqueo = (b: BloqueoRevision, equipo: Persona[]) =>
  `${nombrePersona(b.por, equipo)} la está revisando desde las ${hora(b.desde)}. Puedes verla, pero no decidir.`;

/** «La tiene …» cuando es de otra persona; si es tuya, la etiqueta de arriba ya lo dice. */
function tenencia({ responsable, yo, equipo, accion }: { responsable?: Responsable; yo: string; equipo: Persona[]; accion?: ReactNode }): ReactNode[] {
  const de = responsable && responsable.clave !== yo ? `La tiene ${nombrePersona(responsable.clave, equipo)}` : undefined;
  return [de, accion].filter(Boolean);
}

/** Une con « · » lo que va a la izquierda de la barra. */
function EnLinea({ partes }: { partes: ReactNode[] }) {
  return partes.filter(Boolean).map((p, i) => (
    <span key={i}>
      {i > 0 && " · "}
      {p}
    </span>
  ));
}

// ───────────────────────────── Apelación ─────────────────────────────

const RESUELTA = { confirmada: "Sanción confirmada", levantada: "Sanción levantada", cambiada: "Sanción cambiada" } as const;

function DetalleApelacion({ d, ...x }: { d: Apelada } & Contexto) {
  const { sesion, equipo, accion } = x;
  const { volver, despues, con } = enlaces(x);
  const s = d.sancion;
  const a = d.apelacion;
  const yo = sesion.persona.clave;
  const abierta = a.estado === "por_resolver";
  const puede = tienePermiso(sesion, s.tipo === "expulsion" ? "sanciones.expulsar" : "sanciones.decidir");
  const separado = d.separacion === "pusiste_la_sancion";
  const libre = abierta && puede && !d.bloqueo && !separado;
  const cambiable = libre && s.tipo !== "advertencia";
  const razon = separado ? "Pusiste esta sanción: su apelación la resuelve otra persona." : d.bloqueo ? razonBloqueo(d.bloqueo, equipo) : null;
  const persona = d.usuario.nombre ?? d.usuario.alias;
  const mia = d.responsable?.clave === yo;
  const base = { hrefCerrar: volver, hrefDespues: despues, id: a.id, alias: d.usuario.alias };

  const izquierda = abierta
    ? [
        ...(cambiable ? [<EnlaceTexto key="c" href={con(a.id, "cambiar")}>Cambiarla</EnlaceTexto>] : []),
        ...tenencia({
          ...(d.responsable && !d.bloqueo ? { responsable: d.responsable } : {}),
          yo,
          equipo,
          // Con candado no se toma: dejaría la apelación sin quien la resuelva.
          accion:
            puede && !d.bloqueo && d.responsable ? (
              <EnlaceAccion accion={soltarElemento} ocultos={{ id: a.id, volver }} texto="Soltarla" />
            ) : libre ? (
              <EnlaceAccion accion={tomarElemento} ocultos={{ id: a.id, volver }} texto="Tomarla" />
            ) : null,
        }),
      ]
    : [];

  return (
    <Detalle
      titulo={`Apelación de ${d.usuario.alias}`}
      referencia={`${a.id} · ${nombreEnFrase(s.tipo, s.dias)}`}
      estado={
        <>
          {a.estado === "por_resolver" ? <Etiq texto="Por resolver" tono="activa" /> : <Etiq texto={RESUELTA[a.estado]} tono="base" icono="check" />}
          <Etiq texto={a.numero === 1 ? "Primera apelación" : `Apelación ${a.numero}`} />
          {abierta && mia && <Etiq texto="Tuya" />}
        </>
      }
      vence={
        a.respuesta
          ? { etiqueta: "Resuelta", valor: a.respuesta.cuando ? plazo(a.respuesta.cuando, sesion.ahora) : "Sí" }
          : { etiqueta: a.vence && a.vence < sesion.ahora ? "Venció" : "Vence", valor: a.vence ? (plazo(a.vence, sesion.ahora) ?? "Sin plazo") : "Sin plazo" }
      }
    >
      <SeccionDetalle>
        <MensajeDe nombre={persona} cuando={a.recibida}>
          {a.texto}
        </MensajeDe>
      </SeccionDetalle>
      {a.respuesta && (
        <SeccionDetalle titulo="Lo que respondimos">
          <MensajeDe nombre={nombrePersona(a.respuesta.quien, equipo)} cuando={a.respuesta.cuando} {...(a.respuesta.motivo.codigo ? { nota: textoMotivo(a.respuesta.motivo.codigo) } : {})}>
            {a.respuesta.motivo.detalle || textoMotivo(a.respuesta.motivo.codigo ?? "")}
          </MensajeDe>
        </SeccionDetalle>
      )}
      {d.loSancionado && <LoSancionado hilo={d.loSancionado} />}
      {d.sugerencia && (
        <SeccionDetalle>
          <Sugerencia sugerencia={d.sugerencia} />
        </SeccionDetalle>
      )}
      <LaSancion s={s} equipo={equipo} />
      <LaPersona u={d.usuario} antes={d.antecedentes} motivos={s.motivos} equipo={equipo} {...(d.notaAntecedentes ? { nota: d.notaAntecedentes } : {})} />
      <SeccionDetalle titulo="Desde la sanción">
        <Datos
          filas={[
            { etiqueta: "Reportes nuevos", valor: numero(d.desdeLaSancion.reportesNuevos) },
            { etiqueta: "Intentos de escribir", valor: d.desdeLaSancion.intentosBloqueados ? `${numero(d.desdeLaSancion.intentosBloqueados)}, bloqueados` : "0" },
            { etiqueta: "Apelaciones", valor: d.desdeLaSancion.apelacionesAnteriores ? `${numero(d.desdeLaSancion.apelacionesAnteriores)} antes` : "Ninguna antes" },
          ]}
        />
      </SeccionDetalle>
      <ElHistorial eventos={d.historial} id={a.id} x={x} />

      {abierta && (puede || izquierda.length > 0) && (
        <BarraDecision
          {...(izquierda.length ? { responsable: <EnLinea partes={izquierda} /> } : {})}
          {...(puede && razon ? { notas: <Razon id="a15-razon">{razon}</Razon> } : {})}
        >
          {!puede ? null : libre ? (
            <>
              <BotonEnlace href={con(a.id, "levantar")}>Levantarla</BotonEnlace>
              <BotonEnlace tono="negro" href={con(a.id, "confirmar")}>
                Confirmar la sanción
              </BotonEnlace>
            </>
          ) : (
            <>
              <BotonConCandado id="a15">Levantarla</BotonConCandado>
              <BotonConCandado id="a15">Confirmar la sanción</BotonConCandado>
            </>
          )}
        </BarraDecision>
      )}
      {libre && (
        <>
          <DialogoConfirmar {...base} abierto={accion === "confirmar"} tipo={s.tipo} {...(s.hasta ? { hasta: s.hasta } : {})} {...(d.borrador ? { borrador: d.borrador } : {})} />
          <DialogoLevantar {...base} abierto={accion === "levantar"} tipo={s.tipo} />
          {cambiable && (
            <DialogoCambiar {...base} abierto={accion === "cambiar"} actual={{ tipo: s.tipo, ...(s.dias ? { dias: s.dias } : {}) }} desde={s.desde} ahora={sesion.ahora} />
          )}
        </>
      )}
    </Detalle>
  );
}

// ───────────────────────────── Doble aprobación ─────────────────────────────

function DetalleDoble({ d, ...x }: { d: Doble } & Contexto) {
  const { sesion, equipo, accion } = x;
  const { volver, despues, con } = enlaces(x);
  const s = d.sancion;
  const yo = sesion.persona.clave;
  const expulsion = d.aprobacion.accion === "expulsar_usuario";
  const puede = tienePermiso(sesion, "sanciones.expulsar");
  const separado = d.separacion === "diste_la_primera";
  const libre = puede && !d.bloqueo && !separado;
  const razon = separado ? "Ya diste la primera aprobación. La segunda la da otra persona." : d.bloqueo ? razonBloqueo(d.bloqueo, equipo) : null;
  const pidio = nombrePersona(d.aprobacion.primera.quien, equipo);
  const advertencia = d.aprobacion.accion === "advertir_usuario";
  const motivos = expulsion || advertencia ? s.motivos : [d.aprobacion.motivo.codigo];
  const { reportes, casos } = d.evidencia;
  const pedida = esHoy(d.aprobacion.primera.cuando, sesion.ahora) ? cuando(d.aprobacion.primera.cuando, sesion.ahora) : `el ${fechaHora(d.aprobacion.primera.cuando)}`;
  const base = { hrefCerrar: volver, hrefDespues: despues, id: s.id, alias: d.usuario.alias, pedido: expulsion ? ("expulsion" as const) : advertencia ? ("advertencia" as const) : ("levantamiento" as const) };
  const confirmar = expulsion ? "Confirmar la expulsión" : advertencia ? "Aprobar la advertencia" : "Levantar la expulsión";

  const izquierda = [
    ...(libre && expulsion ? ["Con tu aprobación se cierra la cuenta."] : []),
    ...tenencia({
      ...(d.responsable && !d.bloqueo ? { responsable: d.responsable } : {}),
      yo,
      equipo,
      accion:
        puede && !d.bloqueo && d.responsable?.clave === yo ? (
          <EnlaceAccion accion={soltarElemento} ocultos={{ id: s.id, volver }} texto="Soltarla" />
        ) : libre && !d.responsable ? (
          <EnlaceAccion accion={tomarElemento} ocultos={{ id: s.id, volver }} texto="Tomarla" />
        ) : null,
    }),
  ];

  return (
    <Detalle
      titulo={expulsion ? `Expulsar a ${d.usuario.alias}` : advertencia ? `Advertir a ${d.usuario.alias}` : `Levantar la expulsión de ${d.usuario.alias}`}
      referencia={`${s.id} · pedida ${pedida}`}
      estado={
        <>
          <Etiq texto="Aprobación 1 de 2" tono="activa" />
          {d.usuario.preventivaDesde && <Etiq texto="Suspensión preventiva" />}
          {esHoy(d.vence, sesion.ahora) && <Etiq texto="Vence hoy" icono="reloj" />}
          {d.responsable?.clave === yo && <Etiq texto="Tuya" />}
        </>
      }
      {...(d.vence ? { vence: { etiqueta: d.vence < sesion.ahora ? "Venció" : "Vence", valor: plazo(d.vence, sesion.ahora) } } : {})}
    >
      <SeccionDetalle titulo="Doble aprobación">
        <Pasos
          etiqueta="Doble aprobación"
          pasos={[
            { estado: "hecho", titulo: `${pidio} la pidió`, detalle: fechaHora(d.aprobacion.primera.cuando) },
            {
              estado: "ahora",
              titulo: "Falta la segunda aprobación",
              detalle: separado ? "Otra persona" : expulsion ? "Moderación, Cumplimiento o superadministrador" : advertencia ? "La persona no la ve hasta entonces" : "La expulsión sigue vigente mientras tanto",
            },
          ]}
        />
      </SeccionDetalle>
      <SeccionDetalle titulo="Por qué">
        <p className="pn-cuerpo">
          <b className="pn-fuerte">{conPunto(motivos.map(textoMotivo).join(" · "))}</b> {d.aprobacion.motivo.detalle}
        </p>
      </SeccionDetalle>
      {(reportes.length > 0 || casos.length > 0) && (
        <SeccionDetalle titulo="Evidencia" {...(reportes.length > 1 && reportes[0] ? { accion: <EnlaceTexto href={hrefOrigen(reportes[0])}>Ver el grupo</EnlaceTexto> } : {})}>
          <p className="pn-etiquetas">
            {reportes.map((r) => (
              <EnlaceQuieto key={r} className="cl-etiqueta cl-etiqueta--neutra" href={hrefOrigen(r)}>
                <Icono nombre="reportar" tam={16} />
                {r}
              </EnlaceQuieto>
            ))}
            {casos.map((c) => (
              <EnlaceQuieto key={c} className="cl-etiqueta cl-etiqueta--neutra" href={hrefOrigen(c)} title="Caso en Reclamos y fraude">
                <Icono nombre="alerta" tam={16} />
                {c}
              </EnlaceQuieto>
            ))}
          </p>
        </SeccionDetalle>
      )}
      <LaPersona u={d.usuario} antes={d.antecedentes} motivos={s.motivos} equipo={equipo} />
      <ElHistorial eventos={d.historial} id={s.id} x={x} />

      {(puede || izquierda.length > 0) && (
        <BarraDecision
          {...(izquierda.length ? { responsable: <EnLinea partes={izquierda} /> } : {})}
          {...(puede && razon ? { notas: <Razon id="a15-razon">{razon}</Razon> } : {})}
        >
          {!puede ? null : libre ? (
            <>
              <BotonEnlace href={con(s.id, "rechazar")}>Rechazar</BotonEnlace>
              <BotonEnlace tono={expulsion ? "rechazar" : "aprobar"} href={con(s.id, "confirmar")}>
                {confirmar}
              </BotonEnlace>
            </>
          ) : (
            <>
              <BotonConCandado id="a15">Rechazar</BotonConCandado>
              <BotonConCandado id="a15">{confirmar}</BotonConCandado>
            </>
          )}
        </BarraDecision>
      )}
      {libre && (
        <>
          <DialogoSegunda {...base} abierto={accion === "confirmar"} {...(d.borrador ? { borrador: d.borrador } : {})} />
          <DialogoRechazar {...base} abierto={accion === "rechazar"} primera={pidio} />
        </>
      )}
    </Detalle>
  );
}

// ───────────────────────────── Sanción puesta ─────────────────────────────

/** Qué fecha manda en cada estado. */
function fechaClave(s: Sancion, ahora: string): { etiqueta: string; valor: string } {
  if (s.levantada) return { etiqueta: "Se levantó", valor: plazo(s.levantada.cuando, ahora) };
  const vigente = s.estado === "vigente" || s.estado === "apelada";
  if (s.tipo === "suspension" && s.hasta) return { etiqueta: vigente ? "Termina" : s.estado === "cumplida" ? "Terminó" : "Terminaba", valor: plazo(s.hasta, ahora) };
  if (s.tipo === "advertencia" && vigente) return { etiqueta: "Deja de contar", valor: fecha(masDias(s.desde, DIAS_ADVERTENCIA)) };
  return { etiqueta: s.tipo === "expulsion" && vigente ? "Expulsión" : "Desde", valor: plazo(s.desde, ahora) };
}

function DetallePuesta({ d, ...x }: { d: Puesta } & Contexto) {
  const { sesion, equipo, accion } = x;
  const { volver, con } = enlaces(x);
  const s = d.sancion;
  const vigente = s.estado === "vigente" || s.estado === "apelada";
  const expulsion = s.tipo === "expulsion";
  const puede = vigente && tienePermiso(sesion, expulsion ? "sanciones.expulsar" : "sanciones.decidir");
  const porQue = s.levantada ? { titulo: "Por qué se levantó", ...s.levantada } : s.aprobacion?.rechazo ? { titulo: "Por qué se rechazó", ...s.aprobacion.rechazo } : null;
  const vencioPlazo = s.apelableHasta < sesion.ahora;
  const apelacion = d.apelacion
    ? {
        valor: <EnlaceTexto href={urlCon(RUTA, {}, { id: d.apelacion.id })}>{d.apelacion.id}</EnlaceTexto>,
        nota: d.apelacion.estado === "por_resolver" ? "Por resolver" : RESUELTA[d.apelacion.estado],
      }
    : { valor: "Ninguna", ...(vigente && s.apelableHasta ? { nota: `${vencioPlazo ? "El plazo venció el" : "Puede apelar hasta el"} ${fecha(s.apelableHasta)}` } : {}) };
  const pie = s.levantada ? "Queda en el historial de la persona." : !vigente ? null : s.tipo === "advertencia" ? `Queda en el historial ${DIAS_ADVERTENCIA} días.` : expulsion ? "Levantarla pide doble aprobación." : null;
  const base = { hrefCerrar: volver, hrefDespues: volver, id: s.id, alias: d.usuario.alias, abierto: accion === "levantar" };

  return (
    <Detalle
      titulo={`${nombreLargo(s.tipo)} de ${d.usuario.alias}`}
      referencia={s.id}
      estado={
        <>
          {s.estado === "levantada" ? (
            <Etiq texto="Levantada" tono="exito" icono="check" />
          ) : (
            <Etiq texto={estadoSancion(s.estado, s.tipo)} tono={!vigente ? "base" : s.tipo === "advertencia" ? "neutra" : "activa"} />
          )}
          {s.estado === "apelada" && <Etiq texto="Apelada" />}
        </>
      }
      vence={fechaClave(s, sesion.ahora)}
    >
      {porQue && (
        <SeccionDetalle titulo={porQue.titulo}>
          <p className="pn-cuerpo">
            <b className="pn-fuerte">{conPunto(textoMotivo(porQue.motivo.codigo))}</b> {porQue.motivo.detalle}
          </p>
          <p className="pn-pequeno pn-tenue">
            {nombrePersona(porQue.quien, equipo)} · {fechaHora(porQue.cuando)}
          </p>
        </SeccionDetalle>
      )}
      {d.tiempo && (
        <SeccionDetalle>
          <Cifra
            className="pn-tiempo"
            etiqueta="Tiempo cumplido"
            valor={`${d.tiempo.cumplidos} de ${d.tiempo.total} días`}
            detalle={d.tiempo.faltan === 1 ? "Falta 1 día" : `Faltan ${d.tiempo.faltan} días`}
            medida={{ valor: (d.tiempo.cumplidos / d.tiempo.total) * 100 }}
          />
        </SeccionDetalle>
      )}
      <LaSancion s={s} equipo={equipo} apelacion={apelacion} />
      {expulsion && vigente && (
        <SeccionDetalle>
          <Nota icono="info">Sus boletos vigentes siguieron siendo válidos para el sorteo.</Nota>
        </SeccionDetalle>
      )}
      <LaPersona u={d.usuario} antes={d.antecedentes} motivos={s.motivos} equipo={equipo} />
      <ElHistorial eventos={d.historial} id={s.id} x={x} />

      {(pie || puede) && (
        <BarraDecision {...(pie ? { responsable: pie } : {})}>
          {puede && <BotonEnlace href={con(s.id, "levantar")}>{expulsion ? "Pedir que se levante" : "Levantarla"}</BotonEnlace>}
        </BarraDecision>
      )}
      {puede && (expulsion ? <DialogoPedirLevantar {...base} /> : <DialogoLevantar {...base} tipo={s.tipo} />)}
    </Detalle>
  );
}
