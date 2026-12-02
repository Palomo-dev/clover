import Link from "next/link";
import { redirect } from "next/navigation";
import { obtenerRepositorio } from "@/datos";
import type { ClavePersona, IdCaso, IdRifa } from "@/datos/tipos/comun";
import type { PestanaReclamos, SegmentoReclamos } from "@/datos/tipos/dinero";
import { ColaVacia } from "@/locales/bloques";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { Icono } from "@/locales/Icono";
import { exigirPantalla } from "@/locales/sesion";
import { PERMISOS_POR_ROL } from "@/reglas/permisos";
import { BuscadorG2, CabeceraG2, ChipAlterno, ChipMenu, PaginacionG2, PestanasG2, plural } from "@/locales/dinero/a8/piezas";
import { ColaReclamos, type IngresoFila } from "@/locales/dinero/a9/ColaReclamos";
import { DetalleCaso } from "@/locales/dinero/a9/DetalleCaso";

export const metadata = { title: "Reclamos y fraude" };

const RUTA = "/reclamos";
const PESTANAS: PestanaReclamos[] = ["casos", "alertas", "bloqueos"];
const VACIA: Record<PestanaReclamos, string> = {
  casos: "No hay casos por resolver.",
  alertas: "No hay alertas por revisar.",
  bloqueos: "No hay bloqueos por revisar.",
};

/**
 * A9 · Reclamos y fraude. Estados por URL: principal `?id=CS-0418` · alerta
 * `?pestana=alertas&id=CS-0423` · bloqueo `?pestana=bloqueos&id=CS-0428`
 * · `&accion=resolver|cerrar-sin-accion|bloquear|descartar|levantar|escalar|reasignar|levantar-cuenta`.
 */
