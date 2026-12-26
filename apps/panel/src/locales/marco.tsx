/**
 * Marco de las pantallas del panel 2026: página, cola, filtros, detalle, decisión y estados.
 * Compone las piezas compartidas de @clover/ui-web con enlaces y formularios GET: la cola se
 * maneja con la URL (?pestana=, ?q=, ?pagina=, ?id=, ?accion=, ?filtros=1) y todo funciona
 * con teclado y sin JavaScript. Sirve en componentes de servidor y de cliente.
 */
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import {
  Acciones,
  AreaPanel,
  CabeceraPanel,
  ColaPanel,
  FilaCola,
  Paginacion as PaginacionBase,
  PestanasPanel,
  type FilaColaProps,
} from "@clover/ui-web";
import { AvisoAncho } from "./AvisoAncho";
import { Campana } from "./Campana";
import { param, urlCon, type Parametros } from "./cola";
import { numero } from "./formato";
import { Icono, type NombreIcono } from "./Icono";

/** Enlace que no sube la página: cambia la URL y deja la cola donde estaba. */
export function EnlaceQuieto(props: ComponentProps<typeof Link>) {
  return <Link scroll={false} {...props} />;
}

// ───────────────────────────── Página ─────────────────────────────

export function Pagina({
  antes,
  titulo,
  marcas,
  descripcion,
  acciones,
  pestanas,
  cola,
  franja,
  children,
}: {
  /** Una línea sobre el título: «Sorteos · RF-00163». */
  antes?: ReactNode;
  /** Vacío («») cuando la tarjeta de aviso ya trae el h1. */
  titulo: string;
  /** Al lado del título: `<VencenHoy>` u otra etiqueta. */
  marcas?: ReactNode;
  descripcion?: ReactNode;
  acciones?: ReactNode;
  /** `<Pestanas>`. */
  pestanas?: ReactNode;
  /** `<Cola>`; el contenido queda a su derecha. */
  cola?: ReactNode;
  /** Franja a todo el ancho sobre la cabecera: «Vista de la autoridad · Solo lectura». */
  franja?: ReactNode;
  children?: ReactNode;
}) {
  const area = (
    <AreaPanel
      id="contenido"
      tabIndex={-1}
      cabecera={
        <>
          <AvisoAncho />
          {titulo && (
            <CabeceraPanel
              titulo={titulo}
              antes={antes}
              marcas={marcas}
              descripcion={descripcion}
              acciones={acciones}
              campana={<Campana />}
            />
          )}
        </>
      }
      pestanas={pestanas}
      cola={cola}
    >
      {children}
    </AreaPanel>
  );
  return franja ? (
    <div className="pn-columna">
      {franja}
      {area}
    </div>
  ) : (
    area
  );
}

/** «3 vencen hoy», en negro junto al título. Con cero no sale. */
export function VencenHoy({ n, texto }: { n: number; texto?: string }) {
  if (n <= 0) return null;
  return (
    <span className="cl-etiqueta cl-etiqueta--activa">
      <Icono nombre="reloj" tam={16} />
      {texto ?? `${numero(n)} ${n === 1 ? "vence" : "vencen"} hoy`}
    </span>
  );
}

export interface PestanaUrl {
  codigo: string;
  texto: string;
  conteo?: number;
  /** Si la pestaña es otra página. */
  href?: string;
}

