import Link from "next/link";
import { notFound } from "next/navigation";
import { obtenerRepositorio } from "@/datos";
import type { IdRifa, Pagina, Resultado } from "@/datos/tipos/comun";
import type { FichaFiscal, TipoComprobante } from "@/datos/tipos/dinero";
import { TEXTO_COMPROBANTE } from "@/datos/tipos/dinero";
import { tienePermiso } from "@/reglas/permisos";
import type { Parametros } from "@/locales/cola";
import { Icono } from "@/locales/Icono";
import { exigirPantalla } from "@/locales/sesion";
import { FiltrosBitacora, PanelRegistro, TablaRegistros } from "@/locales/dinero/control/bitacora";
import { BotonDescarga } from "@/locales/dinero/control/BotonDescarga";
import { DialogoExportar, type OpcionReporte } from "@/locales/dinero/control/DialogoExportar";
import {
  CabezaFicha, CuerpoFicha, FiltrosFiscal, TablaDerechos, TablaResultados, TablaRifas, TablaVentas, textoResumenFiscal,
} from "@/locales/dinero/control/fiscal";
import {
  aIso, esPestanaTransparencia, filtrosBitacora, filtrosFiscal, parametrosFiltroBitacora, parametrosFiltroFiscal, PESTANAS_FISCAL, POR_PAGINA,
  TEXTO_PESTANA_FISCAL, uno, urlLista, type PestanaFiscal,
} from "@/locales/dinero/control/filtros";
import { PaginacionG2, SinResultados } from "@/locales/dinero/control/piezas";
import { VisorComprobante } from "@/locales/dinero/control/VisorComprobante";
import { BandaSoloLectura, PestanasEquipo, Transparencia } from "@/locales/dinero/control/transparencia";

export const metadata = { title: "Fiscalización" };

const SUSTANTIVO: Record<PestanaFiscal, string> = {
  rifas: "rifas",
  ventas: "rifas",
  resultados: "resultados",
  derechos: "rifas",
  bitacora: "registros",
};
const VACIO: Record<PestanaFiscal, string> = {
  rifas: "No hay rifas con estos filtros.",
  ventas: "No hay ventas con estos filtros.",
  resultados: "No hay resultados con estos filtros.",
  derechos: "No hay derechos con estos filtros.",
  bitacora: "No hay registros con estos filtros.",
};

function exigir<T>(r: Resultado<T>): T {
  if (!r.ok) throw new Error(r.mensaje);
  return r.valor;
}

/**
 * A12 · Fiscalización (solo lectura). Pestañas /fiscalizacion/{rifas,ventas,resultados,derechos,bitacora}.
 * Estados: ?id=RF-… (ficha) · ?comprobante=acta_resultado (visor 6.b) · ?accion=exportar (6.a) ·
 * filtros ?q=&desde=&hasta=&loteria=&estado=&rifador=&pagina=. En «Bitácora», ?id=BT-… abre el registro.
 * Sin `cl-acciones` y sin ningún botón que cambie datos.
 */