export default async function Reclamos({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A9", "reclamos.ver");
  const repo = obtenerRepositorio();
  const pedida = param(p, "pestana") as PestanaReclamos | undefined;
  const pestana: PestanaReclamos = pedida && PESTANAS.includes(pedida) ? pedida : "casos";
  const segmento: SegmentoReclamos = param(p, "segmento") === "cerrados" ? "cerrados" : "abiertos";
  const rifa = param(p, "rifa") as IdRifa | undefined;
  const responsable = param(p, "responsable") as ClavePersona | undefined;
  const busqueda = param(p, "q");
  const r = await repo.colaReclamos(token, {
    pestana,
    segmento,
    pagina: Math.max(1, Number(param(p, "pagina") ?? 1) || 1),
    ...(param(p, "mios") === "1" ? { asignadosAMi: true } : {}),
    ...(rifa ? { rifa } : {}),
    ...(responsable ? { responsable } : {}),
    ...(busqueda ? { busqueda } : {}),
  });
  if (!r.ok) {
    if (r.error === "sin_permiso") redirect("/sin-permiso");
    throw new Error(r.mensaje);
  }
  const cola = r.valor;
  const filas = cola.filas.elementos;
  const id = (param(p, "id") ?? filas[0]?.id) as IdCaso | undefined;
  const detalle = id ? await repo.detalleCaso(token, id) : null;
  const equipo = await repo.equipo();

  // A-07: la fila no trae canal ni motivo del ingreso bloqueado; se leen del detalle (pocas por página).
  const ingresos: Record<string, IngresoFila> = {};
  for (const f of filas) {
    if (f.clase !== "ingreso_bloqueado") continue;
    const det = f.id === id && detalle?.ok ? detalle : await repo.detalleCaso(token, f.id);
    if (det.ok && det.valor.tipo === "alerta" && det.valor.ingreso) ingresos[f.id] = { canal: det.valor.ingreso.canal, motivo: det.valor.ingreso.motivo };
  }

  // Opciones del chip «Rifa»: las rifas de los casos de esta pestaña y este segmento.
  const rifas = new Map<string, string>();
  for (let pagina = 1, total = Infinity; (pagina - 1) * 8 < total && pagina <= 20; pagina++) {
    const t = await repo.colaReclamos(token, { pestana, segmento, pagina });
    if (!t.ok) break;
    total = t.valor.filas.total;
    for (const f of t.valor.filas.elementos) if (f.rifa) rifas.set(f.rifa.id, `${f.rifa.id} · ${f.rifa.nombre}`);
  }
  const responsables = equipo.filter((x) => PERMISOS_POR_ROL[x.rol].includes("reclamos.resolver"));

  const s = cola.resumen;
  const segmentoHref = (sg: SegmentoReclamos) => urlCon(RUTA, p, { segmento: sg === "abiertos" ? undefined : sg, pagina: undefined, id: undefined, accion: undefined });
  const filtrada = !!(busqueda || rifa || responsable || param(p, "mios"));

  return (
    <div className="px-g2-pagina">
      <CabeceraG2
        titulo="Reclamos y fraude"
        resumen={`${plural(s.pendientes, "pendiente", "pendientes")} · ${plural(s.pestanas.casos, "caso de soporte", "casos de soporte")} · ${plural(s.pestanas.alertas, "alerta de fraude", "alertas de fraude")} · ${plural(s.pestanas.bloqueos, "bloqueo en chats", "bloqueos en chats")}`}
      />
      <PestanasG2
        ruta={RUTA}
        parametros={p}
        actual={pestana}
        etiqueta="Tipos de caso"
        limpiar={["rifa", "usuario"]}
        pestanas={[
          { codigo: "casos", texto: "Casos de soporte", conteo: s.pestanas.casos },
          { codigo: "alertas", texto: "Alertas de fraude", conteo: s.pestanas.alertas },
          { codigo: "bloqueos", texto: "Bloqueos en chats", conteo: s.pestanas.bloqueos },
        ]}
      />
      {pestana !== "casos" && (
        <div className="cl-aviso px-g2-aviso-ancho" role="note">
          <Icono nombre="asistente" />
          <p>Las alertas las marca el asistente o una regla automática. Son sugerencias: nada se bloquea ni se sanciona hasta que una persona decida.</p>
        </div>
      )}
      <div className="cl-panel-area">
        <section className="cl-panel-cola" aria-label="Cola de casos">
          <div className="cl-panel-herramientas px-g2-herramientas">
            <BuscadorG2 ruta={RUTA} parametros={p} texto="Buscar por caso, usuario o rifa" id="a9-buscar" />
            <nav className="cl-segmentado px-g2-segmentado-corto" aria-label="Casos abiertos o cerrados">
              <Link href={segmentoHref("abiertos")} aria-current={segmento === "abiertos" ? "page" : undefined} scroll={false}>
                Abiertos
              </Link>
              <Link href={segmentoHref("cerrados")} aria-current={segmento === "cerrados" ? "page" : undefined} scroll={false}>
                Cerrados
              </Link>
            </nav>
            <ChipAlterno ruta={RUTA} parametros={p} clave="mios" texto="Asignados a mí" conteo={s.asignadosAMi} />
            <ChipMenu
              ruta={RUTA}
              parametros={p}
              clave="rifa"
              texto="Rifa"
              todos="Todas"
              opciones={[...rifas].map(([valor, texto]) => ({ valor, texto })).sort((a, b) => a.valor.localeCompare(b.valor))}
            />
            <ChipMenu
              ruta={RUTA}
              parametros={p}
              clave="responsable"
              texto="Responsable"
              opciones={responsables.map((x) => ({ valor: x.clave, texto: x.nombre }))}
            />
          </div>
          {filas.length === 0 ? (
            <ColaVacia titulo={filtrada ? "No hay casos con esos filtros." : segmento === "cerrados" ? "No hay casos cerrados." : VACIA[pestana]} />
          ) : (
            <ColaReclamos filas={filas} elegida={id} ruta={RUTA} parametros={p} cerrados={segmento === "cerrados"} ingresos={ingresos} />
          )}
          <PaginacionG2 ruta={RUTA} parametros={p} total={cola.filas.total} pagina={cola.filas.pagina} porPagina={cola.filas.porPagina} />
        </section>
        {detalle?.ok ? (
          <DetalleCaso d={detalle.valor} sesion={sesion} equipo={equipo} parametros={p} accion={param(p, "accion")} />
        ) : (
          <aside className="cl-detalle" aria-label="Detalle">
            <div className="cl-detalle__cuerpo">
              <p className="cl-cuerpo cl-texto-2">
                {detalle && !detalle.ok ? "No encontramos ese caso. Elige otro de la cola." : "Elige un caso de la cola para ver su detalle."}
              </p>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
