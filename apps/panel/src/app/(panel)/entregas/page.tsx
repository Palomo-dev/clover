import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { fuenteDeDatos, obtenerRepositorio } from "@/datos";
import type { IdRifa, IdUsuario, Loteria } from "@/datos/tipos/comun";
import type { FilaEntrega, PestanaEntregas } from "@/datos/tipos/dinero";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { ColaSinFilas, DetalleVacio } from "@/locales/estados";
import { NOMBRE_LOTERIA, numero } from "@/locales/formato";
import { Cola, Herramientas, Pagina, PanelFiltros, Pestanas, VencenHoy, type Filtro } from "@/locales/marco";
import { DocumentosServidor } from "@/locales/servidor/rifas";
import { exigirPantalla } from "@/locales/sesion";
import { FilasEntregas } from "@/locales/dinero/a8/ColaEntregas";
import { DetalleEntrega } from "@/locales/dinero/a8/DetalleEntrega";
import { claveEntrega, RUTA } from "@/locales/dinero/a8/util";

export const metadata = { title: "Entregas" };

const PESTANAS: PestanaEntregas[] = ["pendientes", "cerradas", "todas"];
const VACIA: Record<PestanaEntregas, { titulo: string; texto?: string }> = {
  pendientes: { titulo: "Quedaste al día", texto: "Las entregas empiezan cuando se confirma un sorteo." },
  cerradas: { titulo: "Todavía no hay entregas cerradas", texto: "Aparecen aquí cuando se cierra la primera." },
  todas: { titulo: "Todavía no hay entregas", texto: "Las entregas empiezan cuando se confirma un sorteo." },
};
const SIN_DIALOGO = { accion: undefined, motivo: undefined };
const cuantas = (n: number, uno: string, varios: string) => `${numero(n)} ${n === 1 ? uno : varios}`;

