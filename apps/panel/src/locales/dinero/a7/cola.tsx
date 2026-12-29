/**
 * A7 Finanzas · la cola: segmentos de los desembolsos, filtros y las filas de cada pestaña
 * (componentes de servidor). Todo es enlace o formulario GET: funciona sin JavaScript.
 */
import type { ReactNode } from "react";
import type { Etiqueta as TEtiqueta, Loteria } from "@/datos/tipos/comun";
import type {
  FilaConciliacion, FilaContracargo, FilaDerechos, FilaDesembolso, FilaDevolucion, PestanaFinanzas, ResumenFinanzas, SegmentoDesembolsos,
} from "@/datos/tipos/dinero";
import { urlCon, type Parametros } from "@/locales/cola";
import { ColaSinFilas, ColaVacia } from "@/locales/estados";
import { NOMBRE_LOTERIA, numero, pesos } from "@/locales/formato";
import { BotonEnlace, EnlaceQuieto, Fila, type Filtro } from "@/locales/marco";
import { Etiq } from "@/locales/operacion/piezas";
import { pesosConSigno, sinSigla } from "../piezas";
import {
  lineaConciliacion, lineaContracargo, lineaDerechos, lineaDesembolso, lineaDevolucion, NOMBRE_FILAS, plural, RUTA, SEGMENTOS, VACIO, VACIO_SEGMENTO,
  boletosDe,
} from "./util";

/** Etiqueta de estado: lo que está en marcha en negro, lo que falló en rojo y lo demás con borde. */
export function EtiquetaA7({ etiqueta }: { etiqueta: TEtiqueta }) {
  if (etiqueta.tono === "pendiente") return <Etiq texto={etiqueta.texto} tono="activa" />;
  return <Etiq texto={etiqueta.texto} tono={etiqueta.tono} {...(etiqueta.tono === "exito" ? { icono: "check" } : {})} />;
}

/** «Abiertos 10 · Por aprobar 4 · Retenidos 6 · Pagados», bajo el buscador. */
export function Segmentos({ p, actual, conteos }: { p: Parametros; actual: SegmentoDesembolsos; conteos: ResumenFinanzas["segmentos"] }) {
  return (
    <nav className="pn-subcolas" aria-label="Estado de los desembolsos">
      {SEGMENTOS.filter((s) => s.codigo !== "solos" || conteos.solos !== undefined).map((s) => (
        <EnlaceQuieto
          key={s.codigo}
          className={`cl-etiqueta cl-etiqueta--${s.codigo === actual ? "activa" : "neutra"}`}
          href={urlCon(RUTA, p, {
            segmento: s.codigo === "abiertos" ? undefined : s.codigo,
            pagina: undefined, id: undefined, accion: undefined, motivo: undefined, filtros: undefined,
          })}
          aria-current={s.codigo === actual ? "page" : undefined}
        >
          {s.texto}
          {(conteos[s.codigo] ?? 0) > 0 && <b>{numero(conteos[s.codigo] ?? 0)}</b>}
        </EnlaceQuieto>
      ))}
    </nav>
  );
}

export function filtrosDe(pestana: PestanaFinanzas, rifadores: { id: string; nombre: string }[]): Filtro[] {
  return [
    { nombre: "rifador", etiqueta: "Rifador", opciones: [{ valor: "", texto: "Todos" }, ...rifadores.map((r) => ({ valor: r.id, texto: r.nombre }))] },
    {
      nombre: "loteria",
      etiqueta: "Lotería",
      opciones: [{ valor: "", texto: "Todas" }, ...(Object.keys(NOMBRE_LOTERIA) as Loteria[]).map((l) => ({ valor: l, texto: NOMBRE_LOTERIA[l] }))],
    },
    ...(pestana === "desembolsos"
      ? [{ nombre: "umbral", etiqueta: "Valor", opciones: [{ valor: "", texto: "Cualquiera" }, { valor: "1", texto: `Más de ${pesos(20_000_000)}` }] }]
      : []),
  ];
}

