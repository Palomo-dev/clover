/**
 * A16 · Calidad del asistente. Conversaciones con queja, duda o detección y
 * respuestas automáticas reportadas (comparar original y corregida, guardar o
 * escalar), y la pestaña «Consumo por usuario». Diseño: diseno/panel/fuente/A16*.html.
 */
import Link from "next/link";
import type { CSSProperties } from "react";
import { obtenerRepositorio } from "@/datos";
import type { Riesgo } from "@/datos/tipos/comun";
import type { DetalleConversacion, FilaConsumo, IdConversacion, OrigenConversacion } from "@/datos/tipos/moderacion";
import { FALLAS_ASISTENTE } from "@/datos/tipos/moderacion";
import { tomarElemento } from "@/acciones/moderacion";
import { EnlaceFila, param, urlCon, type Parametros } from "@/locales/cola";
import { fecha, fechaHora, numero, pesos } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { exigirPantalla } from "@/locales/sesion";
import { tienePermiso } from "@/reglas/permisos";
import {
  CampoCorregida, DialogoCambiarLimite, DialogoEscalar, DialogoSinCambios, GuardarCorreccion, ProveedorCorreccion,
} from "@/locales/moderacion/dialogos";
import { BotonFormulario } from "@/locales/moderacion/formularios";
import {
  AvisoBloqueo, AvisoGris, BuscadorG3, CabeceraG3, conMono, EtiquetaRiesgo, FechaApilada, FiltroChip, HiloChat,
  HistorialG3, ListaChequeos, nombrePersona, PaginacionG3, PestanasG3, SugerenciaG3,
} from "@/locales/moderacion/piezas";
import { aliasesDe } from "@/locales/moderacion/servidor";
import { motivoReporte, ORIGEN_CORTO, ORIGEN_FILTRO, ORIGEN_LARGO, TIPO_USUARIO, textoFalla, textoMotivo } from "@/locales/moderacion/textos";

export const metadata = { title: "Calidad del asistente" };

const RUTA = "/asistente";
const ORIGENES: OrigenConversacion[] = ["queja", "duda", "deteccion", "respuesta_automatica"];
type Pestana = "por_revisar" | "corregidas" | "escaladas" | "consumo";

const REACCION = { no_me_gusto: "«No me gustó»", no_me_sirvio: "«No me sirvió»", duda: "una duda" } as const;

function Pestanas({ actual, conteo }: { actual: Pestana; conteo: number }) {
  return (
    <PestanasG3 ruta={RUTA} actual={actual} juntas pestanas={[
      { codigo: "por_revisar", texto: "Por revisar", conteo },
      { codigo: "corregidas", texto: "Corregidas" },
      { codigo: "escaladas", texto: "Escaladas" },
      { codigo: "consumo", texto: "Consumo por usuario" },
    ]} />
  );
}

/** En Consumo (ancho completo) parte en dos líneas como la mesa A16-1; en la cola, corre en un párrafo. */
function Resumen({ r, partido = false }: { r: Awaited<ReturnType<ReturnType<typeof obtenerRepositorio>["colaAsistente"]>>["resumen"]; partido?: boolean }) {
  return (
    <p className="px-g3-resumen">
      {r.porRevisar} por revisar · {r.riesgoAlto} riesgo alto · {r.riesgoMedio} riesgo medio · {r.riesgoBajo} riesgo bajo ·{partido ? <br /> : " "}
      {r.porOrigen.queja} quejas · {r.porOrigen.duda} dudas · {r.porOrigen.deteccion} detecciones automáticas · {r.porOrigen.respuesta_automatica} respuestas automáticas reportadas
    </p>
  );
}

function EstadoConsumo({ f }: { f: FilaConsumo }) {
  if (f.estado === "alcanzado") return <span className="cl-etiqueta px-g3-limite">Límite alcanzado</span>;
  if (f.estado === "cerca") return <span className="cl-etiqueta px-g3-cerca">Cerca del límite</span>;
  return <span className="cl-etiqueta cl-etiqueta--pendiente">Dentro del límite</span>;
}

