/**
 * Piezas de A13–A16 sin estado (sirven en servidor y cliente). El marcado es el
 * del diseño aprobado (diseno/panel/fuente/A13…A16*.html), con las clases cl-,
 * px- y px-g3-.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import type { Actor, EventoHistorial, Persona, Riesgo } from "@/datos/tipos/comun";
import type {
  BloqueoRevision, Chequeo, FichaGrupo, FichaUsuarioModeracion, FragmentoMensaje, Hilo, MensajeHilo, Responsable,
  ResumenSancion, SugerenciaModeracion,
} from "@/datos/tipos/moderacion";
import { urlCon, type Parametros } from "../cola";
import { fecha, fechaHora, hora, numero } from "../formato";
import { Icono, type NombreIcono } from "../Icono";
import { RIESGO_CORTO, RIESGO_LARGO, TIPO_USUARIO, motivoSancion, nombreSancion } from "./textos";

// ───────────────────────────── Texto con cifras en Mono ─────────────────────────────

const PATRON_MONO =
  /(\$ ?\d{1,3}(?:\.\d{3})+|\$ ?\d+|\b(?:RF|US|VD|RP|SN|AP|AS|GR|CS|MV)-\d{4,6}\b|\b\d{2}\/\d{2}\/\d{4}(?: \d{2}:\d{2})?|\b\d{2}:\d{2}(?:–\d{2}:\d{2})?\b|N\.º \d+)/g;
const PATRON_NUMEROS = /(\b\d{2,}\b)/g;

/** Envuelve en Mono montos, ids, fechas y horas (y, con `numeros`, cifras de dos o más dígitos). */
export function conMono(texto: string, numeros = false): ReactNode[] {
  const partes = texto.split(PATRON_MONO);
  const salida: ReactNode[] = [];
  partes.forEach((p, i) => {
    if (!p) return;
    if (i % 2 === 1) salida.push(<span key={`m${i}`} className="cl-mono">{p}</span>);
    else if (numeros) {
      p.split(PATRON_NUMEROS).forEach((q, j) => {
        if (!q) return;
        salida.push(j % 2 === 1 ? <span key={`n${i}-${j}`} className="cl-mono">{q}</span> : q);
      });
    } else salida.push(p);
  });
  return salida;
}

// ───────────────────────────── Etiquetas ─────────────────────────────

const TONO_RIESGO: Record<Riesgo, string> = { alto: "alerta", medio: "pendiente", bajo: "neutra" };

/** «Alto» en la cola, «Riesgo alto» en el detalle. Riesgo alto lleva ícono: no depende solo del color. */
export function EtiquetaRiesgo({ riesgo, larga = false }: { riesgo: Riesgo; larga?: boolean }) {
  return (
    <span className={`cl-etiqueta cl-etiqueta--${TONO_RIESGO[riesgo]}`}>
      {riesgo === "alto" && <Icono nombre="alerta" tam={16} />}
      {larga ? RIESGO_LARGO[riesgo] : RIESGO_CORTO[riesgo]}
    </span>
  );
}

export function EtiquetaG3({ texto, tono = "pendiente", icono }: { texto: string; tono?: string; icono?: NombreIcono }) {
  return (
    <span className={`cl-etiqueta cl-etiqueta--${tono}`}>
      {icono && <Icono nombre={icono} tam={16} />}
      {texto}
    </span>
  );
}

// ───────────────────────────── Cabecera de la cola ─────────────────────────────

export function CabeceraG3({ titulo, derecha }: { titulo: string; derecha?: ReactNode }) {
  return (
    <div className="cl-panel-cabecera">
      <div>
        <span className="cl-rotulo">Moderación</span>
        <h1 className="cl-h2">{titulo}</h1>
      </div>
      {derecha}
    </div>
  );
}

export interface PestanaG3 {
  codigo: string;
  texto: string;
  conteo?: number;
}

