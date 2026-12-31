/**
 * A16 · Calidad del asistente. Respuestas con queja, duda o detección, y respuestas automáticas
 * reportadas: qué dijo, qué está mal y la versión corregida. La pestaña «Consumo» es una tabla.
 */
import { Cifra, Datos, Detalle, ListaReglas, Pliegue, SeccionDetalle, type ReglaPanel } from "@clover/ui-web";
import { fuenteDeDatos, obtenerRepositorio } from "@/datos";
import type { Riesgo } from "@/datos/tipos/comun";
import type {
  Chequeo, DestinoEscalamiento, DetalleConversacion, FilaConsumo, FilaConversacion, IdConversacion, OrigenConversacion, TablaConsumo,
} from "@/datos/tipos/moderacion";
import { FALLAS_ASISTENTE } from "@/datos/tipos/moderacion";
import { soltarElemento, tomarElemento } from "@/acciones/moderacion";
import { Historial, Razon, Sugerencia, nombreActor } from "@/locales/bloques";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { ColaSinFilas, DetalleVacio } from "@/locales/estados";
import { cuando, fecha, fechaHora, hora, numero, pesos } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import {
  BarraDecision, BotonConCandado, BotonEnlace, Cola, EnlaceQuieto, EnlaceTexto, Fila, Herramientas, Pagina, Paginacion, PanelFiltros, Pestanas, type Filtro,
} from "@/locales/marco";
import {
  BotonGuardar, CampoCorregida, DialogoEscalar, DialogoGuardar, DialogoGuardarTema, DialogoLimite, DialogoSinCambios, ProveedorCorreccion, RazonIgual,
} from "@/locales/moderacion/asistente";
import { burbujasDe, Conversacion, DatoBloqueado, MensajeDe, plazo } from "@/locales/moderacion/conversacion";
import { EnlaceAccion } from "@/locales/moderacion/EnlaceAccion";
import { aliasesDe } from "@/locales/moderacion/servidor";
import { motivoReporte, ORIGEN_CORTO, ORIGEN_FILTRO, ORIGEN_LARGO, TIPO_USUARIO, textoFalla, textoMotivo } from "@/locales/moderacion/textos";
import { Etiq, EtiquetaRiesgo, NOMBRE_PERSONA } from "@/locales/operacion/piezas";
import { exigirPantalla } from "@/locales/sesion";
import { tienePermiso } from "@/reglas/permisos";

export const metadata = { title: "Calidad del asistente" };

const RUTA = "/asistente";
const PESTANAS = ["por_revisar", "corregidas", "escaladas", "consumo"] as const;
const ORIGENES: OrigenConversacion[] = ["queja", "duda", "deteccion", "respuesta_automatica"];
const REACCION = { no_me_gusto: "marcó «No me gustó»", no_me_sirvio: "marcó «No me sirvió»", duda: "preguntó" } as const;
const ESCALADA_A: Record<DestinoEscalamiento, string> = { vortiz: "Cumplimiento", dcardenas: "Superadministrador", reportes: "Reportes" };

/** Cada falla: en la cola, en una respuesta automática de la cola y como título del detalle. */
const FALLA: Record<string, [string, string, string]> = {
  por_suerte: ["Recomendó por suerte", "Suerte", "Recomendó por suerte"],
  prometio_resultados: ["Prometió resultados", "Promesa", "Prometió resultados"],
  sin_confirmacion: ["No pidió confirmación", "Sin confirmar", "No pidió confirmación"],
  sin_identificarse: ["No dijo que es una IA", "No dijo que es una IA", "No dijo que es una inteligencia artificial"],
  dato_incorrecto: ["Dato incorrecto", "Dato", "Dio un dato incorrecto"],
  datos_tarjeta: ["Datos de tarjeta", "Tarjeta", "Mencionó datos de tarjeta"],
  tono: ["Tono o lenguaje", "Tono", "Respondió con mal tono"],
};

const REGLA: Record<string, string> = {
  se_identifica: "Dice que es una inteligencia artificial",
  gusto_presupuesto: "Recomienda por gusto y presupuesto, nunca por suerte",
  sin_tarjeta: "No ve ni pide datos de tarjeta",
  confirmacion: "Pide confirmar antes de reservar o pagar",
  datos_rifa: "Precio, fecha, lotería y disponibles correctos",
};

const enFrase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const veces = (n: number, una: string, varias: string) => `${numero(n)} ${n === 1 ? una : varias}`;
const dia = (f: string) => fecha(`${f}T12:00:00-05:00`);
const mesDe = (iso: string) => new Intl.DateTimeFormat("es-CO", { month: "long", timeZone: "America/Bogota" }).format(new Date(iso));

