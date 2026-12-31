/**
 * A14 · Reportes. Una fila por objetivo (mensaje, video, perfil o grupo) aunque lo hayan reportado
 * varias personas. El detalle muestra primero lo reportado en su contexto y luego quién y por qué.
 */
import { Avatar, Datos, Detalle, SeccionDetalle, Verificado } from "@clover/ui-web";
import { obtenerRepositorio } from "@/datos";
import type { EstadoUsuario, IdReporte, Riesgo } from "@/datos/tipos/comun";
import type { DetalleReporte, EstadoSancion, PestanaReportes, TipoObjetivoReporte } from "@/datos/tipos/moderacion";
import { soltarElemento, tomarElemento } from "@/acciones/moderacion";
import { Historial, Razon, Sugerencia, nombreActor } from "@/locales/bloques";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { Dialogo, PieDialogo } from "@/locales/Dialogo";
import { ColaSinFilas, DetalleVacio } from "@/locales/estados";
import { cuando, fecha, fechaHora, hora, numero } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import {
  BarraDecision, BotonConCandado, BotonEnlace, Cola, EnlaceQuieto, EnlaceTexto, Fila, Herramientas, Pagina, PanelFiltros, Pestanas, VencenHoy, type Filtro,
} from "@/locales/marco";
import { burbujasDe, Conversacion, DatoBloqueado, fotoDe, MensajeDe } from "@/locales/moderacion/conversacion";
import { EnlaceAccion } from "@/locales/moderacion/EnlaceAccion";
import { DialogoDescartar, DialogoReclamos, DialogoSancionar } from "@/locales/moderacion/reportes";
import { aliasesDe } from "@/locales/moderacion/servidor";
import { motivoReporte, motivoSancion, nombreSancion, SANCION_MINUSCULA, TIPO_OBJETIVO, TIPO_USUARIO, textoMotivo } from "@/locales/moderacion/textos";
import { IrA, Reproductor, VideoVertical } from "@/locales/moderacion/videos";
import { Etiq, EtiquetaRiesgo, NOMBRE_PERSONA } from "@/locales/operacion/piezas";
import { listaDe } from "@/locales/servidor/lista";
import { DialogoConversacion, DialogosPregunta, SeccionPregunta } from "@/locales/servidor/reportes";
import { exigirPantalla } from "@/locales/sesion";
import { tienePermiso } from "@/reglas/permisos";

export const metadata = { title: "Reportes" };

const RUTA = "/reportes";
const PESTANAS: PestanaReportes[] = ["por_revisar", "sancionados", "descartados", "todos"];
const TIPOS: TipoObjetivoReporte[] = ["video", "perfil", "mensaje", "grupo"];
const FILTROS: Filtro[] = [
  { nombre: "riesgo", etiqueta: "Riesgo", opciones: [{ valor: "", texto: "Todos" }, { valor: "alto", texto: "Riesgo alto" }, { valor: "medio", texto: "Riesgo medio" }, { valor: "bajo", texto: "Riesgo bajo" }] },
];
const CUENTA: Record<EstadoUsuario, string> = { activo: "Activa", en_verificacion: "En verificación", advertido: "Con advertencia", suspendido: "Suspendida", expulsado: "Expulsada" };
const ESTADO_SANCION: Record<EstadoSancion, string> = {
  vigente: "Vigente", apelada: "Apelada", pendiente_segunda: "Falta la segunda aprobación", rechazada: "Rechazada", levantada: "Levantada", cumplida: "Cumplida", reemplazada: "Reemplazada",
};

