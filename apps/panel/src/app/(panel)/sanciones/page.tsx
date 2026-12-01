/**
 * A15 · Sanciones. Pendientes (apelaciones y segundas aprobaciones), advertidos,
 * suspendidos, expulsados y levantadas. Diseño: diseno/panel/fuente/A15*.html.
 */
import Link from "next/link";
import type { CSSProperties } from "react";
import { obtenerRepositorio } from "@/datos";
import type { Persona } from "@/datos/tipos/comun";
import type {
  DetalleSancion, EstadoFilaSancion, IdApelacion, IdSancion, PestanaSanciones, TipoSancion,
} from "@/datos/tipos/moderacion";
import { MOTIVOS_SANCION } from "@/datos/tipos/moderacion";
import { soltarElemento, tomarElemento } from "@/acciones/moderacion";
import { BotonBloqueado } from "@/locales/bloques";
import { EnlaceFila, param, urlCon, type Parametros } from "@/locales/cola";
import { fecha, fechaHora } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { exigirPantalla } from "@/locales/sesion";
import { tienePermiso } from "@/reglas/permisos";
import { DialogoCambiarSancion, DialogoSalidaSancion, DialogoSegundaAprobacion } from "@/locales/moderacion/dialogos";
import { BotonFormulario } from "@/locales/moderacion/formularios";
import {
  AvisoBloqueo, AvisoGris, BloqueSancion, BuscadorG3, CabeceraG3, conMono, FechaApilada, FichaUsuario, FiltroChip,
  HiloChat, HistorialG3, LineaResponsable, nombrePersona, PaginacionG3, PestanasG3, SugerenciaG3,
} from "@/locales/moderacion/piezas";
import { aliasesDe } from "@/locales/moderacion/servidor";
import { ESTADO_FILA_SANCION, motivoSancion, nombreSancion, SANCION_MINUSCULA, textoMotivo, textoPedido } from "@/locales/moderacion/textos";

export const metadata = { title: "Sanciones" };

const RUTA = "/sanciones";
const PESTANAS: PestanaSanciones[] = ["pendientes", "advertidos", "suspendidos", "expulsados", "levantadas"];

const AYUDA: Record<PestanaSanciones, string> = {
  pendientes: "Cada apelación se responde en 72 horas. Quien puso una sanción no resuelve su apelación ni da la segunda aprobación.",
  advertidos: "Una advertencia queda en el historial 180 días. «Vence» es el día en que deja de contar.",
  suspendidos: "Orden: termina antes primero. «Vence» es la fecha y hora en que termina la suspensión.",
  expulsados: "Lo más reciente primero. «Vence» es la fecha de la expulsión.",
  levantadas: "Lo más reciente primero. «Vence» es la fecha en que se levantó.",
};

const TONO_FILA: Record<EstadoFilaSancion, string> = {
  aprobacion_1_de_2: "pendiente", por_resolver: "pendiente", suspendido: "pendiente", apelada: "neutra",
  advertido: "neutra", levantada: "neutra", expulsado: "alerta",
};

function EtiquetaSancion({ tipo, dias }: { tipo: TipoSancion; dias?: 7 | 30 | 90 }) {
  return (
    <span className={`cl-etiqueta cl-etiqueta--${tipo === "expulsion" ? "alerta" : tipo === "advertencia" ? "neutra" : "pendiente"}`}>
      {tipo === "expulsion" && <Icono nombre="alerta" tam={16} />}
      {nombreSancion(tipo, dias)}
    </span>
  );
}

function NotaSignificado() {
  return (
    <div className="px-g3-nota-cola" id="a15-significado">
      <p className="cl-cuerpo-fuerte" style={{ color: "var(--cl-texto)" }}>Qué significa cada sanción</p>
      <p><b>Advertencia:</b> el usuario recibe un aviso. No cambia lo que puede hacer. Queda en su historial 180 días.</p>
      <p><b>Suspensión:</b> 7, 30 o 90 días, con fecha y hora de fin. No puede comprar, escribir, publicar videos ni crear rifas o grupos. Conserva sus boletos, ve sus sorteos y puede reclamar premios. Si es rifador, sus rifas en venta se revisan aparte en Revisión de rifas.</p>
      <p><b>Expulsión:</b> cierra la cuenta. Pide doble aprobación y motivo. Sus boletos vigentes siguen siendo válidos para el sorteo.</p>
    </div>
  );
}

