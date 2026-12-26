import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { marcarLoteRevision, reintentarLote } from "@/acciones/dinero";
import { fuenteDeDatos, obtenerRepositorio } from "@/datos";
import type { Resultado } from "@/datos/tipos/comun";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { DetalleVacio } from "@/locales/estados";
import { Icono } from "@/locales/Icono";
import { Pagina, Pestanas } from "@/locales/marco";
import { exigirPantalla } from "@/locales/sesion";
import { leerPestanaSellado, ListaLotes, MarcaFalla, PESTANAS_SELLADO, RUTA_SELLADO, textoResumen } from "@/locales/dinero/ta3/cola";
import { DetalleLoteVista, type ContextoTa3 } from "@/locales/dinero/ta3/detalle";
import { DialogosLote } from "@/locales/dinero/ta3/dialogos";

export const metadata = { title: "Sellado de boletos" };

const POR_PAGINA = 8;

function exigir<T>(r: Resultado<T>): T {
  if (r.ok) return r.valor;
  if (r.error === "sin_permiso") redirect("/sin-permiso");
  throw new Error(r.mensaje);
}

/**
 * TA3 · Cola de sellado: `/sellado?id=L-0951` · `/sellado?pestana=falla&id=L-0953` · diálogos
 * `accion=reintentar|revision`. `Pantalla` no tiene TA3: «A10» solo decide la redirección del
 * rol de fiscalización; manda el permiso `sellado.ver`.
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
  const conteos = cola.resumen.pestanas;

  let detalle: ReactNode = (
    <DetalleVacio titulo={cola.filas.total === 0 ? "Aquí ves cada lote" : "Elige un lote"} texto="Sus boletos, la raíz y en qué va el sello en Bitcoin." />
  );
  let dialogos: ReactNode = null;
  if (id) {
    const r = await repo.detalleLote(token, id);
    if (r.ok) {
      detalle = <DetalleLoteVista d={r.valor} c={c} />;
      dialogos = (
        <DialogosLote
          d={r.valor}
          c={c}
          volver={urlCon(RUTA_SELLADO, pp, { accion: undefined })}
          {...(accion ? { accion } : {})}
          acciones={{ reintentar: reintentarLote, marcarRevision: marcarLoteRevision }}
        />
      );
    } else {
      if (r.error === "sin_permiso") redirect("/sin-permiso");
      detalle = <DetalleVacio titulo={r.mensaje} />;
    }
  }

  return (
    <Pagina
      titulo="Sellado de boletos"
      marcas={<MarcaFalla n={conteos.falla ?? 0} />}
      descripcion={textoResumen(cola)}
      {...(fuenteDeDatos() === "api"
        ? {
            acciones: (
              <a className="cl-btn cl-btn--secundario" href={`${RUTA_SELLADO}/boletos`} download>
                <Icono nombre="descargar" tam={16} />
                Descargar los boletos
              </a>
            ),
          }
        : {})}
      pestanas={
        <Pestanas
          etiqueta="Lotes de sellado"
          ruta={RUTA_SELLADO}
          parametros={p}
          actual={pestana}
          pestanas={PESTANAS_SELLADO.map((x) => ({ ...x, ...(x.codigo !== "sellados" && conteos[x.codigo] ? { conteo: conteos[x.codigo] ?? 0 } : {}) }))}
        />
      }
      cola={<ListaLotes cola={cola} pestana={pestana} p={p} {...(id ? { elegido: id } : {})} />}
    >
      {detalle}
      {dialogos}
    </Pagina>
  );
}