/** Pestañas como enlaces (`?pestana=`; al cambiar se reinician filtros y página), con el conteo del diseño. */
export function PestanasG3({
  pestanas, actual, ruta, juntas = false,
}: { pestanas: PestanaG3[]; actual: string; ruta: string; juntas?: boolean }) {
  return (
    <nav className={`cl-pestanas px-g3-pestanas${juntas ? " px-g3-pestanas--juntas" : ""}`} aria-label="Estado de la cola">
      {pestanas.map((p) => (
        <Link
          key={p.codigo}
          href={urlCon(ruta, {}, p.codigo === pestanas[0]?.codigo ? {} : { pestana: p.codigo })}
          aria-current={p.codigo === actual ? "page" : undefined}
          aria-selected={p.codigo === actual}
          role="tab"
        >
          {p.texto}
          {p.conteo !== undefined && <span className="cl-chip__cuenta">{numero(p.conteo)}</span>}
        </Link>
      ))}
    </nav>
  );
}

export interface OpcionFiltro {
  valor: string;
  texto: string;
}

/**
 * Selector del diseño («Riesgo: Todos ▾») como menú desplegable sin JavaScript:
 * `<details>` con enlaces. Se abre con Enter o Espacio y se recorre con Tab.
 */
export function FiltroChip({
  nombre, clave, opciones, ruta, parametros, todos,
}: { nombre: string; clave: string; opciones: OpcionFiltro[]; ruta: string; parametros: Parametros; todos: string }) {
  const actual = parametros[clave];
  const valor = Array.isArray(actual) ? actual[0] : actual;
  const elegido = opciones.find((o) => o.valor === valor)?.texto ?? todos;
  return (
    <details className="px-mod-menu">
      <summary className="cl-chip" aria-label={`${nombre}: ${elegido}. Cambiar`}>
        {nombre}: {elegido}
        <Icono nombre="abajo" tam={16} />
      </summary>
      <ul className="px-mod-menu__lista">
        {[{ valor: "", texto: todos }, ...opciones].map((o) => (
          <li key={o.valor || "todos"}>
            <Link
              href={urlCon(ruta, parametros, { [clave]: o.valor || undefined, pagina: undefined, id: undefined, accion: undefined })}
              aria-current={(o.valor || undefined) === valor ? "true" : undefined}
            >
              {o.texto}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Buscador de la cola (formulario GET que conserva pestaña y filtros). */
export function BuscadorG3({ ruta, parametros, texto, id }: { ruta: string; parametros: Parametros; texto: string; id: string }) {
  const ocultos = Object.entries(parametros).filter(([k, v]) => !["q", "pagina", "id", "accion"].includes(k) && typeof v === "string" && v);
  return (
    <form role="search" action={ruta} method="get" className="px-mod-buscar">
      <label className="cl-entrada">
        <span className="cl-oculto">{texto}</span>
        <Icono nombre="buscar" />
        <input id={id} name="q" type="search" placeholder={texto} defaultValue={(parametros.q as string | undefined) ?? ""} />
      </label>
      {ocultos.map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v as string} />
      ))}
    </form>
  );
}

/** Pie de la cola del diseño: «8 de 37» y flechas de página. */
export function PaginacionG3({
  mostrados, total, pagina, porPagina, ruta, parametros, texto, derecha,
}: {
  mostrados: number; total: number; pagina: number; porPagina: number; ruta: string; parametros: Parametros;
  texto?: string; derecha?: ReactNode;
}) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const anterior = pagina > 1 ? urlCon(ruta, parametros, { pagina: pagina - 1 === 1 ? undefined : pagina - 1, id: undefined, accion: undefined }) : null;
  const siguiente = pagina < paginas ? urlCon(ruta, parametros, { pagina: pagina + 1, id: undefined, accion: undefined }) : null;
  const desde = (pagina - 1) * porPagina + mostrados;
  return (
    <div className="cl-paginacion">
      <span className="cl-mono">{texto ?? `${numero(total === 0 ? 0 : desde)} de ${numero(total)}`}</span>
      {derecha ?? (
        <nav className="cl-fila" aria-label="Páginas">
          {anterior ? (
            <Link className="cl-btn-icono" href={anterior} aria-label="Página anterior"><Icono nombre="atras" /></Link>
          ) : (
            <span className="cl-btn-icono px-mod-apagado" aria-hidden="true"><Icono nombre="atras" /></span>
          )}
          {siguiente ? (
            <Link className="cl-btn-icono" href={siguiente} aria-label="Página siguiente"><Icono nombre="adelante" /></Link>
          ) : (
            <span className="cl-btn-icono px-mod-apagado" aria-hidden="true"><Icono nombre="adelante" /></span>
          )}
        </nav>
      )}
    </div>
  );
}

/** Fecha arriba y hora abajo, en Mono (columna «Recibido» o «Vence»). */
export function FechaApilada({ iso }: { iso: string }) {
  return (
    <>
      <span className="cl-tabla__dato">{fecha(iso)}</span>
      <span className="px-g3-hora">{hora(iso)}</span>
    </>
  );
}

// ───────────────────────────── Detalle ─────────────────────────────

export function nombrePersona(clave: string, equipo: Persona[]): string {
  return equipo.find((p) => p.clave === clave)?.nombre ?? clave;
}

/** «Daniel Cárdenas está revisando este video desde las 10:39. Puedes verlo, pero no decidir.» */
export function AvisoBloqueo({ bloqueo, equipo, que }: { bloqueo: BloqueoRevision; equipo: Persona[]; que: string }) {
  return (
    <AvisoGris>
      <b>{nombrePersona(bloqueo.por, equipo)}</b> está revisando {que} desde las <span className="cl-mono">{hora(bloqueo.desde)}</span>.
      Puedes verlo, pero no decidir.
    </AvisoGris>
  );
}

export function AvisoGris({ children, icono = "info" }: { children: ReactNode; icono?: NombreIcono }) {
  return (
    <div className="px-g3-aviso-gris" role="note">
      <Icono nombre={icono} />
      <p>{children}</p>
    </div>
  );
}

/** Bloque «Sugerencia del asistente» del diseño de g3: nunca lleva botones de decidir. */
export function SugerenciaG3({ s, hrefUsar }: { s: SugerenciaModeracion; hrefUsar?: string }) {
  return (
    <div className="px-sugerencia px-g3-sug" role="note" aria-label="Sugerencia del asistente">
      <Icono nombre="asistente" />
      <div className="px-sugerencia__cuerpo">
        <span className="cl-cuerpo-fuerte">Sugerencia del asistente</span>
        <div className="px-g3-fila">
          <span className="cl-etiqueta cl-etiqueta--pendiente">Sugiere: {s.accion.charAt(0).toLowerCase() + s.accion.slice(1)}</span>
          <span className="px-g3-confianza">
            Confianza <span className="cl-dato">{s.confianza} %</span>
          </span>
        </div>
        <p>{conMono(s.motivo, true)}</p>
        <p className="px-sugerencia__pie">
          Es una sugerencia. Decides tú.
          {s.modelo && (
            <>
              <br />
              <span className="cl-mono">
                {s.modelo}
                {s.cuando ? ` · ${fechaHora(s.cuando)}` : ""}
              </span>
            </>
          )}
        </p>
        {hrefUsar && (
          <Link className="px-g3-enlace px-g3-enlace--pie" href={hrefUsar} scroll={false}>
            Usar como motivo
          </Link>
        )}
      </div>
    </div>
  );
}

const ICONO_CHEQUEO: Record<Chequeo["estado"], NombreIcono> = { cumple: "check", no_cumple: "cerrar", no_aplica: "menos" };
const TEXTO_CHEQUEO: Record<Chequeo["estado"], string> = { cumple: "Cumple", no_cumple: "No cumple", no_aplica: "No aplica" };

/** Lista de chequeos (A13) o reglas del asistente (A16). Sin verde ni rojo: ícono y texto. */
export function ListaChequeos({ chequeos }: { chequeos: Chequeo[] }) {
  return (
    <ul className="px-chequeos px-g3-chequeos">
      {chequeos.map((c) => (
        <li key={c.codigo} className={`px-chequeo${c.estado === "no_cumple" ? " is-falla" : ""}`}>
          <Icono nombre={ICONO_CHEQUEO[c.estado]} />
          <div className="px-chequeo__texto">
            <span>{c.texto}</span>
            {c.evidencia && <small>{c.evidencia}</small>}
          </div>
          <span className="px-g3-estado">
            <b>{TEXTO_CHEQUEO[c.estado]}</b>
            <span className="cl-dato">{c.confianza === null ? "—" : `${c.confianza} %`}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Nombre de quien actuó, con alias para los usuarios. */
export function nombreDeActor(actor: Actor, equipo: Persona[], alias: Record<string, string>): string {
  switch (actor.tipo) {
    case "persona":
      return nombrePersona(actor.clave, equipo);
    case "usuario":
      return alias[actor.id] ?? actor.id;
    case "asistente":
      return "Asistente";
    case "sistema":
      return "Sistema";
    case "externo":
      return actor.nombre;
    case "regla":
      return `Regla: ${actor.nombre}`;
  }
}

/** «Historial» con el marcado del diseño (fecha · **quién** · qué) y enlace a la bitácora. */
export function HistorialG3({
  eventos, equipo, alias, hrefBitacora,
}: { eventos: EventoHistorial[]; equipo: Persona[]; alias: Record<string, string>; hrefBitacora?: string }) {
  return (
    <section className="cl-seccion" aria-labelledby="historial-titulo">
      <h3 className="cl-cuerpo-fuerte" id="historial-titulo">Historial</h3>
      <ol className="px-historial">
        {eventos.map((e, i) => (
          <li key={`${e.cuando}-${i}`}>
            <time dateTime={e.cuando}>{fechaHora(e.cuando)}</time>
            <span>
              <b>{nombreDeActor(e.actor, equipo, alias)}</b> · {e.accion}
            </span>
          </li>
        ))}
      </ol>
      {hrefBitacora && (
        <Link className="px-g3-enlace px-g3-enlace--pie" href={hrefBitacora}>
          Ver todo en la bitácora
        </Link>
      )}
    </section>
  );
}

/** Dato enmascarado: Mono con candado; no hay forma de verlo completo. */
export function DatoEnmascarado({ texto }: { texto: string }) {
  return (
    <span className="cl-dato-oculto px-g3-oculto" title="Dato enmascarado. El panel no muestra datos personales completos.">
      <Icono nombre="candado" tam={16} />
      {texto}
      <span className="cl-oculto"> (dato enmascarado)</span>
    </span>
  );
}

export function Fragmentos({ fragmentos }: { fragmentos: FragmentoMensaje[] }) {
  return (
    <>
      {fragmentos.map((f, i) =>
        f.tipo === "enmascarado" ? <DatoEnmascarado key={i} texto={f.texto} /> : <span key={i}>{conMono(f.texto)}</span>,
      )}
    </>
  );
}

const RESALTADO: Record<NonNullable<MensajeHilo["resaltado"]>, string> = {
  reportado: "Mensaje reportado",
  sancionado: "Mensaje sancionado",
  en_revision: "Respuesta en revisión",
};

function textoPlano(f: FragmentoMensaje[]): string {
  return f.map((x) => x.texto).join("");
}

function Burbuja({ m }: { m: MensajeHilo }) {
  if (m.autor.tipo === "sistema") {
    const texto = textoPlano(m.fragmentos);
    const corte = texto.indexOf(". ");
    return (
      <div className="cl-chat__bloqueo" role="note">
        <Icono nombre="candado" tam={16} />
        <p>
          <b>{corte > 0 ? texto.slice(0, corte + 1) : texto}</b>
          {corte > 0 ? ` ${texto.slice(corte + 2)}` : ""} <span className="cl-mono">{hora(m.cuando)}</span>
        </p>
      </div>
    );
  }
  const clase =
    m.autor.tipo === "asistente" ? "cl-burbuja cl-burbuja--asistente"
    : m.autor.tipo === "respuesta_automatica" ? "cl-burbuja cl-burbuja--automatica"
    : m.lado === "izquierda" ? "cl-burbuja cl-burbuja--ajena"
    : "cl-burbuja px-g3-otro";
  const autor =
    m.autor.tipo === "asistente" ? (
      <><Icono nombre="asistente" tam={16} />Asistente · inteligencia artificial</>
    ) : m.autor.tipo === "respuesta_automatica" ? (
      <><Icono nombre="automatica" tam={16} />{m.autor.alias} · Respuesta automática</>
    ) : (
      m.autor.alias
    );
  const burbuja = (
    <div className={clase}>
      <span className="cl-burbuja__autor">{autor}</span>
      <Fragmentos fragmentos={m.fragmentos} />
      <span className="cl-burbuja__hora">
        {hora(m.cuando)}
        {m.oculto ? " · oculto" : ""}
      </span>
    </div>
  );
  if (!m.resaltado) return burbuja;
  return (
    <div className="px-g3-msg">
      <span className="cl-etiqueta cl-etiqueta--alerta">
        <Icono nombre="reportar" tam={16} />
        {RESALTADO[m.resaltado]}
      </span>
      {burbuja}
    </div>
  );
}

/**
 * Hilo de chat del panel. Con `contexto`, deja visibles solo los mensajes desde dos
 * antes del primero resaltado; los anteriores quedan tras «Ver N mensajes anteriores».
 */
export function HiloChat({ hilo, contexto = false }: { hilo: Hilo; contexto?: boolean }) {
  const primero = hilo.mensajes.findIndex((m) => m.resaltado);
  const corte = contexto && primero > 2 ? primero - 2 : 0;
  const ocultos = hilo.mensajes.slice(0, corte);
  const visibles = hilo.mensajes.slice(corte);
  const dias = new Set<string>();
  const conDia = (m: MensajeHilo, i: number) => {
    const d = fecha(m.cuando);
    const nuevo = !dias.has(d);
    dias.add(d);
    return (
      <div key={`${m.id}-${i}`} style={{ display: "contents" }}>
        {nuevo && <span className="cl-chat__dia">{d}</span>}
        <Burbuja m={m} />
      </div>
    );
  };
  const primerDia = ocultos[0] ? fecha(ocultos[0].cuando) : null;
  if (primerDia) dias.add(primerDia);
  return (
    <div className="cl-chat px-g3-hilo">
      {primerDia && <span className="cl-chat__dia">{primerDia}</span>}
      {ocultos.length > 0 && (
        <details className="px-mod-anteriores">
          <summary className="px-g3-enlace px-g3-terciario px-g3-mas">
            Ver {ocultos.length} mensajes anteriores ({ocultos.map((m) => hora(m.cuando)).join(" y ")})
          </summary>
          {ocultos.map(conDia)}
        </details>
      )}
      {visibles.map((m, i) => conDia(m, i + corte))}
    </div>
  );
}

/** Ficha de usuario para moderación (avatar de iniciales, alias, nombre · id, datos). */
export function FichaUsuario({ u, hrefPerfil, textoPerfil = "Ver perfil completo" }: { u: FichaUsuarioModeracion; hrefPerfil?: string; textoPerfil?: string }) {
  return (
    <div className="cl-tarjeta px-g3-tarjeta">
      <div className="px-g3-ficha">
        <span className="cl-avatar" aria-hidden="true">{u.iniciales}</span>
        <div>
          <p className="cl-cuerpo-fuerte">{u.alias}</p>
          <p className="px-g3-sub">
            {u.nombre ? `${u.nombre} · ` : ""}
            <span className="cl-mono">{u.id}</span>
          </p>
        </div>
      </div>
      <dl className="cl-datos">
        <div><dt>Tipo</dt><dd>{TIPO_USUARIO[u.tipo]}</dd></div>
        {u.desde && <div><dt>Cuenta desde</dt><dd className="cl-dato">{fecha(`${u.desde}T12:00:00-05:00`)}</dd></div>}
        {u.boletos && (
          <div style={u.boletos.destacado ? { gridColumn: "1/-1" } : undefined}>
            <dt>{u.boletos.clase === "comprados" ? "Boletos comprados" : "Boletos vigentes"}</dt>
            <dd>
              {u.boletos.rifas > 0 || u.boletos.clase === "comprados" ? (
                <>
                  <span className="cl-mono">{u.boletos.cantidad}</span> en <span className="cl-mono">{u.boletos.rifas}</span> rifas
                  {u.boletos.destacado && (
                    <>, entre ellos el <span className="cl-mono">N.º {String(u.boletos.destacado.numero).padStart(4, "0")}</span> de{" "}
                      <span className="cl-mono">{u.boletos.destacado.rifa}</span></>
                  )}
                </>
              ) : (
                <span className="cl-mono">{u.boletos.cantidad}</span>
              )}
            </dd>
          </div>
        )}
        <div>
          <dt>Estado</dt>
          <dd><EstadoCuenta u={u} /></dd>
        </div>
      </dl>
      {hrefPerfil && (
        <Link className="px-g3-enlace px-g3-enlace--pie" href={hrefPerfil}>
          {textoPerfil}
        </Link>
      )}
    </div>
  );
}

export function EstadoCuenta({ u }: { u: FichaUsuarioModeracion }) {
  if (u.preventivaDesde) return <span className="cl-etiqueta cl-etiqueta--alerta">Suspensión preventiva</span>;
  if (u.estado === "suspendido") {
    return <span className="cl-etiqueta cl-etiqueta--pendiente">Suspendido</span>;
  }
  if (u.estado === "expulsado") return <span className="cl-etiqueta cl-etiqueta--alerta">Expulsado</span>;
  if (u.estado === "en_verificacion") return <span className="cl-etiqueta cl-etiqueta--pendiente">En verificación</span>;
  return <span className="cl-etiqueta cl-etiqueta--neutra">Activo</span>;
}

export function FichaGrupoG3({ g }: { g: FichaGrupo }) {
  return (
    <div className="cl-tarjeta px-g3-tarjeta">
      <div className="px-g3-ficha">
        <span className="cl-avatar cl-avatar--rifador" aria-hidden="true"><Icono nombre="usuarios" /></span>
        <div>
          <p className="cl-cuerpo-fuerte">{g.nombre}</p>
          <p className="px-g3-sub">
            <span className="cl-mono">{g.id}</span> · Creado el <span className="cl-mono">{fecha(`${g.creado}T12:00:00-05:00`)}</span> por {g.creadorAlias} (
            <span className="cl-mono">{g.creadorId}</span>)
          </p>
        </div>
      </div>
      <dl className="cl-datos">
        <div><dt>Miembros</dt><dd className="cl-dato">{numero(g.miembros)}</dd></div>
        <div><dt>Administradores</dt><dd className="cl-dato">{g.administradores}</dd></div>
        <div>
          <dt>Estado</dt>
          <dd><span className="cl-etiqueta cl-etiqueta--neutra">{g.estado === "activo" ? "Activo" : "Cerrado"}</span></dd>
        </div>
      </dl>
    </div>
  );
}

/** Una sanción en «Historial de sanciones» o «Antecedentes». */
export function BloqueSancion({ s, equipo, conDecision = true }: { s: ResumenSancion; equipo: Persona[]; conDecision?: boolean }) {
  const periodo = s.tipo === "suspension" && s.hasta ? `${fecha(s.desde)} a ${fecha(s.hasta)}` : fechaHora(s.desde);
  return (
    <div>
      <div className="px-g3-fila">
        <span className="cl-dato">{s.id}</span>
        <span className={`cl-etiqueta cl-etiqueta--${s.tipo === "advertencia" ? "neutra" : s.tipo === "expulsion" ? "alerta" : "pendiente"}`}>
          {nombreSancion(s.tipo, s.dias)}
        </span>
        <span className="px-g3-meta px-g3-meta--pie">{periodo}</span>
      </div>
      <p>{motivoSancion(s.motivo)}</p>
      {conDecision && (
        <p className="px-g3-sub">
          Decidió: {nombrePersona(s.decidio, equipo)}
          {s.estado === "levantada" ? " · Levantada" : s.apelada ? " · Apelada" : ""}
        </p>
      )}
    </div>
  );
}

/** «Responsable: Santiago Mejía (tú)» y el enlace para soltar o tomar. */
export function LineaResponsable({
  responsable, equipo, propia, accion,
}: { responsable?: Responsable; equipo: Persona[]; propia: string; accion?: ReactNode }) {
  return (
    <div className="px-g3-fila">
      <span>
        Responsable:{" "}
        <b>{responsable ? `${nombrePersona(responsable.clave, equipo)}${responsable.clave === propia ? " (tú)" : ""}` : "sin asignar"}</b>
      </span>
      {accion}
    </div>
  );
}