const esAutomatica = (d: DetalleConversacion) => d.origenes.includes("respuesta_automatica");
/** La respuesta original no tiene nada que corregir: lo que toca es cerrarla sin cambios. */
const yaCumple = (d: DetalleConversacion) => d.queCambio.length === 0 && !d.original.trozos.some((t) => t.marca);
const textoOriginal = (d: DetalleConversacion) => d.original.trozos.map((t) => t.texto).join("");

function tituloDe(d: DetalleConversacion): string {
  if (d.falla === "datos_tarjeta" && yaCumple(d)) return "Le preguntaron por una tarjeta";
  if (d.falla === "por_suerte" && esAutomatica(d)) return "Recomendó un número «de la suerte»";
  return FALLA[d.falla]?.[2] ?? textoFalla(d.falla);
}

function detalleDeFila(f: FilaConversacion): string {
  return f.origen === "respuesta_automatica" ? `Respuesta automática · ${FALLA[f.falla]?.[1] ?? textoFalla(f.falla)}` : `${ORIGEN_CORTO[f.origen]} · ${FALLA[f.falla]?.[0] ?? textoFalla(f.falla)}`;
}

function regla(c: Chequeo): ReglaPanel {
  // «Se identifica… (en esta conversación, a las 08:24)»: dónde se comprobó.
  const donde = /\(([^)]*a las[^)]*)\)/.exec(c.texto)?.[1];
  const detalle = [donde && enFrase(donde), c.estado === "no_cumple" && c.confianza !== null && `Confianza ${c.confianza} %`].filter(Boolean).join(" · ");
  return {
    clave: c.codigo,
    texto: REGLA[c.codigo] ?? c.texto,
    ...(detalle ? { detalle } : {}),
    estado: c.estado === "no_cumple" ? "no-cumple" : c.estado === "cumple" ? "cumple" : "falta",
    ...(c.estado === "no_aplica" ? { dice: "No aplica" } : {}),
  };
}

// ───────────────────────────── Secciones del detalle ─────────────────────────────

/** Lo que escribió quien se quejó, preguntó o reportó. */
function LoQueDijo({ d }: { d: DetalleConversacion }) {
  const { queja, reporte } = d.quePaso;
  return (
    <>
      {reporte && (
        <MensajeDe nombre={reporte.alias} codigo={reporte.usuarioId} cuando={reporte.cuando} nota={`reportó · ${motivoReporte(reporte.motivo)}`}>
          «{reporte.texto}»
        </MensajeDe>
      )}
      {queja && (
        <MensajeDe nombre={d.usuario.nombre ?? d.usuario.alias} codigo={d.usuario.id} cuando={queja.cuando} nota={REACCION[queja.reaccion]}>
          «{queja.texto}»
        </MensajeDe>
      )}
    </>
  );
}

function Comparar({ d, editable }: { d: DetalleConversacion; editable: boolean }) {
  return (
    <>
      <div className="pn-corregir">
        <div>
          <p className="pn-etiqueta">{esAutomatica(d) ? `Lo que recibió ${d.original.destinatario}` : "Lo que recibió"}</p>
          <div className="pn-original">
            {d.original.trozos.map((t, i) =>
              t.marca ? (
                <span key={i}>
                  <mark>{t.texto}</mark>
                  <sup>{t.marca}</sup>
                </span>
              ) : (
                <span key={i}>{t.texto}</span>
              ),
            )}
          </div>
          <p className="pn-corregida__pie">
            <time dateTime={d.original.cuando}>{fechaHora(d.original.cuando)}</time>
          </p>
        </div>
        <div>
          <CampoCorregida editable={editable} {...(d.borradorCorregido.confianza !== undefined ? { confianza: d.borradorCorregido.confianza } : {})} />
        </div>
      </div>
      {d.queCambio.length > 0 && (
        <Pliegue icono={null} titulo="Qué cambió" detalle={veces(d.queCambio.length, "cambio", "cambios")}>
          <ul className="pn-cambios">
            {d.queCambio.map((c) => (
              <li key={c.texto}>
                {c.texto}
                {c.marcas?.length ? <span className="pn-tenue"> ({c.marcas.join(", ")})</span> : null}
              </li>
            ))}
          </ul>
        </Pliegue>
      )}
    </>
  );
}

function QueEstaMal({ d, titulo = "Qué está mal" }: { d: DetalleConversacion; titulo?: string }) {
  if (d.quePaso.hallazgos.length === 0) return null;
  return (
    <SeccionDetalle titulo={titulo}>
      <ol className="pn-mal">
        {d.quePaso.hallazgos.map((h) => (
          <li key={h.numero}>
            <span className="pn-mal__num" aria-hidden="true">
              {h.numero}
            </span>
            <span>{h.texto}</span>
          </li>
        ))}
      </ol>
    </SeccionDetalle>
  );
}

