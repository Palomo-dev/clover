import Link from "next/link";
import { obtenerRepositorio } from "@/datos";
import { tienePermiso } from "@/reglas/permisos";
import type { Parametros } from "@/locales/cola";
import { Icono } from "@/locales/Icono";
import { fechaHora, numero } from "@/locales/formato";
import { exigirPantalla } from "@/locales/sesion";
import { FiltrosBitacora, PanelRegistro, TablaRegistros } from "@/locales/dinero/control/bitacora";
import { DialogoExportar } from "@/locales/dinero/control/DialogoExportar";
import {
  aDia, filtrosBitacora, parametrosFiltroBitacora, POR_PAGINA, resumenFiltrosBitacora, uno, urlLista,
} from "@/locales/dinero/control/filtros";
import { PaginacionG2, SinResultados } from "@/locales/dinero/control/piezas";

export const metadata = { title: "Bitácora" };

const RUTA = "/bitacora";

/**
 * A10 · Bitácora. Solo lectura. Estados: ?id=BT-… (6.b, panel lateral de 480 px) ·
 * ?accion=exportar (6.a, solo con `bitacora.exportar`) · filtros ?rifa=&quien=&tipo=&origen=&desde=&hasta=&pagina=.
 */
export default async function Bitacora({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A10", "bitacora.ver");
  const repo = obtenerRepositorio();
  const f = filtrosBitacora(p);
  const r = await repo.bitacoraTabla(token, { ...f.filtro, pagina: f.pagina, porPagina: POR_PAGINA });
  if (!r.ok) throw new Error(r.mensaje);
  const { resumen, filas } = r.valor;
  const id = uno(p, "id");
  const registro = id ? await repo.registroBitacora(token, id) : null;
  const puedeExportar = tienePermiso(sesion, "bitacora.exportar");
  const exportando = puedeExportar && uno(p, "accion") === "exportar";
  const sinAccion = urlLista(RUTA, p, { accion: undefined });

  return (
    <div className="px-g2-pagina">
      <div className="cl-panel-cabecera px-g2-cabecera px-g2-cabecera--fila">
        <h1 className="cl-h2">Bitácora</h1>
        {puedeExportar && (
          <div className="cl-grupo-botones">
            <Link className="cl-btn" href={urlLista(RUTA, p, { accion: "exportar", id: undefined })} scroll={false}>
              <Icono nombre="descargar" />
              Exportar
            </Link>
          </div>
        )}
        <p className="px-g2-resumen">
          {numero(resumen.total)} registros entre {aDia(f.desde)} y {aDia(f.hasta)}
          {resumen.ultimo ? ` · Último ${fechaHora(resumen.ultimo)}` : ""}
        </p>
      </div>
      <div className="cl-aviso px-g2-aviso-ancho px-g2-aviso-primero" role="note">
        <Icono nombre="candado" />
        <p>
          La bitácora no se edita ni se borra. Si algo quedó mal, se corrige con una acción nueva que también queda aquí. Cada registro
          lleva su huella de integridad.
        </p>
      </div>
      <FiltrosBitacora ruta={RUTA} f={f} />
      <div className="px-g2-tabla-ancha">
        {filas.elementos.length > 0 ? (
          <TablaRegistros filas={filas.elementos} ruta={RUTA} parametros={p} {...(id ? { elegido: id } : {})} />
        ) : (
          <SinResultados titulo="No hay registros con estos filtros." hrefLimpiar={RUTA} />
        )}
      </div>
      <PaginacionG2
        mostrados={filas.elementos.length}
        total={filas.total}
        pagina={filas.pagina}
        porPagina={filas.porPagina}
        sustantivo="registros"
        ruta={RUTA}
        parametros={p}
      />
      {registro && (
        <PanelRegistro
          resultado={registro}
          hrefCerrar={urlLista(RUTA, p, { id: undefined })}
          hrefRegistro={(x) => urlLista(RUTA, p, { id: x })}
        />
      )}
      {puedeExportar && (
        <DialogoExportar
          titulo="¿Exportar la bitácora?"
          abierto={exportando}
          hrefCerrar={sinAccion}
          accion={`${RUTA}/exportar`}
          texto="El archivo lleva la fecha de generación, quién lo pidió y la huella de integridad de cada registro. La exportación también queda en la bitácora."
          formatos={["csv", "pdf"]}
          desde={f.desde}
          hasta={f.hasta}
          ayudaRango="Máximo 12 meses por exportación."
          casilla={{ texto: "Aplicar los filtros de la tabla", detalle: resumenFiltrosBitacora(f.filtro) }}
          filtros={parametrosFiltroBitacora(f.filtro)}
          conteo={`${numero(resumen.total)} registros`}
        />
      )}
    </div>
  );
}