/** Pestañas de la página: cada una es una URL. Al cambiar se sueltan la página, el elegido y la acción. */
export function Pestanas({
  pestanas,
  actual,
  ruta,
  parametros,
  etiqueta,
  clave = "pestana",
  soltar = [],
}: {
  pestanas: PestanaUrl[];
  actual: string;
  ruta: string;
  parametros: Parametros;
  etiqueta: string;
  /** Parámetro de la URL. Por defecto `pestana`. */
  clave?: string;
  /** Otros parámetros que no pasan de una pestaña a otra. */
  soltar?: string[];
}) {
  const sueltos = Object.fromEntries(["pagina", "id", "accion", "filtros", ...soltar].map((k) => [k, undefined]));
  return (
    <PestanasPanel
      etiqueta={etiqueta}
      activa={actual}
      comoEnlace={EnlaceQuieto}
      pestanas={pestanas.map((p) => ({
        clave: p.codigo,
        etiqueta: p.texto,
        href: p.href ?? urlCon(ruta, parametros, { ...sueltos, [clave]: p.codigo }),
        ...(p.conteo ? { cuenta: numero(p.conteo) } : {}),
      }))}
    />
  );
}

// ───────────────────────────── Cola ─────────────────────────────

export interface Filtro {
  /** Parámetro de la URL. */
  nombre: string;
  etiqueta: string;
  /** La primera, con valor vacío, es «Todos». */
  opciones: { valor: string; texto: string }[];
  /** «fecha» pinta un campo de fecha; «texto», uno libre. Sin esto, una lista. */
  tipo?: "fecha" | "texto";
}

const puestos = (filtros: Filtro[], p: Parametros) =>
  filtros.flatMap((f) => {
    const valor = param(p, f.nombre);
    if (!valor) return [];
    return [{ ...f, valor, texto: f.opciones.find((o) => o.valor === valor)?.texto ?? valor }];
  });

/** Buscador en píldora y el botón «Filtros», que abre `<PanelFiltros>` en el lugar del detalle. */
export function Herramientas({
  ruta,
  parametros,
  buscar,
  etiquetaBuscar = buscar,
  filtros = [],
  conservar = ["pestana"],
}: {
  ruta: string;
  parametros: Parametros;
  /** Texto gris de la caja: «Nombre, alias, Id o documento». */
  buscar: string;
  etiquetaBuscar?: string;
  filtros?: Filtro[];
  /** Parámetros que la búsqueda mantiene, además de los filtros. */
  conservar?: string[];
}) {
  const activos = puestos(filtros, parametros);
  const abierto = param(parametros, "filtros") === "1";
  const fijos = [...conservar, ...filtros.map((f) => f.nombre)];
  return (
    <>
      <form className="pn-herramientas" role="search" action={ruta} method="get">
        {fijos.map((k) => {
          const v = param(parametros, k);
          return v ? <input key={k} type="hidden" name={k} value={v} /> : null;
        })}
        <span className="cl-entrada cl-entrada--buscar">
          <Icono nombre="buscar" tam={16} />
          <input name="q" type="search" placeholder={buscar} aria-label={etiquetaBuscar} defaultValue={param(parametros, "q") ?? ""} />
        </span>
        {filtros.length > 0 && (
          <EnlaceQuieto
            className="cl-btn cl-btn--secundario cl-btn--compacto pn-filtros"
            href={urlCon(ruta, parametros, { filtros: abierto ? undefined : 1, accion: undefined })}
            aria-expanded={abierto}
          >
            <Icono nombre="filtro" tam={16} />
            Filtros
            {activos.length > 0 && <span className="pn-filtros__cuenta">{activos.length}</span>}
          </EnlaceQuieto>
        )}
      </form>
      {activos.length > 0 && (
        <div className="pn-puestos">
          {activos.map((f) => (
            <EnlaceQuieto
              key={f.nombre}
              className="cl-etiqueta cl-etiqueta--neutra"
              href={urlCon(ruta, parametros, { [f.nombre]: undefined, pagina: undefined, id: undefined })}
              aria-label={`Quitar el filtro ${f.etiqueta.toLowerCase()}: ${f.texto}`}
            >
              {f.texto}
              <Icono nombre="cerrar" tam={16} />
            </EnlaceQuieto>
          ))}
        </div>
      )}
    </>
  );
}

