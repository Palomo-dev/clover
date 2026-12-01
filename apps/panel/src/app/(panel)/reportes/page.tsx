/**
 * A14 · Reportes. Una fila por objetivo (video, perfil, mensaje o grupo) aunque lo
 * hayan reportado varias personas; detalle con el contexto completo antes de
 * sancionar o descartar. Diseño: diseno/panel/fuente/A14*.html.
 */
import Link from "next/link";
import { obtenerRepositorio } from "@/datos";
import type { IdReporte, Riesgo } from "@/datos/tipos/comun";
import type { DetalleReporte, PestanaReportes, TipoObjetivoReporte } from "@/datos/tipos/moderacion";
import { soltarElemento, tomarElemento } from "@/acciones/moderacion";
import { EnlaceFila, param, urlCon, type Parametros } from "@/locales/cola";
import { fecha, fechaHora } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { exigirPantalla } from "@/locales/sesion";
import { tienePermiso } from "@/reglas/permisos";
import { DialogoDescartar, DialogoReclamos, DialogoSancionar } from "@/locales/moderacion/dialogos";
import { BotonFormulario } from "@/locales/moderacion/formularios";
import {
  AvisoBloqueo, AvisoGris, BloqueSancion, CabeceraG3, conMono, EtiquetaRiesgo, FechaApilada, FichaGrupoG3, FichaUsuario,
  FiltroChip, Fragmentos, HiloChat, HistorialG3, LineaResponsable, PaginacionG3, PestanasG3, SugerenciaG3,
} from "@/locales/moderacion/piezas";
import { aliasesDe } from "@/locales/moderacion/servidor";
import { mmss, motivoReporte, SANCION_MINUSCULA, TIPO_OBJETIVO, textoMotivo } from "@/locales/moderacion/textos";

export const metadata = { title: "Reportes" };

const RUTA = "/reportes";
const PESTANAS: PestanaReportes[] = ["por_revisar", "sancionados", "descartados", "todos"];
const TIPOS: TipoObjetivoReporte[] = ["video", "perfil", "mensaje", "grupo"];

function lista(ids: string[]): string {
  return ids.length <= 1 ? (ids[0] ?? "") : `${ids.slice(0, -1).join(", ")} y ${ids.at(-1)}`;
}

/** «Mensaje de juanca88 · 3 reportes». */
function queSeReporta(d: DetalleReporte): string {
  const n = d.agrupa.length;
  const cuantos = `${n} ${n === 1 ? "reporte" : "reportes"}`;
  const o = d.objetivo;
  if (o.tipo === "grupo") return `Grupo ${o.grupo.nombre} · ${cuantos}`;
  if (o.tipo === "video") return `Video ${o.video.id} de ${o.usuario.alias} · ${cuantos}`;
  if (o.tipo === "perfil") return `Perfil de ${o.usuario.alias} · ${cuantos}`;
  return `Mensaje de ${o.usuario.alias} · ${cuantos}`;
}

