import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { fuenteDeDatos, obtenerRepositorio } from "@/datos";
import type { IdRifa, Resultado } from "@/datos/tipos/comun";
import type { TipoComprobante } from "@/datos/tipos/dinero";
import { TEXTO_COMPROBANTE } from "@/datos/tipos/dinero";
import { tienePermiso } from "@/reglas/permisos";
import type { Parametros } from "@/locales/cola";
import { CajaIcono, DetalleVacio } from "@/locales/estados";
import { fecha, fechaHora, NOMBRE_LOTERIA, numero } from "@/locales/formato";
import { BotonEnlace, Pagina } from "@/locales/marco";
import { exigirPantalla } from "@/locales/sesion";
import { dia } from "@/locales/dinero/piezas";
import { BarraBitacora, DetalleRegistro, FiltrosBitacora, TablaRegistros } from "@/locales/dinero/control/bitacora";
import { DialogoExportar, type OpcionReporte } from "@/locales/dinero/control/DialogoExportar";
import {
  AUTORIDAD, BarraFiscal, CifrasFiscales, colaDerechos, ColaFiscal, colaResultados, colaRifas, colaVentas, FichaRifa, FiltrosFiscal, FranjaFiscal,
  MarcaFiscal, PestanasEquipo, TablaDerechos, TablaResultados, TablaRifas, TablaVentas, type FilaFicha,
} from "@/locales/dinero/control/fiscal";
import {
  aIso, esPestanaTransparencia, filtrosBitacora, filtrosFiscal, parametrosFiltroBitacora, parametrosFiltroFiscal, PESTANAS_FISCAL, plano, POR_PAGINA,
  POR_PAGINA_BITACORA, puestosBitacora, TEXTO_PESTANA_FISCAL, TEXTO_PESTANA_TRANSPARENCIA, uno, urlLista, type PestanaFiscal,
} from "@/locales/dinero/control/filtros";
import { Puestos, SinFilas, TarjetaTabla } from "@/locales/dinero/control/piezas";
import { vistaTransparencia } from "@/locales/dinero/control/transparencia";
import { VisorComprobante } from "@/locales/dinero/control/VisorComprobante";

export const metadata = { title: "Fiscalización" };

const VACIO: Record<PestanaFiscal, string> = {
  rifas: "Ninguna rifa coincide",
  ventas: "Ninguna venta coincide",
  resultados: "Ningún resultado coincide",
  derechos: "Ningún pago de derechos coincide",
  bitacora: "Ningún registro coincide",
};
const TABLA: Record<Exclude<PestanaFiscal, "bitacora">, string> = {
  rifas: "Rifas autorizadas",
  ventas: "Ventas por rifa",
  resultados: "Resultados de los sorteos",
  derechos: "Derechos de explotación",
};

function exigir<T>(r: Resultado<T>): T {
  if (!r.ok) throw new Error(r.mensaje);
  return r.valor;
}

/**
 * A12 · Fiscalización (solo lectura). Pestañas /fiscalizacion/{rifas,ventas,resultados,derechos,bitacora,
 * sorteos,sellos,transmisiones}. Estados: ?id=RF-… (ficha; en «Bitácora», ?id=BT-… abre el registro) ·
 * ?comprobante=acta_resultado (visor) · ?accion=exportar · ?filtros=1 (diálogo) ·
 * filtros ?q=&desde=&hasta=&loteria=&estado=&rifador=&pagina=. Ningún botón cambia datos.
 */
