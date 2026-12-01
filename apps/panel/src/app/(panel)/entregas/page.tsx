import { redirect } from "next/navigation";
import { obtenerRepositorio } from "@/datos";
import type { IdRifa, IdUsuario, Loteria } from "@/datos/tipos/comun";
import type { FilaEntrega, PestanaEntregas } from "@/datos/tipos/dinero";
import { ColaVacia } from "@/locales/bloques";
import { param, type Parametros } from "@/locales/cola";
import { NOMBRE_LOTERIA } from "@/locales/formato";
import { exigirPantalla } from "@/locales/sesion";
import { ColaEntregas } from "@/locales/dinero/a8/ColaEntregas";
import { DetalleEntrega } from "@/locales/dinero/a8/DetalleEntrega";
import {
  BuscadorG2, CabeceraG2, ChipAlterno, ChipMenu, PaginacionG2, PestanasG2, plural,
} from "@/locales/dinero/a8/piezas";

export const metadata = { title: "Entregas" };

const RUTA = "/entregas";
const PESTANAS: PestanaEntregas[] = ["pendientes", "cerradas", "todas"];
const VACIA: Record<PestanaEntregas, string> = {
  pendientes: "No hay entregas pendientes.",
  cerradas: "No hay entregas cerradas.",
  todas: "No hay entregas.",
};

/**
 * A8 · Entregas. Estados por URL: principal `?id=RF-00143` · vencida `?id=RF-00146`
 * · esperando resultado `?id=RF-00139` · `&accion=cerrar|corregir|incumplimiento|escribir`.
 */
export default async function Entregas({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A8", "entregas.ver");
  const repo = obtenerRepositorio();
  const pedida = param(p, "pestana") as PestanaEntregas | undefined;
  const pestana: PestanaEntregas = pedida && PESTANAS.includes(pedida) ? pedida : "pendientes";
  const loteria = param(p, "loteria") as Loteria | undefined;
  const rifador = param(p, "rifador") as IdUsuario | undefined;
  const busqueda = param(p, "q");
  const r = await repo.colaEntregas(token, {
    pestana,
    pagina: Math.max(1, Number(param(p, "pagina") ?? 1) || 1),
    ...(param(p, "vencidas") === "1" ? { vencidas: true } : {}),
    ...(loteria && loteria in NOMBRE_LOTERIA ? { loteria } : {}),
    ...(rifador ? { rifador } : {}),
    ...(busqueda ? { busqueda } : {}),
  });
  if (!r.ok) {
    if (r.error === "sin_permiso") redirect("/sin-permiso");
    throw new Error(r.mensaje);
  }
  const cola = r.valor;
  const filas = cola.filas.elementos;
  const id = (param(p, "id") ?? filas[0]?.rifa.id) as IdRifa | undefined;
  const detalle = id ? await repo.detalleEntrega(token, id) : null;
  const equipo = await repo.equipo();

  // Opciones del chip «Rifador»: los rifadores de todas las entregas.
  const rifadores = new Map<string, string>();
  for (let pagina = 1, total = Infinity; (pagina - 1) * 8 < total && pagina <= 20; pagina++) {
    const t = await repo.colaEntregas(token, { pestana: "todas", pagina });
    if (!t.ok) break;
    total = t.valor.filas.total;
    t.valor.filas.elementos.forEach((f: FilaEntrega) => rifadores.set(f.rifa.rifadorId, f.rifa.rifador));
  }

  const s = cola.resumen;
  return (
    <div className="px-g2-pagina">
      <CabeceraG2
        titulo="Entregas"
        resumen={`${plural(s.pendientes, "pendiente", "pendientes")} · ${plural(s.vencidas, "vencida", "vencidas")} · Plazo: ${s.plazoDias} días desde la confirmación del sorteo`}
      />
      <PestanasG2
        ruta={RUTA}
        parametros={p}
        actual={pestana}
        etiqueta="Entregas por estado"
        pestanas={[
          { codigo: "pendientes", texto: "Pendientes", conteo: s.pestanas.pendientes },
          { codigo: "cerradas", texto: "Cerradas" },
          { codigo: "todas", texto: "Todas" },
        ]}
      />
      <div className="cl-panel-area">
        <section className="cl-panel-cola" aria-label="Cola de entregas">
          <div className="cl-panel-herramientas px-g2-herramientas">
            <BuscadorG2 ruta={RUTA} parametros={p} texto="Buscar por rifa, ganador o boleto" id="a8-buscar" />
            <ChipAlterno ruta={RUTA} parametros={p} clave="vencidas" texto="Vencidas" conteo={s.vencidas} />
            <ChipMenu
              ruta={RUTA}
              parametros={p}
              clave="loteria"
              texto="Lotería"
              todos="Todas"
              opciones={(Object.keys(NOMBRE_LOTERIA) as Loteria[]).map((l) => ({ valor: l, texto: NOMBRE_LOTERIA[l] }))}
            />
            <ChipMenu
              ruta={RUTA}
              parametros={p}
              clave="rifador"
              texto="Rifador"
              opciones={[...rifadores].map(([valor, texto]) => ({ valor, texto })).sort((a, b) => a.texto.localeCompare(b.texto, "es"))}
            />
          </div>
          {filas.length === 0 ? (
            <ColaVacia titulo={busqueda || loteria || rifador || param(p, "vencidas") ? "No hay entregas con esos filtros." : VACIA[pestana]} />
          ) : (
            <ColaEntregas filas={filas} elegida={id} ruta={RUTA} parametros={p} />
          )}
          <p className="px-g2-ayuda">Al cerrar una entrega, la rifa pasa a Premio entregado y Finanzas puede pagar al rifador.</p>
          <PaginacionG2 ruta={RUTA} parametros={p} total={cola.filas.total} pagina={cola.filas.pagina} porPagina={cola.filas.porPagina} />
        </section>
        {detalle?.ok ? (
          <DetalleEntrega d={detalle.valor} sesion={sesion} equipo={equipo} parametros={p} accion={param(p, "accion")} />
        ) : (
          <aside className="cl-detalle" aria-label="Detalle">
            <div className="cl-detalle__cuerpo">
              <p className="cl-cuerpo cl-texto-2">
                {detalle && !detalle.ok ? "No encontramos esa entrega. Elige otra de la cola." : "Elige una entrega de la cola para ver su detalle."}
              </p>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
