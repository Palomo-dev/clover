/** A14 Reportes. */
import { S, type Estado } from "./tipos.mts";

const r = (nombre: string, consulta: string, tablero: string): Estado => ({ nombre: `A14-${nombre}`, persona: S, ruta: `/reportes${consulta}`, tablero });

export const REPORTES: Estado[] = [
  r("reporte", "", "Reportes"),
  r("video", "?id=RP-00511", "ReporteVideo"),
  r("grupo", "?id=RP-00514", "ReporteGrupo"),
  r("perfil", "?id=RP-00517", "ReportePerfil"),
  r("borrado", "?id=RP-00532", "ReporteBorrado"),
  r("sancionar", "?accion=sancionar", "ReporteSancionar"),
  r("advertir", "?id=RP-00532&accion=sancionar", "ReporteAdvertir"),
  r("expulsar", "?id=RP-00517&accion=sancionar", "ReporteExpulsar"),
  r("cerrar-grupo", "?id=RP-00514&accion=sancionar", "ReporteCerrarGrupo"),
  r("descartar", "?accion=descartar", "ReporteDescartar"),
  r("reclamos", "?id=RP-00517&accion=reclamos", "ReporteReclamos"),
  r("plazos", "?accion=plazos", "Reportes"),
  r("sancionados", "?pestana=sancionados", "ReportesSancionados"),
  r("descartados", "?pestana=descartados", "ReportesDescartados"),
  r("todos", "?pestana=todos", "ReportesTodos"),
  r("filtros", "?filtros=1&tipo=mensaje", "ReportesFiltros"),
  r("sin-resultados", "?q=zzz", "ReportesFiltros"),
];