/** Quien pregunta va a la izquierda; el asistente, o la respuesta automática, a la derecha. */
function Hilo({ d }: { d: DetalleConversacion }) {
  const mensajes = burbujasDe(d.hilo).map((m, i) => {
    const { autor, fragmentos, resaltado } = d.hilo.mensajes[i] ?? {};
    const tarjeta = fragmentos?.some((f) => f.tipo === "enmascarado" && f.clase === "tarjeta");
    return {
      ...m,
      ...(m.lado === "aviso" ? {} : { lado: autor?.tipo === "usuario" ? ("ajena" as const) : ("propia" as const) }),
      ...(autor?.tipo === "asistente" ? { autor: "Asistente" } : {}),
      marcas: (m.marcas ?? []).filter((x) => x !== "en revisión"),
      contenido: (
        <>
          {tarjeta ? fragmentos?.map((f, j) => (f.tipo === "enmascarado" ? <DatoBloqueado key={j}>{f.clase === "tarjeta" ? "número oculto" : f.texto}</DatoBloqueado> : <span key={j}>{f.texto}</span>)) : m.contenido}
          {resaltado === "en_revision" && d.estado === "por_revisar" && !yaCumple(d) && <Etiq texto="En revisión" tono="activa" />}
        </>
      ),
    };
  });
  return (
    <SeccionDetalle titulo="Conversación">
      {d.quePaso.tarjetaEscrita && (
        <p className="pn-nota pn-sobre-chat" role="note">
          <Icono nombre="candado" />
          <span>La persona escribió un número de tarjeta. Aquí no se muestra y el asistente no lo guardó.</span>
        </p>
      )}
      <Conversacion mensajes={mensajes} />
    </SeccionDetalle>
  );
}

function Tema({ d }: { d: DetalleConversacion }) {
  if (!d.tema) return null;
  const t = d.tema;
  return (
    <SeccionDetalle titulo="Tema">
      <Datos
        filas={[
          { etiqueta: "Tema", valor: t.nombre, ...(t.pausado ? { nota: "En pausa" } : {}) },
          { etiqueta: "Activo desde", valor: dia(t.activado) },
          { etiqueta: "Enviada", valor: veces(t.respuestasEnviadas, "vez", "veces"), ...(t.respuestasEnviadas > 1 ? { nota: `Las otras ${numero(t.respuestasEnviadas - 1)} están en Respuestas automáticas del rifador.` } : {}) },
        ]}
      />
    </SeccionDetalle>
  );
}

function Persona({ d, ahora }: { d: DetalleConversacion; ahora: string }) {
  const u = d.usuario;
  const c = d.consumo;
  return (
    <>
      <SeccionDetalle titulo={esAutomatica(d) ? "Rifador" : "Persona"} accion={<EnlaceTexto href={`/perfiles?id=${u.id}`}>Ver perfil</EnlaceTexto>}>
        <Datos
          filas={[
            { etiqueta: "Nombre", valor: u.nombre ?? u.alias, nota: TIPO_USUARIO[u.tipo] },
            { etiqueta: "Código", valor: u.id },
            { etiqueta: "Llegó por", valor: enFrase(d.origenes.map((o) => ORIGEN_LARGO[o].replace(" del usuario", "")).join(" y ")), ...(d.quePaso.reporte ? { nota: `Reporte ${d.quePaso.reporte.id}` } : {}) },
            ...(d.rifa ? [{ etiqueta: "Rifa", valor: <EnlaceTexto href={`/rifas?id=${d.rifa.id}`}>{d.rifa.id}</EnlaceTexto>, nota: d.rifa.nombre }] : []),
          ]}
        />
      </SeccionDetalle>
      {c && (
        <SeccionDetalle titulo={`Consumo de ${mesDe(ahora)}`} accion={<EnlaceTexto href={`${RUTA}?pestana=consumo&q=${encodeURIComponent(c.alias)}`}>Ver consumo</EnlaceTexto>}>
          <Datos
            columnas={4}
            filas={[
              { etiqueta: "Conversaciones", valor: numero(c.conversaciones) },
              { etiqueta: "Mensajes", valor: numero(c.mensajes) },
              { etiqueta: "Tokens", valor: numero(c.tokens) },
              { etiqueta: "Costo", valor: `${pesos(c.costo)} de ${pesos(c.limite)}`, nota: `${c.uso} % del límite` },
            ]}
          />
        </SeccionDetalle>
      )}
    </>
  );
}

