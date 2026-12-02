import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { marcarLoteRevision, reintentarLote } from "@/acciones/dinero";
import { obtenerRepositorio } from "@/datos";
import type { Resultado } from "@/datos/tipos/comun";
import { ColaVacia } from "@/locales/bloques";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { exigirPantalla } from "@/locales/sesion";
import {
  CabeceraSellado, leerPestanaSellado, PaginacionSellado, PestanasSellado, RUTA_SELLADO, TablaLotes, textoResumen,
} from "@/locales/dinero/ta3/cola";
import { DetalleLoteVista, type ContextoTa3 } from "@/locales/dinero/ta3/detalle";
import { DialogosLote, type AccionLote } from "@/locales/dinero/ta3/dialogos";

export const metadata = { title: "Sellado de boletos" };

const POR_PAGINA = 8;

/** Acciones del servidor de TA3 (src/acciones/dinero.ts). */
const servidor: Record<"reintentarLote" | "marcarLoteRevision", AccionLote> = { reintentarLote, marcarLoteRevision };

function exigir<T>(r: Resultado<T>): T {
  if (r.ok) return r.valor;
  if (r.error === "sin_permiso") redirect("/sin-permiso");
  throw new Error(r.mensaje);
}

const VACIO = { lotes: "No hay lotes por sellar.", falla: "No hay lotes con falla.", sellados: "No hay lotes sellados." } as const;

/**
 * TA3 · Cola de sellado. Mesas: TA3a `/sellado?id=L-0951` · TA3b `/sellado?pestana=falla&id=L-0953`
 * · diálogos `accion=reintentar|revision`. `Pantalla` no tiene TA3: «A10» solo decide la
 * redirección del rol de fiscalización; manda el permiso `sellado.ver`.
 */
export default async function Sellado({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A10", "sellado.ver");
  const repo = obtenerRepositorio();
  const pestana = leerPestanaSellado(param(p, "pestana"));
  const pagina = Math.max(1, Math.floor(Number(param(p, "pagina") ?? 1)) || 1);
  const q = param(p, "q")?.trim();
  const [cola, equipo] = await Promise.all([
    repo.colaSellado(token, { pestana, pagina, porPagina: POR_PAGINA, ...(q ? { busqueda: q } : {}) }).then(exigir),
    repo.equipo(),
  ]);
  const id = param(p, "id") ?? cola.filas.elementos[0]?.id;
  const pp: Parametros = id ? { ...p, id } : p;
  const c: ContextoTa3 = { yo: sesion.persona.clave, equipo, p: pp };
  const accion = param(p, "accion");
  const volver = urlCon(RUTA_SELLADO, pp, { accion: undefined });

  let detalle: ReactNode = (
    <div className="cl-detalle__cuerpo">
      <p className="cl-cuerpo cl-texto-2">Elige un lote de la cola para ver su detalle.</p>
    </div>
  );
  let dialogos: ReactNode = null;
  if (id) {
    const r = await repo.detalleLote(token, id);
    if (r.ok) {
      const hay = { reintentar: true, marcarRevision: true };
      detalle = <DetalleLoteVista d={r.valor} c={c} servidor={hay} />;
      dialogos = (
        <DialogosLote
          d={r.valor}
          c={c}
          volver={volver}
          {...(accion ? { accion } : {})}
          acciones={{ reintentar: servidor.reintentarLote, marcarRevision: servidor.marcarLoteRevision }}
        />
      );
    } else {
      if (r.error === "sin_permiso") redirect("/sin-permiso");
      detalle = (
        <div className="cl-detalle__cuerpo">
          <p className="cl-cuerpo cl-texto-2">{r.mensaje}</p>
        </div>
      );
    }
  }

  return (
    <div className="cl-panel-area px-ta3">
      <section className="cl-panel-cola" aria-label="Cola de lotes">
        <CabeceraSellado resumen={textoResumen(cola, pestana)} />
        <PestanasSellado actual={pestana} conteos={cola.resumen.pestanas} />
        {cola.filas.elementos.length > 0 ? (
          <TablaLotes
            filas={cola.filas.elementos}
            pestana={pestana}
            ancla={cola.ancla}
            {...(id ? { elegido: id } : {})}
            href={(x) => urlCon(RUTA_SELLADO, p, { id: x, accion: undefined })}
          />
        ) : (
          <div className="px-ta3-vacio">
            <ColaVacia titulo={VACIO[pestana]} />
          </div>
        )}
        <PaginacionSellado total={cola.filas.total} pagina={cola.filas.pagina} porPagina={cola.filas.porPagina} p={p} />
      </section>
      <aside className="cl-detalle" aria-label="Detalle del lote">
        {detalle}
      </aside>
      {dialogos}
    </div>
  );
}
