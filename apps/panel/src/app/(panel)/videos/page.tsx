/**
 * A13 · Videos. La cola va por riesgo (lo que el asistente marcó primero) y por vencimiento.
 * El detalle muestra el video con sus chequeos al lado, lo que dice, lo que muestra y quién lo sube.
 */
import { Avatar, Datos, Detalle, ListaReglas, Pliegue, SeccionDetalle, Verificado, type ReglaPanel } from "@clover/ui-web";
import { fotoDe } from "@/locales/moderacion/conversacion";
import { fuenteDeDatos, obtenerRepositorio } from "@/datos";
import type { IdUsuario, IdVideo, Riesgo } from "@/datos/tipos/comun";
import { frenada } from "@/datos/tipos/automatica";
import {
  CHEQUEOS_VIDEO, FILTROS_CHEQUEO_API, POR_PAGINA_MODERACION, type Chequeo, type DetalleVideo, type EtiquetaHallazgo, type PestanaVideos,
} from "@/datos/tipos/moderacion";
import { soltarElemento, tomarElemento } from "@/acciones/moderacion";
import { Historial, Razon, Sugerencia, nombreActor } from "@/locales/bloques";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { Dialogo, PieDialogo } from "@/locales/Dialogo";
import { ColaSinFilas, DetalleVacio } from "@/locales/estados";
import { cuando, fecha, fechaHora, hora, NOMBRE_LOTERIA, numero, pesos } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import {
  BarraDecision, BotonConCandado, BotonEnlace, Cola, EnlaceTexto, Fila, Herramientas, Pagina, PanelFiltros, Pestanas, VencenHoy, type Filtro,
} from "@/locales/marco";
import { EnlaceAccion } from "@/locales/moderacion/EnlaceAccion";
import { aliasesDe } from "@/locales/moderacion/servidor";
import { mmss, motivoRechazoVideo, textoMotivo } from "@/locales/moderacion/textos";
import { DialogoAprobarVideo, DialogoRechazarVideo, IrA, Reproductor, VideoVertical } from "@/locales/moderacion/videos";
import { ConMono, Etiq, EtiquetaRiesgo, NOMBRE_PERSONA } from "@/locales/operacion/piezas";
import { exigirPantalla } from "@/locales/sesion";
import { listaDe } from "@/locales/servidor/lista";
import { Luz, SemaforoRevision, sinColor } from "@/locales/servidor/Semaforo";
import { DialogosVideoServidor, SeccionPremiosVideo } from "@/locales/servidor/videos";
import { tienePermiso } from "@/reglas/permisos";

export const metadata = { title: "Videos" };

const RUTA = "/videos";
const PESTANAS: PestanaVideos[] = ["por_revisar", "aprobados", "rechazados", "todos"];
/** La fecha del detalle: cuándo vence lo pendiente, o cuándo se decidió o se retiró. */
const cuandoFue = (d: DetalleVideo) => (d.estado === "por_revisar" ? d.vence : (d.retiro?.cuando ?? d.decision?.cuando ?? d.recibido));

const VENCE = { por_revisar: "Vence", aprobado: "Aprobado", rechazado: "Rechazado", retirado: "Retirado" } as const;

const SIN_APROBAR = {
  rifa_no_en_venta: "Para aprobar, la rifa tiene que estar en venta.",
  en_preparacion: "Estamos preparando este video. En un minuto lo puedes aprobar.",
  no_preparado: "No pudimos preparar este video. Recházalo para que suban otro.",
};

const CHEQUEO: Record<string, string> = {
  autorizacion: "La autorización coincide",
  sello: "El sello coincide",
  en_venta: "La rifa está en venta",
  promesas: "Sin promesas de ganar",
  efectivo: "Sin dinero en efectivo",
  adultos: "Solo adultos",
};
const HALLAZGO: Record<EtiquetaHallazgo, string> = {
  promesa_ganar: "Promesa",
  escasez_falsa: "Escasez falsa",
  coincide_rifa: "Coincide",
  no_coincide_rifa: "No coincide",
  dinero_efectivo: "Dinero en efectivo",
  posible_menor: "Posible menor de edad",
  audio_incompleto: "Audio incompleto",
  contacto_fuera: "Contacto por fuera",
  odio_amenaza: "Odio o amenaza",
};

