/** A12 · Fiscalización contra `/fiscalizacion/*`. Solo lectura: cada consulta queda en la bitácora del servidor. */
import type { ClavePersona, IdRifa, IdUsuario, Pagina } from "../tipos/comun";
import type {
  ArchivoExportado, ComprobanteFiscal, EntradaExportarBitacora, EstadoConciliacion, FichaFiscal, FiltroFiscalizacion, ResumenFiscalizacion, RepositorioDinero, RifaBreve, TablaFiscal, TipoComprobante,
  ReporteFiscal, TotalesFiscales,
} from "../tipos/dinero";
import { nombreArchivo } from "../archivos";
import { TEXTO_COMPROBANTE } from "../tipos/dinero";
import { falla, fecha, fechaHora, leido, lista, numero, obj, r, si, texto, type J, type Nucleo } from "./comun";
import { estadoRifa, loteriaDe } from "./mapeo";

const SIN_PERMISO = falla("sin_permiso", "Tu rol no puede ver la fiscalización.");

function rifaDe(x: J): RifaBreve {
  const legales = obj(x.datos_legales) ?? {};
  const rifador = obj(x.rifador);
  return {
    id: (texto(x.codigo) ?? "") as IdRifa,
    nombre: texto(x.nombre) ?? "",
    rifadorId: (texto(rifador?.codigo) ?? "") as IdUsuario,
    rifador: texto(rifador?.nombre) ?? "",
    loteria: loteriaDe(texto(x.loteria) ?? texto(legales.loteria)),
    sorteo: fechaHora(x.fecha_sorteo ?? legales.fecha_sorteo) ?? "",
  };
}

const conciliacion = (x: J): EstadoConciliacion =>
  x.conciliado === true || /sin diferencia|conciliad/i.test(texto(x.estado) ?? "") ? "conciliado" : "con_diferencia";

export function comprobanteDe(rifa: IdRifa, c: J): ComprobanteFiscal | null {
  const tipo = texto(c.tipo) as TipoComprobante | undefined;
  if (!tipo || !(tipo in TEXTO_COMPROBANTE)) return null;
  return { rifa, tipo, disponible: c.disponible === true, ...si("fecha", fecha(c.fecha)) };
}

export function fichaDe(x: J, porcentajeDerechos: number, pct: { comision: number; pasarela: number }): FichaFiscal {
  const rifa = rifaDe(x);
  const l = obj(x.datos_legales) ?? {};
  const v = obj(x.ventas) ?? {};
  const q = obj(x.liquidacion);
  const d = obj(x.derechos) ?? {};
  const res = obj(x.resultado);
  const ganador = numero(res?.boleto_ganador);
  const entrega = obj(x.entrega);
  const entregas = lista(entrega?.premios);
  const premios = lista(x.premios);
  const comprobantes = lista(x.comprobantes).map((c) => comprobanteDe(rifa.id, c)).filter((c): c is ComprobanteFiscal => c !== null);
  const autorizacion = texto(l.autorizacion);
  const vendido = q ? (numero(q.vendido) ?? numero(q.total_vendido)) : undefined;
  return {
    rifa,
    nit: texto(obj(x.rifador)?.nit) ?? "",
    estado: estadoRifa(texto(x.estado) ?? ""),
    ...(autorizacion ? {} : { verificada: true }),
    ...(x.es_combo === true && premios.length
      ? {
          premios: premios.map((p, i) => ({
            orden: numero(p.orden) ?? i + 1,
            nombre: texto(p.nombre) ?? "",
            valor: numero(p.valor) ?? 0,
            ...si("entrega", texto(entregas.find((e) => numero(e.orden) === (numero(p.orden) ?? i + 1))?.estado_texto) ?? texto(p.estado_texto)),
          })),
        }
      : {}),
    legales: {
      autorizacion: autorizacion ?? "",
      precio: numero(l.valor_boleto) ?? 0,
      boletos: numero(l.boletos) ?? 0,
      totalEmitido: numero(l.total_emitido) ?? 0,
      premio: numero(l.premio) ?? 0,
      premioPorcentaje: (numero(l.premio_porcentaje_pb) ?? 0) / 100,
      ...si("polizaHasta", fecha(l.poliza_vigente_hasta)),
    },
    ventas: { vendidos: numero(v.vendidos) ?? 0, recaudado: numero(v.recaudado) ?? 0, pasarela: numero(v.pasarela) ?? 0, estado: conciliacion(v) },
    ...(res && ganador !== undefined && texto(res.premio_mayor)
      ? {
          resultado: {
            premioMayor: texto(res.premio_mayor) ?? "",
            serie: texto(res.serie) ?? "",
            cifras: numero(res.cifras) ?? 0,
            numero: texto(res.boleto_ganador) ?? String(ganador),
            boleto: ganador,
            confirmado: fechaHora(res.confirmado_en) ?? "",
            confirmadoPor: "" as ClavePersona,
            fuentes: numero(res.fuentes) === 2 ? 2 : 1,
          },
        }
      : {}),
    derechos: {
      porcentaje: porcentajeDerechos,
      valor: numero(d.derechos) ?? 0,
      ...si("pagados", fecha(d.pagado_en)),
      ...si("girados", fecha(d.girado_operador_en)),
    },
    ...(q && vendido !== undefined
      ? {
          liquidacion: {
            vendido,
            comisionPorcentaje: pct.comision,
            comision: numero(q.comision) ?? 0,
            pasarelaPorcentaje: pct.pasarela,
            pasarela: numero(q.pasarela) ?? numero(q.costo_pasarela) ?? 0,
            neto: numero(q.neto) ?? numero(q.neto_rifador) ?? 0,
          },
        }
      : {}),
    comprobantes,
  };
}