export default async function Reportes({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A14");
  const repo = obtenerRepositorio();
  const pestana = (PESTANAS.find((x) => x === param(p, "pestana")) ?? "por_revisar") as PestanaReportes;
  const tipo = TIPOS.find((x) => x === param(p, "tipo"));
  const riesgo = param(p, "riesgo") as Riesgo | undefined;
  const busqueda = param(p, "q");
  const pagina = Math.max(1, Number(param(p, "pagina") ?? 1) || 1);
  const cola = await repo.colaReportes(token, { pestana, pagina, ...(tipo ? { tipo } : {}), ...(riesgo ? { riesgo } : {}), ...(busqueda ? { busqueda } : {}) });
  const id = (param(p, "id") ?? cola.elementos[0]?.id) as IdReporte | undefined;
  const d = id ? await repo.detalleReporte(token, id) : null;
  const equipo = await repo.equipo();
  const alias = d ? await aliasesDe(repo, d.historial) : {};
  const accion = param(p, "accion");
  const volver = urlCon(RUTA, p, { accion: undefined });
  const despues = urlCon(RUTA, p, { accion: undefined, id: undefined });
  const puede = tienePermiso(sesion, "reportes.sancionar");
  const decidible = Boolean(d && d.estado === "por_revisar" && puede);
  const bloqueado = Boolean(d?.bloqueo);
  const r = cola.resumen;
  const vacia = cola.total === 0;

  const sinTipo = urlCon(RUTA, p, { tipo: undefined, pagina: undefined, id: undefined, accion: undefined });

  return (
    <div className="cl-panel-area">
      <section className="cl-panel-cola" aria-label="Cola de reportes">
        <CabeceraG3 titulo="Reportes" derecha={r.enCalidadDelAsistente > 0 ? (
          <Link className="px-g3-enlace px-g3-enlace--pie" href="/asistente?origen=respuesta_automatica">
            {r.enCalidadDelAsistente} {r.enCalidadDelAsistente === 1 ? "reporte de respuestas automáticas está" : "reportes de respuestas automáticas están"} en Calidad del asistente
          </Link>
        ) : undefined} />
        <p className="px-g3-resumen">
          {r.porRevisar} por revisar · {r.reportes} reportes recibidos ·<br />
          {r.riesgoAlto} riesgo alto · {r.riesgoMedio} riesgo medio · {r.riesgoBajo} riesgo bajo · {r.vencenHoy} vencen hoy
        </p>
        <PestanasG3 ruta={RUTA} actual={pestana} pestanas={[
          { codigo: "por_revisar", texto: "Por revisar", conteo: cola.conteos.por_revisar },
          { codigo: "sancionados", texto: "Sancionados" },
          { codigo: "descartados", texto: "Descartados" },
          { codigo: "todos", texto: "Todos" },
        ]} />
        <div className="cl-panel-herramientas px-g3-herr">
          <nav className="cl-segmentado px-g3-tipo" aria-label="Tipo de reporte">
            <Link href={sinTipo} aria-current={!tipo ? "page" : undefined} aria-selected={!tipo} role="tab">Todos</Link>
            {TIPOS.map((t) => (
              <Link key={t} href={urlCon(RUTA, p, { tipo: t, pagina: undefined, id: undefined, accion: undefined })} aria-current={tipo === t ? "page" : undefined} aria-selected={tipo === t} role="tab">
                {TIPO_OBJETIVO[t].plural}
                {cola.porTipo[t] > 0 && <span className="cl-chip__cuenta">{cola.porTipo[t]}</span>}
              </Link>
            ))}
          </nav>
          <FiltroChip nombre="Riesgo" clave="riesgo" todos="Todos" ruta={RUTA} parametros={p}
            opciones={[{ valor: "alto", texto: "Riesgo alto" }, { valor: "medio", texto: "Riesgo medio" }, { valor: "bajo", texto: "Riesgo bajo" }]} />
        </div>
        <p className="px-g3-ayuda">Orden: riesgo alto primero y, dentro de cada riesgo, lo que vence antes. Plazos: riesgo alto 24 horas, medio 48 horas, bajo 72 horas.</p>
        {vacia ? (
          <div className="px-g3-vacio">
            <div className="cl-estado" role="status">
              <span className="cl-icono-caja cl-icono-caja--l"><Icono nombre="verificado" tam={32} /></span>
              <h2 className="cl-estado__titulo">{pestana === "por_revisar" && !tipo && !riesgo ? "No hay reportes por revisar." : "No hay reportes con este filtro."}</h2>
              <p className="cl-estado__texto">Lo nuevo aparece aquí apenas llegue.</p>
            </div>
          </div>
        ) : (
          <div className="cl-tabla-envoltura">
            <table className="cl-tabla px-g3-tabla">
              <caption className="cl-oculto">Reportes agrupados por objetivo</caption>
              <colgroup><col style={{ width: 124 }} /><col /><col style={{ width: 104 }} /><col style={{ width: 136 }} /></colgroup>
              <thead><tr><th scope="col">Id</th><th scope="col">Reportado</th><th scope="col">Riesgo</th><th scope="col" className="cl-tabla__num">Vence</th></tr></thead>
              <tbody>
                {cola.elementos.map((f) => (
                  <tr key={f.id} aria-selected={f.id === d?.id}>
                    <td className="cl-tabla__dato"><EnlaceFila href={urlCon(RUTA, p, { id: f.id, accion: undefined })} etiqueta={`${f.id}, ${f.reportado}`}>{f.id}</EnlaceFila></td>
                    <td>
                      <div className="px-g3-celda">
                        <Icono nombre={TIPO_OBJETIVO[f.tipo].icono} />
                        <div>
                          <span className="px-una-linea">{f.reportado}</span>
                          <span className="cl-tabla__sub px-una-linea">
                            {TIPO_OBJETIVO[f.tipo].texto} · {motivoReporte(f.motivo)} · {f.reportes} {f.reportes === 1 ? "reporte" : "reportes"}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td><EtiquetaRiesgo riesgo={f.riesgo} /></td>
                    <td className="cl-tabla__num"><FechaApilada iso={f.vence} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PaginacionG3 mostrados={cola.elementos.length} total={cola.total} pagina={cola.pagina} porPagina={cola.porPagina} ruta={RUTA} parametros={p} />
      </section>

      {!d ? (
        <aside className="cl-detalle" aria-label="Detalle del reporte">
          <div className="px-g3-detalle-vacio">
            <div className="cl-pila" style={{ alignItems: "center" }}>
              <span className="cl-icono-caja"><Icono nombre="reportar" /></span>
              <p>Elige un reporte de la cola para revisarlo.</p>
            </div>
          </div>
        </aside>
      ) : (
        <aside className="cl-detalle" aria-labelledby="detalle-titulo">
          <div className="cl-detalle__cabeza">
            <div className="px-g3-fila">
              <h2 className="cl-h3 cl-mono" id="detalle-titulo">{d.id}</h2>
              <span className={`cl-etiqueta cl-etiqueta--${d.estado === "por_revisar" ? "pendiente" : "neutra"}`}>
                {d.estado === "por_revisar" ? "Por revisar" : d.estado === "sancionado" ? "Sancionado" : "Descartado"}
              </span>
              <EtiquetaRiesgo riesgo={d.riesgo} larga />
            </div>
            <p className="cl-cuerpo-fuerte">{queSeReporta(d)}</p>
            <p className="px-g3-meta px-g3-meta--pie">
              Recibido {fechaHora(d.recibido)} · Vence {fechaHora(d.vence)}
              {d.agrupa.length > 1 && (<><br />Agrupa {lista(d.agrupa)}</>)}
            </p>
            {d.estado === "por_revisar" && (
              <LineaResponsable responsable={d.responsable} equipo={equipo} propia={sesion.persona.clave}
                accion={puede && !bloqueado ? (
                  <BotonFormulario accion={d.responsable ? soltarElemento : tomarElemento} ocultos={{ id: d.id, volver }} texto={d.responsable ? "Soltar" : "Tomar"} clase="px-g3-enlace px-g3-terciario" />
                ) : undefined} />
            )}
            {d.bloqueo && <AvisoBloqueo bloqueo={d.bloqueo} equipo={equipo} que="este caso" />}
          </div>
          <div className="cl-detalle__cuerpo">
            <SugerenciaG3 s={d.sugerencia} {...(decidible && !bloqueado ? { hrefUsar: urlCon(RUTA, p, { id: d.id, accion: "sancionar" }) } : {})} />

            {d.hilo && (
              <section className="cl-seccion" aria-labelledby="hilo-titulo">
                {d.hilo.tipo === "grupo" ? (
                  <div className="px-g3-titulo">
                    <h3 className="cl-cuerpo-fuerte" id="hilo-titulo">{d.tipo === "grupo" ? "Los mensajes en el grupo" : "El mensaje en su conversación"}</h3>
                    {d.tipo !== "grupo" && d.hilo.grupo && <p className="px-g3-sub">Grupo «{d.hilo.grupo.nombre}» · <span className="cl-mono">{d.hilo.grupo.id}</span></p>}
                  </div>
                ) : (
                  <div>
                    <h3 className="cl-cuerpo-fuerte" id="hilo-titulo">El mensaje en su conversación</h3>
                    <p className="px-g3-sub">Conversación entre {d.hilo.participantes.join(" y ")} · uno a uno</p>
                  </div>
                )}
                {d.avisos.contenidoBorrado && (
                  <AvisoGris>
                    {d.avisos.contenidoBorrado.alias} borró este mensaje el <span className="cl-mono">{fechaHora(d.avisos.contenidoBorrado.cuando)}</span>. Clover guardó una copia para esta revisión.
                  </AvisoGris>
                )}
                <HiloChat hilo={d.hilo} contexto={d.hilo.tipo === "uno_a_uno"} />
              </section>
            )}

            {d.objetivo.tipo === "perfil" && (
              <section className="cl-seccion" aria-labelledby="perfil-titulo">
                <h3 className="cl-cuerpo-fuerte" id="perfil-titulo">El perfil reportado</h3>
                <div className="cl-tarjeta px-g3-tarjeta">
                  <p className="cl-cuerpo-fuerte">{d.objetivo.perfil.nombreMostrado}</p>
                  <p><Fragmentos fragmentos={d.objetivo.perfil.descripcion} /></p>
                </div>
              </section>
            )}

            {d.objetivo.tipo === "video" && (
              <section className="cl-seccion" aria-labelledby="video-titulo">
                <div className="px-g3-titulo">
                  <div>
                    <h3 className="cl-cuerpo-fuerte" id="video-titulo">El video reportado</h3>
                    <p className="px-g3-sub">
                      <span className="cl-mono">{d.objetivo.video.id}</span> · {d.objetivo.video.rifa} (<span className="cl-mono">{d.objetivo.video.rifaId}</span>) · publicado el{" "}
                      <span className="cl-mono">{fechaHora(d.objetivo.video.publicado)}</span>
                    </p>
                  </div>
                  <Link className="px-g3-enlace px-g3-enlace--pie" href={`/videos?pestana=todos&id=${d.objetivo.video.id}`}>Ver el video</Link>
                </div>
                <ol className="px-g3-trans">
                  {d.objetivo.video.transcripcion.map((l) => (
                    <li key={l.inicio}>
                      <time>{mmss(l.inicio)}</time>
                      <div>{l.trozos.map((t, i) => (t.hallazgo ? <mark key={i}>{t.texto}</mark> : <span key={i}>{t.texto}</span>))}</div>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            <section className="cl-seccion" aria-labelledby="reportado-titulo">
              <h3 className="cl-cuerpo-fuerte" id="reportado-titulo">Reportado</h3>
              {d.objetivo.tipo === "grupo" ? <FichaGrupoG3 g={d.objetivo.grupo} /> : <FichaUsuario u={d.objetivo.usuario} hrefPerfil={`/perfiles?id=${d.objetivo.usuario.id}`} />}
              {d.avisos.expulsionEnCurso && (
                <AvisoGris>
                  {d.objetivo.tipo === "grupo" ? "El creador tiene" : "Este usuario tiene"} una expulsión esperando la segunda aprobación (
                  <span className="cl-mono">{d.avisos.expulsionEnCurso.id}</span>). Su cuenta está en suspensión preventiva desde el{" "}
                  <span className="cl-mono">{fechaHora(d.avisos.expulsionEnCurso.preventivaDesde)}</span>.
                </AvisoGris>
              )}
              {d.avisos.sancionVigente && (
                <AvisoGris>
                  Este usuario tiene una {SANCION_MINUSCULA[d.avisos.sancionVigente.tipo]} vigente
                  {d.avisos.sancionVigente.hasta && <> hasta el <span className="cl-mono">{fechaHora(d.avisos.sancionVigente.hasta)}</span></>} (
                  <span className="cl-mono">{d.avisos.sancionVigente.id}</span>). Si sancionas, la nueva sanción reemplaza a la actual.
                </AvisoGris>
              )}
            </section>

            <section className="cl-seccion" aria-labelledby="quien-titulo">
              <h3 className="cl-cuerpo-fuerte" id="quien-titulo">Quién reportó</h3>
              <div className="px-g3-bloques">
                {d.reportantes.map((x) =>
                  d.tipo === "grupo" ? (
                    <div key={x.id}>
                      <p className="px-g3-meta px-g3-meta--pie">{x.id} · {fechaHora(x.cuando)}</p>
                      <p><b>{x.alias}</b> · «{x.texto}»</p>
                    </div>
                  ) : (
                    <div key={x.id}>
                      <p className="px-g3-meta px-g3-meta--pie">{x.id} · {fechaHora(x.cuando)}</p>
                      <p className="cl-cuerpo-fuerte">
                        {x.alias} <span className="px-g3-sub">{x.nombre ? `${x.nombre} · ` : ""}<span className="cl-mono">{x.usuarioId}</span></span>
                      </p>
                      <p className="px-g3-sub">Motivo: {motivoReporte(x.motivo)}</p>
                      <p>«{conMono(x.texto)}»</p>
                      {x.evidencia && (
                        <p className="px-g3-sub">
                          {x.evidencia.tipo === "adjunto_automatico"
                            ? "Evidencia: el mensaje se adjuntó solo."
                            : <>Evidencia: {x.evidencia.cantidad} {x.evidencia.cantidad === 1 ? "mensaje adjunto" : "mensajes adjuntos"} (<span className="cl-mono">{fechaHora(x.evidencia.cuando)}</span>).</>}
                        </p>
                      )}
                    </div>
                  ),
                )}
              </div>
            </section>

            {d.tipo !== "grupo" && (
              <>
                <section className="cl-seccion" aria-labelledby="acumulado-titulo">
                  <h3 className="cl-cuerpo-fuerte" id="acumulado-titulo">Acumulado</h3>
                  <dl className="cl-datos">
                    <div>
                      <dt>Reportes contra {d.objetivo.usuario.alias}</dt>
                      <dd className="cl-dato">
                        {d.acumulado.reportes.cantidad} en {d.acumulado.reportes.dias} días, de {d.acumulado.reportes.personas} {d.acumulado.reportes.personas === 1 ? "persona" : "personas distintas"}
                      </dd>
                    </div>
                    {d.acumulado.datosBloqueados && (
                      <div>
                        <dt>Mensajes con teléfono bloqueado</dt>
                        <dd className="cl-dato">{d.acumulado.datosBloqueados.cantidad} desde el {fecha(`${d.acumulado.datosBloqueados.desde}T12:00:00-05:00`)}</dd>
                      </div>
                    )}
                    {d.acumulado.conversacionesConCompradores && (
                      <div>
                        <dt>Conversaciones abiertas con compradores de {d.acumulado.conversacionesConCompradores.rifa}</dt>
                        <dd className="cl-dato">{d.acumulado.conversacionesConCompradores.cantidad}</dd>
                      </div>
                    )}
                    <div>
                      <dt>Caso en Reclamos y fraude</dt>
                      <dd>{d.acumulado.casoReclamos ? <Link className="cl-mono" href={`/reclamos?id=${d.acumulado.casoReclamos}`}>{d.acumulado.casoReclamos}</Link> : "Ninguno"}</dd>
                    </div>
                  </dl>
                </section>
                <section className="cl-seccion" aria-labelledby="sanciones-titulo">
                  <h3 className="cl-cuerpo-fuerte" id="sanciones-titulo">Historial de sanciones</h3>
                  {d.historialSanciones.length > 0 && (
                    <div className="px-g3-bloques">
                      {d.historialSanciones.map((s) => <BloqueSancion key={s.id} s={s} equipo={equipo} />)}
                    </div>
                  )}
                  {!d.historialSanciones.some((s) => s.tipo !== "advertencia") && (
                    <p className="px-g3-sub">{d.historialSanciones.length ? "Sin suspensiones ni expulsiones." : "Sin sanciones."}</p>
                  )}
                </section>
              </>
            )}

            <HistorialG3 eventos={d.historial} equipo={equipo} alias={alias} hrefBitacora={`/bitacora?q=${d.id}`} />
          </div>

          {decidible && (
            <div className="cl-acciones px-g3-acciones">
              <div className="px-g3-titulo">
                <p className="px-razon" id="a14-razon">{bloqueado ? "Otra persona tiene este caso. Puedes verlo, pero no decidir." : "Sancionar y descartar piden motivo."}</p>
                {!bloqueado && !d.acumulado.casoReclamos && (
                  <Link className="px-g3-enlace px-g3-enlace--pie px-g3-terciario" href={urlCon(RUTA, p, { id: d.id, accion: "reclamos" })} scroll={false}>Pasar a Reclamos y fraude</Link>
                )}
              </div>
              <div className="cl-acciones__botones">
                {bloqueado ? (
                  <>
                    <button type="button" className="cl-btn cl-btn--secundario" disabled aria-describedby="a14-razon">Descartar</button>
                    <button type="button" className="cl-btn" disabled aria-describedby="a14-razon">Sancionar</button>
                  </>
                ) : (
                  <>
                    <Link className="cl-btn cl-btn--secundario" href={urlCon(RUTA, p, { id: d.id, accion: "descartar" })} scroll={false}>Descartar</Link>
                    <Link className="cl-btn" href={urlCon(RUTA, p, { id: d.id, accion: "sancionar" })} scroll={false}>Sancionar</Link>
                  </>
                )}
              </div>
            </div>
          )}
          {d.resolucion && (
            <div className="cl-acciones px-g3-acciones">
              <p className="px-razon">
                {d.estado === "sancionado" ? "Sancionado" : "Descartado"} por {equipo.find((x) => x.clave === d.resolucion?.quien)?.nombre} el{" "}
                <span className="cl-mono">{fechaHora(d.resolucion.cuando)}</span> · {textoMotivo(d.resolucion.motivo.codigo)}
                {d.resolucion.sancion && <> · <Link className="cl-mono" href={`/sanciones?id=${d.resolucion.sancion}`}>{d.resolucion.sancion}</Link></>}
              </p>
            </div>
          )}
        </aside>
      )}

      {d && decidible && !bloqueado && (
        <>
          <DialogoSancionar abierto={accion === "sancionar"} hrefCerrar={volver} hrefDespues={despues} id={d.id}
            alias={d.objetivo.usuario.alias} reportes={d.agrupa.length} ahora={sesion.ahora}
            {...(d.objetivo.tipo === "grupo" ? { grupo: d.objetivo.grupo.id } : {})}
            {...(d.avisos.expulsionEnCurso ? { expulsionEnCurso: d.avisos.expulsionEnCurso.id } : {})}
            {...(d.borrador ? { borrador: d.borrador } : {})} />
          <DialogoDescartar abierto={accion === "descartar"} hrefCerrar={volver} hrefDespues={despues} id={d.id} reportes={d.agrupa.length} />
          <DialogoReclamos abierto={accion === "reclamos"} hrefCerrar={volver} hrefDespues={volver} id={d.id} />
        </>
      )}
    </div>
  );
}
