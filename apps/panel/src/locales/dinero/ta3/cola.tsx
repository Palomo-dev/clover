/**
 * TA3 · Cola de sellado (componentes de servidor sin estado). Marcado de
 * diseno/sorteo/p/TA3a.html y TA3b.html. Una sola ancla (decisión del usuario):
 * Bitcoin con OpenTimestamps; la columna «Ancla rápida» del diseño no se muestra.
 */
import Link from "next/link";
import { TEXTO_ANCLA, type AnclaSello, type ColaSellado, type FilaLote, type PestanaSellado } from "@/datos/tipos/dinero";
import { EnlaceFila, urlCon, type Parametros } from "@/locales/cola";
import { hora, numero } from "@/locales/formato";
import { Icono } from "@/locales/Icono";

export const RUTA_SELLADO = "/sellado";

export const PESTANAS_SELLADO: { codigo: PestanaSellado; texto: string }[] = [
  { codigo: "lotes", texto: "Lotes" },
  { codigo: "falla", texto: "Con falla" },
  { codigo: "sellados", texto: "Sellados" },
];

export function leerPestanaSellado(v: string | undefined): PestanaSellado {
  return PESTANAS_SELLADO.some((p) => p.codigo === v) ? (v as PestanaSellado) : "lotes";
}

/** «00:55–01:00». */
export const franja = (l: Pick<FilaLote, "desde" | "hasta">, separador = "–") => `${hora(l.desde)}${separador}${hora(l.hasta)}`;

/** Línea de resumen bajo el título: «Hoy 3.412 sellados · 1.290 en camino · 4 con falla», o la de la pestaña «Con falla». */
export function textoResumen(cola: ColaSellado, pestana: PestanaSellado): string {
  if (pestana === "falla") {
    const lotes = cola.filas.total;
    const boletos = cola.filas.elementos.reduce((t, f) => t + f.boletos, 0);
    return `${numero(lotes)} ${lotes === 1 ? "lote" : "lotes"} con falla · ${numero(boletos)} ${boletos === 1 ? "boleto" : "boletos"}`;
  }
  const r = cola.resumen;
  return `Hoy ${numero(r.hoySellados)} sellados · ${numero(r.enCamino)} en camino · ${numero(r.conFalla)} con falla`;
}

export function CabeceraSellado({ resumen }: { resumen: string }) {
  return (
    <div className="cl-panel-cabecera">
      <div className="cl-pila px-ta3-titulo">
        <span className="cl-rotulo">Cola</span>
        <h1 className="cl-h2">Sellado de boletos</h1>
        <span className="cl-dato cl-texto-2">{resumen}</span>
      </div>
    </div>
  );
}