export type OperacionesFiscal = Pick<
  RepositorioDinero,
  | "resumenFiscalizacion" | "fiscalRifas" | "fiscalVentas" | "fiscalResultados" | "fiscalDerechos" | "fichaFiscal"
  | "exportarFiscalizacion" | "comprobanteFiscal" | "descargarComprobante"
>;

/** Nombres de los reportes de transparencia en el servidor. */
const REPORTE: Partial<Record<ReporteFiscal, string>> = { sorteos: "sorteos-y-pruebas", sellos: "boletos-sellados" };

export interface DependenciasFiscal extends Nucleo {
  porcentajes(): Promise<{ derechos: number; comision: number; pasarela: number }>;
  /** El mismo servicio de A10: es el que acepta los filtros de la pestaña Bitácora. */
  bajarBitacora(token: string, e: EntradaExportarBitacora): Promise<ArchivoExportado>;
}

export function operacionesFiscal(n: DependenciasFiscal): OperacionesFiscal {
  /** El comprobante como lo da la ficha de la rifa; `null` si todavía no existe. */
  async function comprobante(token: string, rifa: IdRifa, tipo: TipoComprobante): Promise<{ fecha?: string; archivo?: string } | null> {
    const ficha = await n.get(token, `/fiscalizacion/rifas/${r(rifa)}`);
    const c = lista(ficha.comprobantes).find((x) => x.tipo === tipo);
    return c?.disponible === true ? { ...si("fecha", fecha(c.fecha)), ...si("archivo", texto(c.archivo)) } : null;
  }
  async function resumen(token: string): Promise<ResumenFiscalizacion> {
    const x = await n.get(token, "/fiscalizacion/resumen");
    return {
      al: fechaHora(x.datos_al) ?? "",
      rifasAutorizadas: numero(x.rifas_autorizadas) ?? 0,
      ventas: numero(x.ventas) ?? 0,
      derechosPagados: numero(x.derechos_pagados) ?? 0,
      ...si("sorteosRealizados", numero(x.sorteos_realizados)),
    };
  }
  async function tabla<T>(token: string, cual: "rifas" | "ventas" | "resultados" | "derechos", f: FiltroFiscalizacion, fila: (x: J) => T): Promise<TablaFiscal<T>> {
    const porPagina = f.porPagina ?? 20;
    const consulta = { desde: f.desde, hasta: f.hasta, loteria: f.loteria, estado: f.estado, rifador: f.rifador, q: f.busqueda, pagina: f.pagina ?? 1, por_pagina: Math.min(100, porPagina) };
    // «Ventas» y «Derechos» no traen al rifador ni la lotería: salen de la tabla de rifas con el mismo filtro.
    const [x, base, r1] = await Promise.all([
      n.get(token, `/fiscalizacion/${cual}`, consulta),
      cual === "rifas" ? Promise.resolve(null) : n.get(token, "/fiscalizacion/rifas", consulta),
      resumen(token),
    ]);
    const porCodigo = new Map(lista(base?.items).map((b) => [texto(b.codigo), b]));
    const filas: Pagina<T> = {
      elementos: lista(x.items).map((q) => fila({ ...(porCodigo.get(texto(q.codigo)) ?? {}), ...q })),
      total: numero(x.total) ?? 0,
      pagina: numero(x.pagina) ?? 1,
      porPagina,
    };
    const t = obj(x.totales_pagina);
    const totales: TotalesFiscales | null =
      t && Object.keys(t).length
        ? {
            rifas: filas.elementos.length,
            ...si("valor", numero(t.valor)),
            ...si("pasarela", numero(t.pasarela)),
            ...si("diferencia", numero(t.diferencia)),
            ...si("totalEmitido", numero(t.total_emitido)),
            ...si("derechos", numero(t.derechos)),
          }
        : null;
    return { resumen: r1, filas, ...(totales ? { totalesPagina: totales } : {}) };
  }
  const ver = async <T>(token: string, fn: () => Promise<T>) => ((await n.lectura(token, "fiscalizacion.ver")) ? leido(fn) : SIN_PERMISO);
  const boletosDe = (x: J) => numero(x.emitidos) ?? 0;
  return {
    resumenFiscalizacion: (token) => ver(token, () => resumen(token)),
    fiscalRifas: (token, f) =>
      ver(token, () =>
        tabla(token, "rifas", f, (x) => ({
          rifa: rifaDe(x),
          autorizacion: texto(x.autorizacion) ?? "",
          boletos: boletosDe(x),
          vendidos: numero(x.vendidos) ?? 0,
          totalEmitido: numero(x.total_emitido) ?? 0,
          estado: estadoRifa(texto(x.estado) ?? ""),
        })),
      ),
    fiscalVentas: (token, f) =>
      ver(token, () =>
        tabla(token, "ventas", f, (x) => ({
          rifa: rifaDe(x),
          boletos: boletosDe(x),
          vendidos: numero(x.vendidos) ?? 0,
          valor: numero(x.valor) ?? 0,
          pasarela: numero(x.pasarela) ?? 0,
          diferencia: numero(x.diferencia) ?? 0,
          estado: conciliacion(x),
        })),
      ),
    fiscalResultados: (token, f) =>
      ver(token, () =>
        tabla(token, "resultados", f, (x) => ({
          rifa: rifaDe(x),
          ...si("premioMayor", texto(x.premio_mayor)),
          cifras: numero(x.cifras) ?? 0,
          ...si("boletoGanador", numero(x.boleto_ganador)),
          fuentes: (numero(x.fuentes) === 2 ? 2 : numero(x.fuentes) === 1 ? 1 : 0) as 0 | 1 | 2,
          estado: estadoRifa(texto(x.estado) ?? ""),
          actaDisponible: Boolean(texto(x.confirmado_en)),
        })),
      ),
    fiscalDerechos: (token, f) =>
      ver(token, () =>
        tabla(token, "derechos", f, (x) => ({
          rifa: rifaDe(x),
          totalEmitido: numero(x.total_emitido) ?? 0,
          derechos: numero(x.derechos) ?? 0,
          ...si("pagado", fecha(x.pagado_en)),
          ...si("girado", fecha(x.girado_operador_en)),
          comprobante: Boolean(texto(x.comprobante)),
        })),
      ),
    fichaFiscal: (token, rifa) =>
      ver(token, async () => {
        const [x, p] = await Promise.all([n.get(token, `/fiscalizacion/rifas/${r(rifa)}`), n.porcentajes()]);
        return fichaDe(x, p.derechos, p);
      }),

    exportarFiscalizacion: (token, e) =>
      n.escribir(token, async () => {
        const f = e.filtros ?? {};
        const reporte = REPORTE[e.reporte] ?? e.reporte;
        const archivo =
          e.reporte === "bitacora"
            ? await n.bajarBitacora(token, { formato: e.formato, desde: e.desde, hasta: e.hasta, ...(e.filtrosBitacora ? { filtros: e.filtrosBitacora } : {}) })
            : await n.bajar(token, "POST", "/fiscalizacion/exportaciones", e.reporte === "ficha" ? nombreArchivo("pdf", "ficha", e.rifa) : nombreArchivo(e.formato, reporte, e.desde, e.hasta), {
                cuerpo: { reporte, formato: e.formato, desde: e.desde, hasta: e.hasta, loteria: f.loteria, estado: f.estado, rifador: f.rifador, q: f.busqueda, rifa_codigo: e.rifa },
              });
        return { ok: true, valor: archivo, mensaje: `Reporte listo: ${archivo.nombre}. Queda en la bitácora.` };
      }),

    comprobanteFiscal: (token, rifa, tipo) =>
      ver(token, async () => {
        const c = await comprobante(token, rifa, tipo);
        return { rifa, tipo, disponible: c !== null, ...(c && !c.archivo ? { sinArchivo: true as const } : {}), ...(c?.fecha ? { fecha: c.fecha } : {}) };
      }),

    descargarComprobante: (token, rifa, tipo) =>
      n.escribir(token, async () => {
        const nombre = nombreArchivo("pdf", tipo.replaceAll("_", "-"), rifa);
        const c = await comprobante(token, rifa, tipo);
        if (!c?.archivo) return falla("no_encontrado", "Este comprobante todavía no existe. Aparece cuando se complete el paso.");
        // `archivo` es la ruta que se puede abrir: el servidor decide cuál, también para la resolución.
        return { ok: true, valor: await n.bajar(token, "GET", c.archivo, nombre), mensaje: "" };
      }),
  };
}
