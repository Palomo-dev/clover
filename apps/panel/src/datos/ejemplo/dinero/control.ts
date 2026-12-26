/**
 * A10 Bitácora (solo lectura y exportación), A11 Configuración (porcentajes, loterías
 * y tamaños con doble aprobación; categorías, permisos y personas con motivo) y A12
 * Fiscalización (la autoridad solo consulta y exporta).
 */
import { csv, nombreArchivo, type TablaCsv } from "../../archivos";
import type { DobleAprobacion, EstadoRifa, Fecha, IdRifa, IdUsuario, Motivo, Resultado, Rifa, Sesion } from "../../tipos/comun";
import type { RegistroBitacora } from "../../repositorio";
import type {
  Bloqueo, CambioConfiguracion, ClaveAjuste, ComprobanteFiscal, Configuracion, DetalleRegistroBitacora, DiaSemana, FichaFiscal,
  FilaBitacora, FilaFiscalDerechos, FilaFiscalResultado, FilaFiscalRifa, FilaFiscalVenta, FiltroBitacoraTabla,
  FiltroFiscalizacion, IdCambioConfiguracion, ObjetoCambio, ObjetoServidor, OrigenBitacora, ReporteFiscal, RepositorioDinero, ResumenFiscalizacion,
  TablaFiscal, TamanoConfigurado, TipoAccionBitacora, TipoComprobante, ValorCambio,
} from "../../tipos/dinero";
import { MAXIMO_MESES_EXPORTACION, TEXTO_COMPROBANTE, TEXTO_ORIGEN, TEXTO_TIPO_ACCION, textoMotivo } from "../../tipos/dinero";
import { puedeSegundaAprobacion } from "../../../reglas/aprobacion";
import { cifrasDe } from "../../../reglas/tamano";
import { boleto, fecha, fechaHora, NOMBRE_LOTERIA, numero, pesos, porcentaje } from "../../../locales/formato";
import { leerMuestra, type Muestra } from "../archivos";
import type { Contexto } from "../contexto";
import { EQUIPO, persona as personaDe } from "../equipo";
import { DATOS_COMPRADORES, INFO_RIFAS, RIFAS_FISCALIZACION } from "./datos";
import type { EstadoDinero } from "./estado";
import { conciliacionEstado, diferencia, liquidacion } from "./finanzas";
import {
  archivo, bloqueoPorSesion, coincide, exigirAlguno, exigirMotivo, exito, extraDe, falla, fechaDe, finDia, inicioDia,
  eventoDeAccion, exigirMotivo as exigirMotivoLista, mesesEntre, ms, NO_ENCONTRADO, numerosDe, paginar, persona, registrar, resultadoDe, rifaBreve,
  sumarDias, usuarioBreve, type Falla,
} from "./util";

type Metodos = Pick<RepositorioDinero,
  | "bitacoraTabla" | "registroBitacora" | "exportarBitacora"
  | "configuracion" | "tamanosRifa" | "suspenderVentas" | "proponerCambioConfiguracion" | "aprobarCambioConfiguracion" | "rechazarCambioConfiguracion" | "guardarConfiguracion"
  | "resumenFiscalizacion" | "fiscalRifas" | "fiscalVentas" | "fiscalResultados" | "fiscalDerechos" | "fichaFiscal" | "comprobanteFiscal" | "descargarComprobante" | "exportarFiscalizacion">;

const ESTADOS_ABIERTOS = new Set(["en_venta", "ventas_cerradas", "sorteo_por_confirmar", "autorizada", "radicada"]);
/** Orden de las pestañas Ventas y Derechos de A12 (el del diseño). */
const ORDEN_VENTAS: IdRifa[] = [
  "RF-00142", "RF-00151", "RF-00139", "RF-00144", "RF-00145", "RF-00147", "RF-00148", "RF-00143",
  "RF-00153", "RF-00152", "RF-00150", "RF-00149", "RF-00146",
];
const DIAS: DiaSemana[] = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"];
const AJUSTES_PORCENTAJE = new Set<ClaveAjuste>(["derechos", "premio_minimo", "premio_minimo_verificada", "comision", "pasarela"]);

/** Como los escribe el servidor (`ESTADO_TEXTO` de soporte_control/fiscalizacion.py). */
const ESTADO_TEXTO: Partial<Record<EstadoRifa, string>> = {
  radicada: "Radicada", autorizada: "Autorizada", en_venta: "En venta", ventas_cerradas: "Sorteo por confirmar", sorteo_por_confirmar: "Sorteo por confirmar",
  sorteada: "Sorteada", premio_entregado: "Premio entregado", liquidada: "Liquidada", rechazada: "No autorizada", cancelada: "Cancelada",
};
const estadoTexto = (e: EstadoRifa): string => ESTADO_TEXTO[e] ?? e;

/** «Qué es» en el nombre del archivo; también es el nombre de su muestra. */
const QUE_REPORTE = {
  rifas: "reporte-rifas", ventas: "reporte-ventas", resultados: "reporte-resultados", derechos: "reporte-derechos", bitacora: "bitacora", ficha: "ficha",
  sorteos: "reporte-sorteos-y-pruebas", sellos: "reporte-boletos-sellados", transmisiones: "reporte-transmisiones",
} as const satisfies Record<ReporteFiscal, string>;

/**
 * Los comprobantes que dibuja Clover. La resolución, la póliza y la factura son de terceros (docs/documentos.md): no hay muestra.
 * El comprobante de derechos dice cuándo se pagaron y cuándo se giraron al operador: sirve para los dos.
 */
const MUESTRA_COMPROBANTE: Partial<Record<TipoComprobante, { que: string; archivo: Muestra }>> = {
  pago_derechos: { que: "derechos", archivo: "derechos.pdf" },
  giro_operador: { que: "giro-operador", archivo: "derechos.pdf" },
  reporte_previo: { que: "reporte-previo-autoridad", archivo: "reporte-previo-autoridad.pdf" },
  acta_resultado: { que: "acta-resultado", archivo: "acta-resultado.pdf" },
  acta_entrega: { que: "acta-entrega", archivo: "acta-entrega.pdf" },
  declaracion: { que: "declaracion", archivo: "declaracion.pdf" },
};

/** Tipo de acción de un registro que no trae el dato (los de otros grupos). */
function clasificar(accion: string): TipoAccionBitacora {
  const a = accion.toLowerCase();
  if (a.includes("ingres")) return "ingreso";
  if (a.includes("export") || a.includes("descarg")) return "exportacion";
  if (a.includes("consult")) return "consulta";
  if (a.includes("desembolso")) return "desembolso";
  if (a.includes("devoluci")) return "devolucion";
  if (a.includes("configuraci") || a.includes("porcentaje")) return "configuracion";
  if (a.includes("sorteo") || a.includes("resultado")) return "sorteo";
  if (a.includes("entrega") || a.includes("acta")) return "entrega";
  if (a.includes("bloque") || a.includes("sanci") || a.includes("suspend") || a.includes("expuls") || a.includes("advert")) return "bloqueo_sancion";
  if (a.includes("rechaz") || a.includes("devolvi")) return "rechazo_rifa";
  if (a.includes("caso") || a.includes("alerta")) return "caso_alerta";
  if (a.includes("aprob")) return "aprobacion";
  if (a.includes("compr") || a.includes("pag") || a.includes("reserv")) return "compra";
  return "otro";
}

/** Filas de los reportes de transparencia (TA4), que arma transparencia.ts. */
type ExportarTransparencia = (reporte: "sorteos" | "sellos" | "transmisiones", desde: string, hasta: string) => TablaCsv;

