/**
 * A7 Finanzas · encabezado, pestañas, herramientas, colas y paginación (componentes
 * de servidor). Todo es enlace o formulario GET: funciona con teclado y sin JavaScript.
 * Marcado de diseno/panel/fuente/A07.html y A07-1-conciliacion.html.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import type { Etiqueta as TEtiqueta, Loteria } from "@/datos/tipos/comun";
import {
  ETIQUETA_CONCILIACION, ETIQUETA_CONTRACARGO, ETIQUETA_DERECHOS, ETIQUETA_DESEMBOLSO, ETIQUETA_DEVOLUCION,
  type FilaConciliacion, type FilaContracargo, type FilaDerechos, type FilaDesembolso, type FilaDevolucion,
  type PestanaFinanzas, type ResumenFinanzas, type SegmentoDesembolsos,
} from "@/datos/tipos/dinero";
import { EnlaceFila, param, urlCon, type Parametros } from "@/locales/cola";
import { boleto, fecha, fechaHora, NOMBRE_LOTERIA, numero, pesos } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { pesosConSigno } from "../piezas";
import { dia, PESTANAS, plural, RUTA, SEGMENTOS, textoRetencion } from "./util";

/** Etiqueta de estado: «alerta» lleva el triángulo y «Conciliado» (éxito) el chulo, como en el diseño. */
export function EtiquetaA7({ etiqueta }: { etiqueta: TEtiqueta }) {
  return (
    <span className={`cl-etiqueta cl-etiqueta--${etiqueta.tono}`}>
      {etiqueta.tono === "alerta" && <Icono nombre="alerta" tam={16} />}
      {etiqueta.tono === "exito" && <Icono nombre="check" tam={16} />}
      {etiqueta.texto}
    </span>
  );
}

// ───────────────────────────── Encabezado y pestañas ─────────────────────────────

export function CabeceraFinanzas({ resumen, hrefCorte }: { resumen: ResumenFinanzas; hrefCorte: string }) {
  const corte = resumen.corte.error?.mostrado ?? resumen.corte.cuando;
  return (
    <div className="cl-panel-cabecera px-g2-cabecera">
      <h1 className="cl-h2">Finanzas</h1>
      <div className="cl-grupo-botones">
        <a className="cl-btn cl-btn--secundario" href={hrefCorte} download>
          <Icono nombre="descargar" />
          Descargar corte de la pasarela
        </a>
      </div>
      <p className="px-g2-resumen">
        {plural(resumen.pendientes, "pendiente", "pendientes")} · {plural(resumen.partidasAbiertas, "partida abierta", "partidas abiertas")} en la
        conciliación · {plural(resumen.desembolsosPorAprobar, "desembolso por aprobar", "desembolsos por aprobar")} · Corte de la pasarela{" "}
        {fechaHora(corte)}
      </p>
    </div>
  );
}

