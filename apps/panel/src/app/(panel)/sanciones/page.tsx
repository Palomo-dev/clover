import type { ReactNode } from "react";
import { obtenerRepositorio } from "@/datos";
import type { FilaSancion, IdApelacion, IdSancion, PestanaSanciones } from "@/datos/tipos/moderacion";
import { MOTIVOS_SANCION } from "@/datos/tipos/moderacion";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { ColaSinFilas, DetalleVacio } from "@/locales/estados";
import { hora, numero } from "@/locales/formato";
import { BotonEnlace, Cola, Fila, Herramientas, Pagina, PanelFiltros, Pestanas, VencenHoy, type Filtro } from "@/locales/marco";
import { DialogoSignificado } from "@/locales/moderacion/sanciones/dialogos";
import { DetalleDeSancion } from "@/locales/moderacion/sanciones/detalles";
import { estadoFila, fechaFila, lineaFila, PESTANAS, resumenPendientes, ROTULO, RUTA } from "@/locales/moderacion/sanciones/util";
import { aliasesDe } from "@/locales/moderacion/servidor";
import { esHoy } from "@/locales/operacion/piezas";
import { exigirPantalla } from "@/locales/sesion";

export const metadata = { title: "Sanciones" };

const FILTROS: Filtro[] = [
  {
    nombre: "tipo",
    etiqueta: "Tipo",
    opciones: [
      { valor: "", texto: "Todas" },
      { valor: "advertencia", texto: "Advertencia" },
      { valor: "suspension", texto: "Suspensión" },
      { valor: "expulsion", texto: "Expulsión" },
    ],
  },
  { nombre: "motivo", etiqueta: "Motivo", opciones: [{ valor: "", texto: "Todos" }, ...MOTIVOS_SANCION.map((m) => ({ valor: m.codigo, texto: m.texto }))] },
];

const VACIA: Record<PestanaSanciones, { titulo: string; texto: string; detalle: string }> = {
  pendientes: { titulo: "Quedaste al día", texto: "No hay apelaciones ni segundas aprobaciones.", detalle: "Nada por resolver" },
  advertidos: { titulo: "Sin advertencias vigentes", texto: "Una advertencia cuenta 180 días.", detalle: "Nadie tiene una advertencia" },
  suspendidos: { titulo: "Sin suspensiones vigentes", texto: "Lo nuevo aparece aquí apenas llegue.", detalle: "Ninguna cuenta suspendida" },
  expulsados: { titulo: "Sin cuentas expulsadas", texto: "Lo nuevo aparece aquí apenas llegue.", detalle: "Ninguna cuenta expulsada" },
  levantadas: { titulo: "Sin sanciones levantadas", texto: "Lo nuevo aparece aquí apenas llegue.", detalle: "Nada levantado todavía" },
};
const CONTAR: Record<PestanaSanciones, [string, string]> = {
  pendientes: ["pendiente", "pendientes"],
  advertidos: ["advertencia", "advertencias"],
  suspendidos: ["suspensión", "suspensiones"],
  expulsados: ["expulsión", "expulsiones"],
  levantadas: ["sanción", "sanciones"],
};

/**
 * A15 · Sanciones: apelaciones y segundas aprobaciones pendientes, y las sanciones ya puestas.
 * Estados por URL: `?id=AP-00024` · `?pestana=advertidos|suspendidos|expulsados|levantadas` ·
 * `?filtros=1` · `&accion=confirmar|levantar|cambiar|rechazar` · `?accion=significado`.
 */