export function crearControl(ctx: Contexto, est: EstadoDinero, exportarTransparencia?: ExportarTransparencia): Metodos {
  const reg = (n: Parameters<typeof registrar>[2]) => registrar(ctx, est.extras, n);
  const hoy = () => fechaDe(ctx.ahora());

  // ═════════════════════════════ A10 ═════════════════════════════

  function fila(r: RegistroBitacora): FilaBitacora {
    const e = extraDe(est.extras, r);
    let origen: OrigenBitacora, responsable: string, detalleResp: string;
    switch (r.actor.tipo) {
      case "persona": {
        const p = personaDe(r.actor.clave);
        origen = "persona";
        responsable = p.clave === "fiscal.01" ? "Usuario de la autoridad" : p.nombre;
        detalleResp = p.rolTexto;
        break;
      }
      case "usuario": {
        const u = ctx.usuarios.get(r.actor.id);
        const esRifador = u?.tipo === "rifador";
        origen = esRifador ? "rifador" : "comprador";
        responsable = esRifador ? (u?.nombre ?? u?.alias ?? r.actor.id) : (u?.alias ?? r.actor.id);
        detalleResp = esRifador ? "Rifador" : "Comprador";
        break;
      }
      case "asistente":
        origen = "asistente";
        responsable = "Asistente";
        detalleResp = r.area ?? "Asistente";
        break;
      case "regla":
        origen = "regla";
        responsable = "Regla automática";
        detalleResp = r.area ?? r.actor.nombre;
        break;
      case "externo":
        origen = "sistema";
        responsable = r.actor.nombre;
        detalleResp = r.area ?? "Externo";
        break;
      default:
        origen = "sistema";
        responsable = "Sistema";
        detalleResp = r.area ?? "Clover";
    }
    const f: FilaBitacora = {
      id: r.id, cuando: r.cuando, responsable, responsableDetalle: detalleResp, accion: r.accion,
      origen, tipo: e.tipo ?? clasificar(r.accion),
    };
    const rifa = r.rifa ? ctx.rifas.get(r.rifa) : undefined;
    if (r.rifa) f.rifa = { id: r.rifa, nombre: rifa?.nombre ?? "" };
    if (r.detalle) f.detalle = r.detalle;
    if (r.motivo) f.motivo = r.motivo;
    // A-25: evento por usuario con código (lo que hizo un usuario de la app o lo que le pasó).
    const codigoUsuario = r.actor.tipo === "usuario" ? r.actor.id : r.usuario;
    const ev = codigoUsuario && ctx.usuarios.get(codigoUsuario)?.tipo !== "rifador" ? eventoDeAccion(r.accion) : undefined;
    if (codigoUsuario && ev) f.evento = { usuario: codigoUsuario, codigo: ev };
    return f;
  }

  function filtrar(f: Omit<FiltroBitacoraTabla, "pagina" | "porPagina">): { registro: RegistroBitacora; fila: FilaBitacora }[] {
    const desde = f.desde ? ms(f.desde.length === 10 ? inicioDia(f.desde) : f.desde) : -Infinity;
    const hasta = f.hasta ? ms(f.hasta.length === 10 ? finDia(f.hasta) : f.hasta) : Infinity;
    return ctx.bitacora
      .map((registro, i) => ({ registro, i }))
      .filter(({ registro: r }) => ms(r.cuando) >= desde && ms(r.cuando) <= hasta)
      .filter(({ registro: r }) => !f.rifa || r.rifa === f.rifa)
      .filter(({ registro: r }) => !f.usuario || r.usuario === f.usuario || (r.actor.tipo === "usuario" && r.actor.id === f.usuario))
      .filter(({ registro: r }) => !f.persona || (r.actor.tipo === "persona" && r.actor.clave === f.persona))
      .map(({ registro, i }) => ({ registro, i, fila: fila(registro) }))
      .filter(({ registro: r }) => !f.codigoUsuario || r.usuario === f.codigoUsuario || (r.actor.tipo === "usuario" && r.actor.id === f.codigoUsuario))
      .filter(({ fila: x }) => !f.eventos?.length || (!!x.evento && f.eventos.includes(x.evento.codigo)))
      .filter(({ fila: x }) => !f.tipos?.length || f.tipos.includes(x.tipo))
      .filter(({ fila: x }) => !f.origenes?.length || f.origenes.includes(x.origen))
      .filter(({ registro: r, fila: x }) => {
        if (!f.quien?.trim()) return true;
        const clave = r.actor.tipo === "persona" ? r.actor.clave : "";
        const afectado = r.usuario ? ctx.usuarios.get(r.usuario)?.alias ?? "" : "";
        const codigos = `${r.usuario ?? ""} ${r.actor.tipo === "usuario" ? r.actor.id : ""}`;
        return coincide(`${x.responsable} ${clave} ${afectado} ${codigos}`, f.quien);
      })
      .filter(({ registro: r, fila: x }) => coincide(`${r.id} ${x.accion} ${x.detalle ?? ""} ${x.motivo ?? ""} ${r.rifa ?? ""} ${x.rifa?.nombre ?? ""} ${x.responsable}`, f.busqueda))
      .sort((a, b) => ms(b.registro.cuando) - ms(a.registro.cuando) || b.i - a.i)
      .map(({ registro, fila: x }) => ({ registro, fila: x }));
  }

  function textoFiltros(f?: Omit<FiltroBitacoraTabla, "desde" | "hasta" | "pagina" | "porPagina">): string {
    const rifa = f?.rifa ? `Rifa: ${f.rifa}` : "Rifa: Todas";
    const usuario = f?.quien || f?.usuario || f?.persona ? `Usuario: ${f.quien ?? f.usuario ?? f.persona}` : "Usuario: Todos";
    const tipos = f?.tipos?.length ? `Tipo de acción: ${f.tipos.map((t) => TEXTO_TIPO_ACCION[t]).join(", ")}` : "Tipo de acción: Todas";
    const origenes = f?.origenes?.length ? `Origen: ${f.origenes.map((o) => TEXTO_ORIGEN[o]).join(", ")}` : "Origen: Todos";
    return [rifa, usuario, tipos, origenes].join(" · ");
  }

  function validarRango(desde: Fecha, hasta: Fecha): Falla | null {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(desde) || !/^\d{4}-\d{2}-\d{2}$/.test(hasta) || desde > hasta) {
      return falla("estado_invalido", "Revisa el rango de fechas: «Desde» va antes de «Hasta».");
    }
    if (mesesEntre(desde, hasta) > MAXIMO_MESES_EXPORTACION) return falla("estado_invalido", "El rango supera 12 meses. Elige un rango más corto.");
    return null;
  }

  /** Mismas claves y orden que el servidor (`CAMPOS["bitacora"]` de soporte_control/exportar.py): de la más vieja a la más nueva. */
  function tablaBitacora(filas: ReturnType<typeof filtrar>): TablaCsv {
    return {
      claves: ["codigo", "ocurrido_en", "responsable", "accion", "rifa_codigo", "detalle", "huella"],
      filas: filas.toReversed().map(({ registro: r, fila: x }) => [
        r.id, r.cuando, x.responsable, x.accion, x.rifa?.id, [x.detalle, x.motivo && `motivo: ${x.motivo}`].filter(Boolean).join(" · "), r.huella,
      ]),
    };
  }

  // ═════════════════════════════ A11 ═════════════════════════════

  const pendienteDe = (o: ObjetoCambio): IdCambioConfiguracion | undefined =>
    est.config.cambios.find((c) => c.estado === "pendiente" && JSON.stringify(c.objeto) === JSON.stringify(o))?.id;

  const ventasSuspendidas = (): boolean => ctx.parametros.ventas_suspendidas?.valor === true;

  function ventasVista(): Configuracion["ventas"] {
    const p = ctx.parametros.ventas_suspendidas;
    const v: Configuracion["ventas"] = { suspendidas: ventasSuspendidas() };
    if (p?.texto) v.texto = p.texto;
    if (p?.referencia) v.referencia = p.referencia;
    if (p?.cambio) v.cambio = structuredClone(p.cambio);
    const pend = pendienteDe({ tipo: "ventas" });
    if (pend) v.pendiente = pend;
    return v;
  }

  function tamanos(): TamanoConfigurado[] {
    return est.config.tamanos.map((t) => {
      const x: TamanoConfigurado = {
        ...t, rifasAbiertas: [...ctx.rifas.values()].filter((r) => r.boletos === t.boletos && ESTADOS_ABIERTOS.has(r.estado)).length,
      };
      const p = pendienteDe({ tipo: "tamano", boletos: t.boletos });
      if (p) x.pendiente = p;
      return x;
    });
  }

  function puedeProponer(s: Sesion, o?: ObjetoCambio): true | Bloqueo {
    if (s.persona.rol === "fiscalizacion") return { razon: "solo_lectura" };
    if (s.permisos.includes("configuracion.editar")) return true;
    const proponePorcentajes = s.permisos.includes("configuracion.proponer");
    if (proponePorcentajes && (!o || o.tipo === "ventas" || (o.tipo === "ajuste" && AJUSTES_PORCENTAJE.has(o.clave)))) return true;
    return { razon: "sin_permiso" };
  }

  function accionesCambio(s: Sesion, c: CambioConfiguracion): { aprobar: true | Bloqueo; rechazar: true | Bloqueo } {
    const base = bloqueoPorSesion(s, "configuracion.aprobar");
    if (base) return { aprobar: base, rechazar: base };
    if (c.estado !== "pendiente") return { aprobar: { razon: "estado" }, rechazar: { razon: "estado" } };
    if (c.doble.primera.quien === s.persona.clave) {
      const b: Bloqueo = { razon: "propusiste_el_cambio", quien: s.persona.clave, cuando: c.doble.primera.cuando };
      return { aprobar: b, rechazar: b };
    }
    return { aprobar: true, rechazar: true };
  }

  function nombreObjeto(o: ObjetoCambio): string {
    if (o.tipo === "ajuste") return est.config.ajustes.find((a) => a.clave === o.clave)?.nombre ?? o.clave;
    if (o.tipo === "loteria") return `${NOMBRE_LOTERIA[o.loteria]} · ${{ habilitada: "Habilitada", dia: "Día de juego", hora: "Hora" }[o.campo]}`;
    if (o.tipo === "ventas") return "Ventas";
    return `Tamaño de rifa de ${numero(o.boletos)} boletos`;
  }

  function valorActual(o: ObjetoCambio): ValorCambio | undefined {
    if (o.tipo === "ajuste") return est.config.ajustes.find((a) => a.clave === o.clave)?.valor;
    if (o.tipo === "loteria") return est.config.loterias.find((l) => l.loteria === o.loteria)?.[o.campo];
    if (o.tipo === "ventas") return ventasSuspendidas();
    return est.config.tamanos.find((t) => t.boletos === o.boletos)?.estado;
  }

  function textoValor(o: ObjetoCambio | ObjetoServidor, v: ValorCambio): string {
    if (o.tipo === "ajuste") {
      const a = est.config.ajustes.find((x) => x.clave === o.clave);
      if (typeof v !== "number") return String(v);
      return a?.unidad === "porcentaje" ? porcentaje(v) : a?.unidad === "pesos" ? pesos(v) : a?.unidad === "si_no" ? (v ? "Encendido" : "Apagado") : a?.unidad === "dias" ? `${v} días` : String(v);
    }
    if (o.tipo === "ventas") return v === true ? "Suspendidas" : "Activas";
    if (typeof v === "boolean") return v ? "Habilitada" : "Deshabilitada";
    if (v === "habilitado") return "Habilitado";
    if (v === "por_validar") return "Por validar";
    return String(v);
  }

  function validarValor(o: ObjetoCambio, v: ValorCambio, motivoCodigo: string): string | null {
    if (o.tipo === "ajuste") {
      const a = est.config.ajustes.find((x) => x.clave === o.clave);
      if (!a) return "Ese ajuste no existe.";
      if (typeof v !== "number" || !Number.isFinite(v)) return "Escribe un número.";
      if (a.unidad === "si_no") return v === 0 || v === 1 ? null : "Elige encendido o apagado.";
      if (a.unidad === "porcentaje" && (v < 0 || v > 100 || Math.round(v * 10) !== v * 10)) return "Escribe un porcentaje entre 0 y 100 con una coma decimal como máximo.";
      if (a.clave === "premio_minimo" && v < 40 && motivoCodigo !== "norma_autoridad") return "El premio mínimo de las rifas autorizadas no puede bajar del 40 % sin una norma que lo permita.";
      if (a.unidad !== "porcentaje" && (v <= 0 || !Number.isInteger(v))) return "Escribe un número entero mayor que cero.";
      return null;
    }
    if (o.tipo === "loteria") {
      if (!est.config.loterias.some((l) => l.loteria === o.loteria)) return "Esa lotería no está en la lista.";
      if (o.campo === "habilitada") return typeof v === "boolean" ? null : "Elige habilitada o deshabilitada.";
      if (o.campo === "dia") return typeof v === "string" && (DIAS as string[]).includes(v) ? null : "Elige un día de la semana.";
      return typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? null : "Escribe la hora como HH:MM.";
    }
    if (o.tipo === "ventas") {
      if (v !== false) return "Suspender es inmediato: usa «Suspender ventas». Aquí solo se pide reanudarlas.";
      return ventasSuspendidas() ? null : "Las ventas no están suspendidas.";
    }
    if (!est.config.tamanos.some((t) => t.boletos === o.boletos)) return "Ese tamaño no está en el catálogo.";
    return v === "habilitado" || v === "por_validar" ? null : "Elige «Habilitado» o «Por validar».";
  }

  function aplicar(c: CambioConfiguracion): void {
    const o = c.objeto;
    if (o.tipo === "ajuste") {
      const a = est.config.ajustes.find((x) => x.clave === o.clave);
      if (!a || typeof c.nuevo !== "number") return;
      if (c.vigenteDesde <= hoy()) a.valor = c.nuevo;
      else a.programado = { valor: c.nuevo, desde: c.vigenteDesde };
    } else if (o.tipo !== "ventas" && c.vigenteDesde > hoy()) {
      return; // Queda en «Cambios programados»; hasta su fecha sigue el valor de hoy.
    } else if (o.tipo === "loteria") {
      const l = est.config.loterias.find((x) => x.loteria === o.loteria);
      if (!l) return;
      if (o.campo === "habilitada" && typeof c.nuevo === "boolean") l.habilitada = c.nuevo;
      if (o.campo === "dia" && typeof c.nuevo === "string") l.dia = c.nuevo as DiaSemana;
      if (o.campo === "hora" && typeof c.nuevo === "string") l.hora = c.nuevo;
    } else if (o.tipo === "ventas") {
      const p = ctx.parametros.ventas_suspendidas;
      if (p && c.nuevo === false && c.doble.segunda) {
        ctx.parametros.ventas_suspendidas = {
          ...p, valor: false, texto: "Ventas activas",
          cambio: { quien: c.doble.segunda.quien, cuando: c.doble.segunda.cuando, motivo: { ...c.doble.motivo } },
        };
      }
    } else {
      const t = o.tipo === "tamano" ? est.config.tamanos.find((x) => x.boletos === o.boletos) : undefined;
      if (t && (c.nuevo === "habilitado" || c.nuevo === "por_validar")) t.estado = c.nuevo;
    }
  }

  // ═════════════════════════════ A12 ═════════════════════════════

  function rifasFiscales(f: FiltroFiscalizacion, orden: IdRifa[] = RIFAS_FISCALIZACION): Rifa[] {
    const desde = ms(inicioDia(f.desde ?? "2026-10-01"));
    const hasta = ms(finDia(f.hasta ?? hoy()));
    return orden
      .map((id) => ctx.rifas.get(id))
      .filter((r): r is Rifa => !!r)
      .filter((r) => (r.creada ? ms(r.creada) <= hasta : true) && ms(r.sorteo) >= desde)
      .filter((r) => !f.loteria || r.loteria === f.loteria)
      .filter((r) => !f.estado || r.estado === f.estado)
      .filter((r) => !f.rifador || r.rifadorId === f.rifador)
      .filter((r) => coincide(`${r.id} ${r.nombre} ${r.rifador} ${r.autorizacion ?? ""}`, f.busqueda));
  }

  function resumenFiscal(): ResumenFiscalizacion {
    const rifas = RIFAS_FISCALIZACION.map((id) => ctx.rifas.get(id)).filter((r): r is Rifa => !!r);
    return {
      al: ctx.ahora(),
      rifasAutorizadas: rifas.length,
      ventas: rifas.reduce((t, r) => t + r.vendidos * r.precio, 0),
      derechosPagados: rifas.reduce((t, r) => {
        const l = liquidacion(ctx, est, r.id);
        return t + (l.derechos.pagados ? l.derechos.valor : 0);
      }, 0),
    };
  }

  const filaRifa = (r: Rifa): FilaFiscalRifa => ({
    rifa: rifaBreve(ctx, r.id), autorizacion: r.autorizacion ?? "", boletos: r.boletos, vendidos: r.vendidos, totalEmitido: r.boletos * r.precio, estado: r.estado,
    numeros: numerosDe(r),
  });

  function filaVenta(r: Rifa): FilaFiscalVenta {
    const c = est.conciliaciones.get(r.id);
    const vendido = r.vendidos * r.precio;
    const f: FilaFiscalVenta = {
      rifa: rifaBreve(ctx, r.id), boletos: r.boletos, vendidos: r.vendidos, valor: vendido,
      pasarela: c ? c.pasarela.valor - c.pasarela.contracargos.valor : vendido, diferencia: c ? diferencia(c) : 0,
      estado: c ? conciliacionEstado(c) : "conciliado",
    };
    const devolucionEnTramite = [...est.devoluciones.values()].some((d) => d.rifa === r.id && (d.estado === "por_aprobar" || d.estado === "aprobacion_1"));
    if (f.estado === "con_diferencia") f.nota = c && c.pasarela.contracargos.cantidad > 0 ? `${c.pasarela.contracargos.cantidad} contracargos` : "en revisión";
    else if (devolucionEnTramite) f.nota = "devolución en trámite";
    return f;
  }

  function filaResultado(r: Rifa): FilaFiscalResultado {
    const res = resultadoDe(ctx, r.id);
    const f: FilaFiscalResultado = { rifa: rifaBreve(ctx, r.id), cifras: cifrasDe(r.boletos), fuentes: res ? 2 : 1, estado: r.estado, actaDisponible: !!res };
    if (res) {
      f.premioMayor = res.premioMayor;
      f.boletoGanador = res.boleto;
    }
    return f;
  }

  function filaDerechos(r: Rifa): FilaFiscalDerechos {
    const l = liquidacion(ctx, est, r.id);
    const f: FilaFiscalDerechos = { rifa: rifaBreve(ctx, r.id), totalEmitido: l.totalEmitido, derechos: l.derechos.valor, comprobante: !!l.derechos.pagados };
    if (l.derechos.pagados) f.pagado = l.derechos.pagados;
    if (l.derechos.girados) f.girado = l.derechos.girados;
    return f;
  }

  function comprobantes(r: Rifa): ComprobanteFiscal[] {
    const i = INFO_RIFAS[r.id];
    const res = resultadoDe(ctx, r.id);
    const e = est.entregas.get(r.id);
    const creada = fechaDe(r.creada ?? r.sorteo);
    const subido = (t: "acta" | "declaracion") => e?.documentos.find((d) => d.tipo === t)?.subido;
    const sorteoPasado = ms(r.sorteo) <= ms(ctx.ahora());
    const lista: [TipoComprobante, Fecha | undefined, number][] = [
      ["resolucion", i?.resolucion ?? (i ? sumarDias(i.derechos.pagados, 6) : undefined), 2],
      ["poliza", i?.poliza ?? sumarDias(creada, 8), 3],
      ["factura", i?.factura ?? sumarDias(creada, 3), 1],
      ["pago_derechos", i?.derechos.pagados, 1],
      ["giro_operador", i?.derechos.girados, 1],
      ["reporte_previo", sorteoPasado ? fechaDe(r.sorteo) : undefined, 1],
      ["acta_resultado", res ? fechaDe(res.confirmado) : undefined, 2],
      ["acta_entrega", subido("acta") ? fechaDe(subido("acta") ?? "") : undefined, 2],
      ["declaracion", subido("declaracion") ? fechaDe(subido("declaracion") ?? "") : undefined, 1],
    ];
    return lista.map(([tipo, f, paginas]) => {
      const c: ComprobanteFiscal = { rifa: r.id, tipo, disponible: !!f };
      if (f) {
        c.fecha = f;
        c.paginas = paginas;
      }
      if (tipo === "acta_resultado" && res) {
        c.descripcion = `${NOMBRE_LOTERIA[r.loteria]} · ${fechaHora(r.sorteo)} · Premio mayor ${res.premioMayor} · Boleto ganador N.º ${boleto(res.boleto, r.boletos)}`;
        const segunda = i?.segundaFuente ?? new Date(ms(res.confirmado) - 18 * 60_000 - 5 * 3600_000).toISOString().slice(0, 19) + "-05:00";
        c.fuentes = `Fuentes: publicación oficial de la ${NOMBRE_LOTERIA[r.loteria]} y segunda fuente registrada el ${fechaHora(segunda)}`;
      }
      return c;
    });
  }

  function ficha(r: Rifa): FichaFiscal {
    const i = INFO_RIFAS[r.id];
    const l = liquidacion(ctx, est, r.id);
    const e = est.entregas.get(r.id);
    const d = est.desembolsos.get(r.id);
    const c = est.conciliaciones.get(r.id);
    const f: FichaFiscal = {
      rifa: rifaBreve(ctx, r.id), nit: i?.nit ?? "900.000.000-0", estado: r.estado,
      legales: {
        autorizacion: r.autorizacion ?? "", precio: r.precio, boletos: r.boletos, totalEmitido: l.totalEmitido, premio: r.premio,
        premioPorcentaje: Math.round((r.premio / l.totalEmitido) * 10_000) / 100, polizaHasta: sumarDias(fechaDe(r.sorteo), 61),
      },
      ventas: { vendidos: r.vendidos, recaudado: l.vendido, pasarela: l.recaudadoPasarela, estado: c ? conciliacionEstado(c) : "conciliado" },
      derechos: l.derechos,
      liquidacion: { vendido: l.vendido, comisionPorcentaje: l.comisionPorcentaje, comision: l.comision, pasarelaPorcentaje: l.pasarelaPorcentaje, pasarela: l.pasarela, neto: l.neto },
      comprobantes: comprobantes(r),
      numeros: numerosDe(r),
    };
    const ganadorId: IdUsuario | undefined = r.resultado?.ganadorId;
    if (ganadorId && ctx.usuarios.has(ganadorId)) {
      const datos = DATOS_COMPRADORES[ganadorId];
      f.ganador = datos ? { usuario: usuarioBreve(ctx, ganadorId), datos: { ...datos } } : { usuario: usuarioBreve(ctx, ganadorId) };
    }
    const res = resultadoDe(ctx, r.id);
    if (res) {
      const { ganadorId: _g, ...visible } = res;
      void _g;
      f.resultado = visible;
    }
    if (e && e.estado !== "esperando_resultado") {
      const ent: NonNullable<FichaFiscal["entrega"]> = {};
      const acta = e.documentos.find((x) => x.tipo === "acta")?.subido;
      const decl = e.documentos.find((x) => x.tipo === "declaracion")?.subido;
      if (acta) ent.acta = fechaDe(acta);
      if (decl) ent.declaracion = fechaDe(decl);
      if (e.cerrada) ent.cerrada = e.cerrada.cuando;
      f.entrega = ent;
    }
    if (d) f.desembolso = { estado: d.estado, aprobaciones: d.doble?.segunda ? 2 : d.doble ? 1 : d.estado === "pagado" ? 1 : 0 };
    return f;
  }

  function tabla<T>(filas: T[], f: FiltroFiscalizacion): TablaFiscal<T> {
    return { resumen: resumenFiscal(), filas: paginar(filas, f.pagina, f.porPagina) };
  }

  /** Abrir o descargar un comprobante deja la misma consulta en la bitácora. */
  function consultarComprobante(token: string, rifa: IdRifa, tipo: TipoComprobante): Resultado<ComprobanteFiscal> {
    const s = ctx.exigir(token, "fiscalizacion.ver", false);
    if (!s.ok) return s;
    const r = ctx.rifas.get(rifa);
    if (!r || !RIFAS_FISCALIZACION.includes(rifa)) return NO_ENCONTRADO("la rifa");
    const c = comprobantes(r).find((x) => x.tipo === tipo);
    if (!c) return NO_ENCONTRADO("el comprobante");
    reg({
      actor: persona(s.sesion.persona.clave), accion: "Consultó un comprobante", pantalla: "A12", rifa,
      detalle: `${TEXTO_COMPROBANTE[tipo]} · ${rifa}${c.disponible ? "" : " · todavía no existe"}`, extra: { tipo: "consulta", objetos: ["fiscal"] },
    });
    return exito(c, c.disponible ? "" : "Este comprobante todavía no existe. Aparece cuando se complete el paso.");
  }

  // ═════════════════════════════ Métodos ═════════════════════════════

  return {
    // ── A10 ──

    async bitacoraTabla(token, f) {
      const s = exigirAlguno(ctx, token, ["bitacora.ver", "fiscalizacion.ver"]);
      if (!s.ok) return s;
      const filas = filtrar(f).map((x) => x.fila);
      const resumen: { total: number; desde?: string; hasta?: string; ultimo?: string } = { total: filas.length };
      if (f.desde) resumen.desde = f.desde.length === 10 ? inicioDia(f.desde) : f.desde;
      if (f.hasta) resumen.hasta = f.hasta.length === 10 ? finDia(f.hasta) : f.hasta;
      const ultimo = filas[0]?.cuando;
      if (ultimo) resumen.ultimo = ultimo;
      return exito({ resumen, filas: paginar(filas, f.pagina, f.porPagina) });
    },

    async registroBitacora(token, id) {
      const s = exigirAlguno(ctx, token, ["bitacora.ver", "fiscalizacion.ver"]);
      if (!s.ok) return s;
      const i = ctx.bitacora.findIndex((r) => r.id === id);
      const r = ctx.bitacora[i];
      if (!r) return NO_ENCONTRADO("el registro");
      const e = extraDe(est.extras, r);
      const f = fila(r);
      let completo = `${f.responsable} · ${f.responsableDetalle}`;
      if (r.actor.tipo === "persona") {
        const p = personaDe(r.actor.clave);
        completo = `${f.responsable} · ${p.clave} · ${p.rolTexto}`;
      } else if (r.actor.tipo === "usuario") completo = `${f.responsable} · ${r.actor.id} · ${f.responsableDetalle}`;
      const det: DetalleRegistroBitacora = { ...f, actor: r.actor, responsableCompleto: completo, huella: r.huella ?? "", enlaces: [] };
      if (r.sesion) det.sesion = r.sesion;
      if (r.ip) det.ip = r.ip;
      const objeto = e.objeto ?? r.objeto;
      if (objeto) det.objeto = objeto;
      if (r.antes) det.antes = r.antes;
      if (r.despues) det.despues = r.despues;
      if (r.usuario) det.usuario = r.usuario;
      if (r.pantalla) det.pantalla = r.pantalla;
      const anterior = ctx.bitacora[i - 1]?.id;
      const siguiente = ctx.bitacora[i + 1]?.id;
      if (anterior) det.anterior = anterior;
      if (siguiente) det.siguiente = siguiente;
      if (s.sesion.persona.rol !== "fiscalizacion") {
        if (r.rifa) det.enlaces.push({ texto: "Ver la rifa", ruta: `/rifas?id=${r.rifa}` });
        const texto = `${r.detalle ?? ""} ${(e.objetos ?? []).join(" ")}`;
        const mv = /MV-\d{6}/.exec(texto)?.[0];
        const cs = /CS-\d{4}/.exec(texto)?.[0];
        if (mv && f.tipo === "desembolso") det.enlaces.push({ texto: "Ver el desembolso", ruta: `/finanzas?pestana=desembolsos&id=${mv}` });
        else if (mv && f.tipo === "devolucion") det.enlaces.push({ texto: "Ver la devolución", ruta: `/finanzas?pestana=devoluciones&id=${mv}` });
        else if (cs) det.enlaces.push({ texto: "Ver el caso", ruta: `/reclamos?id=${cs}` });
        else if (f.tipo === "entrega" && r.rifa) det.enlaces.push({ texto: "Ver la entrega", ruta: `/entregas?id=${r.rifa}` });
      }
      return exito(det);
    },

    async exportarBitacora(token, e) {
      const s = ctx.exigir(token, "bitacora.exportar", false);
      if (!s.ok) return s;
      const rango = validarRango(e.desde, e.hasta);
      if (rango) return rango;
      const filas = filtrar({ ...(e.filtros ?? {}), desde: e.desde, hasta: e.hasta });
      const nombre = nombreArchivo(e.formato, "bitacora", e.desde, e.hasta);
      const contenido = e.formato === "csv" ? csv(tablaBitacora(filas)) : await leerMuestra(`bitacora.${e.formato}`);
      const r = reg({
        actor: persona(s.sesion.persona.clave), accion: "Exportó la bitácora", pantalla: "A10",
        detalle: `${nombre} · ${numero(filas.length)} registros · ${textoFiltros(e.filtros)}`, extra: { tipo: "exportacion" },
      });
      return exito(archivo(nombre, e.formato, contenido, filas.length, r.cuando, s.sesion.persona.clave),
        `Exportación lista: ${nombre} · ${numero(filas.length)} registros. Queda en la bitácora.`);
    },

    // ── A11 ──

    async configuracion(token) {
      const s = ctx.exigir(token, "configuracion.ver", false);
      if (!s.ok) return s;
      const ultimoIngreso = (clave: string) => {
        for (let i = ctx.bitacora.length - 1; i >= 0; i--) {
          const r = ctx.bitacora[i];
          if (r && r.accion === "Ingresó al panel" && r.actor.tipo === "persona" && r.actor.clave === clave) return r.cuando;
        }
        return undefined;
      };
      const cambiosAcciones: Configuracion["acciones"]["cambios"] = {};
      for (const c of est.config.cambios) if (c.estado === "pendiente") cambiosAcciones[c.id] = accionesCambio(s.sesion, c);
      const cfg: Configuracion = {
        vigenteDesde: est.config.vigenteDesde,
        loterias: est.config.loterias.map((l) => {
          const p = pendienteDe({ tipo: "loteria", loteria: l.loteria, campo: "habilitada" })
            ?? pendienteDe({ tipo: "loteria", loteria: l.loteria, campo: "dia" }) ?? pendienteDe({ tipo: "loteria", loteria: l.loteria, campo: "hora" });
          const x = { ...l, cifras: [...l.cifras], rifasAbiertas: l.rifasAbiertas.map((a) => ({ ...a })) };
          return p ? { ...x, pendiente: p } : x;
        }),
        ajustes: est.config.ajustes.map((a) => {
          const p = pendienteDe({ tipo: "ajuste", clave: a.clave });
          return p ? { ...a, pendiente: p } : { ...a };
        }),
        ventas: ventasVista(),
        tamanos: tamanos(),
        categorias: { permitidas: est.config.categorias.map((c) => ({ ...c })), prohibidas: [...est.config.prohibidas] },
        matriz: est.config.matriz.map((m) => ({ ...m, valores: { ...m.valores } })),
        roles: [
          { rol: "operaciones", texto: "Operaciones" }, { rol: "finanzas", texto: "Finanzas" }, { rol: "moderacion", texto: "Moderación" },
          { rol: "cumplimiento", texto: "Cumplimiento" }, { rol: "superadministrador", texto: "Superadministrador" },
          { rol: "fiscalizacion", texto: "Fiscalización · solo lectura" },
        ],
        equipo: EQUIPO.map((p) => {
          const rol = est.config.roles[p.clave] ?? p.rol;
          const x = {
            clave: p.clave, nombre: p.clave === "fiscal.01" ? "Usuario de la autoridad" : p.nombre, rol,
            rolTexto: rol === p.rol ? p.rolTexto : rol, segundoPaso: "activo" as const,
          };
          const u = ultimoIngreso(p.clave);
          return u ? { ...x, ultimoIngreso: u } : x;
        }),
        cambios: est.config.cambios.map((c) => structuredClone(c)),
        reglasFijas: ["Quien aprobó una rifa no confirma su sorteo.", "Quien pide un desembolso no lo aprueba.", "Estas reglas no se pueden apagar."],
        acciones: {
          proponer: puedeProponer(s.sesion), guardar: bloqueoPorSesion(s.sesion, "configuracion.editar") ?? true, cambios: cambiosAcciones,
          suspender: ventasSuspendidas() ? { razon: "estado" } : puedeProponer(s.sesion, { tipo: "ventas" }),
          reanudar: !ventasSuspendidas() || pendienteDe({ tipo: "ventas" }) ? { razon: "estado" } : puedeProponer(s.sesion, { tipo: "ventas" }),
        },
      };
      return exito(cfg);
    },

    async tamanosRifa(token) {
      const s = exigirAlguno(ctx, token, ["configuracion.ver", "rifas.ver", "sorteos.ver", "fiscalizacion.ver"]);
      if (!s.ok) return s;
      return exito(tamanos());
    },

    async suspenderVentas(token, motivo: Motivo) {
      const s = ctx.exigir(token, "configuracion.ver");
      if (!s.ok) return s;
      if (puedeProponer(s.sesion, { tipo: "ventas" }) !== true) return falla("sin_permiso", "Tu rol no puede suspender las ventas.");
      const m = exigirMotivoLista(motivo, "suspender_ventas");
      if (m) return m;
      if (ventasSuspendidas()) return falla("estado_invalido", "Las ventas ya están suspendidas.");
      const p = ctx.parametros.ventas_suspendidas;
      if (!p) return NO_ENCONTRADO("el parámetro ventas_suspendidas");
      const r = reg({
        actor: persona(s.sesion.persona.clave), accion: "Suspendió todas las ventas", pantalla: "A11",
        detalle: "Interruptor general de ventas: reservar y pagar quedan bloqueados (VENTAS_SUSPENDIDAS)",
        extra: { tipo: "configuracion", motivo: `${textoMotivo(motivo.codigo)} · ${motivo.detalle.trim()}`, antes: "Ventas activas", despues: "Ventas suspendidas", objetos: ["ventas"] },
      });
      ctx.parametros.ventas_suspendidas = { ...p, valor: true, texto: "Ventas suspendidas", cambio: { quien: s.sesion.persona.clave, cuando: r.cuando, motivo: { ...motivo } } };
      return exito(undefined, "Ventas suspendidas. Reanudarlas pide dos personas. Queda en la bitácora.");
    },

    async proponerCambioConfiguracion(token, e) {
      const s = ctx.exigir(token, "configuracion.ver");
      if (!s.ok) return s;
      const puede = puedeProponer(s.sesion, e.objeto);
      if (puede !== true) return falla("sin_permiso", "Tu rol no puede proponer este cambio.");
      const m = exigirMotivo(e.motivo, "configuracion");
      if (m) return m;
      const error = validarValor(e.objeto, e.nuevo, e.motivo.codigo);
      if (error) return falla("estado_invalido", error);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(e.vigenteDesde) || e.vigenteDesde < hoy()) return falla("estado_invalido", "La fecha de vigencia no puede ser anterior a hoy.");
      if (pendienteDe(e.objeto)) return falla("estado_invalido", "Ya hay un cambio pendiente de segunda aprobación para este valor.");
      const anterior = valorActual(e.objeto);
      if (anterior === undefined) return NO_ENCONTRADO("el valor");
      if (JSON.stringify(anterior) === JSON.stringify(e.nuevo)) return falla("estado_invalido", "El valor nuevo es igual al actual.");
      est.secuencia.cf += 1;
      const id = `CF-${String(est.secuencia.cf).padStart(4, "0")}` as IdCambioConfiguracion;
      const nombre = nombreObjeto(e.objeto);
      const accion = e.objeto.tipo === "tamano" ? "habilitar_tamano" : e.objeto.tipo === "loteria" ? "cambiar_loterias" : e.objeto.tipo === "ventas" ? "reanudar_ventas" : "cambiar_porcentajes";
      const detalle = `${nombre}: de ${textoValor(e.objeto, anterior)} a ${textoValor(e.objeto, e.nuevo)} desde ${fecha(inicioDia(e.vigenteDesde))}`;
      const r = reg({
        actor: persona(s.sesion.persona.clave), accion: "Propuso un cambio de configuración (1 de 2)", pantalla: "A11", detalle,
        extra: { tipo: "configuracion", motivo: textoMotivo(e.motivo.codigo), objeto: `${id} · ${nombre}`, objetos: [id], antes: textoValor(e.objeto, anterior), despues: `${textoValor(e.objeto, e.nuevo)} · Aprobación 1 de 2` },
      });
      const c: CambioConfiguracion = {
        id, objeto: structuredClone(e.objeto), nombre, anterior, nuevo: e.nuevo, vigenteDesde: e.vigenteDesde, estado: "pendiente",
        doble: { accion, motivo: { ...e.motivo }, primera: { quien: s.sesion.persona.clave, cuando: r.cuando } },
      };
      if (e.comunicado) c.comunicado = { ...e.comunicado };
      if (e.objeto.tipo === "ajuste" && (e.objeto.clave === "comision" || e.objeto.clave === "pasarela") && typeof e.nuevo === "number" && typeof anterior === "number") {
        const vendido = 25_000_000;
        const otra = est.config.ajustes.find((a) => a.clave === (e.objeto.tipo === "ajuste" && e.objeto.clave === "comision" ? "pasarela" : "comision"))?.valor ?? 0;
        const neto = (p: number) => vendido - Math.round((vendido * p) / 100) - Math.round((vendido * otra) / 100);
        c.efecto = { vendido, netoActual: neto(anterior), netoNuevo: neto(e.nuevo) };
      }
      est.config.cambios.push(c);
      return exito(structuredClone(c), "Cambio enviado a segunda aprobación. Queda en la bitácora.");
    },

    async aprobarCambioConfiguracion(token, id, e) {
      const s = ctx.exigir(token, "configuracion.aprobar");
      if (!s.ok) return s;
      const c = est.config.cambios.find((x) => x.id === id);
      if (!c) return NO_ENCONTRADO("el cambio");
      if (c.estado !== "pendiente") return falla("estado_invalido", "Este cambio ya se decidió.");
      if (!puedeSegundaAprobacion(c.doble as DobleAprobacion, s.sesion.persona.clave)) return falla("misma_persona", "Lo propusiste tú. Lo aprueba otra persona con permiso.");
      if (e?.leido !== true) return falla("estado_invalido", "Marca «Leí el comunicado» antes de aprobar.");
      const r = reg({
        actor: persona(s.sesion.persona.clave), accion: "Aprobó un cambio de configuración (2 de 2)", pantalla: "A11",
        detalle: `${c.nombre}: de ${textoValor(c.objeto, c.anterior)} a ${textoValor(c.objeto, c.nuevo)} desde ${fecha(inicioDia(c.vigenteDesde))}`,
        extra: { tipo: "configuracion", motivo: e.comentario?.trim() || textoMotivo(c.doble.motivo.codigo), objetos: [c.id], antes: "Aprobación 1 de 2", despues: "Aprobado" },
      });
      c.doble.segunda = { quien: s.sesion.persona.clave, cuando: r.cuando };
      c.estado = "aprobado";
      if (e.comentario?.trim()) c.comentario = e.comentario.trim();
      aplicar(c);
      const texto = c.objeto.tipo === "ajuste"
        ? `Cambio aprobado. ${c.nombre}: ${textoValor(c.objeto, c.nuevo)} desde el ${fecha(inicioDia(c.vigenteDesde))}. Queda en la bitácora.`
        : "Cambio aprobado. Queda en la bitácora.";
      return exito(structuredClone(c), texto);
    },

    async rechazarCambioConfiguracion(token, id, motivo) {
      const s = ctx.exigir(token, "configuracion.aprobar");
      if (!s.ok) return s;
      const c = est.config.cambios.find((x) => x.id === id);
      if (!c) return NO_ENCONTRADO("el cambio");
      if (c.estado !== "pendiente") return falla("estado_invalido", "Este cambio ya se decidió.");
      if (c.doble.primera.quien === s.sesion.persona.clave) return falla("misma_persona", "Lo propusiste tú. Lo decide otra persona con permiso.");
      const m = exigirMotivo(motivo, "configuracion");
      if (m) return m;
      const r = reg({
        actor: persona(s.sesion.persona.clave), accion: "Rechazó un cambio de configuración", pantalla: "A11",
        detalle: `${c.nombre}: sigue en ${textoValor(c.objeto, c.anterior)}`,
        extra: { tipo: "configuracion", motivo: textoMotivo(motivo.codigo), objetos: [c.id], antes: "Aprobación 1 de 2", despues: "Rechazado" },
      });
      c.doble.rechazo = { quien: s.sesion.persona.clave, cuando: r.cuando, motivo: { ...motivo } };
      c.estado = "rechazado";
      return exito(structuredClone(c), `Cambio rechazado. ${c.nombre}: sigue en ${textoValor(c.objeto, c.anterior)}. Queda en la bitácora.`);
    },

    async guardarConfiguracion(token, e) {
      const s = ctx.exigir(token, "configuracion.editar");
      if (!s.ok) return s;
      const m = exigirMotivo(e.motivo, "configuracion");
      if (m) return m;
      const cambios: string[] = [];
      for (const x of e.categorias ?? []) {
        const c = est.config.categorias.find((y) => y.codigo === x.codigo);
        if (!c) return falla("estado_invalido", "Esa categoría no existe.");
        if (c.habilitada !== x.habilitada) cambios.push(`Categorías de premio · ${c.nombre}: ${c.habilitada ? "Habilitada" : "Deshabilitada"} → ${x.habilitada ? "Habilitada" : "Deshabilitada"}`);
      }
      for (const x of e.matriz ?? []) {
        const f = est.config.matriz.find((y) => y.codigo === x.codigo);
        if (!f) return falla("estado_invalido", "Ese permiso no existe.");
        if (f.valores[x.rol] !== x.valor) cambios.push(`Roles y permisos · ${f.permiso} · ${x.rol}: ${f.valores[x.rol]} → ${x.valor}`);
      }
      for (const x of e.roles ?? []) {
        const p = EQUIPO.find((y) => y.clave === x.clave);
        if (!p) return falla("estado_invalido", "Esa persona no está en el equipo.");
        if ((est.config.roles[x.clave] ?? p.rol) !== x.rol) cambios.push(`Personas del equipo · ${p.nombre}: ${est.config.roles[x.clave] ?? p.rol} → ${x.rol}`);
      }
      if (cambios.length === 0) return falla("estado_invalido", "No hay cambios para guardar.");
      for (const x of e.categorias ?? []) {
        const c = est.config.categorias.find((y) => y.codigo === x.codigo);
        if (c) c.habilitada = x.habilitada;
      }
      for (const x of e.matriz ?? []) {
        const f = est.config.matriz.find((y) => y.codigo === x.codigo);
        if (f) f.valores[x.rol] = x.valor;
      }
      for (const x of e.roles ?? []) est.config.roles[x.clave] = x.rol;
      for (const c of cambios) {
        reg({ actor: persona(s.sesion.persona.clave), accion: "Guardó un cambio de configuración", pantalla: "A11", detalle: c, extra: { tipo: "configuracion", motivo: textoMotivo(e.motivo.codigo) } });
      }
      return exito({ cambios: cambios.length }, cambios.length === 1 ? "Cambio guardado. Queda en la bitácora." : "Cambios guardados. Quedan en la bitácora.");
    },

    // ── A12 ──

    async resumenFiscalizacion(token) {
      const s = ctx.exigir(token, "fiscalizacion.ver", false);
      if (!s.ok) return s;
      return exito(resumenFiscal());
    },

    async fiscalRifas(token, f) {
      const s = ctx.exigir(token, "fiscalizacion.ver", false);
      if (!s.ok) return s;
      return exito(tabla(rifasFiscales(f).map(filaRifa), f));
    },

    async fiscalVentas(token, f) {
      const s = ctx.exigir(token, "fiscalizacion.ver", false);
      if (!s.ok) return s;
      const t = tabla(rifasFiscales(f, ORDEN_VENTAS).map(filaVenta), f);
      const p = t.filas.elementos;
      t.totalesPagina = {
        rifas: p.length, valor: p.reduce((a, x) => a + x.valor, 0), pasarela: p.reduce((a, x) => a + x.pasarela, 0),
        diferencia: p.reduce((a, x) => a + x.diferencia, 0),
      };
      return exito(t);
    },

    async fiscalResultados(token, f) {
      const s = ctx.exigir(token, "fiscalizacion.ver", false);
      if (!s.ok) return s;
      const ahora = ms(ctx.ahora());
      const filas = rifasFiscales(f)
        .filter((r) => ms(r.sorteo) <= ahora)
        .sort((a, b) => ms(b.sorteo) - ms(a.sorteo) || a.id.localeCompare(b.id))
        .map(filaResultado);
      return exito(tabla(filas, f));
    },

    async fiscalDerechos(token, f) {
      const s = ctx.exigir(token, "fiscalizacion.ver", false);
      if (!s.ok) return s;
      const t = tabla(rifasFiscales(f, ORDEN_VENTAS).map(filaDerechos), f);
      const p = t.filas.elementos;
      t.totalesPagina = { rifas: p.length, totalEmitido: p.reduce((a, x) => a + x.totalEmitido, 0), derechos: p.reduce((a, x) => a + x.derechos, 0) };
      return exito(t);
    },

    async fichaFiscal(token, rifa) {
      const s = ctx.exigir(token, "fiscalizacion.ver", false);
      if (!s.ok) return s;
      const r = ctx.rifas.get(rifa);
      if (!r || !RIFAS_FISCALIZACION.includes(rifa)) return NO_ENCONTRADO("la rifa");
      reg({ actor: persona(s.sesion.persona.clave), accion: "Consultó la ficha de una rifa", pantalla: "A12", rifa, detalle: `Ficha de ${rifa}`, extra: { tipo: "consulta", objetos: ["fiscal"] } });
      return exito(ficha(r), "Queda en la bitácora como consulta.");
    },

    async comprobanteFiscal(token, rifa, tipo) {
      return consultarComprobante(token, rifa, tipo);
    },

    async descargarComprobante(token, rifa, tipo) {
      const c = consultarComprobante(token, rifa, tipo);
      if (!c.ok) return c;
      if (!c.valor.disponible) return falla("no_encontrado", "Este comprobante todavía no existe. Aparece cuando se complete el paso.");
      const muestra = MUESTRA_COMPROBANTE[tipo];
      if (!muestra) return falla("no_encontrado", "Este documento lo entrega un tercero y no está en los datos de ejemplo.");
      const s = ctx.exigir(token, "fiscalizacion.ver", false);
      if (!s.ok) return s;
      return exito(archivo(nombreArchivo("pdf", muestra.que, rifa), "pdf", await leerMuestra(muestra.archivo), 1, ctx.ahora(), s.sesion.persona.clave));
    },

    async exportarFiscalizacion(token, e) {
      const s = ctx.exigir(token, "fiscalizacion.exportar", false);
      if (!s.ok) return s;
      const rango = validarRango(e.desde, e.hasta);
      if (rango) return rango;
      const filtro: FiltroFiscalizacion = { ...(e.filtros ?? {}), desde: e.desde, hasta: e.hasta };
      const que = QUE_REPORTE[e.reporte];
      let nombre = nombreArchivo(e.formato, que, e.desde, e.hasta);
      let tabla: TablaCsv = { claves: [], filas: [] };
      switch (e.reporte) {
        // Las claves son las del servidor: `CAMPOS` de backend/app/modulos/soporte_control/exportar.py.
        case "rifas":
          tabla = {
            claves: ["codigo", "nombre", "rifador", "autorizacion", "loteria", "fecha_sorteo", "emitidos", "vendidos", "total_emitido", "estado_texto"],
            filas: rifasFiscales(filtro).map(filaRifa).map((x) => [
              x.rifa.id, x.rifa.nombre, x.rifa.rifador, x.autorizacion, NOMBRE_LOTERIA[x.rifa.loteria], x.rifa.sorteo, x.boletos, x.vendidos, x.totalEmitido, estadoTexto(x.estado),
            ]),
          };
          break;
        case "ventas":
          tabla = {
            claves: ["codigo", "nombre", "vendidos", "emitidos", "valor", "pasarela", "diferencia", "estado"],
            filas: rifasFiscales(filtro, ORDEN_VENTAS).map(filaVenta).map((x) => [
              x.rifa.id, x.rifa.nombre, x.vendidos, x.boletos, x.valor, x.pasarela, x.diferencia,
              [x.estado === "conciliado" ? "Conciliado" : "Con diferencia", x.nota].filter(Boolean).join(" · "),
            ]),
          };
          break;
        case "resultados":
          tabla = {
            claves: ["codigo", "nombre", "loteria", "fecha_sorteo", "premio_mayor", "serie", "cifras", "boleto_ganador", "fuentes", "estado_texto"],
            filas: rifasFiscales(filtro).filter((r) => ms(r.sorteo) <= ms(ctx.ahora())).sort((a, b) => ms(b.sorteo) - ms(a.sorteo)).map((r) => {
              const x = filaResultado(r);
              return [
                r.id, r.nombre, NOMBRE_LOTERIA[r.loteria], r.sorteo, x.premioMayor, resultadoDe(ctx, r.id)?.serie, x.cifras,
                x.boletoGanador === undefined ? undefined : boleto(x.boletoGanador, r.boletos), x.fuentes, estadoTexto(r.estado),
              ];
            }),
          };
          break;
        case "derechos":
          tabla = {
            claves: ["codigo", "nombre", "total_emitido", "derechos", "pagado_en", "girado_operador_en", "comprobante"],
            filas: rifasFiscales(filtro, ORDEN_VENTAS).map(filaDerechos).map((x) => [
              x.rifa.id, x.rifa.nombre, x.totalEmitido, x.derechos, x.pagado, x.girado, x.comprobante ? INFO_RIFAS[x.rifa.id]?.derechos.movimiento : undefined,
            ]),
          };
          break;
        case "bitacora":
          tabla = tablaBitacora(filtrar({ ...(e.filtrosBitacora ?? {}), desde: e.desde, hasta: e.hasta }));
          break;
        case "sorteos":
        case "sellos":
        case "transmisiones":
          if (!exportarTransparencia) return NO_ENCONTRADO("el reporte");
          tabla = exportarTransparencia(e.reporte, e.desde, e.hasta);
          break;
        case "ficha": {
          const r = e.rifa ? ctx.rifas.get(e.rifa) : undefined;
          if (!r || !RIFAS_FISCALIZACION.includes(r.id)) return NO_ENCONTRADO("la rifa");
          if (e.formato !== "pdf") return falla("estado_invalido", "La ficha completa se exporta en PDF.");
          nombre = nombreArchivo("pdf", que, r.id, hoy());
          break;
        }
      }
      const contenido = e.formato === "csv" ? csv(tabla) : await leerMuestra(e.reporte === "ficha" ? "ficha.pdf" : `${QUE_REPORTE[e.reporte]}.${e.formato}`);
      const registros = e.reporte === "ficha" ? 1 : tabla.filas.length;
      const r = reg({
        actor: persona(s.sesion.persona.clave), accion: "Exportó un reporte", pantalla: "A12", rifa: e.reporte === "ficha" ? e.rifa : undefined,
        detalle: `${nombre} · ${numero(registros)} registros`, extra: { tipo: "exportacion", objetos: ["fiscal"] },
      });
      return exito(archivo(nombre, e.formato, contenido, registros, r.cuando, s.sesion.persona.clave), `Reporte listo: ${nombre}. Queda en la bitácora.`);
    },
  };
}
