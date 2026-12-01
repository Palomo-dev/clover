/**
 * A13 · Moderación de videos. Cola ordenada por riesgo (lo que el asistente marcó
 * como riesgoso primero) y detalle con vista previa, chequeos, transcripción e
 * historial. Diseño: diseno/panel/fuente/A13*.html.
 */
import Link from "next/link";
import type { CSSProperties } from "react";
import { obtenerRepositorio } from "@/datos";
import type { IdUsuario, IdVideo, Riesgo } from "@/datos/tipos/comun";
import { CHEQUEOS_VIDEO, POR_PAGINA_MODERACION, TEXTO_HALLAZGO, type CodigoChequeoVideo, type PestanaVideos } from "@/datos/tipos/moderacion";
import { aprobarVideo, soltarElemento, tomarElemento } from "@/acciones/moderacion";
import { EnlaceFila, param, urlCon, type Parametros } from "@/locales/cola";
import { fecha, fechaHora, hora, NOMBRE_LOTERIA, numero, pesos } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { exigirPantalla } from "@/locales/sesion";
import { tienePermiso } from "@/reglas/permisos";
import { DialogoAprobarVideo, DialogoRechazarVideo } from "@/locales/moderacion/dialogos";
import { BotonFormulario } from "@/locales/moderacion/formularios";
import {
  AvisoBloqueo, BuscadorG3, CabeceraG3, conMono, EtiquetaRiesgo, FechaApilada, FiltroChip, HistorialG3, ListaChequeos,
  LineaResponsable, PaginacionG3, PestanasG3, SugerenciaG3,
} from "@/locales/moderacion/piezas";
import { aliasesDe, venceTexto } from "@/locales/moderacion/servidor";
import { mmss, motivoRechazoVideo } from "@/locales/moderacion/textos";
import { VistaPrevia } from "@/locales/moderacion/VistaPrevia";

export const metadata = { title: "Moderación de videos" };

const RUTA = "/videos";
const PESTANAS: PestanaVideos[] = ["por_revisar", "aprobados", "rechazados", "todos"];