/** Los filtros, en una tarjeta en el lugar del detalle. Formulario GET. */
export function PanelFiltros({
  ruta,
  parametros,
  filtros,
  resultado,
  conservar = ["pestana", "q"],
}: {
  ruta: string;
  parametros: Parametros;
  filtros: Filtro[];
  /** «3 perfiles con estos filtros». */
  resultado: string;
  conservar?: string[];
}) {
  const vacios = Object.fromEntries(filtros.map((f) => [f.nombre, undefined]));
  return (
    <section className="cl-detalle" aria-labelledby="filtros-titulo">
      <form action={ruta} method="get">
        {conservar.map((k) => {
          const v = param(parametros, k);
          return v ? <input key={k} type="hidden" name={k} value={v} /> : null;
        })}
        <div className="cl-detalle__cabeza">
          <h2 className="cl-h2" id="filtros-titulo">
            Filtros
          </h2>
        </div>
        <div className="cl-detalle__seccion pn-rejilla-2">
          {filtros.map((f) => (
            <div className="cl-campo" key={f.nombre}>
              <label className="cl-campo__etiqueta" htmlFor={`filtro-${f.nombre}`}>
                {f.etiqueta}
              </label>
              <span className="cl-entrada">
                {f.tipo ? (
                  <input id={`filtro-${f.nombre}`} name={f.nombre} type={f.tipo === "fecha" ? "date" : "text"} defaultValue={param(parametros, f.nombre) ?? ""} />
                ) : (
                  <>
                    <select id={`filtro-${f.nombre}`} name={f.nombre} defaultValue={param(parametros, f.nombre) ?? ""}>
                      {f.opciones.map((o) => (
                        <option key={o.valor} value={o.valor}>
                          {o.texto}
                        </option>
                      ))}
                    </select>
                    <Icono nombre="abajo" tam={16} />
                  </>
                )}
              </span>
            </div>
          ))}
        </div>
        <Acciones responsable={resultado}>
          <EnlaceQuieto className="cl-btn cl-btn--secundario" href={urlCon(ruta, parametros, { ...vacios, filtros: undefined, pagina: undefined, id: undefined })}>
            Limpiar
          </EnlaceQuieto>
          <button type="submit" className="cl-btn">
            Aplicar
          </button>
        </Acciones>
      </form>
    </section>
  );
}

export function Cola({
  etiqueta,
  ruta,
  parametros,
  herramientas,
  rotulos,
  total,
  pagina = 1,
  porPagina,
  nota,
  vacia,
  children,
}: {
  /** Nombre accesible: «Cola de perfiles». */
  etiqueta: string;
  ruta: string;
  parametros: Parametros;
  /** `<Herramientas>`. */
  herramientas?: ReactNode;
  rotulos?: readonly [string, string];
  total: number;
  pagina?: number;
  porPagina: number;
  /** Una línea bajo la paginación. */
  nota?: ReactNode;
  /** Qué mostrar sin filas: `<ColaVacia>`. */
  vacia: ReactNode;
  /** Las `<Fila>`. */
  children: ReactNode;
}) {
  return (
    <ColaPanel
      etiqueta={etiqueta}
      herramientas={herramientas}
      {...(rotulos && total > 0 ? { rotulos } : {})}
      pie={
        total > 0 && (
          <>
            <Paginacion total={total} pagina={pagina} porPagina={porPagina} ruta={ruta} parametros={parametros} />
            {nota && <p className="pn-nota-cola">{nota}</p>}
          </>
        )
      }
    >
      {total > 0 ? children : vacia}
    </ColaPanel>
  );
}

/** Una fila de la cola, de dos líneas. */
export function Fila(props: Omit<FilaColaProps, "comoEnlace" | "alElegir"> & { href: string }) {
  return <FilaCola {...props} comoEnlace={EnlaceQuieto} />;
}