export default async function Asistente({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A16");
  const repo = obtenerRepositorio();
  const pestana = ((["por_revisar", "corregidas", "escaladas", "consumo"] as const).find((x) => x === param(p, "pestana")) ?? "por_revisar") as Pestana;
  const accion = param(p, "accion");
  const volver = urlCon(RUTA, p, { accion: undefined });
  const despues = urlCon(RUTA, p, { accion: undefined, id: undefined });
  const puede = tienePermiso(sesion, "asistente.corregir");
  const resumenCola = (await repo.colaAsistente(token, { porPagina: 1 })).resumen;

  // ───────────────────────────── Consumo por usuario ─────────────────────────────
  if (pestana === "consumo") {
    const tipo = (["comprador", "rifador"] as const).find((x) => x === param(p, "tipo"));
    const busqueda = param(p, "q");
    const pagina = Math.max(1, Number(param(p, "pagina") ?? 1) || 1);
    const t = await repo.consumoAsistente(token, { pagina, ...(tipo ? { tipo } : {}), ...(busqueda ? { busqueda } : {}) });
    const elegido = t.elementos.find((f) => f.usuarioId === param(p, "id"));
    const rs = t.resumen;
    return (
      <section className="px-g3-ancho" aria-label="Consumo por usuario">
        <CabeceraG3 titulo="Calidad del asistente" />
        <Resumen r={resumenCola} partido />
        <Pestanas actual="consumo" conteo={resumenCola.porRevisar} />
        <div className="cl-panel-herramientas px-g3-herr">
          {/* Por ahora el repositorio solo da el periodo en curso: el menú lista esa única opción. */}
          <FiltroChip nombre="Periodo" clave="periodo" ruta={RUTA} parametros={p}
            todos={`${rs.periodo.nombre} (${fecha(`${rs.periodo.desde}T12:00:00-05:00`)} a ${fecha(`${rs.periodo.hasta}T12:00:00-05:00`)})`}
            opciones={[]} />
          <span className="px-derecha"></span>
          <FiltroChip nombre="Tipo" clave="tipo" todos="Todos" ruta={RUTA} parametros={p}
            opciones={[{ valor: "comprador", texto: "Compradores" }, { valor: "rifador", texto: "Rifadores" }]} />
          <div style={{ flex: "0 0 280px" }}><BuscadorG3 ruta={RUTA} parametros={p} texto="Buscar usuario" id="a16c-buscar" /></div>
        </div>
        <div className="px-g3-cifras">
          <div className="cl-cifra"><span className="cl-cifra__valor">{numero(rs.conversaciones)}</span><span className="cl-cifra__nombre">Conversaciones</span></div>
          <div className="cl-cifra"><span className="cl-cifra__valor">{numero(rs.mensajes)}</span><span className="cl-cifra__nombre">Mensajes</span></div>
          <div className="cl-cifra"><span className="cl-cifra__valor">{numero(rs.tokens)}</span><span className="cl-cifra__nombre">Tokens</span></div>
          <div className="cl-cifra"><span className="cl-cifra__valor">{pesos(rs.costo)}</span><span className="cl-cifra__nombre">Costo</span></div>
        </div>
        <p className="px-g3-ayuda">
          Límites: comprador <span className="cl-mono">{pesos(rs.limites.comprador)}</span> al mes y <span className="cl-mono">{rs.limites.mensajesDiaComprador}</span> mensajes al día · rifador{" "}
          <span className="cl-mono">{pesos(rs.limites.rifador)}</span> al mes · tarifa de referencia <span className="cl-mono">{pesos(rs.limites.tarifaPorMilTokens)}</span> por cada{" "}
          <span className="cl-mono">1.000</span> tokens. Se cambian en Configuración. Orden: mayor uso del límite primero.
        </p>
        <div className="cl-tabla-envoltura">
          <table className="cl-tabla px-g3-consumo">
            <caption className="cl-oculto">Consumo del asistente por usuario en {rs.periodo.nombre}</caption>
            <colgroup><col style={{ width: 220 }} /><col style={{ width: 266 }} /><col style={{ width: 150 }} /><col style={{ width: 200 }} /><col /></colgroup>
            <thead>
              <tr><th scope="col">Usuario</th><th scope="col" className="cl-tabla__num">Tokens</th><th scope="col" className="cl-tabla__num">Costo</th><th scope="col">Uso del límite</th><th scope="col">Estado</th></tr>
            </thead>
            <tbody>
              {t.elementos.map((f) => (
                <tr key={f.usuarioId}>
                  <td>
                    <span className="cl-tabla__principal">{f.alias}</span>
                    <span className="cl-tabla__sub">{TIPO_USUARIO[f.tipo]} · <span className="cl-mono">{f.usuarioId}</span></span>
                  </td>
                  <td className="cl-tabla__num">
                    <span className="cl-tabla__dato">{numero(f.tokens)}</span>
                    <span className="px-g3-hora">{f.conversaciones} conversaciones · {f.mensajes} mensajes</span>
                  </td>
                  <td className="cl-tabla__num">
                    <span className="cl-tabla__dato">{pesos(f.costo)}</span>
                    <span className="px-g3-hora">límite {pesos(f.limite)}{f.limiteEspecial ? " (especial)" : ""}</span>
                  </td>
                  <td>
                    <div className="px-g3-uso">
                      <div className="px-barra" role="img" aria-label={`${f.uso} % del límite`} style={{ "--valor": `${Math.min(100, f.uso)}%` } as CSSProperties}><span></span></div>
                      <span className="cl-dato">{f.uso} %</span>
                    </div>
                  </td>
                  <td>
                    <div className="px-g3-estado-fila">
                      <div>
                        <EstadoConsumo f={f} />
                        {f.pausaDesde && <span className="cl-tabla__sub">Respuestas automáticas en pausa desde <span className="cl-mono">{fechaHora(f.pausaDesde)}</span></span>}
                      </div>
                      {puede && (
                        <Link className="px-g3-enlace px-g3-enlace--pie" href={urlCon(RUTA, p, { id: f.usuarioId, accion: "limite" })} scroll={false}
                          aria-label={`Cambiar límite de ${f.alias}`}>Cambiar límite</Link>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <PaginacionG3 mostrados={t.elementos.length} total={t.total} pagina={t.pagina} porPagina={t.porPagina} ruta={RUTA} parametros={p}
          texto={`${numero(t.elementos.length)} de ${numero(rs.usuariosConUso)} usuarios con uso este mes`} />
        {puede && elegido && (
          <DialogoCambiarLimite abierto={accion === "limite"} hrefCerrar={volver} hrefDespues={urlCon(RUTA, p, { accion: undefined, id: undefined })}
            id={elegido.usuarioId} alias={elegido.alias} limite={elegido.limite} />
        )}
      </section>
    );
  }

  // ───────────────────────────── Cola y detalle ─────────────────────────────
  const origen = ORIGENES.find((x) => x === param(p, "origen"));
  const falla = param(p, "falla");
  const riesgo = param(p, "riesgo") as Riesgo | undefined;
  const pagina = Math.max(1, Number(param(p, "pagina") ?? 1) || 1);
  const cola = await repo.colaAsistente(token, {
    pestana, pagina, ...(origen ? { origen } : {}), ...(falla ? { falla } : {}), ...(riesgo ? { riesgo } : {}),
  });
  const id = (param(p, "id") ?? cola.elementos[0]?.id) as IdConversacion | undefined;
  const d = id ? await repo.detalleAsistente(token, id) : null;
  const equipo = await repo.equipo();
  const alias = d ? await aliasesDe(repo, d.historial) : {};

  return (
    <div className="cl-panel-area" style={{ "--cl-detalle-ancho": "640px" } as CSSProperties}>
      <section className="cl-panel-cola" aria-label="Cola de conversaciones">
        <CabeceraG3 titulo="Calidad del asistente" />
        <Resumen r={cola.resumen} />
        <Pestanas actual={pestana} conteo={cola.conteos.por_revisar} />
        <div className="cl-panel-herramientas px-g3-herr">
          <FiltroChip nombre="Origen" clave="origen" todos="Todos" ruta={RUTA} parametros={p} opciones={ORIGENES.map((o) => ({ valor: o, texto: ORIGEN_FILTRO[o] }))} />
          <FiltroChip nombre="Falla" clave="falla" todos="Todas" ruta={RUTA} parametros={p}
            opciones={FALLAS_ASISTENTE.filter((f) => f.codigo !== "otro").map((f) => ({ valor: f.codigo, texto: f.texto }))} />
          <FiltroChip nombre="Riesgo" clave="riesgo" todos="Todos" ruta={RUTA} parametros={p}
            opciones={[{ valor: "alto", texto: "Riesgo alto" }, { valor: "medio", texto: "Riesgo medio" }, { valor: "bajo", texto: "Riesgo bajo" }]} />
        </div>
        {cola.total === 0 ? (
          <div className="px-g3-vacio">
            <div className="cl-estado" role="status">
              <span className="cl-icono-caja cl-icono-caja--l"><Icono nombre="verificado" tam={32} /></span>
              <h2 className="cl-estado__titulo">{pestana === "por_revisar" && !origen && !falla && !riesgo ? "No hay conversaciones por revisar." : "No hay conversaciones con este filtro."}</h2>
              <p className="cl-estado__texto">Lo nuevo aparece aquí apenas llegue.</p>
            </div>
          </div>
        ) : (
          <div className="cl-tabla-envoltura">
            <table className="cl-tabla px-g3-tabla">
              <caption className="cl-oculto">Conversaciones del asistente</caption>
              <colgroup><col style={{ width: 116 }} /><col /><col style={{ width: 96 }} /><col style={{ width: 120 }} /></colgroup>
              <thead><tr><th scope="col">Id</th><th scope="col">Usuario</th><th scope="col">Riesgo</th><th scope="col" className="cl-tabla__num">Recibido</th></tr></thead>
              <tbody>
                {cola.elementos.map((f) => (
                  <tr key={f.id} aria-selected={f.id === d?.id}>
                    <td className="cl-tabla__dato"><EnlaceFila href={urlCon(RUTA, p, { id: f.id, accion: undefined })} etiqueta={`${f.id}, ${f.usuario}`}>{f.id}</EnlaceFila></td>
                    <td>
                      <span className="px-una-linea">{f.usuario}</span>
                      <span className="cl-tabla__sub px-una-linea">{ORIGEN_CORTO[f.origen]} · {textoFalla(f.falla)}</span>
                    </td>
                    <td><EtiquetaRiesgo riesgo={f.riesgo} /></td>
                    <td className="cl-tabla__num"><FechaApilada iso={f.recibido} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PaginacionG3 mostrados={cola.elementos.length} total={cola.total} pagina={cola.pagina} porPagina={cola.porPagina} ruta={RUTA} parametros={p} />
      </section>

      {!d ? (
        <aside className="cl-detalle" aria-label="Detalle de la conversación">
          <div className="px-g3-detalle-vacio">
            <div className="cl-pila" style={{ alignItems: "center" }}>
              <span className="cl-icono-caja"><Icono nombre="asistente" /></span>
              <p>Elige una conversación de la cola para revisarla.</p>
            </div>
          </div>
        </aside>
      ) : (
        <ProveedorCorreccion inicial={d.borradorCorregido.texto}>
          {Detalle({ d })}
        </ProveedorCorreccion>
      )}
    </div>
  );

  function Detalle({ d }: { d: DetalleConversacion }) {
    const automatica = d.origenes.includes("respuesta_automatica");
    const decidible = d.estado === "por_revisar" && puede;
    const bloqueado = Boolean(d.bloqueo);
    const original = d.original.trozos.map((t) => t.texto).join("");
    const reportante = d.quePaso.reporte?.alias;
    const quePaso = (
      <section className="cl-seccion" aria-labelledby="quepaso-titulo">
        <h3 className="cl-cuerpo-fuerte" id="quepaso-titulo">Qué pasó</h3>
        {automatica && d.quePaso.reporte ? (
          <div className="px-g3-dos">
            <blockquote className="px-g3-cita" style={{ margin: 0 }}>
              <p className="px-g3-sub">{d.quePaso.reporte.alias} reportó · <span className="cl-mono">{fechaHora(d.quePaso.reporte.cuando)}</span> · {motivoReporte(d.quePaso.reporte.motivo)}</p>
              <p>«{conMono(d.quePaso.reporte.texto)}»</p>
            </blockquote>
            {d.tema && (
              <div className="cl-tarjeta px-g3-tarjeta">
                <span className="cl-rotulo">Tema de la respuesta automática</span>
                <p className="cl-cuerpo-fuerte">{d.tema.nombre}{d.tema.pausado ? " (en pausa)" : ""}</p>
                <p className="px-g3-sub">Activado el <span className="cl-mono">{fecha(`${d.tema.activado}T12:00:00-05:00`)}</span> · <span className="cl-mono">{d.tema.respuestasEnviadas}</span> respuestas enviadas con este tema</p>
                <span className="px-g3-sub">Ver las otras {d.tema.respuestasEnviadas - 1} en Respuestas automáticas del rifador.</span>
              </div>
            )}
          </div>
        ) : (
          <div className="cl-pila">
            {d.quePaso.queja && (
              <blockquote className="px-g3-cita" style={{ margin: 0 }}>
                <p className="px-g3-sub">
                  {d.usuario.alias} {d.quePaso.queja.reaccion === "duda" ? "preguntó" : `marcó ${REACCION[d.quePaso.queja.reaccion]}`} · <span className="cl-mono">{fechaHora(d.quePaso.queja.cuando)}</span>
                </p>
                <p>«{conMono(d.quePaso.queja.texto)}»</p>
              </blockquote>
            )}
            <ol className="px-g3-hallazgos" aria-label="Hallazgos de la detección automática">
              {d.quePaso.hallazgos.map((h) => (
                <li key={h.numero}><span className="px-g3-num">{h.numero}</span><span>{h.texto}</span></li>
              ))}
            </ol>
          </div>
        )}
      </section>
    );
    const comparador = (
      <section className="cl-seccion" aria-labelledby="comparar-titulo">
        <h3 className="cl-cuerpo-fuerte" id="comparar-titulo">Original y corregida</h3>
        <div className="px-g3-dos px-g3-comparar">
          <div className="cl-pila" style={{ gap: 8 }}>
            <div>
              <p className="cl-cuerpo-fuerte">Respuesta original</p>
              <p className="px-g3-sub">La que recibió {automatica ? d.original.destinatario : "el usuario"} · <span className="cl-mono">{fechaHora(d.original.cuando)}</span></p>
            </div>
            <div className="px-g3-original">
              {d.original.trozos.map((t, i) =>
                t.marca ? (
                  <span key={i}><span className="px-g3-marca">{t.texto}</span><sup className="px-g3-num">{t.marca}</sup></span>
                ) : (
                  <span key={i}>{conMono(t.texto)}</span>
                ),
              )}
            </div>
          </div>
          <div className="cl-pila" style={{ gap: 8 }}>
            <div>
              <p className="cl-cuerpo-fuerte">Respuesta corregida</p>
              <p className="px-g3-sub">Editable. Empieza con un borrador del asistente.</p>
            </div>
            <CampoCorregida editable={decidible && !bloqueado} {...(d.borradorCorregido.confianza !== undefined ? { confianza: d.borradorCorregido.confianza } : {})} />
          </div>
        </div>
        {d.queCambio.length > 0 && (
          <div className="cl-seccion" style={{ gap: 8 }}>
            <h4 className="cl-cuerpo-fuerte">Qué cambió</h4>
            <ul className="px-g3-cambios">
              {d.queCambio.map((c) => (
                <li key={c.texto}>
                  {conMono(c.texto)}
                  {c.marcas?.length ? <> (<span className="cl-mono">{c.marcas.join(", ")}</span>).</> : null}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    );
    const conversacion = (
      <section className="cl-seccion" aria-labelledby="conv-titulo">
        <h3 className="cl-cuerpo-fuerte" id="conv-titulo">Conversación</h3>
        {d.quePaso.tarjetaEscrita && <AvisoGris icono="candado">El usuario escribió un número de tarjeta. El panel no lo muestra y el asistente no lo guardó.</AvisoGris>}
        <HiloChat hilo={d.hilo} />
      </section>
    );
    const sugerencia = <SugerenciaG3 s={d.sugerencia} />;
    return (
      <>
        <aside className="cl-detalle" aria-labelledby="detalle-titulo">
          <div className="cl-detalle__cabeza">
            <div className="px-g3-fila">
              <h2 className="cl-h3 cl-mono" id="detalle-titulo">{d.id}</h2>
              <span className={`cl-etiqueta cl-etiqueta--${d.estado === "por_revisar" ? "pendiente" : "neutra"}`}>
                {d.estado === "por_revisar" ? "Por revisar" : d.estado === "corregida" ? "Corregida" : d.estado === "escalada" ? "Escalada" : "Cerrada sin cambios"}
              </span>
              <EtiquetaRiesgo riesgo={d.riesgo} larga />
            </div>
            {automatica ? (
              <p className="px-g3-meta">
                Recibido {fechaHora(d.recibido)}{d.quePaso.reporte ? ` · Reporte ${d.quePaso.reporte.id} de ${d.quePaso.reporte.alias}` : ""}
                {d.rifa && (<><br />Rifa {d.rifa.id} {d.rifa.nombre}</>)}
              </p>
            ) : (
              <>
                <p className="px-g3-meta">Recibido {fechaHora(d.recibido)} · {d.hilo.mensajes.length} mensajes</p>
                <p className="px-g3-sub">Origen: {d.origenes.map((o) => ORIGEN_LARGO[o]).join(" y ")}</p>
              </>
            )}
            <p>
              {automatica ? "Rifador" : "Usuario"}: <b>{d.usuario.alias}</b> ({d.usuario.nombre && !automatica ? `${d.usuario.nombre} · ` : ""}<span className="cl-mono">{d.usuario.id}</span>)
              <br />
              Responsable: <b>{d.responsable ? `${nombrePersona(d.responsable.clave, equipo)}${d.responsable.clave === sesion.persona.clave ? " (tú)" : ""}` : "sin asignar"}</b>
              {!d.responsable && decidible && <> <BotonFormulario accion={tomarElemento} ocultos={{ id: d.id, volver }} texto="Tomar" clase="px-g3-enlace px-g3-terciario" /></>}
            </p>
            {d.bloqueo && <AvisoBloqueo bloqueo={d.bloqueo} equipo={equipo} que="esta conversación" />}
          </div>
          <div className="cl-detalle__cuerpo">
            {quePaso}
            {automatica ? <>{conversacion}{sugerencia}{comparador}</> : <>{comparador}{sugerencia}{conversacion}</>}
            <section className="cl-seccion" aria-labelledby="reglas-titulo">
              <div>
                <h3 className="cl-cuerpo-fuerte" id="reglas-titulo">Reglas del asistente</h3>
                <p className="px-g3-sub">Chequeos de la respuesta corregida. Los calcula el asistente; revísalos tú.</p>
              </div>
              <ListaChequeos chequeos={d.reglas} />
            </section>
            {d.consumo && (
              <section className="cl-seccion" aria-labelledby="consumo-titulo">
                <div className="px-g3-titulo">
                  <h3 className="cl-cuerpo-fuerte" id="consumo-titulo">Consumo de este usuario · diciembre de 2026</h3>
                  <Link className="px-g3-enlace px-g3-enlace--pie" href={`${RUTA}?pestana=consumo&q=${encodeURIComponent(d.consumo.alias)}`}>Ver en Consumo por usuario</Link>
                </div>
                <p className="cl-dato">
                  {d.consumo.conversaciones} conversaciones · {d.consumo.mensajes} mensajes · {numero(d.consumo.tokens)} tokens · {pesos(d.consumo.costo)} de {pesos(d.consumo.limite)} ({d.consumo.uso} %)
                </p>
              </section>
            )}
            <HistorialG3 eventos={d.historial} equipo={equipo} alias={alias} hrefBitacora={`/bitacora?q=${d.id}`} />
          </div>
          {decidible && (
            <div className="cl-acciones px-g3-acciones">
              <p className="px-razon" id="a16-razon">
                <Icono nombre="info" tam={16} />
                {bloqueado ? "Otra persona tiene esta conversación. Puedes verla, pero no decidir." : "Guardar, escalar y cerrar sin cambios piden motivo. Nada cambia la conversación del usuario sin tu aviso."}
              </p>
              <div className="cl-acciones__botones">
                {bloqueado ? (
                  <>
                    <button type="button" className="cl-btn cl-btn--texto" disabled aria-describedby="a16-razon">Sin cambios</button>
                    <button type="button" className="cl-btn cl-btn--secundario" disabled aria-describedby="a16-razon">Escalar</button>
                    <button type="button" className="cl-btn" disabled aria-describedby="a16-razon">Guardar corrección</button>
                  </>
                ) : (
                  <>
                    <Link className="cl-btn cl-btn--texto" href={urlCon(RUTA, p, { id: d.id, accion: "sin-cambios" })} scroll={false}>Sin cambios</Link>
                    <Link className="cl-btn cl-btn--secundario" href={urlCon(RUTA, p, { id: d.id, accion: "escalar" })} scroll={false}>Escalar</Link>
                    <GuardarCorreccion id={d.id} original={original} abiertoInicial={accion === "guardar"} hrefCerrar={volver} hrefDespues={despues}
                      alias={d.usuario.alias} automatica={automatica} {...(automatica ? { rifador: d.usuario.alias } : {})}
                      {...(d.tema ? { tema: d.tema.nombre } : {})} {...(reportante ? { reportante } : {})}
                      {...(d.borrador ? { borrador: d.borrador } : {})} />
                  </>
                )}
              </div>
            </div>
          )}
          {(d.correccion || d.escalamiento || d.cierre) && (
            <div className="cl-acciones px-g3-acciones">
              <p className="px-razon">
                {d.correccion && <>Corregida por {nombrePersona(d.correccion.quien, equipo)} el <span className="cl-mono">{fechaHora(d.correccion.cuando)}</span> · {d.correccion.fallas.map(textoFalla).join(", ")}</>}
                {d.escalamiento && <>Escalada por {nombrePersona(d.escalamiento.quien, equipo)} el <span className="cl-mono">{fechaHora(d.escalamiento.cuando)}</span> a {d.escalamiento.destino === "reportes" ? "Reportes" : nombrePersona(d.escalamiento.destino, equipo)} · {textoMotivo(d.escalamiento.motivo.codigo)}</>}
                {d.cierre && <>Cerrada sin cambios por {nombrePersona(d.cierre.quien, equipo)} el <span className="cl-mono">{fechaHora(d.cierre.cuando)}</span> · {textoMotivo(d.cierre.motivo.codigo)}</>}
              </p>
            </div>
          )}
        </aside>
        {decidible && !bloqueado && (
          <>
            <DialogoEscalar abierto={accion === "escalar"} hrefCerrar={volver} hrefDespues={despues} id={d.id} alias={d.usuario.alias} automatica={automatica} />
            <DialogoSinCambios abierto={accion === "sin-cambios"} hrefCerrar={volver} hrefDespues={despues} id={d.id} />
          </>
        )}
      </>
    );
  }
}