export function PestanasSellado({ actual, conteos }: { actual: PestanaSellado; conteos: Record<PestanaSellado, number | null> }) {
  return (
    <nav className="cl-pestanas px-pestanas px-ta3-pestanas" aria-label="Lotes de sellado">
      {PESTANAS_SELLADO.map((p) => {
        const n = conteos[p.codigo];
        return (
          <Link key={p.codigo} href={p.codigo === "lotes" ? RUTA_SELLADO : `${RUTA_SELLADO}?pestana=${p.codigo}`} aria-current={p.codigo === actual ? "page" : undefined}>
            {p.texto}
            {n !== null && n > 0 && <span className="cl-mono">{numero(n)}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

/** Estado del lote como en el diseño (`s-estado`): verde solo en «Sellado». */
export function EstadoLote({ l }: { l: FilaLote }) {
  switch (l.estado) {
    case "sellado":
      return (
        <span className="px-ta3-estado px-ta3-estado--ok">
          <Icono nombre="check" tam={16} />
          Sellado
        </span>
      );
    case "falla":
      return (
        <span className="px-ta3-estado px-ta3-estado--fallo">
          <Icono nombre="cerrar" tam={16} />
          Falla · intento {l.intentos}/{l.maxIntentos}
          {l.enRevision ? " · en revisión" : ""}
        </span>
      );
    case "esperando_bloque":
      return <span className="px-ta3-estado">Esperando bloque{l.enRevision ? " · en revisión" : ""}</span>;
    case "en_cola":
      return <span className="px-ta3-estado">En cola{l.enRevision ? " · en revisión" : ""}</span>;
  }
}

function CeldaLote({ l, href }: { l: FilaLote; href: string }) {
  return (
    <td>
      <EnlaceFila href={href}>
        <span className="cl-tabla__principal cl-mono">{l.id}</span>
        <span className="cl-tabla__sub">{franja(l)}</span>
      </EnlaceFila>
    </td>
  );
}

function celdaAncla(l: FilaLote) {
  if (l.estado === "sellado" && l.bloque !== undefined) return <td className="cl-mono">{numero(l.bloque)}</td>;
  if (l.estado === "esperando_bloque") return <td className="cl-texto-2">pendiente</td>;
  return <td className="cl-texto-2">—</td>;
}

export function TablaLotes({
  filas,
  pestana,
  ancla,
  elegido,
  href,
}: {
  filas: FilaLote[];
  pestana: PestanaSellado;
  ancla: AnclaSello;
  elegido?: string;
  href: (id: string) => string;
}) {
  const falla = pestana === "falla";
  return (
    <div className="cl-tabla-envoltura">
      <table className="cl-tabla px-ta3-tabla">
        <caption className="cl-oculto">{falla ? "Lotes con falla" : pestana === "sellados" ? "Lotes sellados" : "Lotes de sellado"}</caption>
        <thead>
          {falla ? (
            <tr>
              <th scope="col">Lote</th>
              <th scope="col" className="cl-tabla__num">
                Boletos
              </th>
              <th scope="col">Error</th>
              <th scope="col" className="cl-tabla__num">
                Intentos
              </th>
              <th scope="col">Próximo</th>
            </tr>
          ) : (
            <tr>
              <th scope="col">Lote</th>
              <th scope="col" className="cl-tabla__num">
                Boletos
              </th>
              <th scope="col">{TEXTO_ANCLA[ancla]}</th>
              <th scope="col">Estado</th>
            </tr>
          )}
        </thead>
        <tbody>
          {filas.map((l) => (
            <tr key={l.id} aria-selected={l.id === elegido}>
              <CeldaLote l={l} href={href(l.id)} />
              <td className="cl-tabla__num">{numero(l.boletos)}</td>
              {falla ? (
                <>
                  <td>{l.error ?? "—"}</td>
                  <td className="cl-tabla__num">
                    {l.intentos} de {l.maxIntentos}
                  </td>
                  <td className="cl-mono">{l.proximo ? hora(l.proximo) : "—"}</td>
                </>
              ) : (
                <>
                  {celdaAncla(l)}
                  <td>
                    <EstadoLote l={l} />
                  </td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Paginación «1 a 8 de 38» con flechas «Anterior» y «Siguiente». */
export function PaginacionSellado({ total, pagina, porPagina, p }: { total: number; pagina: number; porPagina: number; p: Parametros }) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  if (paginas <= 1) return null;
  const desde = (pagina - 1) * porPagina + 1;
  const hasta = Math.min(total, pagina * porPagina);
  const ir = (n: number) => urlCon(RUTA_SELLADO, p, { pagina: n === 1 ? undefined : n, id: undefined, accion: undefined });
  return (
    <div className="cl-paginacion">
      <span>{`${numero(desde)} a ${numero(hasta)} de ${numero(total)}`}</span>
      <nav className="cl-fila" aria-label="Páginas">
        {pagina > 1 ? (
          <Link className="cl-btn-icono" href={ir(pagina - 1)} aria-label="Anterior" scroll={false}>
            <Icono nombre="atras" />
          </Link>
        ) : (
          <button type="button" className="cl-btn-icono" aria-label="Anterior" disabled>
            <Icono nombre="atras" />
          </button>
        )}
        {pagina < paginas ? (
          <Link className="cl-btn-icono" href={ir(pagina + 1)} aria-label="Siguiente" scroll={false}>
            <Icono nombre="adelante" />
          </Link>
        ) : (
          <button type="button" className="cl-btn-icono" aria-label="Siguiente" disabled>
            <Icono nombre="adelante" />
          </button>
        )}
      </nav>
    </div>
  );
}