export function PestanasFinanzas({ resumen, actual }: { resumen: ResumenFinanzas; actual: PestanaFinanzas }) {
  return (
    <nav className="cl-pestanas px-g2-pestanas px-a7-pestanas" aria-label="Pestañas de Finanzas">
      {PESTANAS.map((p) => {
        const n = resumen.pestanas[p.codigo];
        return (
          <Link
            key={p.codigo}
            href={p.codigo === "desembolsos" ? RUTA : `${RUTA}?pestana=${p.codigo}`}
            aria-current={p.codigo === actual ? "page" : undefined}
          >
            {p.texto}
            {n !== null && n > 0 && (
              <span className="px-g2-cuenta">
                <span className="cl-oculto">, </span>
                {numero(n)}
                <span className="cl-oculto"> pendientes</span>
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

// ───────────────────────────── Herramientas de la cola ─────────────────────────────

/** Parámetros que conserva el buscador (todo menos la búsqueda, la página, el elegido y la acción). */
const CONSERVA = ["pestana", "segmento", "loteria", "rifador", "umbral"] as const;

function Buscador({ p }: { p: Parametros }) {
  return (
    <form role="search" action={RUTA} method="get" className="px-g2-flex px-a7-buscar">
      <label className="cl-entrada">
        <Icono nombre="buscar" />
        <span className="cl-oculto">Buscar por rifa, rifador o movimiento</span>
        <input name="q" type="search" placeholder="Buscar por rifa, rifador o movimiento" defaultValue={param(p, "q") ?? ""} />
      </label>
      {CONSERVA.map((k) => {
        const v = param(p, k);
        return v ? <input key={k} type="hidden" name={k} value={v} /> : null;
      })}
    </form>
  );
}

/** Chip con menú (Lotería, Rifador): `<details>` nativo, se abre con Enter o Espacio. */
function ChipMenu({
  texto,
  activo,
  opciones,
  hrefQuitar,
}: {
  texto: string;
  activo: boolean;
  opciones: { texto: string; href: string; actual: boolean }[];
  hrefQuitar: string;
}) {
  return (
    <details className="px-a7-menu">
      <summary className={`cl-chip${activo ? " is-activo" : ""}`}>
        {texto}
        <Icono nombre="abajo" tam={16} />
      </summary>
      <ul className="px-a7-menu__panel">
        {opciones.map((o) => (
          <li key={o.href}>
            <Link href={o.href} aria-current={o.actual ? "true" : undefined} scroll={false}>
              {o.actual && <Icono nombre="check" tam={16} />}
              {o.texto}
            </Link>
          </li>
        ))}
        {activo && (
          <li className="px-a7-menu__quitar">
            <Link href={hrefQuitar} scroll={false}>
              Quitar el filtro
            </Link>
          </li>
        )}
      </ul>
    </details>
  );
}

export function HerramientasCola({
  p,
  pestana,
  segmento,
  segmentos,
  rifadores,
}: {
  p: Parametros;
  pestana: PestanaFinanzas;
  segmento: SegmentoDesembolsos;
  segmentos: ResumenFinanzas["segmentos"];
  rifadores: { id: string; nombre: string }[];
}) {
  const sinPagina = { pagina: undefined, id: undefined, accion: undefined, partida: undefined, motivo: undefined };
  const loteria = param(p, "loteria") as Loteria | undefined;
  const rifador = param(p, "rifador");
  const umbral = param(p, "umbral") === "1";
  const nombreRifador = rifadores.find((r) => r.id === rifador)?.nombre;
  return (
    <div className="cl-panel-herramientas px-g2-herramientas">
      <Buscador p={p} />
      <ChipMenu
        texto={loteria ? NOMBRE_LOTERIA[loteria] ?? "Lotería" : "Lotería"}
        activo={!!loteria}
        hrefQuitar={urlCon(RUTA, p, { ...sinPagina, loteria: undefined })}
        opciones={(Object.keys(NOMBRE_LOTERIA) as Loteria[]).map((l) => ({
          texto: NOMBRE_LOTERIA[l],
          href: urlCon(RUTA, p, { ...sinPagina, loteria: l }),
          actual: l === loteria,
        }))}
      />
      <ChipMenu
        texto={nombreRifador ?? "Rifador"}
        activo={!!rifador}
        hrefQuitar={urlCon(RUTA, p, { ...sinPagina, rifador: undefined })}
        opciones={rifadores.map((r) => ({ texto: r.nombre, href: urlCon(RUTA, p, { ...sinPagina, rifador: r.id }), actual: r.id === rifador }))}
      />
      {pestana === "desembolsos" && (
        <>
          <nav className="cl-segmentado px-g2-flex px-a7-segmentado" aria-label="Estado de los desembolsos">
            {SEGMENTOS.map((s) => (
              <Link
                key={s.codigo}
                href={urlCon(RUTA, p, { ...sinPagina, segmento: s.codigo === "abiertos" ? undefined : s.codigo })}
                aria-current={s.codigo === segmento ? "page" : undefined}
                scroll={false}
              >
                {s.texto}
                {s.conConteo && <span className="px-g2-cuenta">{numero(segmentos[s.codigo])}</span>}
              </Link>
            ))}
          </nav>
          <Link
            className={`cl-chip${umbral ? " is-activo" : ""}`}
            href={urlCon(RUTA, p, { ...sinPagina, umbral: umbral ? undefined : "1" })}
            aria-current={umbral ? "true" : undefined}
            scroll={false}
          >
            {umbral && <Icono nombre="check" tam={16} />}
            Más de <span className="cl-dato">{pesos(20_000_000)}</span>
          </Link>
        </>
      )}
    </div>
  );
}

// ───────────────────────────── Paginación y ayuda ─────────────────────────────

export function PieCola({ ayuda, total, pagina, porPagina, p }: { ayuda: string; total: number; pagina: number; porPagina: number; p: Parametros }) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const desde = total === 0 ? 0 : (pagina - 1) * porPagina + 1;
  const hasta = Math.min(total, pagina * porPagina);
  const ir = (n: number) => urlCon(RUTA, p, { pagina: n === 1 ? undefined : n, id: undefined, accion: undefined, partida: undefined, motivo: undefined });
  return (
    <>
      <p className="px-g2-ayuda">{ayuda}</p>
      <div className="cl-paginacion">
        <span>{total === 0 ? "0 de 0" : `${numero(desde)} a ${numero(hasta)} de ${numero(total)}`}</span>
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
    </>
  );
}

// ───────────────────────────── Tablas ─────────────────────────────

interface FilaVista {
  id: string;
  nombre: string;
  /** Línea 2 de «Rifa»: partes que no se parten por dentro («MV-004812», «RF-00144»). */
  sub: string[];
  etiqueta: TEtiqueta;
  valor: string;
  /** Línea 2 de «Valor»: «Vence 04/12/2026» o «3 partidas · 2 abiertas». */
  subValor?: string[];
}

const NB = String.fromCharCode(160);
/** «3 partidas» sin partirse entre el número y la palabra. */
const junto = (texto: string) => texto.replace(/(\d) /g, `$1${NB}`);

/** Partes separadas por « · »: solo se parte entre partes o en sus espacios, nunca dentro de un id («RF-00146»). */
function Partes({ partes }: { partes: string[] }) {
  return (
    <>
      {partes.map((x, i) => (
        <span key={i}>
          {i > 0 && " · "}
          <span className={x.includes(" ") ? undefined : "px-a7-junto"}>{x}</span>
        </span>
      ))}
    </>
  );
}

function TablaCola({ titulo, columnaValor, filas, elegido, href }: { titulo: string; columnaValor: string; filas: FilaVista[]; elegido?: string; href: (id: string) => string }) {
  return (
    <div className="cl-tabla-envoltura">
      <table className="cl-tabla px-a7-tabla">
        <caption className="cl-oculto">{titulo}</caption>
        <thead>
          <tr>
            <th scope="col">Rifa</th>
            <th scope="col" className="px-a7-col-estado">
              Estado
            </th>
            <th scope="col" className="cl-tabla__num px-a7-col-valor">
              {columnaValor}
            </th>
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f.id} aria-selected={f.id === elegido}>
              <td>
                <EnlaceFila href={href(f.id)}>
                  <span className="px-g2-nombre" title={f.nombre}>
                    {f.nombre}
                  </span>
                  <span className="px-g2-sub-mono px-a7-sub">
                    <Partes partes={f.sub} />
                  </span>
                </EnlaceFila>
              </td>
              <td>
                <EtiquetaA7 etiqueta={f.etiqueta} />
              </td>
              <td className="cl-tabla__num">
                <span className="cl-tabla__dato">{f.valor}</span>
                {f.subValor && (
                  <span className="px-g2-sub-mono">
                    <Partes partes={f.subValor} />
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const textoSegmento: Record<SegmentoDesembolsos, string> = {
  abiertos: "abiertos",
  por_aprobar: "por aprobar",
  retenidos: "retenidos",
  pagados: "pagados",
};

/** Id que identifica cada fila de desembolso en la URL: el movimiento o, si aún no se pidió, la rifa. */
export const idDesembolso = (f: FilaDesembolso) => f.movimiento ?? f.rifa.id;

export function ColaDesembolsos({ filas, segmento, elegido, href }: { filas: FilaDesembolso[]; segmento: SegmentoDesembolsos; elegido?: string; href: (id: string) => string }) {
  return (
    <TablaCola
      titulo={`Desembolsos ${textoSegmento[segmento]}`}
      columnaValor="Valor"
      elegido={elegido}
      href={href}
      filas={filas.map((f) => {
        const subValor = f.estado === "pagado" && f.pagado
          ? `Pagado ${fecha(f.pagado)}`
          : f.estado === "retenido" && f.retencion
            ? textoRetencion(f.retencion)
            : f.vence
              ? `Vence ${dia(f.vence)}`
              : undefined;
        return {
          id: idDesembolso(f),
          nombre: f.rifa.nombre,
          sub: [f.movimiento ?? "Sin solicitud", f.rifa.id],
          etiqueta: ETIQUETA_DESEMBOLSO[f.estado],
          valor: pesos(f.valor),
          ...(subValor ? { subValor: [subValor] } : {}),
        };
      })}
    />
  );
}

export function ColaConciliacion({ filas, elegido, href }: { filas: FilaConciliacion[]; elegido?: string; href: (id: string) => string }) {
  return (
    <TablaCola
      titulo="Conciliación por rifa"
      columnaValor="Diferencia"
      elegido={elegido}
      href={href}
      filas={filas.map((f) => ({
        id: f.rifa.id,
        nombre: f.rifa.nombre,
        sub: [f.rifa.id, f.rifa.rifador],
        etiqueta: ETIQUETA_CONCILIACION[f.estado],
        valor: pesosConSigno(f.diferencia),
        subValor:
          f.estado === "con_diferencia"
            ? [junto(plural(f.partidas, "partida", "partidas")), junto(plural(f.partidasAbiertas, "abierta", "abiertas"))]
            : [junto(`${numero(f.boletos)} boletos`), junto(`${numero(f.pagos)} pagos`)],
      }))}
    />
  );
}

function subDerechos(f: FilaDerechos): string[] | undefined {
  if (f.estado === "girado" && f.girado) return [`Girado ${dia(f.girado)}`];
  if (f.estado === "pago_incompleto") return [`Consignó ${pesos(f.consignado).replace(" ", NB)}`, ...(f.recibido ? [fechaHora(f.recibido)] : [])];
  if (f.recibido) return [`Recibido ${fechaHora(f.recibido)}`];
  return undefined;
}

export function ColaDerechos({ filas, elegido, href }: { filas: FilaDerechos[]; elegido?: string; href: (id: string) => string }) {
  return (
    <TablaCola
      titulo="Derechos de explotación por rifa"
      columnaValor="Valor"
      elegido={elegido}
      href={href}
      filas={filas.map((f) => {
        const subValor = subDerechos(f);
        return {
          id: f.rifa.id,
          nombre: f.rifa.nombre,
          sub: [f.rifa.id, f.rifa.rifador],
          etiqueta: ETIQUETA_DERECHOS[f.estado],
          valor: pesos(f.valor),
          ...(subValor ? { subValor } : {}),
        };
      })}
    />
  );
}

export function ColaDevoluciones({ filas, elegido, href }: { filas: FilaDevolucion[]; elegido?: string; href: (id: string) => string }) {
  return (
    <TablaCola
      titulo="Devoluciones"
      columnaValor="Valor"
      elegido={elegido}
      href={href}
      filas={filas.map((f) => {
        const subValor = f.pagada ? `Pagada ${dia(f.pagada)}` : f.vence ? `Vence ${dia(f.vence)}` : undefined;
        return {
          id: f.id,
          nombre: f.rifa.nombre,
          sub: [f.id, f.rifa.id, f.destinatarios > 1 ? junto(`${numero(f.destinatarios)} compradores`) : f.primerDestinatario.alias],
          etiqueta: ETIQUETA_DEVOLUCION[f.estado],
          valor: pesos(f.valor),
          ...(subValor ? { subValor: [subValor] } : {}),
        };
      })}
    />
  );
}

export function ColaContracargos({ filas, elegido, href }: { filas: FilaContracargo[]; elegido?: string; href: (id: string) => string }) {
  return (
    <TablaCola
      titulo="Contracargos"
      columnaValor="Valor"
      elegido={elegido}
      href={href}
      filas={filas.map((f) => ({
        id: f.id,
        nombre: f.rifa.nombre,
        sub: [f.id, f.usuario.alias, `N.º${NB}${boleto(f.boleto, f.rifa.boletos)}`],
        etiqueta: ETIQUETA_CONTRACARGO[f.estado],
        valor: pesos(f.valor),
        subValor: [`Vence ${dia(f.vence)}`],
      }))}
    />
  );
}

/** Aviso sobre la cola (alerta de contracargos, error del corte). */
export function AvisoCola({ children, alerta = false }: { children: ReactNode; alerta?: boolean }) {
  return (
    <div className={`cl-aviso px-g2-aviso-cola${alerta ? " cl-aviso--alerta" : ""}`} role={alerta ? "alert" : "note"}>
      <Icono nombre={alerta ? "alerta" : "info"} />
      <p className="cl-cuerpo">{children}</p>
    </div>
  );
}