/** Lo que dice la cola sin filas: por la búsqueda, por los filtros o porque no hay nada. */
export function SinFilas({
  p, pestana, segmento, filtros, abiertos,
}: {
  p: Parametros;
  pestana: Exclude<PestanaFinanzas, "comisiones">;
  segmento: SegmentoDesembolsos;
  filtros: Filtro[];
  /** Desembolsos abiertos: sin ninguno, no hay a dónde volver. */
  abiertos: number;
}) {
  const v = pestana === "desembolsos" ? VACIO_SEGMENTO[segmento] : VACIO[pestana];
  const buscando = !!p.q || filtros.some((f) => p[f.nombre]);
  if (!buscando && pestana === "desembolsos" && segmento !== "abiertos" && abiertos > 0) {
    return (
      <ColaVacia
        {...v}
        accion={<BotonEnlace compacto href={urlCon(RUTA, p, { segmento: undefined, pagina: undefined, id: undefined })}>Ver los abiertos</BotonEnlace>}
      />
    );
  }
  return <ColaSinFilas ruta={RUTA} parametros={p} filtros={filtros} ninguno={p.q ? "Nada" : `${/ón$|rifa$/.test(NOMBRE_FILAS[pestana][0]) ? "Ninguna" : "Ningún"} ${NOMBRE_FILAS[pestana][0]}`} {...v} />;
}

// ───────────────────────────── Filas ─────────────────────────────

interface PropsFilas<T> {
  filas: T[];
  elegido?: string;
  href: (id: string) => string;
  /** Día de la historia, «2026-12-04». */
  hoy: string;
}

/** Id que identifica cada fila de desembolso en la URL: el movimiento o, si aún no se pidió, la rifa. */
export const idDesembolso = (f: FilaDesembolso) => f.movimiento ?? f.rifa.id;

const rifaYRifador = (r: { id: string; rifador: string }) => `${r.id} · ${sinSigla(r.rifador)}`;

export function FilasDesembolsos({ filas, elegido, href, hoy }: PropsFilas<FilaDesembolso>): ReactNode {
  return filas.map((f) => {
    const id = idDesembolso(f);
    return <Fila key={id} href={href(id)} elegida={id === elegido} titulo={f.rifa.nombre} detalle={rifaYRifador(f.rifa)} dato={pesos(f.valor, f.rifa.moneda)} datoDetalle={lineaDesembolso(f, hoy)} />;
  });
}

export function FilasConciliacion({ filas, elegido, href }: Omit<PropsFilas<FilaConciliacion>, "hoy">): ReactNode {
  return filas.map((f) => (
    <Fila
      key={f.rifa.id}
      href={href(f.rifa.id)}
      elegida={f.rifa.id === elegido}
      titulo={f.rifa.nombre}
      detalle={f.estado === "con_diferencia" ? rifaYRifador(f.rifa) : `${f.rifa.id} · ${plural(f.pagos, "pago", "pagos")}`}
      dato={pesosConSigno(f.diferencia)}
      datoDetalle={lineaConciliacion(f)}
    />
  ));
}

export function FilasDerechos({ filas, elegido, href, hoy }: PropsFilas<FilaDerechos>): ReactNode {
  return filas.map((f) => (
    <Fila key={f.rifa.id} href={href(f.rifa.id)} elegida={f.rifa.id === elegido} titulo={f.rifa.nombre} detalle={rifaYRifador(f.rifa)} dato={pesos(f.valor, f.rifa.moneda)} datoDetalle={lineaDerechos(f, hoy)} />
  ));
}

export function FilasDevoluciones({ filas, elegido, href, hoy }: PropsFilas<FilaDevolucion>): ReactNode {
  return filas.map((f) => (
    <Fila
      key={f.id}
      href={href(f.id)}
      elegida={f.id === elegido}
      titulo={f.rifa.nombre}
      detalle={`${f.rifa.id} · ${f.destinatarios > 1 ? `${numero(f.destinatarios)} compradores` : f.primerDestinatario.alias}`}
      dato={pesos(f.valor, f.rifa.moneda)}
      datoDetalle={lineaDevolucion(f, hoy)}
    />
  ));
}

export function FilasContracargos({ filas, elegido, href, hoy }: PropsFilas<FilaContracargo>): ReactNode {
  return filas.map((f) => (
    <Fila
      key={f.id}
      href={href(f.id)}
      elegida={f.id === elegido}
      titulo={`${f.usuario.alias} · ${(f.boletos?.length ?? 1) > 1 ? "boletos" : "boleto"} ${boletosDe(f)}`}
      detalle={`${f.id} · ${f.rifa.nombre}`}
      dato={pesos(f.valor, f.rifa.moneda)}
      datoDetalle={lineaContracargo(f, hoy)}
    />
  ));
}

export const ROTULOS: Record<Exclude<PestanaFinanzas, "comisiones">, readonly [string, string]> = {
  desembolsos: ["Rifa y rifador", "Valor"],
  conciliacion: ["Rifa", "Diferencia"],
  derechos: ["Rifa", "Derechos"],
  devoluciones: ["Rifa y a quién", "Valor"],
  contracargos: ["Comprador", "Valor"],
};