const REGLAS: [string, string][] = [
  ["Nivel correcto", "Muestra el número de autorización si la rifa lo tiene. Si es Verificada por Clover, no dice «legal», «oficial» ni «autorizada»."],
  ["Rifa en venta", "Descubrir solo muestra rifas que se pueden comprar."],
  ["Sin promesas", "Nada de «gana seguro», números de suerte ni últimos boletos que no son."],
  ["Sin dinero en efectivo", "Ni billetes ni lujo ostentoso."],
  ["Solo adultos", "No aparecen menores de edad."],
  ["Todo dentro de Clover", "Sin teléfonos, correos ni enlaces de pago."],
];

function regla(c: Chequeo): ReglaPanel {
  const mal = c.estado === "no_cumple";
  const detalle = [c.evidencia, mal && c.confianza !== null && `confianza ${c.confianza} %`].filter(Boolean).join(" · ");
  return {
    clave: c.codigo,
    texto: CHEQUEO[c.codigo] ?? c.texto,
    ...(detalle ? { detalle } : {}),
    estado: mal ? "no-cumple" : c.estado === "cumple" ? "cumple" : "falta",
    ...(c.estado === "no_aplica" ? { dice: "No aplica" } : {}),
  };
}

function Hallazgo({ etiqueta }: { etiqueta?: EtiquetaHallazgo }) {
  if (!etiqueta) return null;
  return etiqueta === "coincide_rifa" ? <Etiq texto={HALLAZGO[etiqueta]} tono="exito" icono="check" /> : <Etiq texto={HALLAZGO[etiqueta]} tono="alerta" />;
}

function Rifador({ d }: { d: DetalleVideo }) {
  const r = d.rifador;
  return (
    <SeccionDetalle titulo="Rifador" accion={<EnlaceTexto href={`/perfiles?id=${r.id}`}>Ver perfil</EnlaceTexto>}>
      <div className="pn-quien">
        <Avatar decorativo nombre={r.nombre} iniciales={r.iniciales} {...fotoDe(r.id)} />
        <div>
          <b>{r.nombre}</b>
          {r.verificado && (
            <p>
              <Verificado etiqueta="Verificado" />
            </p>
          )}
        </div>
      </div>
      <Datos
        filas={[
          ...(r.rifasRealizadas !== undefined ? [{ etiqueta: "Rifas", valor: numero(r.rifasRealizadas) }] : []),
          { etiqueta: "Videos publicados", valor: numero(r.videosPublicados) },
          { etiqueta: "Rechazados en 90 días", valor: numero(r.rechazados90.length) },
          ...(r.premiosEntregados !== undefined ? [{ etiqueta: "Premios entregados", valor: numero(r.premiosEntregados) }] : []),
          { etiqueta: "Sanciones vigentes", valor: r.sancionesVigentes.length === 0 ? "Ninguna" : r.sancionesVigentes.map((s) => s.id).join(", ") },
        ]}
      />
      {r.rechazados90.length > 0 && (
        <div className="pn-rechazados">
          {r.rechazados90.map((x) => (
            <p key={x.id}>
              {x.id} · {fecha(x.cuando)} · {motivoRechazoVideo(x.motivo)}
            </p>
          ))}
        </div>
      )}
    </SeccionDetalle>
  );
}

