/**
 * Piezas de A10–A12 (Bitácora, Configuración y Fiscalización): la tarjeta con su tabla a todo
 * el ancho, el buscador con los botones que abren los filtros, y el diálogo «Filtros».
 * Componentes de servidor: todo es enlace o formulario GET.
 */
import type { ReactNode } from "react";
import type { EstadoRifa } from "@/datos/tipos/comun";
import type { Parametros } from "@/locales/cola";
import { Dialogo, PieDialogo } from "@/locales/Dialogo";
import { CajaIcono } from "@/locales/estados";
import { Icono, type NombreIcono } from "@/locales/Icono";
import { BotonEnlace, EnlaceQuieto, Paginacion } from "@/locales/marco";
import { plano, todos, urlLista, type FiltroPuesto } from "./filtros";

// ───────────────────────────── Filtros ─────────────────────────────

/** Los filtros puestos, cada uno con su «×». */
export function Puestos({ puestos }: { puestos: FiltroPuesto[] }) {
  if (puestos.length === 0) return null;
  return (
    <div className="pn-puestos">
      {puestos.map((f) => (
        <EnlaceQuieto key={f.clave} className="cl-etiqueta cl-etiqueta--neutra" href={f.href} aria-label={`Quitar el filtro ${f.texto}`}>
          {f.texto}
          <Icono nombre="cerrar" tam={16} />
        </EnlaceQuieto>
      ))}
    </div>
  );
}

/** Buscador y botones de los filtros («Acción», «Origen»…): todos abren el diálogo «Filtros» (`?filtros=1`). */
export function BarraFiltros({
  ruta,
  parametros,
  buscar,
  conservar,
  botones,
  puestos,
}: {
  ruta: string;
  parametros: Parametros;
  /** Texto gris de la caja: «Persona, rifa o código». */
  buscar: string;
  /** Parámetros que la búsqueda mantiene. */
  conservar: string[];
  botones: { texto: string; icono?: NombreIcono }[];
  puestos: FiltroPuesto[];
}) {
  const p = plano(parametros, ["pagina", "id", "accion"]);
  const abrir = urlLista(ruta, p, { filtros: "1" });
  return (
    <div className="pn-barra-filtros">
      <form className="pn-herramientas" role="search" action={ruta} method="get">
        {conservar.map((k) => {
          const v = p[k];
          return typeof v === "string" ? <input key={k} type="hidden" name={k} value={v} /> : null;
        })}
        <span className="cl-entrada cl-entrada--buscar">
          <Icono nombre="buscar" tam={16} />
          <input name="q" type="search" placeholder={buscar} aria-label={buscar} defaultValue={todos(parametros, "q").join(", ")} />
        </span>
        {botones.map((b) => (
          <EnlaceQuieto key={b.texto} className="cl-btn cl-btn--secundario cl-btn--compacto pn-filtros" href={abrir} aria-haspopup="dialog">
            {b.icono && <Icono nombre={b.icono} tam={16} />}
            {b.texto}
            <Icono nombre="abajo" tam={16} />
          </EnlaceQuieto>
        ))}
      </form>
      <Puestos puestos={puestos} />
    </div>
  );
}

/** Diálogo «Filtros»: formulario GET que vuelve a la primera página. */
export function DialogoFiltros({
  ruta,
  parametros,
  conservar,
  hrefLimpiar,
  textoVer,
  ancho,
  children,
}: {
  ruta: string;
  parametros: Parametros;
  /** Parámetros que no están en el formulario y se mantienen: la búsqueda, la pestaña. */
  conservar: string[];
  hrefLimpiar: string;
  /** «Ver los registros». */
  textoVer: string;
  ancho?: number;
  children: ReactNode;
}) {
  const p = plano(parametros);
  return (
    <Dialogo titulo="Filtros" abierto={todos(parametros, "filtros")[0] === "1"} hrefCerrar={urlLista(ruta, p)} {...(ancho ? { ancho } : {})}>
      <form className="pn-dialogo__forma" action={ruta} method="get">
        {conservar.map((k) => {
          const v = p[k];
          return typeof v === "string" ? <input key={k} type="hidden" name={k} value={v} /> : null;
        })}
        {children}
        <PieDialogo texto={textoVer} cancelar="Limpiar" hrefCerrar={hrefLimpiar} />
      </form>
    </Dialogo>
  );
}

/** Un campo de texto del diálogo de filtros. */
export function CampoFiltro({ nombre, etiqueta, valor, ejemplo, ayuda }: { nombre: string; etiqueta: string; valor?: string; ejemplo?: string; ayuda?: string }) {
  return (
    <label className="cl-campo">
      <span className="cl-campo__etiqueta">{etiqueta}</span>
      <span className="cl-entrada">
        <input name={nombre} defaultValue={valor ?? ""} placeholder={ejemplo} autoComplete="off" />
      </span>
      {ayuda && <span className="cl-campo__ayuda">{ayuda}</span>}
    </label>
  );
}

/** Una lista desplegable del diálogo de filtros; la primera opción, vacía, es «Todas». */
export function ListaFiltro({
  nombre,
  etiqueta,
  valor,
  todas,
  opciones,
}: {
  nombre: string;
  etiqueta: string;
  valor?: string;
  todas: string;
  opciones: { valor: string; texto: string }[];
}) {
  return (
    <label className="cl-campo">
      <span className="cl-campo__etiqueta">{etiqueta}</span>
      <span className="cl-entrada">
        <select name={nombre} defaultValue={valor ?? ""}>
          <option value="">{todas}</option>
          {opciones.map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.texto}
            </option>
          ))}
        </select>
        <Icono nombre="abajo" tam={16} />
      </span>
    </label>
  );
}