/**
 * A8 · Entregas. Estados por URL: `?id=RF-00143` · `?pestana=cerradas|todas` · `?filtros=1` ·
 * `?id=RF-00146&accion=cerrar|corregir|incumplimiento|escribir|datos`.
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
  const s = cola.resumen;
  const filas = cola.filas.elementos;
  const hoy = sesion.ahora.slice(0, 10);

  // Opciones del filtro «Rifador»: los rifadores de todas las entregas.
  const rifadores = new Map<string, string>();
  for (let pagina = 1, total = Infinity; (pagina - 1) * 8 < total && pagina <= 20; pagina++) {
    const t = await repo.colaEntregas(token, { pestana: "todas", pagina });
    if (!t.ok) break;
    total = t.valor.filas.total;
    t.valor.filas.elementos.forEach((f: FilaEntrega) => rifadores.set(f.rifa.rifadorId, f.rifa.rifador));
  }
  const filtros: Filtro[] = [
    {
      nombre: "rifador",
      etiqueta: "Rifador",
      opciones: [{ valor: "", texto: "Todos" }, ...[...rifadores].map(([valor, texto]) => ({ valor, texto })).sort((a, b) => a.texto.localeCompare(b.texto, "es"))],
    },
    {
      nombre: "loteria",
      etiqueta: "Lotería",
      opciones: [{ valor: "", texto: "Todas" }, ...(Object.keys(NOMBRE_LOTERIA) as Loteria[]).map((l) => ({ valor: l, texto: NOMBRE_LOTERIA[l] }))],
    },
    { nombre: "vencidas", etiqueta: "Plazo", opciones: [{ valor: "", texto: "Cualquiera" }, { valor: "1", texto: "Solo vencidas" }] },
  ];

  // En «Todas» nadie va primero: se elige una. En las demás, la primera de la cola.
  const filtrando = param(p, "filtros") === "1";
  const id = filtrando ? undefined : (param(p, "id") ?? (pestana === "todas" ? undefined : filas[0]?.rifa.id));
  const accion = param(p, "accion");
  const premio = param(p, "premio") ?? (param(p, "id") ? undefined : filas[0]?.cual?.id);
  const fila = filas.find((f) => f.rifa.id === id && (!premio || f.cual?.id === premio));
  const elegida = fila ? claveEntrega(fila) : id;

  let detalle: ReactNode;
  if (filtrando) {
    detalle = <PanelFiltros ruta={RUTA} parametros={p} filtros={filtros} resultado={cuantas(cola.filas.total, "entrega", "entregas")} />;
  } else if (id) {
    const deLista = async (lista: string) => {
      const m = await repo.motivos(token, lista);
      return m.ok ? m.valor : [];
    };
    const conApi = fuenteDeDatos() === "api";
    const [d, equipo, docs] = await Promise.all([repo.detalleEntrega(token, id as IdRifa, premio), repo.equipo(), conApi ? repo.documentosRifa(token, id as IdRifa) : null]);
    const deEntrega = docs?.ok ? docs.valor.filter((x) => x.disponible && ["acta_entrega", "declaracion", "reporte_previo_autoridad"].includes(x.clave)) : [];
    const motivos = {
      plazo: accion === "plazo" ? await deLista("prorroga_vivienda") : [],
      ganador: accion === "ganador-no" ? await deLista("rechazo_ganador") : [],
    };
    if (!d.ok && d.error === "sin_permiso") redirect("/sin-permiso");
    detalle = d.ok ? (
      <DetalleEntrega d={d.valor} sesion={sesion} equipo={equipo} parametros={{ ...p, id, ...(premio ? { premio } : {}) }} plazoDias={s.plazoDias} motivos={motivos} {...(accion ? { accion } : {})} documentos={<DocumentosServidor rifa={id} documentos={deEntrega} {...(premio ? { premio } : {})} />} />
    ) : (
      <DetalleVacio titulo="No encontramos esa entrega" texto="Elige otra de la cola." />
    );
  } else if (pestana === "pendientes" && s.pendientes === 0) {
    detalle = <DetalleVacio titulo="Nada por entregar" />;
  } else {
    detalle = <DetalleVacio titulo="Elige una entrega" texto="Aquí ves al ganador, el acta y lo que falta para cerrar." />;
  }

  return (
    <Pagina
      titulo="Entregas"
      marcas={<VencenHoy n={s.vencidas} texto={cuantas(s.vencidas, "vencida", "vencidas")} />}
      descripcion={s.pendientes === 0 ? "Nada pendiente" : `${cuantas(s.pendientes, "pendiente", "pendientes")} · plazo de ${s.plazoDias} días desde que se confirma el sorteo`}
      pestanas={
        <Pestanas
          etiqueta="Entregas por estado"
          ruta={RUTA}
          parametros={p}
          actual={pestana}
          soltar={["q", "premio", "rifador", "loteria", "vencidas", "accion", "motivo"]}
          pestanas={[
            { codigo: "pendientes", texto: "Pendientes", conteo: s.pestanas.pendientes },
            { codigo: "cerradas", texto: "Cerradas" },
            { codigo: "todas", texto: "Todas" },
            ...(fuenteDeDatos() === "api" ? [{ codigo: "premios", texto: "Reporte de premios", href: "/entregas/premios" }] : []),
          ]}
        />
      }
      cola={
        <Cola
          etiqueta="Cola de entregas"
          ruta={RUTA}
          parametros={p}
          herramientas={<Herramientas ruta={RUTA} parametros={p} buscar="Rifa, ganador o boleto" filtros={filtros} />}
          rotulos={["Rifa y ganador", pestana === "cerradas" ? "Cerrada" : "Vence"]}
          total={cola.filas.total}
          pagina={cola.filas.pagina}
          porPagina={cola.filas.porPagina}
          nota="Al cerrar una entrega, la rifa pasa a Premio entregado y Finanzas puede pagarle al rifador."
          vacia={<ColaSinFilas ruta={RUTA} parametros={p} filtros={filtros} ninguno="Ninguna entrega" {...VACIA[pestana]} />}
        >
          <FilasEntregas filas={filas} hoy={hoy} href={(x, cual) => urlCon(RUTA, p, { id: x, premio: cual, filtros: undefined, ...SIN_DIALOGO })} {...(elegida ? { elegida } : {})} />
        </Cola>
      }
    >
      {detalle}
    </Pagina>
  );
}