export default async function Sanciones({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A15");
  const repo = obtenerRepositorio();
  const { ahora } = sesion;

  const pestana = PESTANAS.find((x) => x === param(p, "pestana")) ?? "pendientes";
  const tipo = (["advertencia", "suspension", "expulsion"] as const).find((x) => x === param(p, "tipo"));
  const motivo = param(p, "motivo");
  const busqueda = param(p, "q");
  const pagina = Math.max(1, Number(param(p, "pagina") ?? 1) || 1);
  const filtrando = param(p, "filtros") === "1";
  const accion = param(p, "accion");

  const [cola, pendientes, equipo] = await Promise.all([
    repo.colaSanciones(token, { pestana, pagina, ...(tipo ? { tipo } : {}), ...(motivo ? { motivo } : {}), ...(busqueda ? { busqueda } : {}) }),
    repo.colaSanciones(token, { pestana: "pendientes", porPagina: 100 }),
    repo.equipo(),
  ]);
  const vencen = pendientes.elementos.filter((f) => esHoy(f.vence, ahora));
  const idPedido = param(p, "id") as IdSancion | IdApelacion | undefined;
  const id = filtrando ? undefined : (idPedido ?? cola.elementos[0]?.id);
  const d = id ? await repo.detalleSancion(token, id) : null;
  const alias = d ? await aliasesDe(repo, d.historial) : {};

  // La fila no dice quién puso la sanción apelada: se lee del detalle.
  const tuyas = new Set<FilaSancion["id"]>();
  await Promise.all(
    cola.elementos
      .filter((f) => f.pedido.clase === "apelacion")
      .map(async (f) => {
        const det = f.id === id ? d : await repo.detalleSancion(token, f.id);
        if (det?.clase === "apelacion" && det.separacion === "pusiste_la_sancion") tuyas.add(f.id);
      }),
  );

  const sinNada = cola.total === 0 && !tipo && !motivo && !busqueda;
  const [uno, varios] = CONTAR[pestana];
  let contenido: ReactNode;
  if (filtrando) {
    contenido = <PanelFiltros ruta={RUTA} parametros={p} filtros={FILTROS} resultado={`${numero(cola.total)} ${cola.total === 1 ? uno : varios}`} />;
  } else if (d) {
    contenido = <DetalleDeSancion key={id} d={d} sesion={sesion} equipo={equipo} parametros={p} alias={alias} {...(accion ? { accion } : {})} />;
  } else if (idPedido) {
    contenido = <DetalleVacio titulo="No encontramos esa sanción" texto="Elige otra de la cola." />;
  } else {
    contenido = sinNada ? <DetalleVacio titulo={VACIA[pestana].detalle} /> : <DetalleVacio titulo="Elige una sanción" texto="Aquí ves qué pasó y qué puedes hacer." />;
  }

  return (
    <Pagina
      titulo="Sanciones"
      marcas={<VencenHoy n={vencen.length} {...(vencen.length === 1 && vencen[0] ? { texto: `1 vence hoy ${hora(vencen[0].vence)}` } : {})} />}
      descripcion={resumenPendientes(cola.resumen)}
      acciones={
        <BotonEnlace icono="info" href={urlCon(RUTA, p, { accion: "significado" })}>
          Qué significa cada una
        </BotonEnlace>
      }
      pestanas={
        <Pestanas
          etiqueta="Tipos de sanción"
          ruta={RUTA}
          parametros={p}
          actual={pestana}
          soltar={["q", "tipo", "motivo"]}
          pestanas={[
            { codigo: "pendientes", texto: "Pendientes", conteo: cola.conteos.pendientes },
            { codigo: "advertidos", texto: "Advertidos", conteo: cola.conteos.advertidos },
            { codigo: "suspendidos", texto: "Suspendidos", conteo: cola.conteos.suspendidos },
            { codigo: "expulsados", texto: "Expulsados", conteo: cola.conteos.expulsados },
            { codigo: "levantadas", texto: "Levantadas" },
          ]}
        />
      }
      cola={
        <Cola
          etiqueta="Cola de sanciones"
          ruta={RUTA}
          parametros={p}
          herramientas={<Herramientas ruta={RUTA} parametros={p} buscar="Persona o código" filtros={FILTROS} />}
          rotulos={["Persona", ROTULO[pestana]]}
          total={cola.total}
          pagina={cola.pagina}
          porPagina={cola.porPagina}
          vacia={<ColaSinFilas ruta={RUTA} parametros={p} filtros={FILTROS} ninguno="Ninguna sanción" titulo={VACIA[pestana].titulo} texto={VACIA[pestana].texto} />}
        >
          {cola.elementos.map((f) => (
            <Fila
              key={f.id}
              titulo={f.alias}
              detalle={lineaFila(f)}
              dato={fechaFila(f, ahora)}
              datoDetalle={estadoFila(f, tuyas.has(f.id))}
              vencida={pestana === "pendientes" && f.vence < ahora}
              elegida={f.id === id}
              href={urlCon(RUTA, p, { id: f.id, accion: undefined, filtros: undefined })}
            />
          ))}
        </Cola>
      }
    >
      {contenido}
      <DialogoSignificado abierto={accion === "significado"} hrefCerrar={urlCon(RUTA, p, { accion: undefined })} />
    </Pagina>
  );
}