/** A13. Estados: ?id= · ?filtros=1 · ?accion=rechazar · aprobar · retirar · premio (con ?premio= y ?producto=confirmar|dejar) · tipo (con ?formato=confirmar) · reglas. */
export default async function Videos({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A13");
  const repo = obtenerRepositorio();
  const pestana = PESTANAS.find((x) => x === param(p, "pestana")) ?? "por_revisar";
  const riesgo = param(p, "riesgo") as Riesgo | undefined;
  const chequeo = param(p, "chequeo");
  const rifador = param(p, "rifador") as IdUsuario | undefined;
  const busqueda = param(p, "q");
  const cola = await repo.colaVideos(token, {
    pestana,
    pagina: Math.max(1, Number(param(p, "pagina") ?? 1) || 1),
    ...(riesgo ? { riesgo } : {}),
    ...(chequeo ? { chequeo } : {}),
    ...(rifador ? { rifador } : {}),
    ...(busqueda ? { busqueda } : {}),
  });
  const id = (param(p, "id") ?? cola.elementos[0]?.id) as IdVideo | undefined;
  const d = id ? await repo.detalleVideo(token, id) : null;
  const equipo = await repo.equipo();
  const alias = d ? await aliasesDe(repo, d.historial) : {};
  const accion = param(p, "accion");
  const con = (a: string) => urlCon(RUTA, p, { ...(d ? { id: d.id } : {}), accion: a });
  const conApi = fuenteDeDatos() === "api";
  // Qué premio sale en cada momento y, solo con el servidor, la señal del asistente sobre lo que dice.
  const [premios, senal] = await Promise.all([
    d ? repo.premiosVideo(token, d.id).then((x) => (x.ok ? x.valor : null)) : null,
    d && conApi && d.estado === "por_revisar" && !d.sugerencia
      ? repo
          .riesgoContenido(token, { texto: d.transcripcionTexto ?? "", subtitulos: d.textoEnPantalla.map((x) => x.texto), rifa: d.rifa.id })
          .then((x) => (x.ok && x.valor.nivel !== "bajo" ? x.valor.sugerencia : undefined))
      : undefined,
  ]);
  const sugerencia = d?.sugerencia ?? senal;
  const puedeRetirar = conApi && d?.estado === "aprobado" && tienePermiso(sesion, "videos.decidir");
  const corregible = d?.estado === "por_revisar" || d?.estado === "aprobado";
  const volver = urlCon(RUTA, p, { accion: undefined, premio: undefined, producto: undefined, formato: undefined });
  const despues = urlCon(RUTA, p, { accion: undefined, id: undefined });
  const ahora = sesion.ahora;
  const r = cola.resumen;

  const siguiente = cola.elementos.slice(cola.elementos.findIndex((f) => f.id === d?.id) + 1).find((f) => !f.bloqueo && f.estado === "por_revisar");
  const fallido = d?.chequeos.find((c) => c.estado === "no_cumple");
  const decidible = Boolean(d && d.estado === "por_revisar" && tienePermiso(sesion, "videos.decidir"));
  const propio = d?.responsable?.clave === sesion.persona.clave;
  const vence = r.masAntiguo ? cuando(r.masAntiguo.vence, ahora) : "";

  const filtros: Filtro[] = [
    { nombre: "riesgo", etiqueta: "Riesgo", opciones: [{ valor: "", texto: "Todos" }, { valor: "alto", texto: "Riesgo alto" }, { valor: "medio", texto: "Riesgo medio" }, { valor: "bajo", texto: "Riesgo bajo" }] },
    { nombre: "chequeo", etiqueta: "Chequeo que no cumple", opciones: [{ valor: "", texto: "Cualquiera" }, ...(fuenteDeDatos() === "api" ? FILTROS_CHEQUEO_API : CHEQUEOS_VIDEO).map((c) => ({ valor: c.codigo, texto: c.filtro }))] },
    { nombre: "rifador", etiqueta: "Rifador", opciones: [{ valor: "", texto: "Todos" }, ...cola.rifadores.map((x) => ({ valor: x.id, texto: x.nombre }))] },
  ];

  const lista = (
    <Cola
      etiqueta="Cola de videos"
      ruta={RUTA}
      parametros={p}
      rotulos={["Rifa y rifador", pestana === "por_revisar" ? "Vence" : pestana === "todos" ? "Fecha" : "Decidido"]}
      total={cola.total}
      pagina={cola.pagina}
      porPagina={cola.porPagina ?? POR_PAGINA_MODERACION.A13}
      herramientas={<Herramientas ruta={RUTA} parametros={p} buscar="Video, rifa o rifador" filtros={filtros} />}
      vacia={
        <ColaSinFilas ruta={RUTA} parametros={p} filtros={filtros} ninguno="Ningún video" titulo={pestana === "por_revisar" ? "Quedaste al día" : "No hay videos en esta pestaña."} />
      }
    >
      {cola.elementos.map((f) => (
        <Fila
          key={f.id}
          href={urlCon(RUTA, p, { id: f.id, accion: undefined, filtros: undefined })}
          elegida={f.id === d?.id}
          titulo={f.rifa}
          detalle={`${f.id} · ${f.rifador}`}
          dato={cuando(f.estado === "por_revisar" ? f.vence : (f.decidido ?? f.recibido), ahora)}
          datoDetalle={conApi && (f.estado === "por_revisar" || (f.estado === "aprobado" && pestana === "aprobados")) ? <Luz revision={f.revision} /> : f.estado === "por_revisar" ? `Riesgo ${f.riesgo}` : f.estado === "aprobado" ? "Publicado" : f.estado === "retirado" ? "Retirado" : "Rechazado"}
        />
      ))}
    </Cola>
  );

  return (
    <Pagina
      titulo="Videos"
      {...(vence.startsWith("hoy") ? { marcas: <VencenHoy n={1} texto={`El primero vence ${vence}`} /> } : {})}
      descripcion={r.porRevisar > 0 ? `${r.porRevisar} por revisar · ${r.riesgoAlto} con riesgo alto · plazo de 24 horas` : "Nada por revisar · plazo de 24 horas"}
      acciones={
        <BotonEnlace icono="documento" href={con("reglas")}>
          Reglas de contenido
        </BotonEnlace>
      }
      pestanas={
        <Pestanas
          etiqueta="Estado de los videos"
          ruta={RUTA}
          parametros={p}
          actual={pestana}
          pestanas={[
            { codigo: "por_revisar", texto: "Por revisar", conteo: cola.conteos.por_revisar },
            { codigo: "aprobados", texto: "Aprobados" },
            { codigo: "rechazados", texto: "Rechazados" },
            { codigo: "todos", texto: "Todos" },
            ...(fuenteDeDatos() === "api" && tienePermiso(sesion, "fotos.decidir") ? [{ codigo: "fotos", texto: "Fotos", href: "/videos/fotos" }] : []),
            ...(tienePermiso(sesion, "descubrir.ver") ? [{ codigo: "descubrir", texto: "Orden de Descubrir", href: "/videos/descubrir" }] : []),
          ]}
        />
      }
      cola={lista}
    >
      {param(p, "filtros") === "1" ? (
        <PanelFiltros ruta={RUTA} parametros={p} filtros={filtros} resultado={`${cola.total} ${cola.total === 1 ? "video" : "videos"} con estos filtros`} />
      ) : !d ? (
        cola.total === 0 && pestana === "por_revisar" && !busqueda ? (
          <DetalleVacio titulo="Nada por revisar" texto="Te avisamos en la campana cuando llegue un video." />
        ) : (
          <DetalleVacio titulo={cola.total === 0 ? "Aquí ves cada video" : "Elige un video"} texto="Completo, con los chequeos y lo que dice." />
        )
      ) : (
        <Detalle
          titulo={d.rifa.nombre}
          referencia={`${d.id} · ${d.rifa.id} · ${d.duracion} segundos`}
          vence={{ etiqueta: VENCE[d.estado], valor: cuando(cuandoFue(d), ahora) }}
          estado={
            d.estado === "por_revisar" ? (
              <>
                {d.riesgo === "alto" ? <Etiq texto="Riesgo alto" tono="activa" /> : <EtiquetaRiesgo riesgo={d.riesgo} largo />}
                {propio ? (
                  <Etiq texto="Tuyo" tono="base" />
                ) : d.responsable ? (
                  <Etiq texto={`Lo tiene ${NOMBRE_PERSONA[d.responsable.clave]}`} tono="base" icono="candado" />
                ) : (
                  <Etiq texto="Sin asignar" tono="base" />
                )}
              </>
            ) : d.estado === "aprobado" ? (
              <Etiq texto="Publicado" tono="exito" icono="check" />
            ) : (
              <Etiq texto={d.estado === "retirado" ? "Retirado" : "Rechazado"} tono="alerta" />
            )
          }
          acciones={
            decidible ? (
              <BarraDecision
                responsable={
                  <>
                    {!d.bloqueo && <EnlaceAccion accion={d.responsable ? soltarElemento : tomarElemento} ocultos={{ id: d.id, volver }} texto={d.responsable ? "Soltar" : "Tomar"} />}
                    {!d.bloqueo && siguiente && " · "}
                    {siguiente && <EnlaceTexto href={urlCon(RUTA, p, { id: siguiente.id, accion: undefined })}>Siguiente</EnlaceTexto>}
                  </>
                }
                notas={
                  (d.bloqueo || d.aprobarBloqueado) && (
                    <Razon id="a13-razon">
                      {d.bloqueo ? `${NOMBRE_PERSONA[d.bloqueo.por]} lo revisa desde las ${hora(d.bloqueo.desde)}. Puedes verlo, pero no decidir.` : d.aprobarBloqueado && SIN_APROBAR[d.aprobarBloqueado]}
                    </Razon>
                  )
                }
              >
                {d.bloqueo ? (
                  <>
                    <BotonConCandado id="a13">Rechazar</BotonConCandado>
                    <BotonConCandado id="a13">Aprobar</BotonConCandado>
                  </>
                ) : (
                  <>
                    <BotonEnlace tono="rechazar" href={con("rechazar")} scroll={false}>
                      Rechazar
                    </BotonEnlace>
                    {d.aprobarBloqueado ? (
                      <BotonConCandado id="a13">Aprobar</BotonConCandado>
                    ) : (
                      <BotonEnlace tono={fallido ? "blanco" : "aprobar"} href={con("aprobar")} scroll={false}>
                        {fallido ? "Aprobar" : "Aprobar y publicar"}
                      </BotonEnlace>
                    )}
                  </>
                )}
              </BarraDecision>
            ) : d.estado !== "por_revisar" ? (
              <BarraDecision
                responsable={
                  d.estado === "rechazado"
                    ? "El rifador puede subir uno corregido."
                    : d.estado === "retirado"
                      ? `Ya no se ve en Descubrir.${d.decision ? ` Lo había aprobado ${NOMBRE_PERSONA[d.decision.quien]}.` : ""}`
                    : d.decision && `Lo aprobó ${NOMBRE_PERSONA[d.decision.quien]}.`
                }
              >
                {puedeRetirar && (
                  <BotonEnlace tono="rechazar" href={con("retirar")} scroll={false}>
                    Retirar
                  </BotonEnlace>
                )}
              </BarraDecision>
            ) : undefined
          }
        >
          <Reproductor key={d.id} inicio={d.marcas[0] ?? 0}>
            <SeccionDetalle>
              <div className="pn-video-lado">
                <VideoVertical
                  id={d.id}
                  duracion={d.duracion}
                  marcas={d.marcas}
                  rifador={d.rifador.nombre}
                  rifa={d.rifa.nombre}
                  datos={`${pesos(d.rifa.precio)} · ${d.rifa.estado === "en_venta" ? "juega" : "jugó"} el ${fecha(d.rifa.sorteo)}`}
                  cinco={Boolean(d.rifa.autorizacion)}
                  {...(d.archivo ? { archivo: d.archivo } : {})}
                />
                <div>
                  <h3 className="cl-h3">Chequeos</h3>
                  <ListaReglas reglas={d.chequeos.map(regla)} />
                </div>
              </div>
            </SeccionDetalle>
            <SemaforoRevision {...(d.revision ? { revision: d.revision } : {})} enlace={tienePermiso(sesion, "revision.ver")} {...(conApi ? { vacio: sinColor(d.estado === "por_revisar") } : {})} />
            {d.estado === "por_revisar" && sugerencia && (
              <SeccionDetalle>
                <Sugerencia sugerencia={sugerencia} />
              </SeccionDetalle>
            )}
            {d.retiro && (
              <SeccionDetalle titulo="Por qué se retiró">
                <p>{d.retiro.motivo ? `«${d.retiro.motivo}»` : `${d.retiro.texto}.`}</p>
                <p className="pn-tenue">
                  {d.retiro.quien ? NOMBRE_PERSONA[d.retiro.quien] : d.retiro.origen === "rifador" ? d.rifador.nombre : "El sistema"} · {fechaHora(d.retiro.cuando)}
                </p>
              </SeccionDetalle>
            )}
            {d.decision?.motivo && (
              <SeccionDetalle titulo={d.estado === "rechazado" ? "Lo que le escribimos al rifador" : "Por qué se aprobó"}>
                <p>«{d.decision.motivo.detalle}»</p>
                <p className="pn-tenue">
                  {[d.decision.motivo.codigo, ...(d.decision.motivo.otros ?? [])].map(textoMotivo).join(", ")} · {NOMBRE_PERSONA[d.decision.quien]} · {fechaHora(d.decision.cuando)}
                </p>
                {d.decision.motivo.notaInterna && <p className="pn-tenue">Nota interna: {d.decision.motivo.notaInterna}</p>}
              </SeccionDetalle>
            )}
            {premios && <SeccionPremiosVideo premios={premios} editable={corregible} href={(x) => urlCon(RUTA, p, { id: d.id, premio: undefined, producto: undefined, formato: undefined, ...x })} />}
            <SeccionDetalle titulo="Lo que dice">
              {d.transcripcionIncompleta && (
                <p className="pn-nota" role="note">
                  <Icono nombre="volumen" />
                  <span>La transcripción quedó incompleta (confianza {d.transcripcionIncompleta} %). Escucha esa parte antes de decidir.</span>
                </p>
              )}
              {d.transcripcion.length === 0 && <p>{d.transcripcionTexto ? `«${d.transcripcionTexto}»` : d.sinVoz ? "En este video no habla nadie." : "Todavía no hemos pasado a texto lo que dice."}</p>}
              <ol className="pn-dicho">
                {d.transcripcion.map((l, n) => (
                  <li key={n}>
                    <IrA segundo={l.inicio} />
                    <p>{l.trozos.map((t, i) => (t.hallazgo ? <mark key={i}>{t.texto}</mark> : <span key={i}>{t.texto}</span>))}</p>
                    {l.etiqueta && <Hallazgo etiqueta={l.etiqueta} />}
                  </li>
                ))}
              </ol>
            </SeccionDetalle>
          </Reproductor>
          {d.textoEnPantalla.length > 0 && (
            <SeccionDetalle titulo="Texto en pantalla">
              <ol className="pn-dicho pn-dicho--rango">
                {d.textoEnPantalla.map((t) => (
                  <li key={`${t.inicio}-${t.texto}`}>
                    <span>
                      {mmss(t.inicio)}–{mmss(t.fin)}
                    </span>
                    <p>{t.texto}</p>
                    {t.etiqueta && <Hallazgo etiqueta={t.etiqueta} />}
                  </li>
                ))}
              </ol>
            </SeccionDetalle>
          )}
          <Rifador d={d} />
          {d.rifador.reportesAbiertos.map((x) => (
            <SeccionDetalle key={x.reporte}>
              <p className="pn-nota" role="note">
                <Icono nombre="reportar" />
                <span>Hay un reporte abierto sobre otro video de este rifador ({x.video}).</span>
                <EnlaceTexto href={`/reportes?id=${x.reporte}`}>Ver {x.reporte}</EnlaceTexto>
              </p>
            </SeccionDetalle>
          ))}
          <SeccionDetalle>
            <Pliegue icono="boleto" titulo="La rifa" detalle={`${d.rifa.estado === "en_venta" ? "En venta" : "Fuera de venta"} · ${numero(d.rifa.vendidos)} de ${numero(d.rifa.boletos)} vendidos`}>
              <Datos
                filas={[
                  { etiqueta: "Rifa", valor: <EnlaceTexto href={`/rifas?id=${d.rifa.id}`}>{d.rifa.id}</EnlaceTexto> },
                  ...(d.rifa.autorizacion ? [{ etiqueta: "Autorización", valor: d.rifa.autorizacion }] : [{ etiqueta: "Nivel", valor: "Verificada por Clover" }]),
                  { etiqueta: "Sorteo", valor: `${NOMBRE_LOTERIA[d.rifa.loteria]} · ${fechaHora(d.rifa.sorteo)}` },
                  { etiqueta: "Boletos", valor: `${numero(d.rifa.boletos)} a ${pesos(d.rifa.precio)}` },
                  { etiqueta: "Disponibles", valor: numero(d.rifa.disponibles) },
                  ...(d.rifa.enVentaDesde ? [{ etiqueta: "En venta desde", valor: fecha(`${d.rifa.enVentaDesde}T12:00:00-05:00`) }] : []),
                  { etiqueta: "Video recibido", valor: fechaHora(d.recibido) },
                  { etiqueta: "Tamaño del video", valor: `${d.resolucion.ancho} × ${d.resolucion.alto}` },
                ]}
              />
            </Pliegue>
          </SeccionDetalle>
          <Historial
            eventos={d.historial.map((e) => ({ ...e, quien: e.actor.tipo === "usuario" ? (e.actor.id === d.rifador.id ? d.rifador.nombre : (alias[e.actor.id] ?? e.actor.id)) : nombreActor(e.actor, equipo) }))}
            hrefBitacora={`/bitacora?q=${d.id}`}
          />
        </Detalle>
      )}

      <Dialogo titulo="Lo que revisamos en un video" detalle="Un video se publica si cumple todo esto." abierto={accion === "reglas"} hrefCerrar={volver} ancho={600}>
        <dl className="pn-reglas-texto">
          {REGLAS.map(([titulo, texto]) => (
            <div key={titulo}>
              <dt>{titulo}</dt>
              <dd>
                <ConMono texto={texto} />
              </dd>
            </div>
          ))}
        </dl>
        <PieDialogo hrefCerrar={volver} cancelar="Cerrar" />
      </Dialogo>
      {d && (
        <DialogosVideoServidor
          d={d}
          premios={corregible ? premios : null}
          premio={param(p, "premio")}
          producto={param(p, "producto")}
          formato={param(p, "formato")}
          accion={accion}
          volver={volver}
          motivos={accion === "retirar" ? await listaDe(repo, token, "retiro_video") : []}
          puedeRetirar={puedeRetirar}
        />
      )}
      {d && decidible && !d.bloqueo && (
        <>
          <DialogoRechazarVideo key={`r-${d.id}`} abierto={accion === "rechazar"} hrefCerrar={volver} hrefDespues={despues} id={d.id} rifador={d.rifador.nombre} {...(d.borrador ? { borrador: d.borrador } : {})} />
          {!d.aprobarBloqueado && (
            <DialogoAprobarVideo key={`a-${d.id}`} abierto={accion === "aprobar"} hrefCerrar={volver} hrefDespues={despues} id={d.id} rifa={d.rifa.id} {...(fallido ? { chequeo: CHEQUEO[fallido.codigo] ?? fallido.texto } : {})} frenado={frenada(d.revision)} />
          )}
        </>
      )}
    </Pagina>
  );
}
