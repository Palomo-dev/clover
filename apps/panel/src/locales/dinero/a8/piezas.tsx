/**
 * Piezas de A8 (Entregas) y A9 (Reclamos y fraude) con el marcado de
 * diseno/panel/fuente/A08*.html y A09*.html (clases cl- y px-g2-).
 * Sin estado: sirven en componentes de servidor y de cliente.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import type { Actor, Etiqueta as TEtiqueta, EventoHistorial, Persona, Riesgo, Sugerencia } from "@/datos/tipos/comun";
import { nombreActor } from "@/locales/bloques";
import { urlCon, type Parametros } from "@/locales/cola";
import { fecha, fechaHora, numero } from "@/locales/formato";
import { Icono } from "@/locales/Icono";

/** Fragmentos que van en Mono: montos, ids, fechas, horas, «N.º 0093», números y porcentajes. */
const MONO = /(\$ [\d.]+|[A-Z]{2}-\d+|\d{2}\/\d{2}\/\d{4}(?: \d{2}:\d{2})?|\d{1,2}:\d{2}|\d[\d.,]*(?: %)?)/g;

/** Texto con sus números, fechas e ids en Mono (`cl-dato`). */
export function ConMono({ texto }: { texto: string }) {
  const partes = texto.split(MONO);
  return (
    <>
      {partes.map((p, i) =>
        i % 2 === 1 ? (
          <span key={i} className="cl-dato">
            {p}
          </span>
        ) : (
          p
        ),
      )}
    </>
  );
}

/** Fecha sin hora («2026-12-29») como «29/12/2026», sin correrse un día por la zona horaria. */
export function fechaDia(valor: string): string {
  return fecha(/^\d{4}-\d{2}-\d{2}$/.test(valor) ? `${valor}T12:00:00-05:00` : valor);
}

/** Cierra la frase con punto sin duplicarlo: «Ruedas de Boyacá S.A.S.» no lleva otro. */
export function conPunto(texto: string): string {
  return texto.endsWith(".") ? texto : `${texto}.`;
}

/** «1 pendiente» · «6 pendientes»; «1 vencida» · «2 vencidas». */
export function plural(n: number, uno: string, varios: string): string {
  return `${numero(n)} ${n === 1 ? uno : varios}`;
}

/** Sección del detalle con su título (px-g2-seccion). */
export function Seccion({ titulo, children, oculto = false }: { titulo: string; children: ReactNode; oculto?: boolean }) {
  return (
    <section className="px-g2-seccion" aria-label={titulo}>
      <h3 className={oculto ? "cl-oculto" : "cl-cuerpo-fuerte"}>{titulo}</h3>
      {children}
    </section>
  );
}

/** «Sugerencia del asistente» como la dibuja g2: el texto, la confianza y quién decide. Nunca lleva botones. */
export function SugerenciaG2({ sugerencia }: { sugerencia: Sugerencia }) {
  return (
    <section className="px-sugerencia" aria-label="Sugerencia del asistente">
      <Icono nombre="asistente" />
      <div className="px-sugerencia__cuerpo">
        <div className="px-sugerencia__cabeza">
          <h3 className="cl-cuerpo-fuerte">Sugerencia del asistente</h3>
        </div>
        <p className="cl-cuerpo">{sugerencia.motivo}</p>
        <p className="px-sugerencia__pie px-g2-sugerencia-pie">
          <span className="cl-dato">Confianza {sugerencia.confianza} %</span>
          <span>Es una sugerencia. Decide una persona.</span>
        </p>
      </div>
    </section>
  );
}

/** Nombre de quien aparece en el historial: los usuarios por su alias o razón social, las reglas como «Regla automática». */
export function nombreEnHistorial(actor: Actor, equipo: Persona[], nombres: Record<string, string>): string {
  if (actor.tipo === "usuario") return nombres[actor.id] ?? actor.id;
  if (actor.tipo === "regla") return "Regla automática";
  return nombreActor(actor, equipo);
}

