import { fuenteDeDatos, obtenerRepositorio } from "@/datos";
import { tienePermiso } from "@/reglas/permisos";
import type { Parametros } from "@/locales/cola";
import { numero } from "@/locales/formato";
import { BotonEnlace, Pagina } from "@/locales/marco";
import { exigirPantalla } from "@/locales/sesion";
import { BarraBitacora, DetalleRegistro, FiltrosBitacora, TablaRegistros } from "@/locales/dinero/control/bitacora";
import { DialogoExportar } from "@/locales/dinero/control/DialogoExportar";
import {
  filtrosBitacora, parametrosFiltroBitacora, plano, POR_PAGINA_BITACORA, puestosBitacora, resumenFiltrosBitacora, textoRango, uno, urlLista,
} from "@/locales/dinero/control/filtros";
import { Puestos, SinFilas, TarjetaTabla } from "@/locales/dinero/control/piezas";

export const metadata = { title: "Bitácora" };

const RUTA = "/bitacora";

/**
 * A10 · Bitácora. Solo lectura. Estados: ?id=BT-… (el registro, al lado de la tabla) ·
 * ?filtros=1 (diálogo) · ?accion=exportar (solo con `bitacora.exportar`) ·
 * filtros ?q=&rifa=&quien=&usuario_codigo=&tipo=&origen=&evento=&desde=&hasta=&pagina=.
 */
export default async function Bitacora({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A10", "bitacora.ver");
  const repo = obtenerRepositorio();
  const f = filtrosBitacora(p, fuenteDeDatos() === "api" ? sesion.ahora.slice(0, 10) : undefined);
  const r = await repo.bitacoraTabla(token, { ...f.filtro, pagina: f.pagina, porPagina: POR_PAGINA_BITACORA });
  if (!r.ok) throw new Error(r.mensaje);
  const { resumen, filas } = r.valor;
  const id = uno(p, "id");
  const registro = id ? await repo.registroBitacora(token, id) : null;
  const puedeExportar = tienePermiso(sesion, "bitacora.exportar");
  const conteo = `${numero(resumen.total)} ${resumen.total === 1 ? "registro" : "registros"}`;
  const base = plano(p, ["accion"]);
  const tabla = (
    <TarjetaTabla
      etiqueta="Registros de la bitácora"
      barra={registro ? <Puestos puestos={puestosBitacora(RUTA, p, f.filtro)} /> : <BarraBitacora ruta={RUTA} parametros={p} f={f} />}
      total={filas.total}
      pagina={filas.pagina}
      porPagina={filas.porPagina}
      ruta={RUTA}
      parametros={p}
      vacia={<SinFilas titulo="Ningún registro coincide" hrefLimpiar={RUTA} />}
    >
      <TablaRegistros filas={filas.elementos} ruta={RUTA} parametros={p} angosta={!!registro} {...(id ? { elegido: id } : {})} />
    </TarjetaTabla>
  );

  return (
    <Pagina
      titulo="Bitácora"
      descripcion={f.activos ? `${conteo} con estos filtros` : `${conteo} ${textoRango(f.desde, f.hasta)} · no se edita ni se borra`}
      acciones={
        puedeExportar && (
          <BotonEnlace icono="descargar" href={urlLista(RUTA, base, { accion: "exportar", id: undefined })}>
            Exportar
          </BotonEnlace>
        )
      }
    >
      {registro ? (
        <div className="pn-dos-columnas">
          {tabla}
          <DetalleRegistro resultado={registro} hrefCerrar={urlLista(RUTA, base, { id: undefined })} hrefRegistro={(x) => urlLista(RUTA, base, { id: x })} />
        </div>
      ) : (
        tabla
      )}
      <FiltrosBitacora ruta={RUTA} parametros={p} f={f} />
      {puedeExportar && (
        <DialogoExportar
          titulo="¿Exportar la bitácora?"
          abierto={uno(p, "accion") === "exportar"}
          hrefCerrar={urlLista(RUTA, base)}
          accion={`${RUTA}/exportar`}
          texto="Cada registro lleva su huella. El PDF y el Excel dicen además quién lo pidió y cuándo; el CSV trae solo los datos. La exportación queda en la bitácora."
          formatos={["csv", "xlsx", "pdf"]}
          desde={f.desde}
          hasta={f.hasta}
          ayudaRango="Máximo 12 meses por archivo."
          casilla={{ texto: "Aplicar los filtros de la tabla", ...(f.activos ? { detalle: resumenFiltrosBitacora(f.filtro) } : {}) }}
          filtros={parametrosFiltroBitacora(f.filtro)}
          conteo={conteo}
        />
      )}
    </Pagina>
  );
}
