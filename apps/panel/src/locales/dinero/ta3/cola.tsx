/**
 * TA3 · Cola de sellado (componentes de servidor sin estado). Una sola ancla (decisión del
 * usuario): Bitcoin con OpenTimestamps.
 */
import type { ColaSellado, FilaLote, PestanaSellado } from "@/datos/tipos/dinero";
import { urlCon, type Parametros } from "@/locales/cola";
import { ColaSinFilas } from "@/locales/estados";
import { hora, numero } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { Cola, Fila, Herramientas } from "@/locales/marco";

export const RUTA_SELLADO = "/sellado";

export const PESTANAS_SELLADO: { codigo: PestanaSellado; texto: string }[] = [
  { codigo: "lotes", texto: "Lotes" },
  { codigo: "falla", texto: "Con falla" },
  { codigo: "sellados", texto: "Sellados" },
];

const VACIA: Record<PestanaSellado, string> = { lotes: "No hay lotes por sellar.", falla: "No hay lotes con falla.", sellados: "No hay lotes sellados." };

export function leerPestanaSellado(v: string | undefined): PestanaSellado {
  return PESTANAS_SELLADO.some((p) => p.codigo === v) ? (v as PestanaSellado) : "lotes";
}

/** «09:45 a 09:50». */
export const franja = (l: Pick<FilaLote, "desde" | "hasta">) => `${hora(l.desde)} a ${hora(l.hasta)}`;

/** «412 boletos», «1 boleto». */
export const boletosDe = (n: number) => `${numero(n)} ${n === 1 ? "boleto" : "boletos"}`;

/** Línea bajo el título: «Hoy: 3.412 boletos sellados · 1.290 en camino · 4 con falla». */
export function textoResumen(cola: ColaSellado): string {
  const r = cola.resumen;
  return `Hoy: ${numero(r.hoySellados)} boletos sellados · ${numero(r.enCamino)} en camino · ${numero(r.conFalla)} con falla`;
}

/** «1 lote con falla», en negro junto al título. Sin fallas no sale. */
export function MarcaFalla({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span className="cl-etiqueta cl-etiqueta--activa">
      <Icono nombre="alerta" tam={16} />
      {numero(n)} {n === 1 ? "lote" : "lotes"} con falla
    </span>
  );
}

/** Lo que dice cada fila a la derecha: el estado y su dato. */
export function estadoDeFila(l: FilaLote): { dato: string; detalle?: string } {
  const con = (dato: string, detalle?: string) => {
    const texto = [detalle, l.enRevision ? "En revisión" : undefined].filter(Boolean).join(" · ");
    return { dato, ...(texto ? { detalle: texto } : {}) };
  };
  switch (l.estado) {
    case "sellado":
      return con("Sellado", l.bloque !== undefined ? `Bloque ${numero(l.bloque)}` : undefined);
    case "falla":
      return con("Falla", `Intento ${l.intentos} de ${l.maxIntentos}`);
    case "esperando_bloque":
      return con("Esperando", "Bitcoin");
    case "en_cola":
      return con("En cola");
  }
}

export function ListaLotes({ cola, pestana, elegido, p }: { cola: ColaSellado; pestana: PestanaSellado; elegido?: string; p: Parametros }) {
  return (
    <Cola
      etiqueta="Cola de lotes"
      ruta={RUTA_SELLADO}
      parametros={p}
      rotulos={["Lote", "Estado"]}
      total={cola.filas.total}
      pagina={cola.filas.pagina}
      porPagina={cola.filas.porPagina}
      herramientas={<Herramientas ruta={RUTA_SELLADO} parametros={p} buscar="Lote, rifa o boleto" etiquetaBuscar="Buscar por lote, rifa o boleto" />}
      vacia={<ColaSinFilas ruta={RUTA_SELLADO} parametros={p} ninguno="Ningún lote" titulo={VACIA[pestana]} />}
    >
      {cola.filas.elementos.map((l) => {
        const e = estadoDeFila(l);
        return (
          <Fila
            key={l.id}
            href={urlCon(RUTA_SELLADO, p, { id: l.id, accion: undefined })}
            elegida={l.id === elegido}
            titulo={l.id}
            detalle={`${franja(l)} · ${boletosDe(l.boletos)}`}
            dato={e.dato}
            {...(e.detalle ? { datoDetalle: e.detalle } : {})}
          />
        );
      })}
    </Cola>
  );
}