export default async function Videos({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A13");
  const repo = obtenerRepositorio();
  const pestana = (PESTANAS.find((x) => x === param(p, "pestana")) ?? "por_revisar") as PestanaVideos;
  const pagina = Math.max(1, Number(param(p, "pagina") ?? 1) || 1);
  const riesgo = param(p, "riesgo") as Riesgo | undefined;
  const chequeo = param(p, "chequeo") as CodigoChequeoVideo | undefined;
  const rifador = param(p, "rifador") as IdUsuario | undefined;
  const busqueda = param(p, "q");
  const cola = await repo.colaVideos(token, {
    pestana, pagina, ...(riesgo ? { riesgo } : {}), ...(chequeo ? { chequeo } : {}), ...(rifador ? { rifador } : {}), ...(busqueda ? { busqueda } : {}),
  });
  const id = (param(p, "id") ?? cola.elementos[0]?.id) as IdVideo | undefined;
  const d = id ? await repo.detalleVideo(token, id) : null;
  const equipo = await repo.equipo();
  const alias = d ? await aliasesDe(repo, d.historial) : {};
  const accion = param(p, "accion");
  const volver = urlCon(RUTA, p, { accion: undefined });
  const despues = urlCon(RUTA, p, { accion: undefined, id: undefined });
  const puedeDecidir = tienePermiso(sesion, "videos.decidir");
  const r = cola.resumen;

  const filaActual = cola.elementos.findIndex((f) => f.id === d?.id);
  const siguiente = cola.elementos.slice(filaActual + 1).find((f) => !f.bloqueo && f.estado === "por_revisar");
  const fallido = d?.chequeos.find((c) => c.estado === "no_cumple");
  const decidible = Boolean(d && d.estado === "por_revisar" && puedeDecidir);
  const bloqueado = Boolean(d?.bloqueo);
  const vacia = cola.total === 0 && pestana === "por_revisar" && !riesgo && !chequeo && !rifador && !busqueda;

  return (
    <div className="cl-panel-area" style={{ "--cl-detalle-ancho": "640px" } as CSSProperties}>
      <section className="cl-panel-cola" aria-label="Cola de videos">
        <CabeceraG3 titulo="Moderación de videos" derecha={<Link className="px-g3-enlace px-g3-enlace--pie" href="/configuracion">Ver reglas de contenido</Link>} />
        <p className="px-g3-resumen">
          {r.porRevisar} por revisar · {r.riesgoAlto} riesgo alto · {r.riesgoMedio} riesgo medio · {r.riesgoBajo} riesgo bajo
          {r.masAntiguo && ` · el más antiguo: ${fechaHora(r.masAntiguo.recibido)} · ${venceTexto(r.masAntiguo.vence, sesion.ahora, fechaHora, hora)}`}
        </p>
        <PestanasG3
          ruta={RUTA}
          actual={pestana}
          pestanas={[
            { codigo: "por_revisar", texto: "Por revisar", conteo: cola.conteos.por_revisar },
            { codigo: "aprobados", texto: "Aprobados" },
            { codigo: "rechazados", texto: "Rechazados" },
            { codigo: "todos", texto: "Todos" },
          ]}
        />
        <div className="cl-panel-herramientas px-g3-herr">
          <BuscadorG3 ruta={RUTA} parametros={p} texto="Buscar video, rifa o rifador" id="a13-buscar" />
          <FiltroChip nombre="Riesgo" clave="riesgo" todos="Todos" ruta={RUTA} parametros={p}
            opciones={[{ valor: "alto", texto: "Riesgo alto" }, { valor: "medio", texto: "Riesgo medio" }, { valor: "bajo", texto: "Riesgo bajo" }]} />
          <FiltroChip nombre="Chequeo" clave="chequeo" todos="Cualquiera" ruta={RUTA} parametros={p}
            opciones={CHEQUEOS_VIDEO.map((c) => ({ valor: c.codigo, texto: c.filtro }))} />
          <FiltroChip nombre="Rifador" clave="rifador" todos="Todos" ruta={RUTA} parametros={p}
            opciones={cola.rifadores.map((x) => ({ valor: x.id, texto: x.nombre }))} />
        </div>
        <p className="px-g3-ayuda">Orden: riesgo alto primero y, dentro de cada riesgo, lo que vence antes. Cada video vence 24 horas después de recibido.</p>
        {cola.total === 0 ? (
          <div className="px-g3-vacio">
            <div className="cl-estado" role="status">
              <span className="cl-icono-caja cl-icono-caja--l"><Icono nombre="verificado" tam={32} /></span>
              <h2 className="cl-estado__titulo">{vacia ? "No hay videos por revisar." : "No hay videos con este filtro."}</h2>
              <p className="cl-estado__texto">
                {vacia ? "Lo nuevo aparece aquí apenas llegue." : <Link className="px-g3-enlace" href={RUTA}>Quitar filtros</Link>}
              </p>
            </div>
          </div>
        ) : (
          <div className="cl-tabla-envoltura">
            <table className="cl-tabla px-g3-tabla">
              <caption className="cl-oculto">Videos {pestana === "por_revisar" ? "por revisar" : ""}, por riesgo y vencimiento</caption>
              <colgroup><col style={{ width: 116 }} /><col /><col style={{ width: 96 }} /><col style={{ width: 120 }} /></colgroup>
              <thead>
                <tr><th scope="col">Id</th><th scope="col">Rifa</th><th scope="col">Riesgo</th><th scope="col" className="cl-tabla__num">{pestana === "por_revisar" ? "Recibido" : "Decidido"}</th></tr>
              </thead>
              <tbody>
                {cola.elementos.map((f) => (
                  <tr key={f.id} aria-selected={f.id === d?.id}>
                    <td className="cl-tabla__dato">
                      <EnlaceFila href={urlCon(RUTA, p, { id: f.id, accion: undefined })} etiqueta={`${f.id}, ${f.rifa}`}>{f.id}</EnlaceFila>
                    </td>
                    <td>
                      <div className="px-g3-celda">
                        <span className="px-g3-mini"><Icono nombre="reproducir" /></span>
                        <div>
                          <span className="px-una-linea">{f.rifa}</span>
                          <span className="cl-tabla__sub px-una-linea">{f.rifador}</span>
                        </div>
                      </div>
                    </td>
                    <td><EtiquetaRiesgo riesgo={f.riesgo} /></td>
                    <td className="cl-tabla__num"><FechaApilada iso={pestana === "por_revisar" ? f.recibido : (f.decidido ?? f.recibido)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PaginacionG3 mostrados={cola.elementos.length} total={cola.total} pagina={cola.pagina} porPagina={cola.porPagina ?? POR_PAGINA_MODERACION.A13} ruta={RUTA} parametros={p}
          {...(cola.total === 0 ? { derecha: <span>Actualizado {fechaHora(sesion.ahora)}</span> } : {})} />
      </section>

      {!d ? (
        <aside className="cl-detalle" aria-label="Detalle del video">
          <div className="px-g3-detalle-vacio">
            <div className="cl-pila" style={{ alignItems: "center" }}>
              <span className="cl-icono-caja"><Icono nombre="video" /></span>
              <p>Elige un video de la cola para revisarlo.</p>
            </div>
          </div>
        </aside>
      ) : (
        <aside className="cl-detalle" aria-labelledby="detalle-titulo">
          <div className="cl-detalle__cabeza">
            <div className="px-g3-fila">
              <h2 className="cl-h3 cl-mono" id="detalle-titulo">{d.id}</h2>
              <span className={`cl-etiqueta cl-etiqueta--${d.estado === "por_revisar" ? "pendiente" : "neutra"}`}>
                {d.estado === "por_revisar" ? "En revisión" : d.estado === "aprobado" ? "Aprobado" : "Rechazado"}
              </span>
              <EtiquetaRiesgo riesgo={d.riesgo} larga />
            </div>
            <p className="px-g3-meta">
              Recibido {fechaHora(d.recibido)} · Vence {fechaHora(d.vence)}
              <br />
              Duración {mmss(d.duracion)} · {d.resolucion.ancho} × {d.resolucion.alto}
            </p>
            {d.estado === "por_revisar" && (
              <LineaResponsable responsable={d.responsable} equipo={equipo} propia={sesion.persona.clave}
                accion={puedeDecidir && !bloqueado ? (
                  <BotonFormulario accion={d.responsable ? soltarElemento : tomarElemento} ocultos={{ id: d.id, volver }} texto={d.responsable ? "Soltar" : "Tomar"} clase="px-g3-enlace px-g3-terciario" />
                ) : undefined} />
            )}
            {d.bloqueo && <AvisoBloqueo bloqueo={d.bloqueo} equipo={equipo} que="este video" />}
          </div>
          <div className="cl-detalle__cuerpo">
            <div className="px-g3-video">
              <VistaPrevia id={d.id} duracion={d.duracion} marcas={d.marcas} rifador={d.rifador.nombre} verificado={d.rifador.verificado} rifa={d.rifa.nombre}
                datos={`${pesos(d.rifa.precio)} · ${Math.round((d.rifa.vendidos / d.rifa.boletos) * 100)} % vendido · Sorteo ${fecha(d.rifa.sorteo)}`}
                {...(d.rifa.autorizacion ? { autorizacion: d.rifa.autorizacion } : {})}
                {...(d.aprobarBloqueado ? { aviso: "Los videos solo se publican para rifas en venta. Este no puede salir en Descubrir." } : {})} />
              <div className="cl-pila cl-pila--4">
                <SugerenciaG3 s={d.sugerencia} {...(decidible && !bloqueado && d.borrador ? { hrefUsar: urlCon(RUTA, p, { id: d.id, accion: "rechazar" }) } : {})} />
                <div className="cl-tarjeta px-g3-tarjeta">
                  <div className="px-g3-titulo">
                    <div><span className="cl-rotulo">Rifa</span><p className="cl-cuerpo-fuerte">{d.rifa.nombre}</p></div>
                    <span className={`cl-etiqueta cl-etiqueta--${d.rifa.estado === "en_venta" ? "activa" : "pendiente"}`}>
                      {d.rifa.estado === "en_venta" ? "En venta" : d.rifa.estado === "sorteo_por_confirmar" ? "Sorteo por confirmar" : d.rifa.estado}
                    </span>
                  </div>
                  <dl className="cl-datos">
                    {d.rifa.autorizacion && <div><dt>Autorización</dt><dd className="cl-dato">{d.rifa.autorizacion}</dd></div>}
                    <div><dt>Id</dt><dd className="cl-dato">{d.rifa.id}</dd></div>
                    <div><dt>Fecha del sorteo</dt><dd className="cl-dato">{fechaHora(d.rifa.sorteo)}</dd></div>
                    <div><dt>Lotería</dt><dd>{NOMBRE_LOTERIA[d.rifa.loteria]}</dd></div>
                  </dl>
                </div>
              </div>
            </div>

            <section className="cl-seccion" aria-labelledby="chequeos-titulo">
              <div>
                <h3 className="cl-cuerpo-fuerte" id="chequeos-titulo">Chequeos</h3>
                <p className="px-g3-sub">Los calcula el asistente. Revísalos tú antes de decidir.</p>
              </div>
              <ListaChequeos chequeos={d.chequeos} />
            </section>

            <section className="cl-seccion" aria-labelledby="fotogramas-titulo">
              <h3 className="cl-cuerpo-fuerte" id="fotogramas-titulo">Fotogramas</h3>
              <div className="px-g3-fotogramas">
                {d.fotogramas.map((f) => (
                  <figure key={f.inicio} className={f.hallazgo ? "is-hallazgo" : undefined}>
                    <span></span>
                    <figcaption>{mmss(f.inicio)}{f.hallazgo && <span className="cl-oculto"> (con hallazgo)</span>}</figcaption>
                  </figure>
                ))}
              </div>
            </section>

            <div className="cl-pila cl-pila--4">
              <div className="cl-tarjeta px-g3-tarjeta">
                <span className="cl-rotulo">Venta de la rifa</span>
                <dl className="cl-datos px-g3-tres">
                  <div><dt>Boletos</dt><dd className="cl-dato">{numero(d.rifa.boletos)} a {pesos(d.rifa.precio)}</dd></div>
                  <div><dt>Disponibles</dt><dd className="cl-dato">{numero(d.rifa.disponibles)}</dd></div>
                  {d.rifa.enVentaDesde && <div><dt>En venta desde</dt><dd className="cl-dato">{fecha(`${d.rifa.enVentaDesde}T12:00:00-05:00`)}</dd></div>}
                </dl>
                <div className="cl-progreso">
                  <div className="cl-progreso__barra"><span style={{ "--valor": `${Math.round((d.rifa.vendidos / d.rifa.boletos) * 100)}%` } as CSSProperties}></span></div>
                  <div className="cl-progreso__texto">
                    <span>Vendidos <b className="cl-mono">{numero(d.rifa.vendidos)} ({Math.round((d.rifa.vendidos / d.rifa.boletos) * 100)} %)</b></span>
                  </div>
                </div>
                <Link className="px-g3-enlace px-g3-enlace--pie" href={`/rifas?id=${d.rifa.id}`}>Abrir la rifa</Link>
              </div>
              <div className="cl-tarjeta px-g3-tarjeta">
                <div className="px-g3-ficha">
                  <span className="cl-avatar cl-avatar--s cl-avatar--rifador" aria-hidden="true">{d.rifador.iniciales}</span>
                  <div>
                    <p className="cl-cuerpo-fuerte">{d.rifador.nombre}</p>
                    {d.rifador.verificado && <span className="cl-verificado"><Icono nombre="verificado" tam={16} />Rifador verificado</span>}
                  </div>
                </div>
                <dl className="cl-datos">
                  <div><dt>Rifas realizadas</dt><dd className="cl-dato">{d.rifador.rifasRealizadas}</dd></div>
                  <div><dt>Premios entregados</dt><dd className="cl-dato">{d.rifador.premiosEntregados}</dd></div>
                  <div><dt>Videos publicados</dt><dd className="cl-dato">{d.rifador.videosPublicados}</dd></div>
                  <div>
                    <dt>Sanciones vigentes</dt>
                    <dd>{d.rifador.sancionesVigentes.length === 0 ? "Ninguna" : <span className="cl-mono">{d.rifador.sancionesVigentes.map((s) => s.id).join(", ")}</span>}</dd>
                  </div>
                </dl>
                <div>
                  <p className="cl-pie">Videos rechazados en 90 días: <span className="cl-mono">{d.rifador.rechazados90.length}</span></p>
                  {d.rifador.rechazados90.map((x) => (
                    <p key={x.id} className="px-g3-sub">
                      <span className="cl-mono">{x.id} · {fecha(x.cuando)}</span> · {motivoRechazoVideo(x.motivo)}
                    </p>
                  ))}
                </div>
                {d.rifador.reportesAbiertos.map((x) => (
                  <p key={x.reporte} className="px-g3-sub">
                    Hay un reporte abierto sobre otro video de este rifador: <span className="cl-mono">{x.reporte} ({x.video})</span>.{" "}
                    <Link className="px-g3-enlace" href={`/reportes?id=${x.reporte}`}>Ver en Reportes</Link>
                  </p>
                ))}
                <Link className="px-g3-enlace px-g3-enlace--pie" href={`/perfiles?id=${d.rifador.id}`}>Ver perfil</Link>
              </div>
            </div>

            <div className="px-g3-dos">
              <section className="cl-seccion" aria-labelledby="trans-titulo">
                <div>
                  <h3 className="cl-cuerpo-fuerte" id="trans-titulo">Transcripción</h3>
                  <p className="px-g3-sub">
                    {d.transcripcionIncompleta
                      ? `Generada automáticamente. Quedó incompleta (confianza ${d.transcripcionIncompleta} %).`
                      : "Generada automáticamente. Haz clic en una marca de tiempo para ir a ese momento."}
                  </p>
                </div>
                <ol className="px-g3-trans">
                  {d.transcripcion.map((l) => (
                    <li key={l.inicio}>
                      <time>{mmss(l.inicio)}</time>
                      {l.etiqueta ? (
                        <div>
                          <span>{l.trozos.map((t, i) => (t.hallazgo ? <mark key={i}>{t.texto}</mark> : <span key={i}>{t.texto}</span>))}</span>
                          <span className="cl-etiqueta cl-etiqueta--pendiente">{TEXTO_HALLAZGO[l.etiqueta]}</span>
                        </div>
                      ) : (
                        <div>{l.trozos.map((t, i) => (t.hallazgo ? <mark key={i}>{t.texto}</mark> : <span key={i}>{t.texto}</span>))}</div>
                      )}
                    </li>
                  ))}
                </ol>
              </section>
              <section className="cl-seccion" aria-labelledby="pantalla-titulo">
                <div>
                  <h3 className="cl-cuerpo-fuerte" id="pantalla-titulo">Texto en pantalla</h3>
                  <p className="px-g3-sub">Lectura automática del texto que aparece en el video.</p>
                </div>
                <ol className="px-g3-trans px-g3-trans--rango">
                  {d.textoEnPantalla.map((t) => (
                    <li key={`${t.inicio}-${t.texto}`}>
                      <time>{mmss(t.inicio)}–{mmss(t.fin)}</time>
                      {t.etiqueta ? (
                        <div>
                          <span>{t.etiqueta === "coincide_rifa" ? t.texto : <mark>{t.texto}</mark>}</span>
                          <span className={`cl-etiqueta cl-etiqueta--${t.etiqueta === "coincide_rifa" ? "neutra" : "pendiente"}`}>{TEXTO_HALLAZGO[t.etiqueta]}</span>
                        </div>
                      ) : (
                        <div>{t.texto}</div>
                      )}
                    </li>
                  ))}
                </ol>
              </section>
            </div>

            <HistorialG3 eventos={d.historial} equipo={equipo} alias={alias} hrefBitacora={`/bitacora?q=${d.id}`} />
          </div>

          {decidible && (
            <div className="cl-acciones px-g3-acciones">
              <p className="px-razon" id="a13-razon">
                <Icono nombre="info" />
                {bloqueado
                  ? "Otra persona tiene este video. Puedes verlo, pero no decidir."
                  : d.aprobarBloqueado
                    ? "Para aprobar, la rifa tiene que estar en venta. Rechazar pide motivo y una nota para el rifador."
                    : "Rechazar pide motivo y una nota para el rifador. Aprobar con un chequeo que no cumple también pide motivo."}
              </p>
              <div className="cl-acciones__botones">
                {siguiente ? (
                  <Link className="cl-btn cl-btn--texto" href={urlCon(RUTA, p, { id: siguiente.id, accion: undefined })}>Siguiente sin decidir</Link>
                ) : (
                  <span className="cl-btn cl-btn--texto" aria-disabled="true">Siguiente sin decidir</span>
                )}
                {bloqueado ? (
                  <>
                    <button type="button" className="cl-btn cl-btn--secundario" disabled aria-describedby="a13-razon">Rechazar</button>
                    <button type="button" className="cl-btn" disabled aria-describedby="a13-razon">Aprobar</button>
                  </>
                ) : (
                  <>
                    <Link className="cl-btn cl-btn--secundario" href={urlCon(RUTA, p, { id: d.id, accion: "rechazar" })} scroll={false}>Rechazar</Link>
                    {d.aprobarBloqueado ? (
                      <button type="button" className="cl-btn" disabled aria-describedby="a13-razon">Aprobar</button>
                    ) : fallido ? (
                      <Link className="cl-btn" href={urlCon(RUTA, p, { id: d.id, accion: "aprobar" })} scroll={false}>Aprobar</Link>
                    ) : (
                      <BotonFormulario accion={aprobarVideo} ocultos={{ id: d.id, volver: despues }} texto="Aprobar" />
                    )}
                  </>
                )}
              </div>
            </div>
          )}
          {d.decision && (
            <div className="cl-acciones px-g3-acciones">
              <p className="px-razon">
                {d.estado === "aprobado" ? "Aprobado" : "Rechazado"} por {equipo.find((x) => x.clave === d.decision?.quien)?.nombre} el{" "}
                <span className="cl-mono">{fechaHora(d.decision.cuando)}</span>
                {d.decision.motivo ? <> · {conMono(d.decision.motivo.detalle)}</> : null}
              </p>
            </div>
          )}
        </aside>
      )}

      {d && decidible && !bloqueado && (
        <>
          <DialogoRechazarVideo abierto={accion === "rechazar"} hrefCerrar={volver} hrefDespues={despues} id={d.id} rifador={d.rifador.nombre}
            {...(d.borrador ? { borrador: d.borrador } : {})} />
          {fallido && !d.aprobarBloqueado && (
            <DialogoAprobarVideo abierto={accion === "aprobar"} hrefCerrar={volver} hrefDespues={despues} id={d.id} chequeo={fallido.texto} />
          )}
        </>
      )}
    </div>
  );
}