/** «1 a 8 de 14» con Anterior y Siguiente como enlaces. */
export function Paginacion({
  total,
  pagina,
  porPagina,
  ruta,
  parametros,
}: {
  total: number;
  pagina: number;
  porPagina: number;
  ruta: string;
  parametros: Parametros;
}) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const desde = total === 0 ? 0 : (pagina - 1) * porPagina + 1;
  const hasta = Math.min(total, pagina * porPagina);
  const ir = (n: number) => urlCon(ruta, parametros, { pagina: n, id: undefined, accion: undefined });
  return (
    <PaginacionBase
      texto={`${numero(desde)} a ${numero(hasta)} de ${numero(total)}`}
      comoEnlace={EnlaceQuieto}
      {...(pagina > 1 ? { hrefAnterior: ir(pagina - 1) } : {})}
      {...(pagina < paginas ? { hrefSiguiente: ir(pagina + 1) } : {})}
    />
  );
}

// ───────────────────────────── Decisión ─────────────────────────────

export type TonoAccion = "aprobar" | "rechazar" | "negro" | "blanco" | "texto";

const CLASE_ACCION: Record<TonoAccion, string> = {
  aprobar: "cl-btn cl-btn--compra",
  rechazar: "cl-btn cl-btn--rechazo",
  negro: "cl-btn",
  blanco: "cl-btn cl-btn--secundario",
  texto: "cl-btn cl-btn--texto",
};

/** Enlace con forma de botón que abre un diálogo o una vista (`?accion=`). Un solo «aprobar» por pantalla. */
export function BotonEnlace({
  href,
  tono = "blanco",
  icono,
  compacto = false,
  children,
  ...resto
}: {
  href: string;
  tono?: TonoAccion;
  icono?: NombreIcono;
  compacto?: boolean;
  children: ReactNode;
} & Omit<ComponentProps<typeof Link>, "href" | "className" | "children">) {
  return (
    <EnlaceQuieto className={`${CLASE_ACCION[tono]}${compacto ? " cl-btn--compacto" : ""}`} href={href} {...resto}>
      {icono && <Icono nombre={icono} tam={compacto ? 16 : 20} />}
      {children}
    </EnlaceQuieto>
  );
}

/** Decisión que esta persona no puede tomar: con candado y su razón en `<BarraDecision razones>`. */
export function BotonConCandado({ id, children, compacto = false }: { id: string; children: ReactNode; compacto?: boolean }) {
  return (
    <button type="button" className={`cl-btn${compacto ? " cl-btn--compacto" : ""}`} disabled aria-describedby={`${id}-razon`}>
      <Icono nombre="candado" tam={16} />
      {children}
    </button>
  );
}

/** Barra de decisión al pie del detalle: quién responde y «Pasar» a la izquierda, los botones a la derecha. */
export function BarraDecision({
  responsable,
  hrefPasar,
  campo,
  notas,
  children,
}: {
  /** Nombre de la persona responsable, o una frase completa si no hay a quién pasárselo. */
  responsable?: ReactNode;
  hrefPasar?: string;
  campo?: ReactNode;
  /** `<Razon>` bajo los botones. */
  notas?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Acciones
      campo={campo}
      responsable={
        (responsable || hrefPasar) && (
          <>
            {responsable}
            {hrefPasar && (
              <>
                {" · "}
                <EnlaceQuieto className="cl-enlace" href={hrefPasar} aria-label="Pasar a otra persona">
                  Pasar
                </EnlaceQuieto>
              </>
            )}
          </>
        )
      }
    >
      {children}
      {notas && <div className="pn-razones">{notas}</div>}
    </Acciones>
  );
}

/** «Responsable: Andrea Gómez». */
export function Responsable({ nombre }: { nombre?: string }) {
  return (
    <>
      Responsable: <b className="pn-fuerte">{nombre ?? "sin asignar"}</b>
    </>
  );
}

/** Enlace de texto del panel. */
export function EnlaceTexto(props: ComponentProps<typeof Link>) {
  return <EnlaceQuieto {...props} className="cl-enlace" />;
}