export default async function Fiscalizacion({ params, searchParams }: { params: Promise<{ pestana: string }>; searchParams: Promise<Parametros> }) {
  const { pestana: crudo } = await params;
  if (!(PESTANAS_FISCAL as readonly string[]).includes(crudo) && !esPestanaTransparencia(crudo)) notFound();
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A12");
  // TA4 · transparencia del sorteo: sorteos y pruebas, boletos sellados y transmisiones.
  if (esPestanaTransparencia(crudo)) {
    const exporta = tienePermiso(sesion, "fiscalizacion.exportar");
    return (
      <Transparencia
        pestana={crudo}
        p={p}
        token={token}
        equipo={await obtenerRepositorio().equipo()}
        puedeExportar={exporta}
        hoy={aIso(sesion.ahora.slice(0, 10)) ?? "2026-12-04"}
        {...(sesion.persona.rol === "fiscalizacion"
          ? {}
          : {
              antes: (
                <div className="px-g2-ta4-equipo">
                  <BandaSoloLectura exporta={exporta} />
                  <PestanasEquipo actual={crudo} />
                </div>
              ),
            })}
      />
    );
  }
  const pestana = crudo as PestanaFiscal;
  const repo = obtenerRepositorio();
  const ruta = `/fiscalizacion/${pestana}`;
  const autoridad = sesion.persona.rol === "fiscalizacion";
  const puedeExportar = tienePermiso(sesion, "fiscalizacion.exportar");
  const hoy = aIso(sesion.ahora.slice(0, 10)) ?? "2026-12-04";
  const f = filtrosFiscal(p, hoy);
  const filtro = { ...f.filtro, pagina: f.pagina, porPagina: POR_PAGINA };
  const fb = filtrosBitacora(p);
  const id = uno(p, "id");
  const comprobante = uno(p, "comprobante") as TipoComprobante | undefined;
  const desdeFicha = uno(p, "desde_ficha") === "si";
  const accion = uno(p, "accion");

  const resumen = exigir(await repo.resumenFiscalizacion(token));
  // Rifadores para el filtro: las rifas del rango, sin otros filtros (lectura sin registro en la bitácora).
  const todas = exigir(await repo.fiscalRifas(token, { desde: f.filtro.desde, hasta: f.filtro.hasta, porPagina: 100 }));
  const rifadores = [...new Map(todas.filas.elementos.map((x) => [x.rifa.rifadorId, x.rifa.rifador])).entries()]
    .map(([rid, nombre]) => ({ id: rid, nombre }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  const boletosDe = (rid: string) => todas.filas.elementos.find((x) => x.rifa.id === rid)?.boletos ?? 100;

  let tabla: React.ReactNode;
  let pie: Pagina<unknown> = { elementos: [], total: 0, pagina: 1, porPagina: POR_PAGINA };
  const vacio = <SinResultados titulo={VACIO[pestana]} hrefLimpiar={ruta} />;
  const rifaElegida = id?.startsWith("RF-") ? id : undefined;
  const comunes = { ruta, parametros: p, ...(rifaElegida ? { elegido: rifaElegida } : {}) };

  switch (pestana) {
    case "rifas": {
      const t = exigir(await repo.fiscalRifas(token, filtro));
      pie = t.filas;
      tabla = t.filas.elementos.length > 0 ? <TablaRifas filas={t.filas.elementos} {...comunes} /> : vacio;
      break;
    }
    case "ventas": {
      const t = exigir(await repo.fiscalVentas(token, filtro));
      pie = t.filas;
      tabla = t.filas.elementos.length > 0 ? <TablaVentas filas={t.filas.elementos} {...comunes} {...(t.totalesPagina ? { totales: t.totalesPagina } : {})} /> : vacio;
      break;
    }
    case "resultados": {
      const t = exigir(await repo.fiscalResultados(token, filtro));
      pie = t.filas;
      tabla = t.filas.elementos.length > 0 ? <TablaResultados filas={t.filas.elementos} boletosDe={boletosDe} {...comunes} /> : vacio;
      break;
    }
    case "derechos": {
      const t = exigir(await repo.fiscalDerechos(token, filtro));
      const porcentajeDerechos = t.filas.elementos[0] && t.filas.elementos[0].totalEmitido > 0
        ? Math.round((t.filas.elementos[0].derechos / t.filas.elementos[0].totalEmitido) * 1000) / 10
        : 14;
      pie = t.filas;
      tabla = t.filas.elementos.length > 0 ? (
        <TablaDerechos filas={t.filas.elementos} porcentajeDerechos={porcentajeDerechos} {...comunes} {...(t.totalesPagina ? { totales: t.totalesPagina } : {})} />
      ) : (
        vacio
      );
      break;
    }
    case "bitacora": {
      const t = exigir(await repo.bitacoraTabla(token, { ...fb.filtro, pagina: fb.pagina, porPagina: POR_PAGINA }));
      pie = t.filas;
      tabla = t.filas.elementos.length > 0 ? <TablaRegistros filas={t.filas.elementos} ruta={ruta} parametros={p} {...(id ? { elegido: id } : {})} /> : vacio;
      break;
    }
  }

  // Ficha (consulta que queda en la bitácora): solo si se pidió una rifa y no hay un comprobante encima.
  const ficha: Resultado<FichaFiscal> | null = rifaElegida && pestana !== "bitacora" && (!comprobante || desdeFicha) ? await repo.fichaFiscal(token, rifaElegida as IdRifa) : null;
  const registro = pestana === "bitacora" && id ? await repo.registroBitacora(token, id) : null;
  const visor = rifaElegida && comprobante && comprobante in TEXTO_COMPROBANTE ? await repo.comprobanteFiscal(token, rifaElegida as IdRifa, comprobante) : null;

  const hrefComprobante = (t: TipoComprobante) => urlLista(ruta, p, { comprobante: t, desde_ficha: "si", accion: undefined });
  const hrefCerrarFicha = urlLista(ruta, p, { id: undefined, comprobante: undefined, desde_ficha: undefined });
  const hrefCerrarVisor = desdeFicha ? urlLista(ruta, p, { comprobante: undefined, desde_ficha: undefined }) : hrefCerrarFicha;
  const rangoExportar = pestana === "bitacora" ? { desde: fb.desde, hasta: fb.hasta } : { desde: f.filtro.desde, hasta: f.filtro.hasta };
  const hrefFicha = rifaElegida
    ? `/fiscalizacion/exportar?${new URLSearchParams({ reporte: "ficha", formato: "pdf", rifa: rifaElegida, desde: f.filtro.desde, hasta: f.filtro.hasta }).toString()}`
    : "";

  const pieFicha = (
    <div className="px-g2-pie-detalle">
      {puedeExportar && <BotonDescarga href={hrefFicha}>Exportar ficha (PDF)</BotonDescarga>}
      <p className="px-g2-nota">
        Queda en la bitácora como consulta de <span className="cl-mono">{sesion.persona.clave}</span>.
      </p>
    </div>
  );
  const errorFicha = (mensaje: string) => (
    <div className="cl-detalle__cuerpo">
      <p className="cl-cuerpo cl-texto-2" role="alert">
        {mensaje}
      </p>
    </div>
  );

  const reportes: OpcionReporte[] = [
    { valor: "rifas", texto: "Rifas" },
    { valor: "ventas", texto: "Ventas" },
    { valor: "resultados", texto: "Resultados" },
    { valor: "derechos", texto: "Derechos" },
    { valor: "bitacora", texto: "Bitácora" },
    { valor: "ficha", texto: "Ficha completa de una rifa", ...(rifaElegida ? {} : { bloqueo: "Elige una rifa en la tabla." }) },
    { valor: "sorteos", texto: "Sorteos y pruebas" },
    { valor: "sellos", texto: "Boletos sellados (§15.2.11)" },
    { valor: "transmisiones", texto: "Transmisiones" },
  ];

  const paginacion = (
    <PaginacionG2 mostrados={pie.elementos.length} total={pie.total} pagina={pie.pagina} porPagina={pie.porPagina} sustantivo={SUSTANTIVO[pestana]} ruta={ruta} parametros={p} />
  );

  return (
    <div className="px-g2-pagina">
      <div className="cl-panel-cabecera px-g2-cabecera">
        <div className="px-g2-titulo">
          <span className="cl-rotulo">{TEXTO_PESTANA_FISCAL[pestana]}</span>
          <h1 className="cl-h2">Fiscalización</h1>
        </div>
        {puedeExportar && (
          <div className="cl-grupo-botones">
            <Link className="cl-btn" href={urlLista(ruta, p, { accion: "exportar", comprobante: undefined, desde_ficha: undefined })} scroll={false}>
              <Icono nombre="descargar" />
              Exportar reporte
            </Link>
          </div>
        )}
        <p className="px-g2-resumen">{textoResumenFiscal(resumen)}</p>
      </div>
      <p className="cl-solo-lectura px-g2-banda">
        <Icono nombre="ojo" tam={16} />
        <span>
          <b>Solo lectura</b> ·{" "}
          {puedeExportar
            ? "Puedes consultar, filtrar, ver comprobantes y exportar. Nada de lo que hagas aquí cambia datos. Tus consultas y exportaciones quedan en la bitácora."
            : "Puedes consultar, filtrar y ver comprobantes. Nada de lo que hagas aquí cambia datos. Tus consultas quedan en la bitácora."}
        </span>
      </p>
      {!autoridad && <PestanasEquipo actual={pestana} />}

      {pestana === "rifas" ? (
        <div className="cl-panel-area">
          <section className="cl-panel-cola" aria-label="Rifas autorizadas">
            <FiltrosFiscal ruta={ruta} f={f} rifadores={rifadores} compacta />
            <div className="cl-tabla-envoltura">{tabla}</div>
            {paginacion}
          </section>
          <aside className="cl-detalle" aria-labelledby={ficha?.ok ? "ficha-titulo" : undefined} aria-label={ficha?.ok ? undefined : "Ficha de la rifa"}>
            {ficha?.ok ? (
              <>
                <CabezaFicha f={ficha.valor} />
                <CuerpoFicha f={ficha.valor} hrefComprobante={hrefComprobante} />
                {pieFicha}
              </>
            ) : ficha ? (
              errorFicha(ficha.mensaje)
            ) : (
              <div className="cl-estado">
                <span className="cl-icono-caja cl-icono-caja--l">
                  <Icono nombre="documento" tam={32} />
                </span>
                <h2 className="cl-estado__titulo">Elige una rifa</h2>
                <p className="cl-estado__texto">Su ficha completa aparece aquí: datos legales, ventas, resultado, entrega, derechos y comprobantes.</p>
              </div>
            )}
          </aside>
        </div>
      ) : (
        <>
          {pestana === "bitacora" ? <FiltrosBitacora ruta={ruta} f={fb} /> : <FiltrosFiscal ruta={ruta} f={f} rifadores={rifadores} />}
          <div className="px-g2-tabla-ancha">{tabla}</div>
          {paginacion}
          {ficha && (
            <aside className="px-g2-lateral" aria-labelledby={ficha.ok ? "ficha-titulo" : undefined} aria-label={ficha.ok ? undefined : "Ficha de la rifa"}>
              {ficha.ok ? (
                <>
                  <CabezaFicha
                    f={ficha.valor}
                    cerrar={
                      <Link className="cl-btn-icono px-g2-dialogo-cerrar" href={hrefCerrarFicha} aria-label="Cerrar" scroll={false}>
                        <Icono nombre="cerrar" />
                      </Link>
                    }
                  />
                  <CuerpoFicha f={ficha.valor} hrefComprobante={hrefComprobante} />
                  {pieFicha}
                </>
              ) : (
                errorFicha(ficha.mensaje)
              )}
            </aside>
          )}
          {registro && (
            <PanelRegistro resultado={registro} hrefCerrar={urlLista(ruta, p, { id: undefined })} hrefRegistro={(x) => urlLista(ruta, p, { id: x })} conEnlaces={false} />
          )}
        </>
      )}

      {visor && (
        visor.ok ? (
          <VisorComprobante
            key={`${rifaElegida}-${comprobante}`}
            titulo={TEXTO_COMPROBANTE[visor.valor.tipo]}
            id={visor.valor.rifa}
            {...(visor.valor.descripcion ? { descripcion: visor.valor.descripcion } : {})}
            {...(visor.valor.fuentes ? { fuentes: visor.valor.fuentes } : {})}
            paginas={visor.valor.paginas ?? 1}
            disponible={visor.valor.disponible}
            hrefCerrar={hrefCerrarVisor}
            hrefDescarga={`/fiscalizacion/comprobante?${new URLSearchParams({ rifa: visor.valor.rifa, tipo: visor.valor.tipo }).toString()}`}
          />
        ) : (
          <VisorComprobante
            titulo="Comprobante"
            id={rifaElegida ?? ""}
            paginas={1}
            disponible={false}
            hrefCerrar={hrefCerrarVisor}
          />
        )
      )}

      {puedeExportar && (
        <DialogoExportar
          titulo="¿Qué reporte quieres exportar?"
          abierto={accion === "exportar"}
          hrefCerrar={urlLista(ruta, p, { accion: undefined })}
          accion="/fiscalizacion/exportar"
          reportes={reportes}
          reporteInicial={pestana}
          formatos={["pdf", "csv"]}
          desde={rangoExportar.desde}
          hasta={rangoExportar.hasta}
          ayudaRango="Máximo 12 meses por reporte."
          casilla={{ texto: "Aplicar los filtros actuales" }}
          filtros={pestana === "bitacora" ? parametrosFiltroBitacora(fb.filtro) : parametrosFiltroFiscal(f.filtro)}
          extras={rifaElegida ? [["rifa", rifaElegida]] : []}
          nota="El archivo lleva marca de agua con tu usuario, la fecha y la hora, y su huella de integridad. La exportación queda en la bitácora."
        />
      )}
    </div>
  );
}
