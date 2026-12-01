/**
 * Piezas de una cola con su detalle al lado (cl-panel-area, cl-panel-cola).
 * La cola se maneja con la URL: ?pestana=, ?q=, ?pagina=, ?id=, ?accion=.
 * Todo es enlace o formulario GET, así que funciona con teclado y sin JavaScript.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { Icono } from "./Icono";
import { numero } from "./formato";

export type Parametros = Record<string, string | string[] | undefined>;

/** Lee un parámetro de búsqueda como texto. */
export function param(p: Parametros, clave: string): string | undefined {
  const v = p[clave];
  return Array.isArray(v) ? v[0] : v;
}

/** Arma una URL conservando los parámetros dados y cambiando los indicados (undefined borra). */
export function urlCon(ruta: string, actuales: Parametros, cambios: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(actuales)) {
    const s = Array.isArray(v) ? v[0] : v;
    if (s !== undefined && s !== "") sp.set(k, s);
  }
  for (const [k, v] of Object.entries(cambios)) {
    if (v === undefined || v === "") sp.delete(k);
    else sp.set(k, String(v));
  }
  const q = sp.toString();
  return q ? `${ruta}?${q}` : ruta;
}

/** Cabecera de la cola: rótulo, título, conteo en Mono y un botón a la derecha. */
export function CabeceraCola({
  rotulo = "Cola",
  titulo,
  conteo,
  derecha,
}: {
  rotulo?: string;
  titulo: string;
  conteo?: ReactNode;
  derecha?: ReactNode;
}) {
  return (
    <div className="cl-panel-cabecera">
      <div>
        <p className="cl-rotulo">{rotulo}</p>
        <h1 className="cl-h2">
          {titulo}
          {conteo !== undefined && (
            <>
              {" "}
              <span className="cl-dato cl-texto-2">{conteo}</span>
            </>
          )}
        </h1>
      </div>
      {derecha}
    </div>
  );
}

export interface Pestana {
  codigo: string;
  texto: string;
  conteo?: number;
}

/** Pestañas de estado como enlaces (cl-pestanas). */
export function Pestanas({
  pestanas,
  actual,
  ruta,
  parametros,
  etiqueta = "Estado de la cola",
}: {
  pestanas: Pestana[];
  actual: string;
  ruta: string;
  parametros: Parametros;
  etiqueta?: string;
}) {
  return (
    <nav className="cl-pestanas px-pestanas-cola" aria-label={etiqueta}>
      {pestanas.map((p) => (
        <Link
          key={p.codigo}
          href={urlCon(ruta, parametros, { pestana: p.codigo, pagina: undefined, id: undefined, accion: undefined })}
          aria-current={p.codigo === actual ? "page" : undefined}
          aria-selected={p.codigo === actual}
        >
          {p.texto}
          {p.conteo !== undefined && p.conteo > 0 && <span className="cl-mono">{numero(p.conteo)}</span>}
        </Link>
      ))}
    </nav>
  );
}

/** Buscador de la cola (formulario GET que conserva la pestaña). */
export function Buscador({
  ruta,
  parametros,
  texto,
  id = "buscar-cola",
}: {
  ruta: string;
  parametros: Parametros;
  texto: string;
  id?: string;
}) {
  const pestana = param(parametros, "pestana");
  return (
    <form role="search" action={ruta} method="get" className="px-buscador">
      <label className="cl-oculto" htmlFor={id}>
        {texto}
      </label>
      <span className="cl-entrada">
        <Icono nombre="buscar" />
        <input id={id} name="q" type="search" placeholder={texto} defaultValue={param(parametros, "q") ?? ""} />
      </span>
      {pestana && <input type="hidden" name="pestana" value={pestana} />}
    </form>
  );
}

/** Enlace que vuelve toda la fila clicable; va dentro de la primera celda. */
export function EnlaceFila({ href, children, etiqueta }: { href: string; children: ReactNode; etiqueta?: string }) {
  return (
    <Link href={href} className="px-fila-enlace" aria-label={etiqueta} scroll={false}>
      {children}
    </Link>
  );
}

/** Pie de la cola: «1–25 de 37» y enlaces de página. */
export function Paginacion({
  total,
  pagina,
  porPagina,
  ruta,
  parametros,
  nota,
}: {
  total: number;
  pagina: number;
  porPagina: number;
  ruta: string;
  parametros: Parametros;
  nota?: ReactNode;
}) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const desde = total === 0 ? 0 : (pagina - 1) * porPagina + 1;
  const hasta = Math.min(total, pagina * porPagina);
  return (
    <div className="cl-paginacion">
      <span>
        {total === 0 ? "0 de 0" : `${numero(desde)}–${numero(hasta)} de ${numero(total)}`}
        {nota ? <> · {nota}</> : null}
      </span>
      {paginas > 1 && (
        <nav aria-label="Páginas" className="px-paginas">
          {pagina > 1 ? (
            <Link href={urlCon(ruta, parametros, { pagina: pagina - 1, id: undefined })} aria-label="Página anterior">
              <Icono nombre="atras" tam={16} />
            </Link>
          ) : (
            <span aria-hidden="true" className="px-paginas__off">
              <Icono nombre="atras" tam={16} />
            </span>
          )}
          <span>
            {pagina} de {paginas}
          </span>
          {pagina < paginas ? (
            <Link href={urlCon(ruta, parametros, { pagina: pagina + 1, id: undefined })} aria-label="Página siguiente">
              <Icono nombre="adelante" tam={16} />
            </Link>
          ) : (
            <span aria-hidden="true" className="px-paginas__off">
              <Icono nombre="adelante" tam={16} />
            </span>
          )}
        </nav>
      )}
    </div>
  );
}