export default async function Fiscalizacion({ params, searchParams }: { params: Promise<{ pestana: string }>; searchParams: Promise<Parametros> }) {
  const { pestana } = await params;
  const esFiscal = (PESTANAS_FISCAL as readonly string[]).includes(pestana);
  if (!esFiscal && !esPestanaTransparencia(pestana)) notFound();
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A12");
  const repo = obtenerRepositorio();
  const ruta = `/fiscalizacion/${pestana}`;
  const equipo = sesion.persona.rol !== "fiscalizacion";
  const puedeExportar = tienePermiso(sesion, "fiscalizacion.exportar");
  const hoy = aIso(sesion.ahora.slice(0, 10)) ?? "2026-12-04";
  const f = filtrosFiscal(p, hoy);
  const fb = filtrosBitacora(p, fuenteDeDatos() === "api" ? hoy : undefined);
  const id = uno(p, "id");
  const rifaElegida = id?.startsWith("RF-") ? (id as IdRifa) : undefined;
  const comprobante = uno(p, "comprobante");
  const desdeFicha = uno(p, "desde_ficha") === "si";
  const base = plano(p, ["accion"]);
  const sinVisor = plano(p, ["accion", "comprobante", "desde_ficha"]);
  const hrefSinFicha = urlLista(ruta, sinVisor, { id: undefined });

  const resumen = exigir(await repo.resumenFiscalizacion(token));
  // Rifadores para el filtro y tamaño de cada rifa: las del rango, sin otros filtros (no queda en la bitácora).
  const todas = exigir(await repo.fiscalRifas(token, { desde: f.filtro.desde, hasta: f.filtro.hasta, porPagina: 100 })).filas.elementos;
  const rifadores = [...new Map(todas.map((x) => [x.rifa.rifadorId, x.rifa.rifador])).entries()]
    .map(([rid, nombre]) => ({ id: rid, nombre }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

  let descripcion = equipo ? `${numero(resumen.rifasAutorizadas)} rifas autorizadas · datos al ${fechaHora(resumen.al)}` : `${AUTORIDAD} · datos al ${fechaHora(resumen.al)}`;
  let pestanas: ReactNode;
  let cola: ReactNode;
  let contenido: ReactNode;

  if (esPestanaTransparencia(pestana)) {
    const v = await vistaTransparencia({ pestana, p, token, equipo: await repo.equipo(), puedeExportar, ahora: sesion.ahora, hoy });
    if (v.descripcion) descripcion = equipo ? v.descripcion : `${AUTORIDAD} · ${v.descripcion}`;
    pestanas = v.pestanas;
    cola = v.cola;
    contenido = v.detalle;
  } else if (pestana === "bitacora") {
    const { resumen: r, filas } = exigir(await repo.bitacoraTabla(token, { ...fb.filtro, pagina: fb.pagina, porPagina: POR_PAGINA_BITACORA }));
    const registro = id ? await repo.registroBitacora(token, id) : null;
    const conteo = `${numero(r.total)} ${r.total === 1 ? "registro" : "registros"}`;
    descripcion = `${equipo ? "" : `${AUTORIDAD} · `}${conteo}${fb.activos ? " con estos filtros" : ""} · no se edita ni se borra`;
    const tabla = (
      <TarjetaTabla
        etiqueta="Registros de la bitácora"
        barra={registro ? <Puestos puestos={puestosBitacora(ruta, p, fb.filtro)} /> : <BarraBitacora ruta={ruta} parametros={p} f={fb} />}
        total={filas.total}
        pagina={filas.pagina}
        porPagina={filas.porPagina}
        ruta={ruta}
        parametros={p}
        vacia={<SinFilas titulo={VACIO.bitacora} hrefLimpiar={ruta} />}
      >
        <TablaRegistros filas={filas.elementos} ruta={ruta} parametros={p} angosta={!!registro} {...(id ? { elegido: id } : {})} />
      </TarjetaTabla>
    );
    contenido = (
      <>
        {registro ? (
          <div className="pn-dos-columnas">
            {tabla}
            <DetalleRegistro resultado={registro} hrefCerrar={urlLista(ruta, base, { id: undefined })} hrefRegistro={(x) => urlLista(ruta, base, { id: x })} conEnlaces={false} />
          </div>
        ) : (
          tabla
        )}
        <FiltrosBitacora ruta={ruta} parametros={p} f={fb} />
      </>
    );
  } else {
    const filtro = { ...f.filtro, pagina: f.pagina, porPagina: POR_PAGINA };
    const comunes = { ruta, parametros: p };
    let tabla: ReactNode;
    let angostas: FilaFicha[];
    let total: number;
    let cifras: ReactNode;
    if (pestana === "ventas") {
      const t = exigir(await repo.fiscalVentas(token, filtro));
      total = t.filas.total;
      angostas = colaVentas(t.filas.elementos);
      tabla = <TablaVentas filas={t.filas.elementos} {...comunes} {...(t.totalesPagina ? { totales: t.totalesPagina } : {})} />;
    } else if (pestana === "resultados") {
      const t = exigir(await repo.fiscalResultados(token, filtro));
      total = t.filas.total;
      angostas = colaResultados(t.filas.elementos);
      tabla = <TablaResultados filas={t.filas.elementos} boletosDe={(rid) => todas.find((x) => x.rifa.id === rid)?.boletos ?? 100} {...comunes} />;
    } else if (pestana === "derechos") {
      const t = exigir(await repo.fiscalDerechos(token, filtro));
      total = t.filas.total;
      angostas = colaDerechos(t.filas.elementos);
      tabla = <TablaDerechos filas={t.filas.elementos} porcentajeDerechos={tasaDerechos(t.filas.elementos[0])} {...comunes} {...(t.totalesPagina ? { totales: t.totalesPagina } : {})} />;
    } else {
      const t = exigir(await repo.fiscalRifas(token, filtro));
      total = t.filas.total;
      angostas = colaRifas(t.filas.elementos);
      tabla = <TablaRifas filas={t.filas.elementos} {...comunes} />;
      if (!f.activos) {
        const [sorteos, derechos] = await Promise.all([
          repo.fiscalResultados(token, { desde: f.filtro.desde, hasta: f.filtro.hasta, porPagina: 100 }),
          repo.fiscalDerechos(token, { desde: f.filtro.desde, hasta: f.filtro.hasta, porPagina: 1 }),
        ]);
        const s = exigir(sorteos).filas;
        // Con el servidor, los resultados confirmados; la tabla también trae las que siguen a la venta.
        const hechos = resumen.sorteosRealizados;
        cifras = (
          <CifrasFiscales r={resumen} derechos={tasaDerechos(exigir(derechos).filas.elementos[0])} sorteos={hechos ?? s.total} conActa={hechos ?? s.elementos.filter((x) => x.actaDisponible).length} />
        );
      }
    }
    // La ficha queda en la bitácora como consulta: solo si se pidió una rifa y no un comprobante suelto.
    const ficha = rifaElegida && (!comprobante || desdeFicha) ? await repo.fichaFiscal(token, rifaElegida) : null;
    if (ficha && rifaElegida) {
      cola = <ColaFiscal pestana={pestana as Exclude<PestanaFiscal, "bitacora">} filas={angostas} total={total} pagina={f.pagina} porPagina={POR_PAGINA} elegido={rifaElegida} rifadores={rifadores} {...comunes} />;
      contenido = ficha.ok ? (
        <FichaRifa
          f={ficha.valor}
          hrefCerrar={hrefSinFicha}
          hrefComprobante={(t) => urlLista(ruta, sinVisor, { comprobante: t, desde_ficha: "si" })}
          {...(puedeExportar
            ? { hrefExportar: `/fiscalizacion/exportar?${new URLSearchParams({ reporte: "ficha", formato: "pdf", rifa: rifaElegida, desde: f.filtro.desde, hasta: f.filtro.hasta }).toString()}` }
            : {})}
        />
      ) : (
        <section className="cl-detalle pn-nada" aria-label="Ficha de la rifa" role="alert">
          <CajaIcono nombre="buscar" gris grande />
          <h2 className="cl-h2">No encontramos esa rifa</h2>
          <p>{ficha.mensaje}</p>
          <div className="pn-botones">
            <BotonEnlace compacto href={hrefSinFicha}>
              Ver todas
            </BotonEnlace>
          </div>
        </section>
      );
    } else {
      const tipo = pestana as Exclude<PestanaFiscal, "bitacora">;
      contenido = (
        <>
          {cifras}
          <TarjetaTabla
            etiqueta={TABLA[tipo]}
            barra={<BarraFiscal {...comunes} f={f} rifadores={rifadores} />}
            total={total}
            pagina={f.pagina}
            porPagina={POR_PAGINA}
            {...comunes}
            vacia={<SinFilas titulo={VACIO[tipo]} texto={`Solo aparecen las rifas que autoriza ${AUTORIDAD}.`} hrefLimpiar={ruta} />}
          >
            {tabla}
          </TarjetaTabla>
        </>
      );
    }
    contenido = (
      <>
        {contenido}
        <FiltrosFiscal {...comunes} f={f} rifadores={rifadores} />
      </>
    );
  }
  if (!contenido) contenido = <DetalleVacio titulo="Elige una fila" />;

  const tipoVisor = comprobante && comprobante in TEXTO_COMPROBANTE ? (comprobante as TipoComprobante) : undefined;
  const visor = rifaElegida && tipoVisor ? await repo.comprobanteFiscal(token, rifaElegida, tipoVisor) : null;
  const rifaVisor = todas.find((x) => x.rifa.id === rifaElegida)?.rifa;
  const hrefCerrarVisor = desdeFicha ? urlLista(ruta, sinVisor) : hrefSinFicha;

  const titulo = esPestanaTransparencia(pestana) ? TEXTO_PESTANA_TRANSPARENCIA[pestana] : TEXTO_PESTANA_FISCAL[pestana as PestanaFiscal];
  const deBitacora = pestana === "bitacora";
  const rango = deBitacora ? { desde: fb.desde, hasta: fb.hasta } : { desde: f.filtro.desde, hasta: f.filtro.hasta };
  const reportes: OpcionReporte[] = [
    { valor: "rifas", texto: "Rifas" },
    { valor: "ventas", texto: "Ventas" },
    { valor: "resultados", texto: "Resultados" },
    { valor: "derechos", texto: "Derechos" },
    { valor: "bitacora", texto: "Bitácora" },
    { valor: "ficha", texto: "Ficha completa de una rifa", ...(rifaElegida ? {} : { bloqueo: "Elige una rifa en la tabla." }) },
    { valor: "sorteos", texto: "Sorteos y pruebas" },
    { valor: "sellos", texto: "Boletos sellados" },
    { valor: "transmisiones", texto: "Transmisiones" },
  ];

  return (
    <Pagina
      franja={<FranjaFiscal equipo={equipo} exporta={puedeExportar} />}
      titulo={equipo ? "Fiscalización" : titulo}
      marcas={<MarcaFiscal equipo={equipo} />}
      descripcion={descripcion}
      acciones={
        puedeExportar && (
          <BotonEnlace tono={equipo ? "blanco" : "negro"} icono="descargar" href={urlLista(ruta, sinVisor, { accion: "exportar" })}>
            Exportar reporte
          </BotonEnlace>
        )
      }
      pestanas={
        equipo ? (
          <div className="pn-ct-pestanas">
            <PestanasEquipo actual={pestana} />
            {pestanas}
          </div>
        ) : (
          pestanas
        )
      }
      cola={cola}
    >
      {contenido}
      {visor && (
        <VisorComprobante
          key={`${rifaElegida}-${comprobante}`}
          titulo={tipoVisor ? TEXTO_COMPROBANTE[tipoVisor] : "Comprobante"}
          id={rifaElegida ?? ""}
          detalle={[rifaElegida, rifaVisor && NOMBRE_LOTERIA[rifaVisor.loteria], rifaVisor && fecha(rifaVisor.sorteo)].filter(Boolean).join(" · ")}
          disponible={visor.ok && visor.valor.disponible}
          hrefCerrar={hrefCerrarVisor}
          {...(visor.ok
            ? {
                ...(visor.valor.sinArchivo ? {} : { hrefDescarga: `/fiscalizacion/comprobante?${new URLSearchParams({ rifa: visor.valor.rifa, tipo: visor.valor.tipo }).toString()}` }),
                ...(visor.valor.fecha ? { fechaDocumento: dia(visor.valor.fecha) } : {}),
                ...(visor.valor.descripcion ? { descripcion: visor.valor.descripcion } : {}),
                ...(visor.valor.fuentes ? { fuentes: visor.valor.fuentes } : {}),
              }
            : {})}
        />
      )}
      {puedeExportar && (
        <DialogoExportar
          titulo="¿Qué reporte quieres exportar?"
          abierto={uno(p, "accion") === "exportar"}
          hrefCerrar={urlLista(ruta, base)}
          accion="/fiscalizacion/exportar"
          texto="El PDF y el Excel dicen quién lo exportó y cuándo; el CSV trae solo los datos. La exportación y su huella quedan en la bitácora."
          reportes={reportes}
          reporteInicial={pestana}
          formatos={["pdf", "xlsx", "csv"]}
          desde={rango.desde}
          hasta={rango.hasta}
          ayudaRango="Máximo 12 meses por reporte."
          {...(esFiscal ? { casilla: { texto: "Aplicar los filtros actuales" } } : {})}
          filtros={!esFiscal ? [] : deBitacora ? parametrosFiltroBitacora(fb.filtro) : parametrosFiltroFiscal(f.filtro)}
          extras={rifaElegida ? [["rifa", rifaElegida]] : []}
        />
      )}
    </Pagina>
  );
}

/** El porcentaje de derechos que muestran las filas (14 si no hay ninguna). */
function tasaDerechos(x: { derechos: number; totalEmitido: number } | undefined): number {
  return x && x.totalEmitido > 0 ? Math.round((x.derechos / x.totalEmitido) * 1000) / 10 : 14;
}