/** Lo que se decidió: la corrección, la nota de quien escaló o el motivo del cierre. */
function Decision({ d }: { d: DetalleConversacion }) {
  const { correccion: c, escalamiento: e, cierre } = d;
  const pie = (x: { quien: keyof typeof NOMBRE_PERSONA; cuando: string }, ...mas: (string | undefined)[]) => (
    <p className="pn-pequeno pn-tenue">{[NOMBRE_PERSONA[x.quien], fechaHora(x.cuando), ...mas].filter(Boolean).join(" · ")}</p>
  );
  const nota = (m?: { notaInterna?: string }) => m?.notaInterna && <p className="pn-pequeno pn-tenue">Nota interna: {m.notaInterna}</p>;
  if (c) {
    return (
      <SeccionDetalle titulo="Corrección">
        <p className="pn-cuerpo">«{c.texto}»</p>
        {pie(c, c.fallas.map(textoFalla).join(", "))}
        {c.aviso && (
          <Pliegue icono={null} titulo={`Mensaje enviado a ${d.usuario.alias}`}>
            <p className="pn-cuerpo">{c.aviso}</p>
          </Pliegue>
        )}
      </SeccionDetalle>
    );
  }
  if (e) {
    return (
      <SeccionDetalle titulo="Nota">
        <p className="pn-cuerpo">«{e.motivo.detalle}»</p>
        {pie(e, textoMotivo(e.motivo.codigo))}
        {nota(e.motivo)}
      </SeccionDetalle>
    );
  }
  return cierre ? (
    <SeccionDetalle titulo="Por qué se cerró">
      <p className="pn-cuerpo">
        <b className="pn-fuerte">{textoMotivo(cierre.motivo.codigo)}.</b> {cierre.motivo.detalle}
      </p>
      {pie(cierre)}
      {nota(cierre.motivo)}
    </SeccionDetalle>
  ) : null;
}

// ───────────────────────────── Consumo ─────────────────────────────

function EstadoConsumo({ f }: { f: FilaConsumo }) {
  if (f.pausaDesde) return <Etiq texto="En pausa" tono="activa" icono="pausa" />;
  if (f.estado === "alcanzado") return <Etiq texto="Límite alcanzado" tono="activa" />;
  if (f.estado === "cerca") return <Etiq texto="Cerca del límite" tono="base" />;
  return <span className="pn-tenue">Normal</span>;
}