function Antecedentes({ d, equipo, conDecision }: { d: Extract<DetalleSancion, { antecedentes: unknown }>; equipo: Persona[]; conDecision: boolean }) {
  return (
    <section className="cl-seccion" aria-labelledby="antecedentes-titulo">
      <h3 className="cl-cuerpo-fuerte" id="antecedentes-titulo">Antecedentes</h3>
      {d.antecedentes.length ? (
        <div className="px-g3-bloques">
          {d.antecedentes.map((s) => <BloqueSancion key={s.id} s={s} equipo={equipo} conDecision={conDecision} />)}
        </div>
      ) : (
        <p className="px-g3-sub">Sin sanciones anteriores.</p>
      )}
      {d.clase === "apelacion" && d.notaAntecedentes && <p className="px-g3-sub">{d.notaAntecedentes}</p>}
    </section>
  );
}

export default async function Sanciones({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A15");
  const repo = obtenerRepositorio();
  const pestana = (PESTANAS.find((x) => x === param(p, "pestana")) ?? "pendientes") as PestanaSanciones;
  const tipo = (["advertencia", "suspension", "expulsion"] as const).find((x) => x === param(p, "tipo"));
  const motivo = param(p, "motivo");
  const busqueda = param(p, "q");
  const pagina = Math.max(1, Number(param(p, "pagina") ?? 1) || 1);
  const cola = await repo.colaSanciones(token, { pestana, pagina, ...(tipo ? { tipo } : {}), ...(motivo ? { motivo } : {}), ...(busqueda ? { busqueda } : {}) });
  const id = (param(p, "id") ?? cola.elementos[0]?.id) as IdSancion | IdApelacion | undefined;
  const d = id ? await repo.detalleSancion(token, id) : null;
  const equipo = await repo.equipo();
  const alias = d ? await aliasesDe(repo, d.historial) : {};
  const accion = param(p, "accion");
  const volver = urlCon(RUTA, p, { accion: undefined });
  const despues = urlCon(RUTA, p, { accion: undefined, id: undefined });
  const r = cola.resumen;
  const propia = sesion.persona.clave;
  const ahora = sesion.ahora;

  return (
    <div className="cl-panel-area">
      <section className="cl-panel-cola" aria-label="Cola de sanciones">
        <CabeceraG3 titulo="Sanciones" derecha={<a className="px-g3-enlace px-g3-enlace--pie" href="#a15-significado">Qué significa cada sanción</a>} />
        <p className="px-g3-resumen">
          {r.pendientes} pendientes · {r.apelaciones} apelaciones · {r.segundaAprobacion} esperan la segunda aprobación ·<br />
          {r.advertidos} advertidos · {r.suspendidos} suspendidos · {r.expulsados} expulsados
        </p>
        <PestanasG3 ruta={RUTA} actual={pestana} pestanas={[
          { codigo: "pendientes", texto: "Pendientes", conteo: cola.conteos.pendientes },
          { codigo: "advertidos", texto: "Advertidos", conteo: cola.conteos.advertidos },
          { codigo: "suspendidos", texto: "Suspendidos", conteo: cola.conteos.suspendidos },
          { codigo: "expulsados", texto: "Expulsados", conteo: cola.conteos.expulsados },
          { codigo: "levantadas", texto: "Levantadas" },
        ]} />
        <div className="cl-panel-herramientas px-g3-herr">
          <BuscadorG3 ruta={RUTA} parametros={p} texto="Buscar usuario o Id" id="a15-buscar" />
          <FiltroChip nombre="Tipo" clave="tipo" todos="Todas" ruta={RUTA} parametros={p}
            opciones={[{ valor: "advertencia", texto: "Advertencia" }, { valor: "suspension", texto: "Suspensión" }, { valor: "expulsion", texto: "Expulsión" }]} />
          <FiltroChip nombre="Motivo" clave="motivo" todos="Todos" ruta={RUTA} parametros={p}
            opciones={MOTIVOS_SANCION.map((m) => ({ valor: m.codigo, texto: m.texto }))} />
        </div>
        <p className="px-g3-ayuda">{AYUDA[pestana]}</p>
        <div className="cl-tabla-envoltura">
          {cola.total === 0 ? (
            <div className="px-g3-vacio">
              <div className="cl-estado" role="status">
                <span className="cl-icono-caja cl-icono-caja--l"><Icono nombre="verificado" tam={32} /></span>
                {tipo || motivo || busqueda ? (
                  <>
                    <h2 className="cl-estado__titulo">No hay {pestana === "pendientes" ? "sanciones pendientes" : `usuarios ${pestana}`} con este filtro.</h2>
                    <p className="cl-estado__texto"><Link className="px-g3-enlace" href={urlCon(RUTA, {}, { pestana: pestana === "pendientes" ? undefined : pestana })}>Quitar filtros</Link></p>
                  </>
                ) : (
                  <>
                    <h2 className="cl-estado__titulo">{pestana === "pendientes" ? "No hay sanciones pendientes." : "No hay nada en esta pestaña."}</h2>
                    <p className="cl-estado__texto">Lo nuevo aparece aquí apenas llegue.</p>
                  </>
                )}
              </div>
            </div>
          ) : (
            <table className="cl-tabla px-g3-tabla">
              <caption className="cl-oculto">Sanciones: {pestana}</caption>
              <colgroup><col style={{ width: 124 }} /><col /><col style={{ width: 184 }} /><col style={{ width: 136 }} /></colgroup>
              <thead><tr><th scope="col">Id</th><th scope="col">Usuario</th><th scope="col">Estado</th><th scope="col" className="cl-tabla__num">Vence</th></tr></thead>
              <tbody>
                {cola.elementos.map((f) => (
                  <tr key={f.id} aria-selected={f.id === id}>
                    <td className="cl-tabla__dato"><EnlaceFila href={urlCon(RUTA, p, { id: f.id, accion: undefined })} etiqueta={`${f.id}, ${f.alias}`}>{f.id}</EnlaceFila></td>
                    <td>
                      <span className="px-una-linea">{f.alias}</span>
                      <span className="cl-tabla__sub px-una-linea">{textoPedido(f.pedido)}</span>
                    </td>
                    <td><span className={`cl-etiqueta cl-etiqueta--${TONO_FILA[f.estado]}`}>{ESTADO_FILA_SANCION[f.estado]}</span></td>
                    <td className="cl-tabla__num"><FechaApilada iso={f.vence} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {pestana === "pendientes" && <NotaSignificado />}
        </div>
        <PaginacionG3 mostrados={cola.elementos.length} total={cola.total} pagina={cola.pagina} porPagina={cola.porPagina} ruta={RUTA} parametros={p} />
      </section>

      {!d ? (
        <aside className="cl-detalle" aria-label="Detalle">
          <div className="px-g3-detalle-vacio">
            <div className="cl-pila" style={{ alignItems: "center" }}>
              <span className="cl-icono-caja"><Icono nombre="bloquear" /></span>
              <p>Elige una sanción de la cola para revisarla.</p>
            </div>
          </div>
        </aside>
      ) : d.clase === "apelacion" ? (
        DetalleApelacion({ d })
      ) : d.clase === "doble_aprobacion" ? (
        DetalleDoble({ d })
      ) : (
        DetalleSancionVigente({ d })
      )}
    </div>
  );

  // ───────────────────────────── Apelación ─────────────────────────────

  function DetalleApelacion({ d }: { d: Extract<DetalleSancion, { clase: "apelacion" }> }) {
    const s = d.sancion;
    const a = d.apelacion;
    const abierta = a.estado === "por_resolver";
    const puede = tienePermiso(sesion, s.tipo === "expulsion" ? "sanciones.expulsar" : "sanciones.decidir");
    const decidible = abierta && puede;
    const bloqueado = Boolean(d.bloqueo);
    const separado = d.separacion === "pusiste_la_sancion";
    const textoSancion = s.tipo === "suspension" ? `suspensión` : SANCION_MINUSCULA[s.tipo];
    return (
      <>
        <aside className="cl-detalle" aria-labelledby="detalle-titulo">
          <div className="cl-detalle__cabeza">
            <div className="px-g3-fila">
              <h2 className="cl-h3 cl-mono" id="detalle-titulo">{a.id}</h2>
              <span className={`cl-etiqueta cl-etiqueta--${abierta ? "pendiente" : "neutra"}`}>
                {abierta ? "Por resolver" : a.estado === "confirmada" ? "Sanción confirmada" : a.estado === "levantada" ? "Sanción levantada" : "Sanción cambiada"}
              </span>
              <span className="cl-etiqueta cl-etiqueta--neutra">{a.numero === 1 ? "Primera apelación" : `Apelación ${a.numero}`}</span>
            </div>
            <p className="cl-cuerpo-fuerte">Apelación de {d.usuario.alias} · {nombreSancion(s.tipo, s.dias)}</p>
            <p className="px-g3-meta px-g3-meta--pie">Recibido {fechaHora(a.recibida)} · Vence {fechaHora(a.vence)}</p>
            {abierta && (
              <LineaResponsable responsable={d.responsable} equipo={equipo} propia={propia}
                accion={puede && !bloqueado ? (
                  <BotonFormulario accion={d.responsable ? soltarElemento : tomarElemento} ocultos={{ id: a.id, volver }} texto={d.responsable ? "Soltar" : "Tomar"} clase="px-g3-enlace px-g3-terciario" />
                ) : undefined} />
            )}
            {d.bloqueo && <AvisoBloqueo bloqueo={d.bloqueo} equipo={equipo} que="esta apelación" />}
          </div>
          <div className="cl-detalle__cuerpo">
            <section className="cl-seccion" aria-labelledby="apelacion-titulo">
              <h3 className="cl-cuerpo-fuerte" id="apelacion-titulo">Apelación</h3>
              <blockquote className="px-g3-cita" style={{ margin: 0 }}>
                <p className="px-g3-sub">{d.usuario.alias} · <span className="cl-mono">{fechaHora(a.recibida)}</span></p>
                <p>«{a.texto}»</p>
              </blockquote>
            </section>
            <SugerenciaG3 s={d.sugerencia} />
            <section className="cl-seccion" aria-labelledby="apelada-titulo">
              <h3 className="cl-cuerpo-fuerte" id="apelada-titulo">Sanción apelada</h3>
              <div className="cl-tarjeta px-g3-tarjeta">
                <div className="px-g3-fila"><span className="cl-dato">{s.id}</span><EtiquetaSancion tipo={s.tipo} {...(s.dias ? { dias: s.dias } : {})} /></div>
                <dl className="cl-datos">
                  <div><dt>Desde</dt><dd className="cl-dato">{fechaHora(s.desde)}</dd></div>
                  {s.hasta && <div><dt>Hasta</dt><dd className="cl-dato">{fechaHora(s.hasta)}</dd></div>}
                  <div style={{ gridColumn: "1/-1" }}><dt>Motivo</dt><dd>{s.motivos.map(motivoSancion).join(" · ")}</dd></div>
                  <div style={{ gridColumn: "1/-1" }}><dt>Detalle que vio el usuario</dt><dd>{conMono(s.detalleUsuario)}</dd></div>
                  <div><dt>Decidió</dt><dd>{nombrePersona(s.decidio, equipo)}</dd></div>
                  {s.origen && <div><dt>Origen</dt><dd className="cl-dato">{s.origen}</dd></div>}
                </dl>
              </div>
            </section>
            {d.loSancionado && (
              <section className="cl-seccion" aria-labelledby="sancionado-titulo">
                <div>
                  <h3 className="cl-cuerpo-fuerte" id="sancionado-titulo">Lo que se sancionó</h3>
                  <p className="px-g3-sub">
                    {d.loSancionado.grupo
                      ? <>Grupo «{d.loSancionado.grupo.nombre}» · <span className="cl-mono">{d.loSancionado.grupo.id}</span></>
                      : `Conversación entre ${d.loSancionado.participantes.join(" y ")} · uno a uno`}
                  </p>
                </div>
                <HiloChat hilo={d.loSancionado} />
              </section>
            )}
            <section className="cl-seccion" aria-labelledby="usuario-titulo">
              <h3 className="cl-cuerpo-fuerte" id="usuario-titulo">Usuario</h3>
              <FichaUsuario u={d.usuario} />
            </section>
            <Antecedentes d={d} equipo={equipo} conDecision />
            <section className="cl-seccion" aria-labelledby="desde-titulo">
              <h3 className="cl-cuerpo-fuerte" id="desde-titulo">Desde la sanción</h3>
              <dl className="cl-resumen">
                <div className="cl-resumen__fila"><dt>Reportes nuevos</dt><dd>{d.desdeLaSancion.reportesNuevos}</dd></div>
                <div className="cl-resumen__fila"><dt>Intentos de escribir bloqueados</dt><dd>{d.desdeLaSancion.intentosBloqueados}</dd></div>
                <div className="cl-resumen__fila"><dt>Apelaciones anteriores</dt><dd>{d.desdeLaSancion.apelacionesAnteriores}</dd></div>
              </dl>
            </section>
            <HistorialG3 eventos={d.historial} equipo={equipo} alias={alias} hrefBitacora={`/bitacora?q=${a.id}`} />
          </div>
          {decidible && (
            <div className="cl-acciones px-g3-acciones">
              <div className="px-g3-titulo">
                <p className="px-razon" id="a15-razon">
                  {bloqueado ? "Otra persona tiene esta apelación. Puedes verla, pero no decidir." : "Cada salida pide motivo y una respuesta."}
                </p>
                {!separado && !bloqueado && s.tipo !== "advertencia" && (
                  <Link className="px-g3-enlace px-g3-enlace--pie px-g3-terciario" href={urlCon(RUTA, p, { id: a.id, accion: "cambiar" })} scroll={false}>Cambiar la sanción</Link>
                )}
              </div>
              <div className="cl-acciones__botones px-g3-justos">
                {separado ? (
                  <BotonBloqueado id="a15-sep" texto="Confirmar la sanción" razon="Pusiste esta sanción: su apelación la resuelve otra persona." />
                ) : bloqueado ? (
                  <>
                    <button type="button" className="cl-btn cl-btn--secundario" disabled aria-describedby="a15-razon">Levantar la sanción</button>
                    <button type="button" className="cl-btn" disabled aria-describedby="a15-razon">Confirmar la sanción</button>
                  </>
                ) : (
                  <>
                    <Link className="cl-btn cl-btn--secundario" href={urlCon(RUTA, p, { id: a.id, accion: "levantar" })} scroll={false}>Levantar la sanción</Link>
                    <Link className="cl-btn" href={urlCon(RUTA, p, { id: a.id, accion: "confirmar" })} scroll={false}>Confirmar la sanción</Link>
                  </>
                )}
              </div>
            </div>
          )}
          {a.respuesta && (
            <div className="cl-acciones px-g3-acciones">
              <p className="px-razon">
                Resuelta por {nombrePersona(a.respuesta.quien, equipo)} el <span className="cl-mono">{fechaHora(a.respuesta.cuando)}</span> · {textoMotivo(a.respuesta.motivo.codigo)}
              </p>
            </div>
          )}
        </aside>
        {decidible && !bloqueado && !separado && (
          <>
            <DialogoSalidaSancion modo="confirmar" abierto={accion === "confirmar"} hrefCerrar={volver} hrefDespues={despues} id={a.id}
              alias={d.usuario.alias} sancion={textoSancion} {...(s.hasta ? { hasta: s.hasta } : {})} {...(d.borrador ? { borrador: d.borrador } : {})} />
            <DialogoSalidaSancion modo="levantar" abierto={accion === "levantar"} hrefCerrar={volver} hrefDespues={despues} id={a.id}
              alias={d.usuario.alias} sancion={textoSancion} />
            {s.tipo !== "advertencia" && (
              <DialogoCambiarSancion abierto={accion === "cambiar"} hrefCerrar={volver} hrefDespues={despues} id={a.id} alias={d.usuario.alias}
                actual={{ tipo: s.tipo, ...(s.dias ? { dias: s.dias } : {}) }} desde={s.desde} ahora={ahora} />
            )}
          </>
        )}
      </>
    );
  }

  // ───────────────────────────── Doble aprobación ─────────────────────────────

  function DetalleDoble({ d }: { d: Extract<DetalleSancion, { clase: "doble_aprobacion" }> }) {
    const s = d.sancion;
    const expulsion = d.aprobacion.accion === "expulsar_usuario";
    const puede = tienePermiso(sesion, "sanciones.expulsar");
    const bloqueado = Boolean(d.bloqueo);
    const primera = { nombre: nombrePersona(d.aprobacion.primera.quien, equipo), cuando: d.aprobacion.primera.cuando };
    const motivos = expulsion ? s.motivos : [d.aprobacion.motivo.codigo];
    return (
      <>
        <aside className="cl-detalle" aria-labelledby="detalle-titulo">
          <div className="cl-detalle__cabeza">
            <div className="px-g3-fila">
              <h2 className="cl-h3 cl-mono" id="detalle-titulo">{s.id}</h2>
              {expulsion ? <EtiquetaSancion tipo="expulsion" /> : <span className="cl-etiqueta cl-etiqueta--neutra">Levantar expulsión</span>}
              <span className="cl-etiqueta cl-etiqueta--pendiente">Aprobación 1 de 2</span>
            </div>
            <p className="cl-cuerpo-fuerte">{expulsion ? `Expulsión de ${d.usuario.alias}` : `Levantar la expulsión de ${d.usuario.alias}`}</p>
            <p className="px-g3-meta px-g3-meta--pie">Pedida {fechaHora(d.aprobacion.primera.cuando)} · Vence {fechaHora(d.vence)}</p>
            <LineaResponsable responsable={d.responsable} equipo={equipo} propia={propia}
              accion={puede && !bloqueado && d.responsable?.clave === propia ? (
                <BotonFormulario accion={soltarElemento} ocultos={{ id: s.id, volver }} texto="Soltar" clase="px-g3-enlace px-g3-terciario" />
              ) : puede && !bloqueado && !d.responsable && d.separacion !== "diste_la_primera" ? (
                <BotonFormulario accion={tomarElemento} ocultos={{ id: s.id, volver }} texto="Tomar" clase="px-g3-enlace px-g3-terciario" />
              ) : undefined} />
            {d.bloqueo && <AvisoBloqueo bloqueo={d.bloqueo} equipo={equipo} que="esta aprobación" />}
          </div>
          <div className="cl-detalle__cuerpo">
            <div className="px-doble" role="group" aria-label="Doble aprobación">
              <div className="px-doble__paso">
                <Icono nombre="check" />
                <span><b>Aprobación 1 de 2</b> · {primera.nombre} · <span className="cl-mono">{fechaHora(primera.cuando)}</span> · Falta la segunda aprobación</span>
              </div>
              <div className="px-doble__paso is-pendiente">
                <Icono nombre="reloj" />
                <span>{expulsion ? "Mientras tanto, la cuenta está en suspensión preventiva." : "Mientras tanto, la expulsión sigue vigente."}</span>
              </div>
            </div>
            {d.separacion === "diste_la_primera" && (
              <AvisoGris icono="candado">Diste la primera aprobación. La segunda la tiene que dar otra persona con permiso.</AvisoGris>
            )}
            <section className="cl-seccion" aria-labelledby="motivo-titulo">
              <h3 className="cl-cuerpo-fuerte" id="motivo-titulo">Motivo de la primera aprobación</h3>
              <div className="px-g3-fila">
                {motivos.map((m) => <span key={m} className="cl-etiqueta cl-etiqueta--pendiente">{textoMotivo(m)}</span>)}
              </div>
              <p>{conMono(d.aprobacion.motivo.detalle)}</p>
            </section>
            <section className="cl-seccion" aria-labelledby="usuario-titulo">
              <h3 className="cl-cuerpo-fuerte" id="usuario-titulo">Usuario</h3>
              <FichaUsuario u={d.usuario} />
            </section>
            {(d.evidencia.reportes.length > 0 || d.evidencia.casos.length > 0) && (
              <section className="cl-seccion" aria-labelledby="evidencia-titulo">
                <h3 className="cl-cuerpo-fuerte" id="evidencia-titulo">Evidencia</h3>
                {d.evidencia.reportes.length > 0 && (
                  <p className="cl-dato">
                    {d.evidencia.reportes.map((x, i) => (
                      <span key={x}>{i > 0 && " · "}<Link href={`/reportes?pestana=todos&id=${x}`}>{x}</Link></span>
                    ))}
                  </p>
                )}
                {d.evidencia.casos.map((c) => (
                  <p key={c}>Caso <Link className="cl-mono" href={`/reclamos?id=${c}`}>{c}</Link> en Reclamos y fraude.</p>
                ))}
              </section>
            )}
            <Antecedentes d={d} equipo={equipo} conDecision={false} />
            <HistorialG3 eventos={d.historial} equipo={equipo} alias={alias} hrefBitacora={`/bitacora?q=${s.id}`} />
          </div>
          {puede && (
            <div className="cl-acciones px-g3-acciones">
              <p className="px-razon" id="a15d-razon">
                {d.separacion === "diste_la_primera"
                  ? "Diste la primera aprobación. La segunda la tiene que dar otra persona con permiso."
                  : bloqueado
                    ? "Otra persona tiene esta aprobación. Puedes verla, pero no decidir."
                    : expulsion
                      ? "Expulsar pide doble aprobación y motivo. Rechazar también pide motivo."
                      : "Levantar una expulsión pide doble aprobación y motivo. Rechazar también pide motivo."}
              </p>
              <div className="cl-acciones__botones px-g3-principal-ancho">
                {d.separacion === "diste_la_primera" || bloqueado ? (
                  <>
                    <button type="button" className="cl-btn cl-btn--secundario" disabled aria-describedby="a15d-razon">Rechazar</button>
                    <button type="button" className="cl-btn" disabled aria-describedby="a15d-razon">
                      <Icono nombre="candado" />
                      {expulsion ? "Confirmar la expulsión" : "Confirmar el levantamiento"}
                    </button>
                  </>
                ) : (
                  <>
                    <Link className="cl-btn cl-btn--secundario" href={urlCon(RUTA, p, { id: s.id, accion: "rechazar" })} scroll={false}>Rechazar</Link>
                    <Link className="cl-btn" href={urlCon(RUTA, p, { id: s.id, accion: "confirmar" })} scroll={false}>
                      {expulsion ? "Confirmar la expulsión" : "Confirmar el levantamiento"}
                    </Link>
                  </>
                )}
              </div>
            </div>
          )}
        </aside>
        {puede && !bloqueado && d.separacion !== "diste_la_primera" && (
          <>
            <DialogoSegundaAprobacion modo="confirmar" pedido={expulsion ? "expulsion" : "levantamiento"} abierto={accion === "confirmar"}
              hrefCerrar={volver} hrefDespues={despues} id={s.id} alias={d.usuario.alias} primera={primera}
              propia={nombrePersona(propia, equipo)} {...(d.borrador ? { borrador: d.borrador } : {})} />
            <DialogoSegundaAprobacion modo="rechazar" pedido={expulsion ? "expulsion" : "levantamiento"} abierto={accion === "rechazar"}
              hrefCerrar={volver} hrefDespues={despues} id={s.id} alias={d.usuario.alias} primera={primera} propia={nombrePersona(propia, equipo)} />
          </>
        )}
      </>
    );
  }

  // ───────────────────────────── Sanción (otras pestañas) ─────────────────────────────

  function DetalleSancionVigente({ d }: { d: Extract<DetalleSancion, { clase: "sancion" }> }) {
    const s = d.sancion;
    const vigente = s.estado === "vigente" || s.estado === "apelada";
    const puede = tienePermiso(sesion, s.tipo === "expulsion" ? "sanciones.expulsar" : "sanciones.decidir");
    const ESTADO: Record<string, string> = {
      vigente: s.tipo === "suspension" ? "Suspendido" : s.tipo === "advertencia" ? "Advertido" : "Expulsado",
      apelada: "Apelada", levantada: "Levantada", cumplida: "Cumplida", reemplazada: "Reemplazada", rechazada: "Rechazada", pendiente_segunda: "Aprobación 1 de 2",
    };
    const apelacion = d.apelacion;
    return (
      <>
        <aside className="cl-detalle" aria-labelledby="detalle-titulo">
          <div className="cl-detalle__cabeza">
            <div className="px-g3-fila">
              <h2 className="cl-h3 cl-mono" id="detalle-titulo">{s.id}</h2>
              <span className={`cl-etiqueta cl-etiqueta--${s.tipo === "expulsion" && vigente ? "alerta" : vigente ? "pendiente" : "neutra"}`}>{ESTADO[s.estado]}</span>
              <span className="cl-etiqueta cl-etiqueta--neutra">{apelacion ? "Apelada" : "Sin apelación"}</span>
            </div>
            <p className="cl-cuerpo-fuerte">{nombreSancion(s.tipo, s.dias)} de {d.usuario.alias}</p>
            <p className="px-g3-meta px-g3-meta--pie">Desde {fechaHora(s.desde)}{s.hasta ? ` · Hasta ${fechaHora(s.hasta)}` : ""}</p>
          </div>
          <div className="cl-detalle__cuerpo">
            {d.tiempo && (
              <section className="cl-seccion" aria-labelledby="tiempo-titulo">
                <div className="px-g3-titulo">
                  <h3 className="cl-cuerpo-fuerte" id="tiempo-titulo">Tiempo cumplido</h3>
                  <span className="cl-dato">{d.tiempo.cumplidos} de {d.tiempo.total} días</span>
                </div>
                <div className="px-barra" role="img" aria-label={`${d.tiempo.cumplidos} de ${d.tiempo.total} días`}
                  style={{ "--valor": `${Math.round((d.tiempo.cumplidos / d.tiempo.total) * 100)}%` } as CSSProperties}><span></span></div>
                {s.hasta && <p className="px-g3-sub">Faltan <span className="cl-mono">{d.tiempo.faltan}</span> días. Termina el <span className="cl-mono">{fechaHora(s.hasta)}</span>.</p>}
              </section>
            )}
            <section className="cl-seccion" aria-labelledby="usuario-titulo">
              <h3 className="cl-cuerpo-fuerte" id="usuario-titulo">Usuario</h3>
              <FichaUsuario u={d.usuario} />
            </section>
            <section className="cl-seccion" aria-labelledby="sancion-titulo">
              <h3 className="cl-cuerpo-fuerte" id="sancion-titulo">Sanción</h3>
              <div className="cl-tarjeta px-g3-tarjeta">
                <dl className="cl-datos">
                  <div style={{ gridColumn: "1/-1" }}><dt>Motivo</dt><dd>{s.motivos.map(motivoSancion).join(" · ")}</dd></div>
                  <div style={{ gridColumn: "1/-1" }}><dt>Detalle que vio el usuario</dt><dd>{conMono(s.detalleUsuario)}</dd></div>
                  <div><dt>Decidió</dt><dd>{nombrePersona(s.decidio, equipo)}</dd></div>
                  {s.origen && <div><dt>Origen</dt><dd className="cl-dato">{s.origen}</dd></div>}
                  <div style={{ gridColumn: "1/-1" }}>
                    <dt>Apelación</dt>
                    <dd>
                      {apelacion ? (
                        <><span className="cl-mono">{apelacion.id}</span> · {apelacion.estado === "por_resolver" ? "por resolver" : apelacion.estado}</>
                      ) : new Date(s.apelableHasta).getTime() < new Date(ahora).getTime() ? (
                        <>Ninguna. El plazo para apelar venció el <span className="cl-mono">{fecha(s.apelableHasta)}</span>.</>
                      ) : (
                        <>Ninguna por ahora. Puede apelar hasta el <span className="cl-mono">{fecha(s.apelableHasta)}</span>.</>
                      )}
                    </dd>
                  </div>
                  {s.levantada && (
                    <div style={{ gridColumn: "1/-1" }}>
                      <dt>Levantada</dt>
                      <dd>{nombrePersona(s.levantada.quien, equipo)} · <span className="cl-mono">{fechaHora(s.levantada.cuando)}</span> · {textoMotivo(s.levantada.motivo.codigo)}</dd>
                    </div>
                  )}
                </dl>
              </div>
            </section>
            {d.antecedentes.length > 0 && <Antecedentes d={d} equipo={equipo} conDecision />}
            <HistorialG3 eventos={d.historial} equipo={equipo} alias={alias} hrefBitacora={`/bitacora?q=${s.id}`} />
          </div>
          {vigente && puede && (
            <div className="cl-acciones px-g3-acciones">
              <p className="px-razon">
                {s.tipo === "expulsion" ? "Levantar una expulsión pide doble aprobación y motivo." : "Levantar pide motivo y una respuesta para el usuario."}
              </p>
              <div className="cl-acciones__botones">
                <Link className="cl-btn cl-btn--secundario" href={urlCon(RUTA, p, { id: s.id, accion: "levantar" })} scroll={false}>Levantar la sanción</Link>
              </div>
            </div>
          )}
        </aside>
        {vigente && puede && (
          <DialogoSalidaSancion modo="levantar" expulsion={s.tipo === "expulsion"} abierto={accion === "levantar"} hrefCerrar={volver}
            hrefDespues={volver} id={s.id} alias={d.usuario.alias} sancion={SANCION_MINUSCULA[s.tipo]} />
        )}
      </>
    );
  }
}