/** Un grupo de casillas del diálogo de filtros. */
export function CasillasFiltro({
  nombre,
  etiqueta,
  opciones,
  marcadas,
  columnas = 1,
}: {
  nombre: string;
  etiqueta: string;
  opciones: { valor: string; texto: ReactNode }[];
  marcadas: string[];
  columnas?: 1 | 2;
}) {
  return (
    <fieldset className="pn-ct-casillas">
      <legend className="cl-campo__etiqueta">{etiqueta}</legend>
      <div className={columnas === 2 ? "pn-ct-casillas__dos" : undefined}>
        {opciones.map((o) => (
          <label key={o.valor} className="cl-casilla">
            <input type="checkbox" name={nombre} value={o.valor} defaultChecked={marcadas.includes(o.valor)} />
            <span className="cl-casilla__texto">{o.texto}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

// ───────────────────────────── Tabla ─────────────────────────────

/** Tarjeta a todo el ancho: buscador, tabla y paginación. Sin filas, dice qué hacer. */
export function TarjetaTabla({
  etiqueta,
  barra,
  total,
  pagina,
  porPagina,
  ruta,
  parametros,
  vacia,
  children,
}: {
  /** Nombre accesible: «Registros de la bitácora». */
  etiqueta: string;
  barra?: ReactNode;
  total: number;
  pagina: number;
  porPagina: number;
  ruta: string;
  parametros: Parametros;
  /** `<SinFilas>`. */
  vacia: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="pn-tarjeta" aria-label={etiqueta}>
      {barra}
      {total > 0 ? (
        <>
          {children}
          <Paginacion total={total} pagina={pagina} porPagina={porPagina} ruta={ruta} parametros={plano(parametros, ["comprobante"])} />
        </>
      ) : (
        vacia
      )}
    </section>
  );
}

/** «Ningún registro coincide», con «Limpiar filtros». */
export function SinFilas({ titulo, texto = "Prueba con otras fechas o quita un filtro.", hrefLimpiar }: { titulo: string; texto?: string; hrefLimpiar?: string }) {
  return (
    <div className="pn-nada" role="status">
      <CajaIcono nombre="buscar" grande />
      <h2 className="cl-h2">{titulo}</h2>
      <p>{texto}</p>
      {hrefLimpiar && (
        <div className="pn-botones">
          <BotonEnlace compacto href={hrefLimpiar}>
            Limpiar filtros
          </BotonEnlace>
        </div>
      )}
    </div>
  );
}

/** El enlace de una fila de tabla: su primera celda; se puede tocar la fila entera. */
export function EnlaceTabla({ href, etiqueta, children }: { href: string; etiqueta?: string; children: ReactNode }) {
  return (
    <EnlaceQuieto className="pn-enlace-tabla" href={href} aria-label={etiqueta}>
      {children}
    </EnlaceQuieto>
  );
}

/** Dos líneas de una celda: el nombre y, en gris, lo que lo precisa. */
export function Dos({ principal, detalle }: { principal: ReactNode; detalle?: ReactNode }) {
  return (
    <>
      <span className="cl-tabla__principal">{principal}</span>
      {detalle && <span className="cl-tabla__sub">{detalle}</span>}
    </>
  );
}

// ───────────────────────────── Estado de una rifa ─────────────────────────────

/** Las etiquetas de estado como las lee la autoridad. */
const ESTADO: Partial<Record<EstadoRifa, { texto: string; clase: string; check?: boolean }>> = {
  en_venta: { texto: "A la venta", clase: "cl-etiqueta--exito", check: true },
  ventas_cerradas: { texto: "Ventas cerradas", clase: "cl-etiqueta--neutra" },
  sorteo_por_confirmar: { texto: "Por confirmar", clase: "cl-etiqueta--activa" },
  sorteada: { texto: "Sorteada", clase: "cl-etiqueta--neutra" },
  premio_entregado: { texto: "Premio entregado", clase: "", check: true },
  liquidada: { texto: "Liquidada", clase: "", check: true },
  suspendida: { texto: "Suspendida", clase: "cl-etiqueta--alerta" },
  cancelada: { texto: "Cancelada", clase: "cl-etiqueta--alerta" },
  autorizada: { texto: "Autorizada", clase: "cl-etiqueta--neutra" },
  radicada: { texto: "Radicada", clase: "cl-etiqueta--activa" },
};

export const ESTADOS_FILTRO_FISCAL: EstadoRifa[] = ["en_venta", "sorteo_por_confirmar", "sorteada", "premio_entregado", "liquidada", "suspendida", "cancelada"];

export function textoEstadoRifa(e: EstadoRifa): string {
  return ESTADO[e]?.texto ?? e;
}

export function EtiquetaEstadoRifa({ estado }: { estado: EstadoRifa }) {
  const e = ESTADO[estado] ?? { texto: estado, clase: "cl-etiqueta--neutra" };
  return (
    <span className={`cl-etiqueta ${e.clase}`.trim()}>
      {e.check && <Icono nombre="check" tam={16} />}
      {e.texto}
    </span>
  );
}