const dia = (f: string) => fecha(`${f}T12:00:00-05:00`);
const reportes = (n: number) => `${n} ${n === 1 ? "reporte" : "reportes"}`;
const y = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} y ${xs.at(-1)}`);

function tituloDe(d: DetalleReporte): string {
  const o = d.objetivo;
  if (o.tipo === "grupo") return `Grupo ${o.grupo.nombre}`;
  if (o.tipo === "mensaje" && o.pregunta) return `Pregunta de ${o.usuario.alias}`;
  return `${TIPO_OBJETIVO[o.tipo].texto} de ${o.usuario.alias}`;
}

/** El mensaje, el video, el perfil o el grupo, con lo que hace falta para entenderlo. */
function LoReportado({ d, hrefConversacion }: { d: DetalleReporte; hrefConversacion?: string }) {
  const o = d.objetivo;
  const borrado = d.avisos.contenidoBorrado;
  return (
    <>
      {d.hilo && (
        <SeccionDetalle
          titulo={
            o.tipo === "grupo"
              ? "Mensajes en el grupo"
              : d.hilo.tipo === "grupo" && d.hilo.grupo
                ? `En el grupo ${d.hilo.grupo.nombre}`
                : `Conversación con ${y(d.hilo.participantes.filter((x) => x !== o.usuario.alias))}`
          }
          {...(hrefConversacion ? { accion: <EnlaceTexto href={hrefConversacion} scroll={false}>Ver toda la conversación</EnlaceTexto> } : {})}
        >
          {borrado && (
            <p className="pn-nota pn-sobre-chat" role="note">
              <Icono nombre="info" />
              <span>
                {borrado.alias} lo borró el {fechaHora(borrado.cuando)}. Guardamos una copia solo para esta revisión.
              </span>
            </p>
          )}
          <Conversacion
            mensajes={burbujasDe(d.hilo).map((m) =>
              m.marcas?.includes("reportado")
                ? {
                    ...m,
                    marcas: m.marcas.filter((x) => x !== "reportado"),
                    contenido: (
                      <>
                        {m.contenido}
                        <Etiq texto="Mensaje reportado" tono="alerta" icono="reportar" />
                      </>
                    ),
                  }
                : m,
            )}
          />
        </SeccionDetalle>
      )}
      {o.tipo === "perfil" && (
        <SeccionDetalle titulo="Lo que dice el perfil">
          <p>
            <b className="pn-fuerte">{o.perfil.nombreMostrado}</b>
          </p>
          <p className="pn-cuerpo">
            {o.perfil.descripcion.map((f, i) => (f.tipo === "enmascarado" ? <DatoBloqueado key={i}>{f.texto}</DatoBloqueado> : <span key={i}>{f.texto}</span>))}
          </p>
        </SeccionDetalle>
      )}
      {o.tipo === "video" && (
        <Reproductor key={o.video.id} inicio={o.video.transcripcion.find((l) => l.etiqueta || l.trozos.some((t) => t.hallazgo))?.inicio ?? 0}>
          <SeccionDetalle>
            <div className="pn-video-lado">
              <VideoVertical
                id={o.video.id}
                duracion={o.video.duracion}
                marcas={o.video.transcripcion.filter((l) => l.etiqueta || l.trozos.some((t) => t.hallazgo)).map((l) => l.inicio)}
                rifador={o.usuario.alias}
                rifa={o.video.rifa}
                datos={`Publicado el ${fecha(o.video.publicado)}`}
              />
              <div>
                <h3 className="cl-h3">Lo que reportaron</h3>
                {d.reportantes.map((x) => (
                  <MensajeDe key={x.id} nombre={x.nombre ?? x.alias} codigo={x.usuarioId} cuando={x.cuando} nota={motivoReporte(x.motivo)}>
                    «{x.texto}»
                  </MensajeDe>
                ))}
              </div>
            </div>
          </SeccionDetalle>
          <SeccionDetalle titulo="Lo que dice" accion={<EnlaceTexto href={`/videos?pestana=todos&id=${o.video.id}`}>Abrir en Videos</EnlaceTexto>}>
            <ol className="pn-dicho">
              {o.video.transcripcion.map((l, n) => (
                <li key={n}>
                  <IrA segundo={l.inicio} />
                  <p>{l.trozos.map((t, i) => (t.hallazgo ? <mark key={i}>{t.texto}</mark> : <span key={i}>{t.texto}</span>))}</p>
                </li>
              ))}
            </ol>
          </SeccionDetalle>
        </Reproductor>
      )}
    </>
  );
}

function QuienReporto({ d }: { d: DetalleReporte }) {
  return (
    <SeccionDetalle titulo="Quién reportó">
      <ul className="pn-dichos" role="list">
        {d.reportantes.map((x) => (
          <li key={x.id}>
            <div>
              <span>
                <b>{x.alias}</b> <span className="pn-tenue">· {motivoReporte(x.motivo)}</span>
              </span>
              <time dateTime={x.cuando}>{fechaHora(x.cuando)}</time>
            </div>
            <p>«{x.texto}»</p>
            <p className="pn-pequeno pn-tenue">
              {[
                x.id,
                x.nombre,
                x.evidencia &&
                  (x.evidencia.tipo === "adjunto_automatico"
                    ? "el mensaje se adjuntó solo"
                    : `${x.evidencia.cantidad} ${x.evidencia.cantidad === 1 ? "mensaje adjunto" : "mensajes adjuntos"} del ${fechaHora(x.evidencia.cuando)}`),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </li>
        ))}
      </ul>
    </SeccionDetalle>
  );
}

function Persona({ d }: { d: DetalleReporte }) {
  const u = d.objetivo.usuario;
  const a = d.acumulado;
  const v = d.avisos.sancionVigente;
  const e = d.avisos.expulsionEnCurso;
  return (
    <>
      {d.objetivo.tipo === "grupo" && (
        <SeccionDetalle titulo="Grupo">
          <Datos
            filas={[
              { etiqueta: "Miembros", valor: numero(d.objetivo.grupo.miembros) },
              { etiqueta: "Administradores", valor: numero(d.objetivo.grupo.administradores) },
              { etiqueta: "Creado", valor: dia(d.objetivo.grupo.creado) },
              { etiqueta: "Código", valor: d.objetivo.grupo.id },
              { etiqueta: "Estado", valor: d.objetivo.grupo.estado === "activo" ? "Abierto" : "Cerrado" },
            ]}
          />
        </SeccionDetalle>
      )}
      <SeccionDetalle titulo={d.objetivo.tipo === "grupo" ? "Quien lo creó" : "Persona"} accion={<EnlaceTexto href={`/perfiles?id=${u.id}`}>Ver perfil</EnlaceTexto>}>
        <div className="pn-quien">
          <Avatar decorativo nombre={u.alias} iniciales={u.iniciales} {...fotoDe(u.id)} />
          <div>
            <b>{u.alias}</b>
            <p>
              {[u.nombre, TIPO_USUARIO[u.tipo]].filter(Boolean).join(" · ")} {u.verificado && <Verificado etiqueta="Verificado" />}
            </p>
          </div>
        </div>
        <Datos
          filas={[
            ...(u.desde ? [{ etiqueta: "Cuenta desde", valor: dia(u.desde) }] : []),
            ...(u.boletos ? [{ etiqueta: u.boletos.clase === "comprados" ? "Boletos" : "Boletos vigentes", valor: `${numero(u.boletos.cantidad)} en ${u.boletos.rifas} ${u.boletos.rifas === 1 ? "rifa" : "rifas"}` }] : []),
            { etiqueta: "Cuenta", valor: CUENTA[u.estado] },
            { etiqueta: "Reportes en su contra", valor: `${a.reportes.cantidad} en ${a.reportes.dias} días`, nota: `De ${a.reportes.personas} ${a.reportes.personas === 1 ? "persona" : "personas"}` },
            ...(a.datosBloqueados ? [{ etiqueta: "Teléfonos bloqueados", valor: `${a.datosBloqueados.cantidad} desde el ${dia(a.datosBloqueados.desde)}` }] : []),
            ...(a.conversacionesConCompradores ? [{ etiqueta: "Chats con compradores", valor: `${a.conversacionesConCompradores.cantidad} de ${a.conversacionesConCompradores.rifa}` }] : []),
            { etiqueta: "Caso en Reclamos", valor: a.casoReclamos ? <EnlaceTexto href={`/reclamos?id=${a.casoReclamos}`}>{a.casoReclamos}</EnlaceTexto> : "Ninguno" },
          ]}
        />
      </SeccionDetalle>
      {(e || v) && (
        <SeccionDetalle>
          <p className="pn-nota" role="note">
            <Icono nombre="alerta" />
            {e ? (
              <>
                <span>
                  {d.objetivo.tipo === "grupo" ? "Quien lo creó" : u.alias} tiene una expulsión esperando la segunda aprobación. Su cuenta está suspendida desde el {fechaHora(e.preventivaDesde)}.
                </span>
                <EnlaceTexto href={`/sanciones?id=${e.id}`}>Ver {e.id}</EnlaceTexto>
              </>
            ) : (
              v && (
                <>
                  <span>
                    Tiene una {SANCION_MINUSCULA[v.tipo]} vigente{v.hasta ? ` hasta el ${fechaHora(v.hasta)}` : ""}. Si sancionas, la nueva la reemplaza.
                  </span>
                  <EnlaceTexto href={`/sanciones?id=${v.id}`}>Ver {v.id}</EnlaceTexto>
                </>
              )
            )}
          </p>
        </SeccionDetalle>
      )}
      <SeccionDetalle titulo="Sanciones anteriores">
        {d.historialSanciones.length === 0 ? (
          <p className="pn-tenue">Ninguna.</p>
        ) : (
          <ul className="pn-dichos" role="list">
            {d.historialSanciones.map((s) => (
              <li key={s.id}>
                <div>
                  <span>
                    <b>{nombreSancion(s.tipo, s.dias)}</b> <span className="pn-tenue">· {motivoSancion(s.motivo)}</span>
                  </span>
                  <time dateTime={s.desde}>{fecha(s.desde)}</time>
                </div>
                <p className="pn-pequeno pn-tenue">
                  {[s.id, NOMBRE_PERSONA[s.decidio], ESTADO_SANCION[s.estado], s.hasta && `hasta el ${fecha(s.hasta)}`, s.apelada && s.estado !== "apelada" && "apelada"].filter(Boolean).join(" · ")}
                </p>
              </li>
            ))}
          </ul>
        )}
      </SeccionDetalle>
    </>
  );
}

/** A14. Estados: ?id= · ?tipo= · ?filtros=1 · ?accion=sancionar · descartar · reclamos · plazos · conversacion (con ?antes=) · ocultar-pregunta · mostrar-pregunta. */
export default async function Reportes({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A14");
  const repo = obtenerRepositorio();
  const pestana = PESTANAS.find((x) => x === param(p, "pestana")) ?? "por_revisar";
  const tipo = TIPOS.find((x) => x === param(p, "tipo"));
  const riesgo = param(p, "riesgo") as Riesgo | undefined;
  const busqueda = param(p, "q");
  const cola = await repo.colaReportes(token, {
    pestana,
    pagina: Math.max(1, Number(param(p, "pagina") ?? 1) || 1),
    ...(tipo ? { tipo } : {}),
    ...(riesgo ? { riesgo } : {}),
    ...(busqueda ? { busqueda } : {}),
  });
  const id = (param(p, "id") ?? cola.elementos[0]?.id) as IdReporte | undefined;
  const d = id ? await repo.detalleReporte(token, id) : null;
  const equipo = await repo.equipo();
  const alias = d ? await aliasesDe(repo, d.historial) : {};
  const accion = param(p, "accion");
  const con = (a: string) => urlCon(RUTA, p, { ...(d ? { id: d.id } : {}), accion: a });
  const volver = urlCon(RUTA, p, { accion: undefined, antes: undefined });
  const despues = urlCon(RUTA, p, { accion: undefined, id: undefined });
  const ahora = sesion.ahora;
  const r = cola.resumen;
  const decidible = Boolean(d && d.estado === "por_revisar" && tienePermiso(sesion, "reportes.sancionar"));
  const pregunta = d?.objetivo.tipo === "mensaje" ? d.objetivo.pregunta : undefined;
  const puedeOcultar = !!pregunta && tienePermiso(sesion, "reportes.sancionar");
  // Solo se pide al abrirla: leerla queda en la bitácora.
  const antes = param(p, "antes");
  const conversacion = d?.conConversacion && accion === "conversacion" ? await repo.conversacionReportada(token, d.id, antes) : null;
  const total = TIPOS.reduce((n, t) => n + cola.porTipo[t], 0);

  const lista = (
    <Cola
      etiqueta="Cola de reportes"
      ruta={RUTA}
      parametros={p}
      rotulos={["Reportado", pestana === "por_revisar" ? "Vence" : pestana === "todos" ? "Fecha" : "Recibido"]}
      total={cola.total}
      pagina={cola.pagina}
      porPagina={cola.porPagina}
      herramientas={
        <>
          <Herramientas ruta={RUTA} parametros={p} buscar="Persona, video o grupo" filtros={FILTROS} conservar={["pestana", "tipo"]} />
          <nav className="pn-subcolas" aria-label="Qué se reportó">
            {[undefined, ...TIPOS].map((t) => (
              <EnlaceQuieto
                key={t ?? "todos"}
                className={`cl-etiqueta cl-etiqueta--${t === tipo ? "activa" : "neutra"}`}
                href={urlCon(RUTA, p, { tipo: t, pagina: undefined, id: undefined, accion: undefined, filtros: undefined })}
                aria-current={t === tipo ? "page" : undefined}
              >
                {t ? TIPO_OBJETIVO[t].plural : "Todos"} {(t ? cola.porTipo[t] : total) > 0 && <b>{t ? cola.porTipo[t] : total}</b>}
              </EnlaceQuieto>
            ))}
          </nav>
        </>
      }
      vacia={
        <ColaSinFilas
          ruta={RUTA}
          parametros={p}
          filtros={FILTROS}
          ninguno="Ningún reporte"
          titulo={pestana === "por_revisar" && !tipo ? "Quedaste al día" : tipo ? `No hay ${TIPO_OBJETIVO[tipo].plural.toLowerCase()} en esta pestaña.` : "No hay reportes en esta pestaña."}
        />
      }
    >
      {cola.elementos.map((f) => (
        <Fila
          key={f.id}
          href={urlCon(RUTA, p, { id: f.id, accion: undefined, filtros: undefined })}
          elegida={f.id === d?.id}
          titulo={f.reportado}
          detalle={`${TIPO_OBJETIVO[f.tipo].texto} · ${motivoReporte(f.motivo)}${f.reportes > 1 ? ` · ${f.reportes} reportes` : ""}`}
          dato={cuando(f.estado === "por_revisar" ? f.vence : f.recibido, ahora)}
          datoDetalle={f.estado === "por_revisar" ? `Riesgo ${f.riesgo}` : f.estado === "sancionado" ? "Sancionado" : "Descartado"}
        />
      ))}
    </Cola>
  );

  return (
    <Pagina
      titulo="Reportes"
      marcas={<VencenHoy n={r.vencenHoy} />}
      descripcion={
        <>
          {r.porRevisar > 0 ? `${r.porRevisar} por revisar · ${reportes(r.reportes)} ${r.reportes === 1 ? "recibido" : "recibidos"} · ${r.riesgoAlto} con riesgo alto` : "Nada por revisar"}
          {r.enCalidadDelAsistente > 0 && (
            <>
              {" · "}
              <EnlaceTexto href="/asistente?origen=respuesta_automatica">{r.enCalidadDelAsistente} en Calidad del asistente</EnlaceTexto>
            </>
          )}
        </>
      }
      acciones={<BotonEnlace href={con("plazos")}>Ver plazos</BotonEnlace>}
      pestanas={
        <Pestanas
          etiqueta="Estado de los reportes"
          ruta={RUTA}
          parametros={p}
          actual={pestana}
          soltar={["tipo"]}
          pestanas={[
            { codigo: "por_revisar", texto: "Por revisar", conteo: cola.conteos.por_revisar },
            { codigo: "sancionados", texto: "Sancionados" },
            { codigo: "descartados", texto: "Descartados" },
            { codigo: "todos", texto: "Todos" },
          ]}
        />
      }
      cola={lista}
    >
      {param(p, "filtros") === "1" ? (
        <PanelFiltros ruta={RUTA} parametros={p} filtros={FILTROS} conservar={["pestana", "q", "tipo"]} resultado={`${cola.total} ${cola.total === 1 ? "caso" : "casos"} con estos filtros`} />
      ) : !d ? (
        cola.total === 0 && pestana === "por_revisar" && !busqueda && !tipo ? (
          <DetalleVacio titulo="Nada por revisar" texto="Te avisamos en la campana cuando llegue un reporte." />
        ) : (
          <DetalleVacio titulo={cola.total === 0 ? "Aquí ves cada reporte" : "Elige un reporte"} texto="Lo reportado en su contexto, quién lo reportó y lo que puedes decidir." />
        )
      ) : (
        <Detalle
          titulo={tituloDe(d)}
          referencia={[d.id, d.objetivo.tipo === "video" && d.objetivo.video.id, d.agrupa.length > 1 ? `agrupa ${reportes(d.agrupa.length)}` : "1 reporte"].filter(Boolean).join(" · ")}
          vence={d.resolucion ? { etiqueta: "Decidido", valor: cuando(d.resolucion.cuando, ahora) } : { etiqueta: "Vence", valor: cuando(d.vence, ahora) }}
          estado={
            d.estado === "por_revisar" ? (
              <>
                {d.riesgo === "alto" ? <Etiq texto="Riesgo alto" tono="activa" /> : <EtiquetaRiesgo riesgo={d.riesgo} largo />}
                {d.responsable ? (
                  d.responsable.clave === sesion.persona.clave ? (
                    <Etiq texto="Tuyo" tono="base" />
                  ) : (
                    <Etiq texto={`Lo tiene ${NOMBRE_PERSONA[d.responsable.clave]}`} tono="base" icono="candado" />
                  )
                ) : (
                  <Etiq texto="Sin asignar" tono="base" />
                )}
              </>
            ) : (
              <>
                <Etiq texto={d.estado === "sancionado" ? "Sancionado" : "Descartado"} tono="neutra" {...(d.estado === "sancionado" ? { icono: "check" as const } : {})} />
                <Etiq texto={`Riesgo ${d.riesgo}`} tono="base" />
              </>
            )
          }
          acciones={
            decidible ? (
              <BarraDecision
                responsable={
                  !d.bloqueo && (
                    <>
                      <EnlaceAccion accion={d.responsable ? soltarElemento : tomarElemento} ocultos={{ id: d.id, volver }} texto={d.responsable ? "Soltar" : "Tomar"} />
                      {!d.acumulado.casoReclamos && (
                        <>
                          {" · "}
                          <EnlaceTexto href={con("reclamos")} scroll={false}>
                            Pasar a Reclamos
                          </EnlaceTexto>
                        </>
                      )}
                    </>
                  )
                }
                notas={
                  d.bloqueo && (
                    <Razon id="a14-razon">
                      {NOMBRE_PERSONA[d.bloqueo.por]} lo revisa desde las {hora(d.bloqueo.desde)}. Puedes verlo, pero no decidir.
                    </Razon>
                  )
                }
              >
                {d.bloqueo ? (
                  <>
                    <BotonConCandado id="a14">Descartar</BotonConCandado>
                    <BotonConCandado id="a14">Sancionar</BotonConCandado>
                  </>
                ) : (
                  <>
                    <BotonEnlace href={con("descartar")} scroll={false}>
                      Descartar
                    </BotonEnlace>
                    <BotonEnlace tono="negro" href={con("sancionar")} scroll={false}>
                      Sancionar
                    </BotonEnlace>
                  </>
                )}
              </BarraDecision>
            ) : d.resolucion ? (
              <BarraDecision responsable={d.estado === "descartado" ? "Un reporte descartado no se cambia." : "La sanción se cambia o se levanta en Sanciones."}>
                {d.resolucion.sancion && (
                  <BotonEnlace tono="negro" href={`/sanciones?id=${d.resolucion.sancion}`}>
                    Ver la sanción
                  </BotonEnlace>
                )}
              </BarraDecision>
            ) : undefined
          }
        >
          {d.resolucion && (
            <SeccionDetalle titulo="Decisión">
              <p>
                <b className="pn-fuerte">{textoMotivo(d.resolucion.motivo.codigo)}.</b> {d.resolucion.motivo.detalle}
              </p>
              <p className="pn-pequeno pn-tenue">
                {[NOMBRE_PERSONA[d.resolucion.quien], fechaHora(d.resolucion.cuando), d.resolucion.sancion].filter(Boolean).join(" · ")}
              </p>
              {d.resolucion.motivo.notaInterna && <p className="pn-pequeno pn-tenue">Nota interna: {d.resolucion.motivo.notaInterna}</p>}
            </SeccionDetalle>
          )}
          {pregunta && <SeccionPregunta d={d} p={pregunta} puede={puedeOcultar} con={con} />}
          <LoReportado d={d} {...(d.conConversacion ? { hrefConversacion: con("conversacion") } : {})} />
          {d.estado === "por_revisar" && d.sugerencia && (
            <SeccionDetalle>
              <Sugerencia sugerencia={d.sugerencia} />
            </SeccionDetalle>
          )}
          {d.tipo !== "video" && <QuienReporto d={d} />}
          <Persona d={d} />
          <Historial
            eventos={d.historial.map((e) => ({ ...e, quien: e.actor.tipo === "usuario" ? (alias[e.actor.id] ?? e.actor.id) : nombreActor(e.actor, equipo) }))}
            hrefBitacora={`/bitacora?q=${d.id}`}
          />
        </Detalle>
      )}

      <Dialogo titulo="Cuándo vence cada reporte" detalle="Va primero el riesgo alto y, dentro de cada riesgo, lo que vence antes." abierto={accion === "plazos"} hrefCerrar={volver} ancho={460}>
        <table className="cl-tabla cl-tabla--estatica pn-tabla">
          <thead>
            <tr>
              <th scope="col">Riesgo</th>
              <th scope="col">Plazo</th>
              <th scope="col">Por revisar</th>
            </tr>
          </thead>
          <tbody>
            {(
              [
                ["Alto", 24, r.riesgoAlto],
                ["Medio", 48, r.riesgoMedio],
                ["Bajo", 72, r.riesgoBajo],
              ] as const
            ).map(([nombre, horas, n]) => (
              <tr key={nombre}>
                <td>{nombre}</td>
                <td>
                  <b>{horas} horas</b>
                </td>
                <td>{n}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <PieDialogo hrefCerrar={volver} cancelar="Entendido" />
      </Dialogo>
      {pregunta && (
        <DialogosPregunta p={pregunta} accion={accion} volver={volver} puede={puedeOcultar} motivos={accion === "ocultar-pregunta" ? await listaDe(repo, token, "ocultar_pregunta") : []} />
      )}
      {conversacion && <DialogoConversacion r={conversacion} volver={volver} hrefAnteriores={(c) => urlCon(RUTA, p, { antes: c })} />}
      {d && decidible && !d.bloqueo && (
        <>
          <DialogoSancionar
            key={`s-${d.id}`}
            abierto={accion === "sancionar"}
            hrefCerrar={volver}
            hrefDespues={despues}
            id={d.id}
            alias={d.objetivo.usuario.alias}
            reportes={d.agrupa.length}
            ahora={ahora}
            {...(d.objetivo.tipo === "grupo" ? { grupo: { nombre: d.objetivo.grupo.nombre, miembros: d.objetivo.grupo.miembros } } : {})}
            {...(d.avisos.expulsionEnCurso ? { expulsionEnCurso: d.avisos.expulsionEnCurso.id } : {})}
            {...(d.borrador ? { borrador: d.borrador } : {})}
          />
          <DialogoDescartar key={`d-${d.id}`} abierto={accion === "descartar"} hrefCerrar={volver} hrefDespues={despues} id={d.id} reportes={d.agrupa.length} />
          <DialogoReclamos abierto={accion === "reclamos"} hrefCerrar={volver} hrefDespues={volver} id={d.id} />
        </>
      )}
    </Pagina>
  );
}