/** Historial del detalle (fecha y hora · quién · qué) con el enlace a la bitácora. */
export function HistorialG2({
  eventos,
  equipo,
  nombres,
  hrefBitacora,
}: {
  eventos: EventoHistorial[];
  equipo: Persona[];
  nombres: Record<string, string>;
  hrefBitacora: string;
}) {
  return (
    <Seccion titulo="Historial">
      {eventos.length === 0 ? (
        <p className="px-g2-nota">Todavía no hay movimientos.</p>
      ) : (
        <ul className="px-historial">
          {eventos.map((e, i) => (
            <li key={`${e.cuando}-${i}`}>
              <time dateTime={e.cuando}>{fechaHora(e.cuando)}</time>
              <span>
                {nombreEnHistorial(e.actor, equipo, nombres)} · {e.accion}
                {e.detalle ? ` · ${e.detalle}` : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
      <a className="px-g2-enlace" href={hrefBitacora}>
        Ver todo en la bitácora
      </a>
    </Seccion>
  );
}

/** Etiqueta de estado (las de alerta llevan el ícono). */
export function EtiquetaG2({ etiqueta, children }: { etiqueta: TEtiqueta; children?: ReactNode }) {
  return (
    <span className={`cl-etiqueta cl-etiqueta--${etiqueta.tono}`}>
      {etiqueta.tono === "alerta" && <Icono nombre="alerta" tam={16} />}
      {children ?? etiqueta.texto}
    </span>
  );
}

export const ETIQUETA_RIESGO: Record<Riesgo, TEtiqueta> = {
  alto: { texto: "Riesgo alto", tono: "alerta" },
  medio: { texto: "Riesgo medio", tono: "pendiente" },
  bajo: { texto: "Riesgo bajo", tono: "neutra" },
};

/** Encabezado de la página: título y resumen en Mono (px-g2-cabecera). */
export function CabeceraG2({ titulo, resumen }: { titulo: string; resumen: string }) {
  return (
    <div className="cl-panel-cabecera px-g2-cabecera">
      <h1 className="cl-h2">{titulo}</h1>
      <p className="px-g2-resumen">{resumen}</p>
    </div>
  );
}

export interface PestanaG2 {
  codigo: string;
  texto: string;
  conteo?: number;
}

/** Pestañas de la página como enlaces (cambian `pestana` y vuelven a la primera página). */
export function PestanasG2({
  ruta,
  parametros,
  actual,
  pestanas,
  etiqueta,
  limpiar = [],
}: {
  ruta: string;
  parametros: Parametros;
  actual: string;
  pestanas: PestanaG2[];
  etiqueta: string;
  limpiar?: string[];
}) {
  const borrar = Object.fromEntries(["pagina", "id", "accion", "motivo", ...limpiar].map((k) => [k, undefined]));
  return (
    <nav className="cl-pestanas px-g2-pestanas" aria-label={etiqueta}>
      {pestanas.map((p) => (
        <Link
          key={p.codigo}
          href={urlCon(ruta, parametros, { ...borrar, pestana: p.codigo })}
          aria-current={p.codigo === actual ? "page" : undefined}
          aria-selected={p.codigo === actual}
          scroll={false}
        >
          {p.texto}
          {p.conteo !== undefined && <span className="px-g2-cuenta">{numero(p.conteo)}</span>}
        </Link>
      ))}
    </nav>
  );
}

/** Buscador de la cola (GET): conserva los demás filtros y vuelve a la primera página. */
export function BuscadorG2({ ruta, parametros, texto, id }: { ruta: string; parametros: Parametros; texto: string; id: string }) {
  const conservar = Object.entries(parametros).filter(([k, v]) => !["q", "pagina", "id", "accion", "motivo"].includes(k) && typeof v === "string" && v !== "");
  const valor = typeof parametros.q === "string" ? parametros.q : "";
  return (
    <form role="search" action={ruta} method="get" className="px-g2-flex px-g2-buscar">
      <label className="cl-entrada">
        <Icono nombre="buscar" />
        <span className="cl-oculto">{texto}</span>
        <input id={id} name="q" type="search" placeholder={texto} defaultValue={valor} />
      </label>
      {conservar.map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v as string} />
      ))}
    </form>
  );
}

/** Chip que se prende y se apaga con un parámetro de la URL («Vencidas 1», «Asignados a mí 3»). */
export function ChipAlterno({
  ruta,
  parametros,
  clave,
  texto,
  conteo,
}: {
  ruta: string;
  parametros: Parametros;
  clave: string;
  texto: string;
  conteo?: number;
}) {
  const activo = parametros[clave] === "1";
  return (
    <Link
      className="cl-chip"
      role="button"
      aria-pressed={activo}
      href={urlCon(ruta, parametros, { [clave]: activo ? undefined : "1", pagina: undefined, id: undefined, accion: undefined })}
      scroll={false}
    >
      {texto}
      {conteo !== undefined && <span className="cl-chip__cuenta">{numero(conteo)}</span>}
    </Link>
  );
}

/** Chip con menú de opciones (Lotería, Rifador, Rifa, Responsable). Cada opción es un enlace. */
export function ChipMenu({
  ruta,
  parametros,
  clave,
  texto,
  opciones,
  todos = "Todos",
}: {
  ruta: string;
  parametros: Parametros;
  clave: string;
  texto: string;
  opciones: { valor: string; texto: string }[];
  todos?: string;
}) {
  const actual = typeof parametros[clave] === "string" ? (parametros[clave] as string) : "";
  const elegida = opciones.find((o) => o.valor === actual);
  const href = (v: string) => urlCon(ruta, parametros, { [clave]: v || undefined, pagina: undefined, id: undefined, accion: undefined });
  return (
    <details className="px-g2-menu">
      <summary className={`cl-chip${elegida ? " is-activo" : ""}`} aria-label={elegida ? `${texto}: ${elegida.texto}` : texto}>
        {elegida ? elegida.texto : texto}
        <Icono nombre="abajo" />
      </summary>
      <ul className="px-g2-menu__panel">
        <li>
          <Link href={href("")} aria-current={!elegida ? "true" : undefined} scroll={false}>
            {todos}
          </Link>
        </li>
        {opciones.map((o) => (
          <li key={o.valor}>
            <Link href={href(o.valor)} aria-current={o.valor === actual ? "true" : undefined} scroll={false}>
              {o.texto}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Pie de la cola: «1 a 6 de 6» y las flechas de página. */
export function PaginacionG2({
  ruta,
  parametros,
  total,
  pagina,
  porPagina,
}: {
  ruta: string;
  parametros: Parametros;
  total: number;
  pagina: number;
  porPagina: number;
}) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const desde = total === 0 ? 0 : (pagina - 1) * porPagina + 1;
  const hasta = Math.min(total, pagina * porPagina);
  const flecha = (destino: number, icono: "atras" | "adelante", etiqueta: string) =>
    destino >= 1 && destino <= paginas && destino !== pagina ? (
      <Link className="cl-btn-icono" aria-label={etiqueta} href={urlCon(ruta, parametros, { pagina: destino, id: undefined, accion: undefined })} scroll={false}>
        <Icono nombre={icono} />
      </Link>
    ) : (
      <button type="button" className="cl-btn-icono" aria-label={etiqueta} disabled>
        <Icono nombre={icono} />
      </button>
    );
  return (
    <div className="cl-paginacion">
      <span>
        {numero(desde)} a {numero(hasta)} de {numero(total)}
      </span>
      <nav className="cl-fila" aria-label="Páginas de la cola">
        {flecha(pagina - 1, "atras", "Página anterior")}
        {flecha(pagina + 1, "adelante", "Página siguiente")}
      </nav>
    </div>
  );
}