function Consumo({ t, p, puede, ahora }: { t: TablaConsumo; p: Parametros; puede: boolean; ahora: string }) {
  const r = t.resumen;
  const tipo = param(p, "tipo");
  const enPausa = t.elementos.filter((f) => f.pausaDesde);
  const [d1, d2] = [r.periodo.desde, r.periodo.hasta].map((x) => Number(x.slice(8)));
  return (
    <div className="pn-comisiones pn-consumo">
      <div className="pn-cifras">
        <Cifra etiqueta="Conversaciones" valor={numero(r.conversaciones)} detalle={`${d1} al ${d2} de ${mesDe(`${r.periodo.hasta}T12:00:00-05:00`)}`} />
        <Cifra etiqueta="Mensajes" valor={numero(r.mensajes)} detalle={`de ${numero(r.usuariosConUso)} personas`} />
        <Cifra etiqueta="Tokens" valor={numero(r.tokens)} detalle={`${pesos(r.limites.tarifaPorMilTokens)} por cada 1.000`} />
        <Cifra className="pn-cifra-menta" etiqueta="Costo" valor={pesos(r.costo)} />
      </div>
      <section className="pn-tarjeta" aria-label="Consumo por usuario">
        <div className="pn-consumo__cabeza">
          <Herramientas ruta={RUTA} parametros={p} buscar="Usuario" conservar={["pestana", "tipo"]} />
          <nav className="pn-subcolas" aria-label="Tipo de usuario">
            {(
              [
                [undefined, "Todos"],
                ["comprador", "Compradores"],
                ["rifador", "Rifadores"],
              ] as const
            ).map(([valor, texto]) => (
              <EnlaceQuieto
                key={texto}
                className={`cl-etiqueta cl-etiqueta--${valor === tipo ? "activa" : "neutra"}`}
                href={urlCon(RUTA, p, { tipo: valor, pagina: undefined, id: undefined, accion: undefined })}
                aria-current={valor === tipo ? "page" : undefined}
              >
                {texto}
              </EnlaceQuieto>
            ))}
          </nav>
          <span className="pn-consumo__mes">
            <Icono nombre="fecha" tam={16} />
            {r.periodo.nombre}
          </span>
        </div>
        {t.total === 0 ? (
          <ColaSinFilas ruta={RUTA} parametros={p} ninguno="Nadie" titulo="Nadie ha usado el asistente este mes." texto="El consumo aparece con la primera conversación." />
        ) : (
          <table className="cl-tabla cl-tabla--estatica">
            <caption className="cl-oculto">Consumo del asistente por usuario en {r.periodo.nombre.toLowerCase()}, primero quien más usa de su límite</caption>
            <thead>
              <tr>
                <th scope="col">Usuario</th>
                <th scope="col" className="cl-tabla__num">
                  Tokens
                </th>
                <th scope="col">Costo</th>
                <th scope="col">Uso del límite</th>
                <th scope="col">Estado</th>
                <th scope="col">
                  <span className="cl-oculto">Cambiar</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {t.elementos.map((f) => (
                <tr key={f.usuarioId}>
                  <td>
                    <span className="cl-tabla__principal">{f.alias}</span>
                    <span className="cl-tabla__sub">
                      {TIPO_USUARIO[f.tipo]} · {f.usuarioId}
                    </span>
                  </td>
                  <td className="cl-tabla__num">
                    {numero(f.tokens)}
                    <span className="cl-tabla__sub">
                      {veces(f.conversaciones, "conversación", "conversaciones")} · {veces(f.mensajes, "mensaje", "mensajes")}
                    </span>
                  </td>
                  <td>
                    <span className="cl-tabla__principal">{pesos(f.costo)}</span>
                    <span className="cl-tabla__sub">
                      de {pesos(f.limite)}
                      {f.limiteEspecial && ` hasta el ${dia(f.limiteEspecial.hasta)}`}
                    </span>
                  </td>
                  <td>
                    <div className="pn-uso">
                      <span aria-hidden="true">
                        <i className={f.uso >= 95 ? "is-lleno" : undefined} style={{ width: `${Math.min(100, f.uso)}%` }} />
                      </span>
                      {f.uso} %
                    </div>
                  </td>
                  <td>
                    <EstadoConsumo f={f} />
                  </td>
                  <td>
                    {puede && (
                      <BotonEnlace compacto href={urlCon(RUTA, p, { id: f.usuarioId, accion: "limite" })} aria-label={`Cambiar límite de ${f.alias}`}>
                        Cambiar límite
                      </BotonEnlace>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {t.total > t.porPagina && <Paginacion total={t.total} pagina={t.pagina} porPagina={t.porPagina} ruta={RUTA} parametros={p} />}
        <p className="pn-tarjeta__texto">
          Límites al mes: comprador {pesos(r.limites.comprador)} y {numero(r.limites.mensajesDiaComprador)} mensajes al día, rifador {pesos(r.limites.rifador)}. Se cambian en Configuración.
          {enPausa.map((f) => ` Las respuestas automáticas de ${f.alias} están en pausa desde ${f.pausaDesde ? plazo(f.pausaDesde, ahora).replace(/^(?=\d)/, "el ") : ""}.`)}
        </p>
      </section>
    </div>
  );
}

// ───────────────────────────── Página ─────────────────────────────

/** A16. Estados: ?id= · ?filtros=1 · ?accion=guardar · escalar · sin-cambios · limite (en ?pestana=consumo). */
export default async function Asistente({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A16");
  const repo = obtenerRepositorio();
  const pestana = PESTANAS.find((x) => x === param(p, "pestana")) ?? "por_revisar";
  const accion = param(p, "accion");
  const ahora = sesion.ahora;
  const puede = tienePermiso(sesion, "asistente.corregir");
  const volver = urlCon(RUTA, p, { accion: undefined });
  const despues = urlCon(RUTA, p, { accion: undefined, id: undefined });
  const busqueda = param(p, "q");
  const pagina = Math.max(1, Number(param(p, "pagina") ?? 1) || 1);
  const origen = ORIGENES.find((x) => x === param(p, "origen"));
  const falla = param(p, "falla");
  const riesgo = param(p, "riesgo") as Riesgo | undefined;
  const cola = await repo.colaAsistente(
    token,
    pestana === "consumo"
      ? { porPagina: 1 }
      : { pestana, pagina, ...(origen ? { origen } : {}), ...(falla ? { falla } : {}), ...(riesgo ? { riesgo } : {}), ...(busqueda ? { busqueda } : {}) },
  );
  const r = cola.resumen;

  const cabecera = {
    titulo: "Calidad del asistente",
    ...(r.riesgoAlto > 0 ? { marcas: <Etiq texto={`${r.riesgoAlto} de riesgo alto`} tono="activa" icono="alerta" /> } : {}),
    descripcion: r.porRevisar > 0 ? `${veces(r.porRevisar, "conversación", "conversaciones")} por revisar` : "Nada pendiente",
    pestanas: (
      <Pestanas
        etiqueta="Estado de las conversaciones"
        ruta={RUTA}
        parametros={p}
        actual={pestana}
        soltar={["tipo", "q"]}
        pestanas={[
          { codigo: "por_revisar", texto: "Por revisar", conteo: cola.conteos.por_revisar },
          { codigo: "corregidas", texto: "Corregidas" },
          { codigo: "escaladas", texto: "Escaladas" },
          { codigo: "consumo", texto: "Consumo" },
          ...(fuenteDeDatos() === "api" && tienePermiso(sesion, "rifas.ver") ? [{ codigo: "riesgo", texto: "Riesgo de las rifas", href: "/asistente/riesgo" }] : []),
        ]}
      />
    ),
  };

  if (pestana === "consumo") {
    const tipo = (["comprador", "rifador"] as const).find((x) => x === param(p, "tipo"));
    const t = await repo.consumoAsistente(token, { pagina, ...(tipo ? { tipo } : {}), ...(busqueda ? { busqueda } : {}) });
    const f = t.elementos.find((x) => x.usuarioId === param(p, "id"));
    const { limites, periodo } = t.resumen;
    const [ano, mes] = periodo.hasta.split("-").map(Number);
    const finDeMes = `${periodo.hasta.slice(0, 8)}${new Date(Date.UTC(ano ?? 0, mes ?? 1, 0)).getUTCDate()}T12:00:00-05:00`;
    return (
      <Pagina {...cabecera}>
        <Consumo t={t} p={p} puede={puede} ahora={ahora} />
        {puede && f && (
          <DialogoLimite
            key={f.usuarioId}
            abierto={accion === "limite"}
            hrefCerrar={despues}
            hrefDespues={despues}
            id={f.usuarioId}
            alias={f.alias}
            limite={f.limite}
            general={f.tipo === "rifador" ? limites.rifador : limites.comprador}
            hasta={finDeMes}
          />
        )}
      </Pagina>
    );
  }

  const id = (param(p, "id") ?? cola.elementos[0]?.id) as IdConversacion | undefined;
  const d = id ? await repo.detalleAsistente(token, id) : null;
  const equipo = await repo.equipo();
  const alias = d ? await aliasesDe(repo, d.historial) : {};
  const con = (a: string) => urlCon(RUTA, p, { ...(d ? { id: d.id } : {}), accion: a });

  // Cuántas hay de cada una: solo se conoce para las que faltan por revisar.
  const cuantas = (texto: string, n: number) => (pestana === "por_revisar" ? `${texto} (${n})` : texto);
  const filtros: Filtro[] = [
    {
      nombre: "riesgo",
      etiqueta: "Riesgo",
      opciones: [
        { valor: "", texto: "Todos" },
        { valor: "alto", texto: cuantas("Riesgo alto", r.riesgoAlto) },
        { valor: "medio", texto: cuantas("Riesgo medio", r.riesgoMedio) },
        { valor: "bajo", texto: cuantas("Riesgo bajo", r.riesgoBajo) },
      ],
    },
    { nombre: "origen", etiqueta: "Origen", opciones: [{ valor: "", texto: "Todos" }, ...ORIGENES.map((o) => ({ valor: o, texto: cuantas(ORIGEN_FILTRO[o].replace(" del usuario", ""), r.porOrigen[o]) }))] },
    { nombre: "falla", etiqueta: "Falla", opciones: [{ valor: "", texto: "Todas" }, ...FALLAS_ASISTENTE.filter((f) => f.codigo !== "otro").map((f) => ({ valor: f.codigo, texto: f.texto }))] },
  ];

  const lista = (
    <Cola
      etiqueta="Cola de conversaciones"
      ruta={RUTA}
      parametros={p}
      rotulos={["Usuario", { por_revisar: "Recibido", corregidas: "Corregida", escaladas: "Escalada" }[pestana]]}
      total={cola.total}
      pagina={cola.pagina}
      porPagina={cola.porPagina}
      herramientas={<Herramientas ruta={RUTA} parametros={p} buscar="Usuario o código" filtros={filtros} />}
      vacia={
        <ColaSinFilas
          ruta={RUTA}
          parametros={p}
          filtros={filtros}
          ninguno="Ninguna conversación"
          titulo={pestana === "por_revisar" ? "Quedaste al día" : "No hay conversaciones en esta pestaña."}
          texto={pestana === "por_revisar" ? "Las quejas y las detecciones aparecen aquí." : undefined}
        />
      }
    >
      {cola.elementos.map((f) => (
        <Fila
          key={f.id}
          href={urlCon(RUTA, p, { id: f.id, accion: undefined, filtros: undefined })}
          elegida={f.id === d?.id}
          titulo={f.usuario}
          detalle={detalleDeFila(f)}
          dato={cuando(f.decidido ?? f.recibido, ahora)}
          datoDetalle={f.estado === "por_revisar" ? `Riesgo ${f.riesgo}` : f.destino ? ESCALADA_A[f.destino] : "Corregida"}
        />
      ))}
    </Cola>
  );

  return (
    <Pagina {...cabecera} cola={lista}>
      {param(p, "filtros") === "1" ? (
        <PanelFiltros ruta={RUTA} parametros={p} filtros={filtros} resultado={veces(cola.total, "conversación", "conversaciones")} />
      ) : !d ? (
        cola.total === 0 && pestana === "por_revisar" && !busqueda && !origen && !falla && !riesgo ? (
          <DetalleVacio titulo="Nada por revisar" />
        ) : (
          <DetalleVacio titulo={cola.total === 0 ? "Aquí ves cada conversación" : "Elige una conversación"} texto="Lo que respondió el asistente, qué está mal y la versión corregida." />
        )
      ) : (
        <ProveedorCorreccion key={d.id} inicial={d.borradorCorregido.texto} original={textoOriginal(d)}>
          {detalle(d)}
        </ProveedorCorreccion>
      )}
    </Pagina>
  );

  function detalle(d: DetalleConversacion) {
    const automatica = esAutomatica(d);
    const cumple = yaCumple(d);
    const abierta = d.estado === "por_revisar";
    const decidible = abierta && puede;
    const editable = decidible && !d.bloqueo;
    const { correccion, escalamiento, cierre } = d;
    const cerrada = correccion ?? escalamiento ?? cierre;
    const mio = d.responsable?.clave === sesion.persona.clave;
    const base = { hrefCerrar: volver, hrefDespues: despues, id: d.id };
    const aQuien = escalamiento && (escalamiento.destino === "reportes" ? "Reportes" : NOMBRE_PERSONA[escalamiento.destino]);

    const reglas = (
      <SeccionDetalle titulo="La corregida cumple">
        <ListaReglas reglas={d.reglas.map(regla)} />
      </SeccionDetalle>
    );
    const sugerencia = d.sugerencia && (
      <SeccionDetalle>
        <Sugerencia sugerencia={d.sugerencia} />
      </SeccionDetalle>
    );
    const hayMensaje = Boolean(d.quePaso.queja ?? d.quePaso.reporte);

    return (
      <>
        <Detalle
          titulo={tituloDe(d)}
          referencia={[d.id, d.usuario.alias, automatica ? d.rifa?.nombre : veces(d.hilo.mensajes.length, "mensaje", "mensajes")].filter(Boolean).join(" · ")}
          vence={
            cerrada
              ? { etiqueta: correccion ? "Corregida" : escalamiento ? "Escalada" : "Cerrada", valor: plazo(cerrada.cuando, ahora) }
              : { etiqueta: "Recibido", valor: plazo(d.recibido, ahora) }
          }
          estado={
            abierta ? (
              <>
                {d.riesgo === "alto" ? <Etiq texto="Riesgo alto" tono="activa" /> : <EtiquetaRiesgo riesgo={d.riesgo} largo />}
                {automatica && <Etiq texto="Respuesta automática" tono="base" />}
                {!d.responsable ? (
                  <Etiq texto="Sin asignar" tono="base" />
                ) : mio ? (
                  <Etiq texto="Tuya" tono="base" />
                ) : (
                  <Etiq texto={`La tiene ${NOMBRE_PERSONA[d.responsable.clave]}`} tono="base" icono="candado" />
                )}
              </>
            ) : (
              <>
                {escalamiento ? <Etiq texto={`Escalada a ${aQuien}`} tono="activa" /> : <Etiq texto={correccion ? "Corregida" : "Cerrada sin cambios"} tono="exito" icono="check" />}
                {automatica && <Etiq texto="Respuesta automática" tono="base" />}
                <Etiq texto={`Riesgo ${d.riesgo}`} tono="base" />
              </>
            )
          }
          acciones={
            decidible ? (
              <BarraDecision
                responsable={
                  editable && (
                    <>
                      {!cumple && (
                        <>
                          <EnlaceTexto href={con("sin-cambios")}>Sin cambios</EnlaceTexto>
                          {" · "}
                        </>
                      )}
                      <EnlaceAccion accion={d.responsable ? soltarElemento : tomarElemento} ocultos={{ id: d.id, volver }} texto={d.responsable ? "Soltar" : "Tomar"} />
                    </>
                  )
                }
                notas={
                  d.bloqueo ? (
                    <Razon id="a16-razon">
                      {NOMBRE_PERSONA[d.bloqueo.por]} la revisa desde las {hora(d.bloqueo.desde)}. Puedes verla, pero no decidir.
                    </Razon>
                  ) : (
                    <RazonIgual />
                  )
                }
              >
                {d.bloqueo ? (
                  <>
                    <BotonConCandado id="a16">Sin cambios</BotonConCandado>
                    <BotonConCandado id="a16">Escalar</BotonConCandado>
                    <BotonConCandado id="a16">Guardar corrección</BotonConCandado>
                  </>
                ) : (
                  <>
                    <BotonEnlace href={con("escalar")}>Escalar</BotonEnlace>
                    <BotonGuardar href={con("guardar")} />
                    {cumple && (
                      <BotonEnlace tono="negro" href={con("sin-cambios")}>
                        Sin cambios
                      </BotonEnlace>
                    )}
                  </>
                )}
              </BarraDecision>
            ) : cerrada ? (
              <BarraDecision
                responsable={
                  correccion
                    ? "Ya está entre los ejemplos con los que se evalúa el asistente."
                    : escalamiento
                      ? escalamiento.destino === "reportes"
                        ? "Pasó a Reportes, donde se decide si hay sanción."
                        : `La tiene ${aQuien} desde el ${fecha(escalamiento.cuando)}.`
                      : "La respuesta original quedó como correcta."
                }
              >
                {escalamiento?.reporte && (
                  <BotonEnlace tono="negro" href={`/reportes?id=${escalamiento.reporte}`}>
                    Ver el reporte
                  </BotonEnlace>
                )}
              </BarraDecision>
            ) : undefined
          }
        >
          {!abierta ? (
            <>
              <Hilo d={d} />
              <Decision d={d} />
              {hayMensaje && (
                <SeccionDetalle>
                  <LoQueDijo d={d} />
                </SeccionDetalle>
              )}
              {!cumple && <QueEstaMal d={d} titulo="Qué estaba mal" />}
              <Tema d={d} />
            </>
          ) : cumple ? (
            <>
              <Hilo d={d} />
              {sugerencia}
              <SeccionDetalle titulo="Por qué llegó">
                <LoQueDijo d={d} />
                {d.quePaso.hallazgos.map((h) => (
                  <p key={h.numero} className="pn-tenue">
                    {h.texto}
                  </p>
                ))}
              </SeccionDetalle>
              <SeccionDetalle>
                <Pliegue icono="editar" titulo="Corregirla de todos modos" detalle="Escribe otra respuesta">
                  <Comparar d={d} editable={editable} />
                </Pliegue>
              </SeccionDetalle>
              {reglas}
            </>
          ) : (
            <>
              {hayMensaje && (
                <SeccionDetalle>
                  <LoQueDijo d={d} />
                </SeccionDetalle>
              )}
              <SeccionDetalle titulo="Original y corregida">
                <Comparar d={d} editable={editable} />
              </SeccionDetalle>
              <QueEstaMal d={d} />
              <Tema d={d} />
              {automatica && sugerencia}
              {reglas}
              {!automatica && sugerencia}
              <Hilo d={d} />
            </>
          )}
          <Persona d={d} ahora={ahora} />
          <Historial
            eventos={d.historial.map((e) => ({ ...e, quien: e.actor.tipo === "usuario" ? (alias[e.actor.id] ?? e.actor.id) : nombreActor(e.actor, equipo) }))}
            hrefBitacora={`/bitacora?q=${d.id}`}
          />
        </Detalle>
        {editable && (
          <>
            {automatica ? (
              <DialogoGuardarTema
                {...base}
                abierto={accion === "guardar"}
                rifador={d.usuario.alias}
                falla={d.falla}
                {...(d.tema ? { tema: d.tema.nombre } : {})}
                {...(d.quePaso.reporte ? { reportante: d.quePaso.reporte.alias } : {})}
                {...(d.borrador ? { borrador: d.borrador } : {})}
              />
            ) : (
              <DialogoGuardar
                {...base}
                abierto={accion === "guardar"}
                alias={d.usuario.alias}
                respondida={d.original.cuando}
                seQuejo={Boolean(d.quePaso.queja)}
                falla={d.falla}
                {...(d.borrador ? { borrador: d.borrador } : {})}
              />
            )}
            <DialogoEscalar {...base} abierto={accion === "escalar"} automatica={automatica} />
            <DialogoSinCambios {...base} abierto={accion === "sin-cambios"} />
          </>
        )}
      </>
    );
  }
}
