/**
 * Mapeo puro (sin red) de las respuestas de la API a los tipos del panel.
 *
 * Regla: nada de datos inventados. Cuando la API no trae un campo que el tipo del
 * panel exige, se deja vacío o neutro (texto vacío, lista vacía, 0) y queda anotado
 * en BRECHAS-api.md. Los pocos valores DERIVADOS (riesgo, plazos) llevan su regla
 * escrita aquí mismo.
 */
import type {
  AccionDobleAprobacion, Actor, ClavePersona, DobleAprobacion, EstadoRifa, EventoHistorial, Fecha, FechaHora, IdRadicado,
  IdRifa, IdUsuario, Loteria, Persona, Riesgo, Rifa, Rol, TamanoRifa,
} from "../tipos/comun";
import type {
  AccionOfrecida, AccionPerfil, AccionRevision, AccionSorteo, AccionTramite, Archivo, BoletoGanador, CapturaFuente,
  ChequeoRegla, CodigoRegla, CorreccionResultado, DetallePerfil, DetalleRevision, DetalleSorteo, DetalleTramite, DocumentoTramite,
  EstadoPerfil, EstadoRevision, EventoDetalle, FaltaSorteo, FilaComparacion, FilaPerfil, FilaRevision, FilaSorteo,
  FilaTramite, PagoPrevio, PasoLineaTiempo, PasoTramite, Radicado, ReglaTamano, Reprogramacion, ConteoNumeros,
} from "../tipos/operacion";
import { MOTIVO_POR_REGLA, MODO_POR_LOTERIA } from "../tipos/operacion";
import type { CuentaDestino, FilaBitacora, Liquidacion, OrigenBitacora, TamanoConfigurado, TipoAccionBitacora } from "../tipos/dinero";
import type * as C from "./contrato";
import { claveDeNombre, personaDe } from "./equipo";
import { fechaHora } from "../../locales/formato";

/** Fecha y hora para mostrar dentro de un texto («02/12/2026 20:00»); vacía si no hay. */
const fhTexto = (iso: string | null | undefined): string | undefined => (iso ? fechaHora(iso) : undefined);

// ───────────────────────────── Fechas ─────────────────────────────

const HORA = 3_600_000;
const BOGOTA = -5 * HORA;

/** Cualquier ISO (UTC o con zona) → ISO con la zona de Bogotá: «2026-12-04T10:42:00-05:00». */
export function aBogota(iso: string): FechaHora;
export function aBogota(iso: string | null | undefined): FechaHora | undefined;
export function aBogota(iso: string | null | undefined): FechaHora | undefined {
  if (!iso) return undefined;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return undefined;
  return new Date(t + BOGOTA).toISOString().slice(0, 19) + "-05:00";
}

/** Fecha (AAAA-MM-DD) en Bogotá. */
export function fechaDe(iso: string): Fecha {
  return aBogota(iso).slice(0, 10);
}

export function masHoras(iso: string, horas: number): FechaHora {
  return aBogota(new Date(new Date(iso).getTime() + horas * HORA).toISOString());
}

/**
 * Suma días hábiles (lunes a viernes), sin festivos. Es solo el respaldo cuando una respuesta no trae
 * `vence`: la API ya calcula sus plazos con `GET /calendario/festivos`, y el panel usa `reglas/dias-habiles.ts`.
 */
export function masDiasHabiles(iso: string, dias: number): FechaHora {
  let t = new Date(iso).getTime();
  let n = 0;
  while (n < dias) {
    t += 24 * HORA;
    const dia = new Date(t + BOGOTA).getUTCDay();
    if (dia !== 0 && dia !== 6) n += 1;
  }
  return aBogota(new Date(t).toISOString());
}

export function diasHabilesEntre(desde: string, hasta: string): number {
  let n = 0;
  let t = new Date(desde).getTime();
  const fin = new Date(hasta).getTime();
  while (t + 24 * HORA <= fin) {
    t += 24 * HORA;
    const dia = new Date(t + BOGOTA).getUTCDay();
    if (dia !== 0 && dia !== 6) n += 1;
  }
  return n;
}

export function mismoDia(a: string, b: string): boolean {
  return fechaDe(a) === fechaDe(b);
}

/** Confirmar el resultado antes de las 12:00 del día siguiente al sorteo (regla de A6). */
export function confirmarAntesDe(fechaSorteo: string): FechaHora {
  const d = new Date(`${fechaDe(fechaSorteo)}T12:00:00-05:00`).getTime() + 24 * HORA;
  return aBogota(new Date(d).toISOString());
}

// ───────────────────────────── Vocabulario ─────────────────────────────

const sinTildes = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** «Lotería de Manizales» o «manizales» → `manizales`. */
export function loteriaDe(texto: string | null | undefined): Loteria {
  const t = sinTildes(texto ?? "");
  for (const l of ["medellin", "manizales", "bogota", "boyaca"] as const) if (t.includes(l)) return l;
  return t.replace(/^loteria de /, "").trim() as Loteria;
}

/** Estados de la API → estados del panel. */
export function estadoRifa(api: string): EstadoRifa {
  switch (api) {
    case "ganador_no_vendido":
      return "ventas_cerradas"; // se sortea de nuevo (intento 2)
    default:
      return api as EstadoRifa;
  }
}

/** «53,3 %» → 53.3. */
export function porcentajeDe(texto: string | null | undefined): number {
  const n = Number((texto ?? "").replace("%", "").replace(",", ".").trim());
  return Number.isFinite(n) ? n : 0;
}

/** Riesgo DERIVADO del chequeo de reglas (la API no trae puntaje de riesgo): 0 → bajo, 1 → medio, 2 o más → alto. */
export function riesgoPorReglas(fallan: number): Riesgo {
  return fallan === 0 ? "bajo" : fallan === 1 ? "medio" : "alto";
}

/** Riesgo DERIVADO del resultado del proveedor de identidad: rechazada → alto, revisión manual → medio. */
export function riesgoPorProveedor(resultado: string): Riesgo {
  return resultado === "rechazada" ? "alto" : resultado === "revision_manual" ? "medio" : "bajo";
}

export const REGLA_POR_CLAVE: Record<string, CodigoRegla> = {
  premio_minimo: "premio_minimo",
  max_rifas_mes: "maximo_rifas_mes",
  fecha_sorteo: "sorteo_30_dias",
  poliza: "poliza",
  factura: "factura_rifador",
  derechos: "derechos",
  tamano: "tamano",
};

export function archivo(nombre: string | null | undefined): Archivo {
  return { nombre: nombre ?? "", peso: "" };
}

/** Persona (o actor) de un nombre del historial de la API. */
export function actorDeNombre(nombre: string | null | undefined): Actor {
  const clave = claveDeNombre(nombre);
  if (clave) return { tipo: "persona", clave };
  if (!nombre || sinTildes(nombre) === "sistema") return { tipo: "sistema" };
  return { tipo: "externo", nombre };
}

/** Clave de la persona; si el nombre no es del equipo, el nombre tal cual (la pantalla lo muestra vacío). */
export function claveONombre(nombre: string | null | undefined): ClavePersona {
  return claveDeNombre(nombre) ?? ((nombre ?? "") as ClavePersona);
}

// ───────────────────────────── Tamaños y parámetros ─────────────────────────────

export function tamanoRifa(t: C.TamanoSalida): TamanoRifa {
  return {
    boletos: t.cantidad,
    cifras: t.cifras,
    regla: t.regla_texto.charAt(0).toUpperCase() + t.regla_texto.slice(1),
    estado: t.estado === "habilitado" ? "habilitado" : "por_validar",
    fuente: t.referencia ? `${t.fuente === "ley" ? "Ley" : "Supuesto"} · ${t.referencia}` : t.fuente,
  };
}

export function tamanoConfigurado(t: C.TamanoSalida, rifasAbiertas = 0): TamanoConfigurado {
  return { ...tamanoRifa(t), rifasAbiertas };
}

export function reglaTamano(boletos: number, catalogo: C.TamanoSalida[]): ReglaTamano {
  const t = catalogo.find((x) => x.cantidad === boletos);
  if (!t) return { boletos, cifras: String(Math.max(1, boletos - 1)).length, regla: "", porValidar: true };
  const r = tamanoRifa(t);
  return { boletos, cifras: r.cifras, regla: r.regla, porValidar: r.estado !== "habilitado" };
}

/** Valor de un parámetro de la API en las unidades de A11 (porcentajes en %, no en puntos básicos). */
export function valorParametro(p: C.ParametroSalida | undefined): number | undefined {
  if (!p || typeof p.valor !== "number") return undefined;
  return p.unidad === "pb" ? p.valor / 100 : p.valor;
}

// ───────────────────────────── Historial ─────────────────────────────

const ACCION_POR_ESTADO: Record<string, string> = {
  borrador: "Creó el borrador",
  en_revision: "Envió la rifa a revisión",
  devuelta: "Devolvió la rifa al rifador",
  rechazada: "Rechazó la rifa",
  aprobada: "Aprobó la rifa",
  radicada: "Radicó la rifa ante el operador",
  autorizada: "Quedó autorizada por el operador",
  en_venta: "Publicó la rifa",
  ventas_cerradas: "Cerró las ventas",
  ganador_no_vendido: "El número ganador no se vendió",
  sorteada: "Confirmó el resultado del sorteo",
  premio_entregado: "Registró la entrega del premio",
  liquidada: "Liquidó la rifa",
  cancelada: "Canceló la rifa",
};

export function eventoDeHistorial(h: C.HistorialPanel): EventoDetalle {
  return {
    cuando: aBogota(h.ocurrido_en),
    actor: actorDeNombre(h.actor),
    accion: ACCION_POR_ESTADO[h.hacia] ?? `Pasó a «${h.hacia}»`,
    detalle: h.motivo ?? undefined,
    quien: h.actor ?? "Sistema",
  };
}

/** Último paso del historial hacia `estado`. */
export function ultimoHacia(d: C.RifaPanelDetalle, estado: string): C.HistorialPanel | undefined {
  return [...d.historial].reverse().find((h) => h.hacia === estado);
}

// ───────────────────────────── Rifa común ─────────────────────────────

export function rifaComun(d: C.RifaPanelDetalle, fila?: C.RifaPanelFila): Rifa {
  const creada = d.historial[0]?.ocurrido_en;
  return {
    id: d.codigo as IdRifa,
    nombre: fila?.nombre ?? d.premio.nombre ?? d.codigo,
    rifadorId: (d.rifador?.codigo_usuario ?? "") as IdUsuario,
    rifador: d.rifador?.nombre ?? fila?.rifador ?? "",
    boletos: d.numeros.cantidad ?? 0,
    precio: d.numeros.precio ?? 0,
    premio: d.premio.valor ?? 0,
    loteria: loteriaDe(d.sorteo.loteria?.codigo ?? fila?.loteria),
    sorteo: aBogota(d.sorteo.fecha_sorteo ?? fila?.fecha_sorteo) ?? "",
    estado: estadoRifa(d.estado),
    // La API del panel no trae los boletos vendidos de una rifa (ver BRECHAS-api.md).
    vendidos: 0,
    autorizacion: d.numero_autorizacion ?? undefined,
    creada: aBogota(creada),
  };
}

// ───────────────────────────── A3 · Perfiles ─────────────────────────────

export const ESTADO_API_PERFIL: Record<string, EstadoPerfil> = {
  sin_enviar: "por_revisar",
  en_revision_manual: "por_revisar",
  aprobada: "aprobado",
  rechazada: "rechazado",
};

export function idPerfil(v: C.VerificacionPanel): IdUsuario {
  return (v.usuario_codigo ?? `US-${v.rifador_id}`) as IdUsuario;
}

export function filaPerfil(v: C.VerificacionPanel): FilaPerfil {
  const recibido = aBogota(v.enviada_en);
  const juridica = v.tipo_persona === "juridica";
  return {
    id: idPerfil(v),
    nombre: juridica ? (v.representante_nombre ?? v.nombre_titular) : v.nombre_titular,
    tipo: "rifador",
    empresa: juridica ? v.nombre_titular : undefined,
    riesgo: (v.riesgo as Riesgo | null | undefined) ?? riesgoPorProveedor(v.resultado_proveedor),
    recibido,
    vence: aBogota(v.vence_en) ?? masHoras(recibido, 24),
    estado: ESTADO_API_PERFIL[v.estado] ?? "por_revisar",
    motivoCola: `Proveedor de identidad: ${v.resultado_proveedor_visible}${v.motivo ? ` · ${v.motivo}` : ""}`,
  };
}

export function detallePerfil(
  v: C.VerificacionPanel,
  historial: EventoDetalle[],
  puedeDecidir: boolean,
  decidio?: ClavePersona,
): DetallePerfil {
  const fila = filaPerfil(v);
  const final = /(\d{4})\s*$/.exec(v.documento)?.[1] ?? "";
  const acciones: AccionOfrecida<AccionPerfil>[] =
    fila.estado === "por_revisar" && puedeDecidir ? [{ accion: "aprobar" }, { accion: "rechazar" }] : [];
  return {
    ...fila,
    alias: v.usuario_codigo ?? "",
    // La API no devuelve imágenes ni puntajes del proveedor: se muestran como no disponibles.
    imagenes: (["cedula_frente", "cedula_reverso", "selfie"] as const).map((codigo) => ({ codigo, disponible: false })),
    consulta: { id: v.id, cuando: fila.recibido, proveedor: `Proveedor de identidad · ${v.modalidad}` },
    pruebas: [],
    // DERIVADO: si el proveedor no aprobó solo, aprobar pide la casilla y la nota (regla de A3).
    bajoUmbral: v.resultado_proveedor !== "aprobada",
    datos: {
      nombreCompleto: fila.nombre,
      alias: v.usuario_codigo ?? "",
      documentoTipo: v.documento.startsWith("C.E.") ? "C.E." : "C.C.",
      documentoFinal: final,
      nacimiento: "",
      ciudad: v.ciudad ?? "",
      cuentaCreada: "",
      pideSer: `Rifador · ${v.tipo_persona_visible.toLowerCase()}${fila.empresa ? ` (${fila.empresa})` : ""}`,
      compras: { boletos: 0, rifas: 0 },
      reportes: 0,
    },
    intento: { numero: 1, maximo: 3 },
    senales: [
      { rotulo: "Resultado del proveedor", valor: v.resultado_proveedor_visible },
      { rotulo: "Modalidad", valor: v.modalidad },
      { rotulo: "Biometría autorizada", valor: v.biometria_autorizada ? "Sí" : "No" },
      { rotulo: "Documento", valor: v.documento },
    ],
    decision:
      v.resuelta_en && decidio
        ? {
            quien: decidio,
            cuando: aBogota(v.resuelta_en),
            motivo: v.motivo_codigo ? { codigo: v.motivo_codigo, detalle: v.motivo ?? "" } : undefined,
            permitirNuevoIntento: v.permitir_nuevo_intento ?? undefined,
          }
        : undefined,
    historial,
    acciones,
  };
}

// ───────────────────────────── A4 · Revisión de rifas ─────────────────────────────

export const ESTADO_REVISION: Record<string, EstadoRevision> = {
  en_revision: "por_revisar",
  devuelta: "devuelta",
  aprobada: "aprobada",
  rechazada: "rechazada",
};

export function chequeoDe(d: C.RifaPanelDetalle): ChequeoRegla[] {
  const filas: ChequeoRegla[] = d.chequeo.map((c) => ({
    codigo: REGLA_POR_CLAVE[c.clave] ?? (c.clave as CodigoRegla),
    tipo: "regla",
    dato: c.dato,
    cumple: c.cumple,
  }));
  // Contrato vivo: `numeros.tamano_por_validar` y `aviso_tamano` (punto de riesgo, no bloquea «Aprobar»).
  const n = d.numeros as C.NumerosSalida & { tamano_por_validar?: boolean; aviso_tamano?: string | null };
  if (n.tamano_por_validar) filas.push({ codigo: "tamano", tipo: "riesgo", dato: n.aviso_tamano ?? "", cumple: false });
  // Lo que no cumple primero.
  return filas.sort((a, b) => Number(a.cumple) - Number(b.cumple));
}

export function filaRevision(d: C.RifaPanelDetalle, fila?: C.RifaPanelFila): FilaRevision {
  const chequeo = chequeoDe(d).filter((c) => c.tipo === "regla");
  const fallan = chequeo.filter((c) => !c.cumple).map((c) => c.codigo);
  const enviada = ultimoHacia(d, "en_revision");
  const recibido = aBogota(fila?.enviada_en ?? enviada?.ocurrido_en ?? d.historial[0]?.ocurrido_en) ?? "";
  // Una rifa que ya pasó la revisión (radicada, autorizada, en venta, sorteada…) cuenta
  // como «aprobada» en A4: nunca vuelve a ofrecer aprobar, devolver o rechazar.
  const estado = ESTADO_REVISION[d.estado] ?? "aprobada";
  const aprobo = ultimoHacia(d, "aprobada");
  const rechazo = d.estado === "rechazada" ? ultimoHacia(d, "rechazada") : undefined;
  const devolvio = d.estado === "devuelta" ? ultimoHacia(d, "devuelta") : undefined;
  const rifa = rifaComun(d, fila);
  return {
    id: rifa.id,
    nombre: rifa.nombre,
    rifadorId: rifa.rifadorId,
    rifador: rifa.rifador,
    riesgo: riesgoPorReglas(fallan.length),
    premio: rifa.premio,
    porcentajePremio: fila?.porcentaje_premio
      ? porcentajeDe(fila.porcentaje_premio)
      : rifa.premio && d.numeros.total_emitido
        ? Math.round((rifa.premio * 1000) / d.numeros.total_emitido) / 10
        : 0,
    loteria: rifa.loteria,
    recibido,
    // Plazo de A4: 72 horas desde que llegó.
    vence: recibido ? masHoras(recibido, 72) : "",
    estado,
    reglasQueFallan: fallan,
    aprobacion: aprobo ? { quien: claveONombre(aprobo.actor), cuando: aBogota(aprobo.ocurrido_en) } : undefined,
    rechazo: rechazo
      ? { quien: claveONombre(rechazo.actor), cuando: aBogota(rechazo.ocurrido_en), motivo: { codigo: "otro", detalle: rechazo.motivo ?? "" } }
      : undefined,
    devolucion: devolvio
      ? {
          quien: claveONombre(devolvio.actor),
          cuando: aBogota(devolvio.ocurrido_en),
          motivos: [],
          mensaje: d.observaciones ?? devolvio.motivo ?? "",
        }
      : undefined,
  };
}

const ESTADO_PAGO: Record<string, PagoPrevio["estado"]> = { aprobado: "conciliado", pendiente: "por_verificar" };

export function detalleRevision(
  d: C.RifaPanelDetalle,
  catalogo: C.TamanoSalida[],
  puedeDecidir: boolean,
  fila?: C.RifaPanelFila,
): DetalleRevision {
  const f = filaRevision(d, fila);
  const chequeo = chequeoDe(d);
  const factura = d.evidencias.find((e) => e.tipo === "factura");
  const serial = d.evidencias.find((e) => e.tipo === "serial");
  const dato = (e: C.EvidenciaSalida | undefined, k: string) => {
    const v = e?.datos?.[k];
    return typeof v === "string" || typeof v === "number" ? String(v) : "";
  };
  const boletos = d.numeros.cantidad ?? 0;
  const acciones: AccionOfrecida<AccionRevision>[] = [];
  if (f.estado === "por_revisar" && puedeDecidir) {
    const fallan = chequeo.filter((c) => c.tipo === "regla" && !c.cumple).length;
    acciones.push(
      fallan
        ? {
            accion: "aprobar",
            bloqueo: { razon: "reglas_no_cumplen", texto: `No puedes aprobar: ${fallan === 1 ? "1 regla no se cumple" : `${fallan} reglas no se cumplen`}.` },
          }
        : { accion: "aprobar" },
      { accion: "devolver" },
      { accion: "rechazar" },
    );
  }
  return {
    ...f,
    chequeo,
    rifa: {
      boletos,
      precio: d.numeros.precio ?? 0,
      total: d.numeros.total_emitido ?? 0,
      premio: d.premio.valor ?? 0,
      porcentaje: f.porcentajePremio,
      loteria: f.loteria,
      sorteo: aBogota(d.sorteo.fecha_sorteo) ?? "",
      tamano: reglaTamano(boletos, catalogo),
      creada: aBogota(d.historial[0]?.ocurrido_en) ?? f.recibido,
    },
    premioDetalle: {
      fotos: d.premio.fotos.map((_, i) => `Foto ${i + 1} de ${d.premio.fotos.length}`),
      descripcion: d.premio.descripcion ?? "",
      categoria: d.premio.categoria ?? "",
      estadoDeclarado: "Nuevo",
    },
    propiedad: {
      archivo: archivo(factura?.archivo_ref),
      numero: dato(factura, "numero_factura") || dato(factura, "numero"),
      emisor: dato(factura, "emisor"),
      aNombreDe: dato(factura, "a_nombre_de"),
      nit: dato(factura, "nit") || undefined,
      aNombreDelRifador: !d.chequeo.some((c) => c.clave === "factura" && !c.cumple),
      fecha: dato(factura, "fecha"),
      valor: Number(dato(factura, "valor")) || 0,
      serial: dato(serial, "serial") || dato(serial, "vin") || dato(serial, "imei"),
      serialEnFoto: Boolean(serial),
    },
    poliza: {
      archivo: archivo(d.poliza.documento_ref),
      numero: d.poliza.numero ?? "",
      tomador: d.poliza.aseguradora ?? "",
      valorAsegurado: d.poliza.valor_asegurado ?? 0,
      vigenciaDesde: "",
      vigenciaHasta: d.poliza.vigente_hasta ?? "",
    },
    pagos: d.pagos_previos.map((p) => ({
      concepto: typeof p.detalle?.concepto === "string" ? p.detalle.concepto : `Pago previo · ${p.medio}`,
      movimiento: p.referencia as PagoPrevio["movimiento"],
      cuando: aBogota(p.creado_en),
      valor: p.monto,
      estado: ESTADO_PAGO[p.estado] ?? "incompleto",
    })),
    rifadorDetalle: {
      id: f.rifadorId,
      nombre: d.rifador?.nombre ?? f.rifador,
      tipoPersona: d.rifador?.tipo_persona === "juridica" ? "persona jurídica" : "persona natural",
      ciudad: d.rifador?.ciudad ?? "",
      verificado: d.rifador?.verificado_en ? fechaDe(d.rifador.verificado_en) : undefined,
      rifasRealizadas: d.rifador?.rifas_realizadas ?? 0,
      rifasEnElMes: d.rifador?.rifas_en_el_mes ?? 0,
      sanciones: "",
    },
    motivosDelChequeo: [...new Set(chequeo.filter((c) => c.tipo === "regla" && !c.cumple).map((c) => MOTIVO_POR_REGLA[c.codigo]))],
    derechosPagados: d.derechos_pagados ?? undefined,
    excluidos: [],
    historial: d.historial.map(eventoDeHistorial).reverse(),
    acciones,
  };
}

// ───────────────────────────── A5 · Autorizaciones ─────────────────────────────

export function pasoTramite(estado: string): PasoTramite {
  switch (estado) {
    case "aprobada":
      return "por_radicar";
    case "radicada":
      return "esperando";
    case "rechazada":
      return "negada";
    case "devuelta":
      return "devuelta";
    default:
      return "autorizada";
  }
}

export function anteDe(modo: string): Radicado["ante"] {
  return modo === "aliado" ? "operador_aliado" : modo === "propio" ? "autoridad" : "simulado";
}

function documentosTramite(d: C.RifaPanelDetalle): DocumentoTramite[] {
  const factura = d.evidencias.find((e) => e.tipo === "factura");
  const numeroFactura = factura?.datos?.numero_factura ?? factura?.datos?.numero;
  return [
    { codigo: "factura", referencia: typeof numeroFactura === "string" ? numeroFactura : undefined, valor: d.premio.valor ?? undefined, listo: Boolean(factura) },
    { codigo: "poliza", referencia: d.poliza.numero ?? undefined, valor: d.poliza.valor_asegurado ?? undefined, listo: Boolean(d.poliza.numero) },
    { codigo: "derechos", referencia: d.comprobante_derechos ?? undefined, valor: d.derechos_pagados ?? undefined, listo: Boolean(d.derechos_pagados) },
    { codigo: "certificado", referencia: d.rifador?.nombre, listo: Boolean(d.rifador?.verificado) },
  ];
}

export function filaTramite(d: C.RifaPanelDetalle, ahora: string, fila?: C.RifaPanelFila): FilaTramite {
  const rifa = rifaComun(d, fila);
  const paso = pasoTramite(d.estado);
  const aprobo = ultimoHacia(d, "aprobada");
  const radico = ultimoHacia(d, "radicada");
  const recibido = aBogota(aprobo?.ocurrido_en ?? fila?.enviada_en ?? d.historial[0]?.ocurrido_en) ?? "";
  // Plazos de A5: 2 días hábiles para radicar; 15 para que el operador responda.
  const vence =
    paso === "esperando" && radico ? masDiasHabiles(radico.ocurrido_en, 15) : recibido ? masDiasHabiles(recibido, 2) : "";
  return {
    id: rifa.id,
    nombre: rifa.nombre,
    rifadorId: rifa.rifadorId,
    rifador: rifa.rifador,
    estado: rifa.estado,
    paso,
    modo: (d.modo_operador as FilaTramite["modo"]) ?? "simulado",
    loteria: rifa.loteria,
    radicado: (d.radicado ?? undefined) as IdRadicado | undefined,
    recibido,
    vence,
    diasHabiles: paso === "esperando" && radico ? { transcurridos: diasHabilesEntre(radico.ocurrido_en, ahora), total: 15 } : undefined,
  };
}

/** Paso de la API (`GET /admin/tramites`) → paso del panel. */
export const PASO_API: Record<string, PasoTramite> = {
  por_radicar: "por_radicar",
  esperando: "esperando",
  por_registrar: "respuesta_por_registrar",
  autorizada: "autorizada",
  negada: "negada",
};

/** Fila de A5 tal como la da `GET /admin/tramites` (sin pedir el detalle de cada rifa). */
export function filaTramiteApi(t: C.FilaTramite): FilaTramite {
  return {
    id: t.rifa_codigo as IdRifa,
    nombre: t.nombre ?? t.rifa_codigo,
    rifadorId: (t.rifador_codigo ?? "") as IdUsuario,
    rifador: t.rifador,
    estado: estadoRifa(t.estado),
    paso: PASO_API[t.paso] ?? "esperando",
    modo: (t.modo as FilaTramite["modo"]) ?? "simulado",
    loteria: loteriaDe(t.loteria_codigo ?? t.loteria),
    radicado: (t.radicado ?? undefined) as IdRadicado | undefined,
    recibido: aBogota(t.recibido) ?? "",
    vence: aBogota(t.vence) ?? "",
    diasHabiles: t.dias_habiles ?? undefined,
  };
}

const TIPOS_RESPUESTA = ["autorizada", "con_observaciones", "negada"] as const;

export function detalleTramite(
  d: C.RifaPanelDetalle,
  ahora: string,
  opciones: { tramitar: boolean; ensayo?: boolean } | boolean,
  fila?: C.RifaPanelFila,
  t?: C.FilaTramite,
): DetalleTramite {
  const { tramitar, ensayo = false } = typeof opciones === "boolean" ? { tramitar: opciones } : opciones;
  const f = t ? filaTramiteApi(t) : filaTramite(d, ahora, fila);
  const aprobo = ultimoHacia(d, "aprobada");
  const radico = ultimoHacia(d, "radicada");
  const autorizo = ultimoHacia(d, "autorizada");
  const documentos = documentosTramite(d);
  const tramite = [...d.tramites].reverse().find((x) => x.tipo === "radicar_rifa");
  const simulado = d.modo_operador === "simulado";
  const radicadoEn = t?.radicado_en ?? radico?.ocurrido_en;
  const radicadoDatos: Radicado | undefined =
    d.radicado && radicadoEn
      ? {
          numero: d.radicado as IdRadicado,
          fecha: aBogota(radicadoEn),
          quien: claveONombre(radico?.actor),
          ante: anteDe(d.modo_operador),
          simulado,
          venceRespuesta: t?.paso === "esperando" && t.vence ? aBogota(t.vence) : masDiasHabiles(radicadoEn, 15),
        }
      : undefined;
  const acciones: AccionOfrecida<AccionTramite>[] = [];
  if (tramitar && f.paso === "por_radicar") {
    const falta = documentos.filter((x) => !x.listo).length;
    acciones.push(
      falta
        ? { accion: "radicar", bloqueo: { razon: "faltan_documentos", texto: `No puedes radicar: ${falta === 1 ? "falta 1 documento" : `faltan ${falta} documentos`}.` } }
        : { accion: "radicar" },
    );
  }
  if (tramitar && (f.paso === "esperando" || f.paso === "respuesta_por_registrar")) {
    acciones.push({ accion: "registrar_respuesta" });
    if (ensayo && f.paso === "esperando" && simulado) acciones.push({ accion: "simular_respuesta" });
  }
  if (tramitar && (d.estado === "aprobada" || d.estado === "radicada")) acciones.push({ accion: "desistir" });
  // Respuesta: la que da la fila de trámites (también la simulada sin registrar) o la autorización ya registrada.
  const r = (t?.respuesta ?? {}) as Record<string, unknown>;
  const tipoR = typeof r.tipo === "string" && (TIPOS_RESPUESTA as readonly string[]).includes(r.tipo) ? (r.tipo as (typeof TIPOS_RESPUESTA)[number]) : undefined;
  const cuandoR = typeof r.cuando === "string" ? r.cuando : typeof r.registrada_en === "string" ? r.registrada_en : typeof r.recibida_en === "string" ? r.recibida_en : undefined;
  const texto = (k: string) => (typeof r[k] === "string" ? (r[k] as string) : undefined);
  const respuesta = tipoR
    ? {
        tipo: tipoR,
        cuando: aBogota(cuandoR ?? autorizo?.ocurrido_en ?? ahora),
        diasHabiles: radicadoEn ? diasHabilesEntre(radicadoEn, cuandoR ?? ahora) : 0,
        // El número registrado en la rifa manda sobre el que trajo la respuesta (simulada) del operador.
        numero: d.numero_autorizacion ?? texto("numero") ?? t?.numero_autorizacion ?? undefined,
        fechaResolucion: texto("fecha_resolucion"),
        vigenteHasta: texto("vigente_hasta"),
        observacion: texto("observacion"),
        simulada: r.simulada === true || simulado,
      }
    : autorizo
      ? {
          tipo: "autorizada" as const,
          cuando: aBogota(autorizo.ocurrido_en),
          diasHabiles: radicadoEn ? diasHabilesEntre(radicadoEn, autorizo.ocurrido_en) : 0,
          numero: d.numero_autorizacion ?? undefined,
          fechaResolucion: d.autorizada_en ? fechaDe(d.autorizada_en) : undefined,
          simulada: simulado,
        }
      : undefined;
  const pasos: PasoLineaTiempo[] = [
    { titulo: "Aprobada en revisión", estado: aprobo ? "hecho" : "pendiente", detalle: aprobo ? `${fhTexto(aprobo.ocurrido_en)} · ${aprobo.actor ?? ""}` : undefined },
    { titulo: "Radicada ante el operador", estado: radicadoEn ? "hecho" : f.paso === "por_radicar" ? "actual" : "pendiente", detalle: d.radicado ?? undefined },
    {
      titulo: "Respuesta del operador",
      estado: autorizo || f.paso === "negada" ? "hecho" : radicadoEn ? "actual" : "pendiente",
      detalle: d.numero_autorizacion ?? tramite?.mensaje ?? undefined,
    },
  ];
  return {
    ...f,
    aprobacion: { quien: claveONombre(aprobo?.actor), cuando: aBogota(aprobo?.ocurrido_en) ?? f.recibido },
    rifa: {
      boletos: d.numeros.cantidad ?? 0,
      precio: d.numeros.precio ?? 0,
      total: d.numeros.total_emitido ?? 0,
      premio: d.premio.valor ?? 0,
      porcentaje: fila?.porcentaje_premio
        ? porcentajeDe(fila.porcentaje_premio)
        : d.premio.valor && d.numeros.total_emitido
          ? Math.round((d.premio.valor * 1000) / d.numeros.total_emitido) / 10
          : 0,
      loteria: f.loteria,
      sorteo: aBogota(d.sorteo.fecha_sorteo) ?? "",
    },
    radicarAnte: anteDe(d.modo_operador),
    radicadoDatos,
    respuesta,
    documentos,
    pasos,
    historial: d.historial.map(eventoDeHistorial).reverse(),
    acciones,
  };
}

/** Modo que se usaría en producción según la lotería (solo informativo; en ensayo la API dice «simulado»). */
export const modoProduccion = (l: Loteria) => MODO_POR_LOTERIA[l];

// ───────────────────────────── A6 · Sorteos ─────────────────────────────

export function boletosPorCifras(cifras: number): number {
  return 10 ** cifras;
}

export function faltaSorteo(s: C.SorteoResumen, ahora: string): FaltaSorteo {
  // A-20: el número ganador no se vendió. Con la regla automática la API programa otro intento.
  if (s.rifa_estado === "ganador_no_vendido") return { tipo: "reprogramar", respuesta: s.estado === "programado" && s.intento > 1 ? "aprobada" : "esperando" };
  if (s.estado === "confirmado") return { tipo: "nada" };
  if (new Date(ahora) < new Date(s.fecha_sorteo)) return { tipo: "sorteo", a: aBogota(s.fecha_sorteo) };
  if (s.fuentes_capturadas < 2) {
    const det = s as C.SorteoResumen & { capturas?: C.CapturaSalida[] };
    const tiene = new Set((det.capturas ?? []).map((c) => c.fuente));
    const faltan = ([1, 2] as const).filter((f) => !tiene.has(f));
    return { tipo: "capturar_fuentes", faltan: det.capturas ? faltan : s.fuentes_capturadas === 0 ? [1, 2] : [2] };
  }
  return { tipo: "confirmar", antes: confirmarAntesDe(s.fecha_sorteo) };
}

export function filaSorteo(s: C.SorteoResumen, ahora: string): FilaSorteo {
  const falta = faltaSorteo(s, ahora);
  const pasado = new Date(ahora) >= new Date(s.fecha_sorteo);
  return {
    id: s.rifa_codigo as IdRifa,
    nombre: s.rifa_nombre ?? s.rifa_codigo,
    boletos: s.emitidos ?? boletosPorCifras(s.cifras),
    loteria: loteriaDe(s.loteria),
    sorteo: aBogota(s.fecha_sorteo),
    estado: s.estado === "confirmado" ? estadoRifa(s.rifa_estado) : pasado ? "sorteo_por_confirmar" : estadoRifa(s.rifa_estado),
    falta,
    vence: falta.tipo === "confirmar" || falta.tipo === "capturar_fuentes" ? confirmarAntesDe(s.fecha_sorteo) : undefined,
    recibido: aBogota(s.fecha_sorteo),
    enCorreccion: s.correccion_pendiente === true,
  };
}

/** Rifa en venta que todavía no tiene sorteo en la API (se crea al cerrar las ventas). */
export function filaSorteoDeRifa(d: C.RifaPanelDetalle, fila?: C.RifaPanelFila): FilaSorteo {
  const rifa = rifaComun(d, fila);
  const cierre = aBogota(d.sorteo.cierre_ventas_en) ?? (rifa.sorteo ? masHoras(rifa.sorteo, -3) : "");
  return {
    id: rifa.id,
    nombre: rifa.nombre,
    boletos: rifa.boletos,
    loteria: rifa.loteria,
    sorteo: rifa.sorteo,
    estado: rifa.estado,
    falta: { tipo: "cierre_ventas", a: cierre },
    vence: cierre,
    recibido: aBogota(fila?.enviada_en) ?? rifa.creada ?? rifa.sorteo,
    enCorreccion: false,
  };
}

export function capturaFuente(c: C.CapturaSalida, fechaSorteo: string): CapturaFuente {
  return {
    fuente: c.fuente === 2 ? 2 : 1,
    tipo: c.nombre_fuente,
    premio: { numero: c.numero_premio_mayor, serie: c.serie ?? "" },
    numeroSorteo: c.numero_sorteo_loteria ?? "",
    fechaSorteo: c.fecha_sorteo_loteria ?? fechaDe(fechaSorteo),
    quien: claveONombre(c.capturado_por.nombre),
    cuando: aBogota(c.capturado_en),
    evidencia: archivo(c.evidencia_ref),
  };
}

function bloqueoSeparacion(razon: string | null | undefined): { razon: "aprobo_la_rifa" | "capturo_una_fuente" | "lo_decide_otra_persona"; texto: string } {
  const t = razon ?? "Lo hace otra persona del equipo.";
  if (/aprobaste/i.test(t)) return { razon: "aprobo_la_rifa", texto: t };
  if (/captur/i.test(t)) return { razon: "capturo_una_fuente", texto: t };
  return { razon: "lo_decide_otra_persona", texto: t };
}

export interface PermisosSorteo {
  capturar: boolean;
  confirmar: boolean;
  reporte: boolean;
  /** `sorteos.corregir`: pedir, aprobar o rechazar una corrección. */
  corregir?: boolean;
}

function capturaAnterior(c: C.CapturaAnterior, fechaSorteo: string): CapturaFuente {
  return {
    fuente: c.fuente === 2 ? 2 : 1,
    tipo: c.nombre_fuente ?? "",
    premio: { numero: c.numero_premio_mayor ?? "", serie: c.serie ?? "" },
    numeroSorteo: c.numero_sorteo_loteria ?? "",
    fechaSorteo: c.fecha_sorteo_loteria ?? fechaDe(fechaSorteo),
    quien: claveONombre(c.capturado_por?.nombre),
    cuando: aBogota(c.capturado_en) ?? "",
    evidencia: archivo(c.evidencia_ref),
    reemplazada: aBogota(c.reemplazada_en),
  };
}

/** Una fuente nueva de la corrección (`datos.fuentes` de «sorteo.corregir»). */
function fuenteDeDatos(x: unknown, fechaSorteo: string, quien: ClavePersona, cuando: string): CapturaFuente {
  const f = (x ?? {}) as Record<string, unknown>;
  const txt = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : "");
  return {
    fuente: f.fuente === 2 ? 2 : 1,
    tipo: txt("nombre_fuente"),
    premio: { numero: txt("numero_premio_mayor"), serie: txt("serie") },
    numeroSorteo: txt("numero_sorteo_loteria"),
    fechaSorteo: txt("fecha_sorteo_loteria") || fechaDe(fechaSorteo),
    quien,
    cuando,
    evidencia: archivo(txt("evidencia_ref")),
  };
}

/** «sorteo.corregir» pendiente → bloque de corrección de A6. */
export function correccionDe(a: C.AprobacionSalida, s: C.SorteoDetalle): CorreccionResultado {
  const datos = (a.datos ?? {}) as Record<string, unknown>;
  const antes = (datos.antes ?? {}) as Record<string, unknown>;
  const despues = (datos.despues ?? {}) as Record<string, unknown>;
  const txt = (o: Record<string, unknown>, k: string) => (typeof o[k] === "string" ? (o[k] as string) : "");
  const pidio = claveONombre(a.primera.quien?.clave ?? a.primera.quien?.nombre);
  const cuando = aBogota(a.primera.cuando) ?? "";
  const lista = Array.isArray(datos.fuentes) ? datos.fuentes : [];
  const f1 = fuenteDeDatos(lista.find((x) => (x as { fuente?: number })?.fuente === 1), s.fecha_sorteo, pidio, cuando);
  const f2 = fuenteDeDatos(lista.find((x) => (x as { fuente?: number })?.fuente === 2), s.fecha_sorteo, pidio, cuando);
  const ganador = (o: Record<string, unknown>) => {
    const b = (o.boleto_ganador ?? null) as Record<string, unknown> | null;
    return b ? { id: "" as IdUsuario, alias: typeof b.titular_nombre_publico === "string" ? b.titular_nombre_publico : "" } : undefined;
  };
  const excluidos = [pidio, claveDeNombre(s.separacion.confirmo?.nombre)].filter((x): x is ClavePersona => Boolean(x));
  return {
    doble: dobleAprobacion(a),
    antes: {
      premio: { numero: txt(antes, "numero_premio_mayor"), serie: txt(antes, "serie") },
      numero: txt(antes, "numero_ganador"),
      ganador: ganador(antes),
      confirmo: s.separacion.confirmo ? { quien: claveONombre(s.separacion.confirmo.nombre), cuando: aBogota(s.confirmado_en) ?? "" } : undefined,
    },
    despues: {
      premio: { numero: txt(despues, "numero_premio_mayor"), serie: txt(despues, "serie") },
      numero: txt(despues, "numero_ganador"),
      ganador: ganador(despues),
    },
    fuentes: [f1, f2],
    coinciden: f1.premio.numero === f2.premio.numero && f1.premio.serie === f2.premio.serie,
    pausaEntregaDesde: cuando,
    excluidos,
  };
}

export function detalleSorteo(
  s: C.SorteoDetalle,
  d: C.RifaPanelDetalle,
  catalogo: C.TamanoSalida[],
  ahora: string,
  permisos: PermisosSorteo,
  equipoQuePuedeConfirmar: ClavePersona[],
  correccion?: C.AprobacionSalida | null,
): DetalleSorteo {
  const fila = filaSorteo(s, ahora);
  const boletos = d.numeros.cantidad ?? s.emitidos ?? fila.boletos;
  const c1 = s.capturas.find((c) => c.fuente === 1);
  const c2 = s.capturas.find((c) => c.fuente === 2);
  const f1 = c1 ? capturaFuente(c1, s.fecha_sorteo) : undefined;
  const f2 = c2 ? capturaFuente(c2, s.fecha_sorteo) : undefined;
  const comparacion: FilaComparacion[] =
    f1 && f2
      ? [
          { campo: "numero", fuente1: f1.premio.numero, fuente2: f2.premio.numero, coinciden: f1.premio.numero === f2.premio.numero },
          { campo: "serie", fuente1: f1.premio.serie, fuente2: f2.premio.serie, coinciden: f1.premio.serie === f2.premio.serie },
          ...(f1.numeroSorteo || f2.numeroSorteo
            ? [{ campo: "sorteo" as const, fuente1: f1.numeroSorteo, fuente2: f2.numeroSorteo, coinciden: f1.numeroSorteo === f2.numeroSorteo }]
            : []),
        ]
      : [];
  const aprobo = ultimoHacia(d, "aprobada");
  const apr = s.separacion.aprobaron_la_rifa.map((p) => claveDeNombre(p.nombre)).filter((x): x is ClavePersona => Boolean(x));
  const sep = {
    aprobo: { quien: apr[0] ?? claveONombre(aprobo?.actor ?? s.separacion.aprobaron_la_rifa[0]?.nombre), cuando: aBogota(aprobo?.ocurrido_en) ?? "" },
    fuente1: f1?.quien,
    fuente2: f2?.quien,
    confirmo: s.separacion.confirmo ? { quien: claveONombre(s.separacion.confirmo.nombre), cuando: aBogota(s.confirmado_en) ?? "" } : undefined,
    asignados: {},
    puedenConfirmar: equipoQuePuedeConfirmar.filter((k) => !apr.includes(k) && k !== f1?.quien && k !== f2?.quien),
  };
  const programado = s.estado !== "confirmado";
  const pasado = new Date(ahora) >= new Date(s.fecha_sorteo);
  const pedidas = s.capturas.filter((c) => c.nueva_captura);
  const acciones: AccionOfrecida<AccionSorteo>[] = [];
  if (programado && pasado && permisos.capturar) {
    for (const [n, f, c] of [[1, f1, c1], [2, f2, c2]] as const) {
      // Se captura si falta la fuente o si se pidió una nueva captura de ella.
      if (f && !c?.nueva_captura) continue;
      const accion = n === 1 ? "capturar_fuente_1" : "capturar_fuente_2";
      acciones.push(s.separacion.puedes_capturar ? { accion } : { accion, bloqueo: bloqueoSeparacion(s.separacion.razon) });
    }
  }
  if (programado && permisos.confirmar && (f1 || f2)) {
    let bloqueo: DetalleSorteo["acciones"][number]["bloqueo"];
    if (!f1 || !f2) bloqueo = { razon: "faltan_fuentes", texto: "Faltan fuentes por capturar." };
    else if (pedidas.length) bloqueo = { razon: "faltan_fuentes", texto: "Se pidió una nueva captura: espera a que la reemplacen." };
    else if (s.coinciden === false) bloqueo = { razon: "fuentes_no_coinciden", texto: "Las dos fuentes no coinciden. Pide una nueva captura." };
    else if (!s.separacion.puedes_confirmar) bloqueo = bloqueoSeparacion(s.separacion.razon);
    acciones.push(bloqueo ? { accion: "confirmar", bloqueo } : { accion: "confirmar" });
  }
  if (programado && (f1 || f2) && s.separacion.puedes_pedir_nueva_captura) acciones.push({ accion: "pedir_nueva_captura" });
  if (programado && permisos.reporte && s.reporte && !s.reporte.enviado_al_operador) acciones.push({ accion: "enviar_reporte_previo" });
  if (!programado && permisos.corregir && !correccion) {
    acciones.push(
      s.separacion.puedes_pedir_correccion
        ? { accion: "pedir_correccion" }
        : { accion: "pedir_correccion", bloqueo: { razon: "lo_decide_otra_persona", texto: s.separacion.razon_correccion ?? "No se puede corregir." } },
    );
  }
  if (correccion && correccion.estado === "pendiente") {
    const bloqueo = correccion.puedes_aprobar
      ? undefined
      : { razon: (/pediste|tú pediste/i.test(correccion.razon ?? "") ? "misma_persona" : "lo_decide_otra_persona") as "misma_persona" | "lo_decide_otra_persona", texto: correccion.razon ?? "La segunda aprobación la da otra persona." };
    acciones.push(bloqueo ? { accion: "aprobar_correccion", bloqueo } : { accion: "aprobar_correccion" });
    acciones.push(correccion.puedes_rechazar ? { accion: "rechazar_correccion" } : { accion: "rechazar_correccion", ...(bloqueo ? { bloqueo } : {}) });
  }

  // Con las dos fuentes iguales la API ya calcula el número ganador aunque falte confirmar.
  const premio =
    s.numero_premio_mayor && s.serie
      ? { numero: s.numero_premio_mayor, serie: s.serie }
      : f1 && f2 && s.coinciden
        ? { numero: f1.premio.numero, serie: f1.premio.serie }
        : null;
  const resultado = premio && s.numero_ganador ? { premio, cifras: s.cifras, numero: s.numero_ganador } : null;
  const bg = s.boleto_ganador;
  const noVendido = s.resultado === "ganador_no_vendido" || s.rifa_estado === "ganador_no_vendido";
  const ganador: BoletoGanador | null = bg
    ? {
        numero: bg.numero,
        comprador: { id: (bg.comprador?.codigo ?? "") as IdUsuario, nombre: bg.titular_nombre, alias: bg.comprador?.alias ?? bg.titular_nombre_publico },
        comprado: aBogota(bg.comprado_en),
        valor: bg.valor ?? undefined,
        confirmado: s.estado === "confirmado",
      }
    : noVendido && s.numero_ganador
      ? { numero: s.numero_ganador, confirmado: s.estado === "confirmado", vendido: false }
      : null;
  const cierre = aBogota(d.sorteo.cierre_ventas_en) ?? masHoras(s.fecha_sorteo, -3);
  const pasos: PasoLineaTiempo[] = [
    { titulo: "Cierre de ventas", estado: s.reporte ? "hecho" : "actual", detalle: fhTexto(cierre) },
    {
      titulo: "Reporte previo al operador",
      estado: s.reporte?.enviado_al_operador ? "hecho" : s.reporte ? "actual" : "pendiente",
      detalle: s.reporte?.radicado_operador ?? undefined,
    },
    { titulo: "Sorteo", estado: pasado ? "hecho" : "actual", detalle: fhTexto(aBogota(s.fecha_sorteo)) },
    { titulo: "Fuente 1", estado: f1 ? "hecho" : pasado ? "actual" : "pendiente", detalle: f1 ? `${f1.premio.numero} · serie ${f1.premio.serie}` : undefined },
    { titulo: "Fuente 2", estado: f2 ? "hecho" : pasado ? "actual" : "pendiente", detalle: f2 ? `${f2.premio.numero} · serie ${f2.premio.serie}` : undefined },
    { titulo: "Confirmación", estado: s.estado === "confirmado" ? "hecho" : f1 && f2 ? "actual" : "pendiente", detalle: fhTexto(aBogota(s.confirmado_en)) },
  ];
  const pedida = pedidas[0]?.nueva_captura;
  return {
    ...fila,
    boletos,
    falta: correccion && correccion.estado === "pendiente" ? { tipo: "correccion", aprobacion: 1 } : fila.falta,
    enCorreccion: Boolean(correccion && correccion.estado === "pendiente") || s.correccion_pendiente === true,
    rifadorId: (d.rifador?.codigo_usuario ?? "") as IdUsuario,
    rifador: d.rifador?.nombre ?? "",
    vendidos: s.vendidos ?? s.reporte?.vendidos ?? 0,
    tamano: reglaTamano(boletos, catalogo),
    numeroSorteo: f1?.numeroSorteo || undefined,
    cierreVentas: cierre,
    reportePrevioAntes: masHoras(s.fecha_sorteo, -1),
    confirmarAntes: confirmarAntesDe(s.fecha_sorteo),
    pasos,
    fuentes: { ...(f1 ? { 1: f1 } : {}), ...(f2 ? { 2: f2 } : {}) },
    anteriores: (s.anteriores ?? []).map((c) => capturaAnterior(c, s.fecha_sorteo)),
    comparacion,
    coinciden: f1 && f2 ? (s.coinciden ?? comparacion.every((c) => c.coinciden)) : null,
    resultado,
    ganador,
    separacion: sep,
    correccion: correccion && correccion.estado === "pendiente" ? correccionDe(correccion, s) : undefined,
    pedidoNuevaCaptura:
      pedida && pedidas[0]
        ? { quien: claveONombre(pedida.pedida_por?.nombre), cuando: aBogota(pedida.pedida_en), fuente: pedidas[0].fuente === 2 ? 2 : 1, nota: pedida.nota ?? "" }
        : undefined,
    historial: d.historial.map(eventoDeHistorial).reverse(),
    acciones,
  };
}

/** Detalle de A6 para una rifa que aún no tiene sorteo en la API (antes del cierre de ventas). */
export function detalleSorteoDeRifa(d: C.RifaPanelDetalle, catalogo: C.TamanoSalida[], puedeCerrar: boolean): DetalleSorteo {
  const fila = filaSorteoDeRifa(d);
  const aprobo = ultimoHacia(d, "aprobada");
  return {
    ...fila,
    rifadorId: (d.rifador?.codigo_usuario ?? "") as IdUsuario,
    rifador: d.rifador?.nombre ?? "",
    vendidos: 0,
    tamano: reglaTamano(fila.boletos, catalogo),
    cierreVentas: fila.vence ?? "",
    reportePrevioAntes: fila.sorteo ? masHoras(fila.sorteo, -1) : "",
    confirmarAntes: fila.sorteo ? confirmarAntesDe(fila.sorteo) : "",
    pasos: [
      { titulo: "Cierre de ventas", estado: "actual", detalle: fhTexto(fila.vence) },
      { titulo: "Reporte previo al operador", estado: "pendiente" },
      { titulo: "Sorteo", estado: "pendiente", detalle: fhTexto(fila.sorteo) },
      { titulo: "Fuente 1", estado: "pendiente" },
      { titulo: "Fuente 2", estado: "pendiente" },
      { titulo: "Confirmación", estado: "pendiente" },
    ],
    fuentes: {},
    anteriores: [],
    comparacion: [],
    coinciden: null,
    resultado: null,
    ganador: null,
    separacion: {
      aprobo: { quien: claveONombre(aprobo?.actor), cuando: aBogota(aprobo?.ocurrido_en) ?? "" },
      asignados: {},
      puedenConfirmar: [],
    },
    historial: d.historial.map(eventoDeHistorial).reverse(),
    acciones: puedeCerrar ? [{ accion: "enviar_reporte_previo" }] : [],
  };
}

// ───────────────────────────── A7 · Liquidación ─────────────────────────────

export function liquidacion(l: C.LiquidacionSalida): Liquidacion {
  const pb = (clave: string) => l.porcentajes.find((p) => p.clave === clave)?.pb;
  const comisionPb = pb("comision_plataforma_pb");
  const pasarelaPb = pb("pasarela_pb");
  const derechosPb = pb("derechos_explotacion_pb");
  return {
    boletos: l.boletos_emitidos ?? 0,
    precio: l.precio_boleto ?? 0,
    totalEmitido: l.total_emitido ?? 0,
    vendidos: l.boletos_vendidos,
    vendido: l.ventas,
    // La API no expone el recaudo de la pasarela ni la conciliación por rifa (ver BRECHAS-api.md).
    recaudadoPasarela: l.ventas,
    conciliado: false,
    comisionPorcentaje: comisionPb !== undefined ? comisionPb / 100 : 0,
    comision: l.comision_causada,
    pasarelaPorcentaje: pasarelaPb !== undefined ? pasarelaPb / 100 : 0,
    pasarela: l.costo_pasarela,
    contracargosYDevoluciones: l.devolucion_comision + l.devolucion_derechos,
    neto: l.neto_despues_de_costos,
    derechos: { porcentaje: derechosPb !== undefined ? derechosPb / 100 : 0, valor: l.derechos_causados },
  };
}

// ───────────────────────────── A10 · Bitácora ─────────────────────────────

/** Textos de las acciones que la API registra hoy. Las que no están aquí se muestran con su código. */
export const TEXTO_ACCION_API: Record<string, string> = {
  "panel.ingreso": "Ingresó al panel",
  "panel.verificaciones_consultadas": "Consultó la cola de perfiles",
  "semilla.cargada": "Cargó los datos de ensayo",
  "usuario.creado": "Creó la cuenta",
  "verificacion.aprobada": "Aprobó el perfil",
  "verificacion.rechazada": "Rechazó el perfil",
  "rifa.estado": "Cambió el estado de la rifa",
  "sorteo.captura": "Capturó una fuente del resultado",
  "sorteo.captura_reemplazada": "Reemplazó una captura del resultado",
  "sorteo.confirmado": "Confirmó el resultado del sorteo",
  // Vistos en la base de ensayo el 01/12/2026 (recorrido en vivo).
  "rifa.creada": "Creó la rifa",
  "rifa.en_revision": "Envió la rifa a revisión",
  "rifa.aprobada": "Aprobó la rifa",
  "rifa.devuelta": "Devolvió la rifa al rifador",
  "rifa.rechazada": "Rechazó la rifa",
  "rifa.radicada": "Radicó la rifa ante el operador",
  "rifa.autorizada": "Quedó autorizada por el operador",
  "rifa.en_venta": "Publicó la rifa",
  "rifa.ventas_cerradas": "Cerró las ventas",
  "rifa.sorteada": "Quedó sorteada",
  "rifa.liquidada": "Liquidó la rifa",
  "rifador.registrado": "Se registró como rifador",
  "rifador.cuenta_bancaria_registrada": "Registró su cuenta bancaria",
  "operador.registrar_rifador": "Operador: registró al rifador",
  "operador.radicar_rifa": "Operador: recibió la radicación",
  "operador.liquidar_derechos": "Operador: liquidó los derechos",
  "pago.creado": "Inició un pago",
  "pago.aprobado": "Pago aprobado por la pasarela",
  "pago.rechazado": "Pago rechazado por la pasarela",
  "reserva.creada": "Reservó números",
  "reserva.cancelada": "Canceló una reserva",
  "reserva.vencida": "Se venció una reserva",
  "boleto.emitido": "Se emitió un boleto",
  "liquidacion.registrada": "Registró la liquidación",
  // Segunda ronda (vistos en la base de ensayo el 01/12/2026).
  "panel.ingreso_fallido": "Intento de ingreso fallido",
  "fiscalizacion.consulta": "Consultó (fiscalización)",
  "bitacora.exportada": "Exportó la bitácora",
  "aprobacion.pedida": "Pidió una doble aprobación",
  "aprobacion.aprobada": "Dio la segunda aprobación",
  "aprobacion.rechazada": "Rechazó el pedido de doble aprobación",
  "aprobacion.cancelada": "Retiró el pedido de doble aprobación",
  "sorteo.fuente_capturada": "Capturó una fuente del resultado",
  "sorteo.nueva_captura_pedida": "Pidió una nueva captura",
  "sorteo.corregido": "Corrigió el resultado del sorteo",
  "rifa.ganador_no_vendido": "El número ganador no se vendió",
  "rifa.cancelada": "Canceló la rifa",
  "operador.registrar_resultado": "Operador: registró el resultado",
  "operador.respuesta_registrada": "Registró la respuesta del operador",
  "operador.respuesta_recibida": "Operador: llegó la respuesta",
  "operador.reportar_boleteria": "Operador: recibió el reporte de boletería",
  "verificacion.en_revision_manual": "La verificación pasó a revisión manual",
  "pago.por_devolver": "Marcó un pago por devolver",
  "pago.devolucion_anulada": "Anuló una devolución pendiente",
  "reserva.pagada": "Pagó una reserva",
  "reserva.asociada": "Asoció una reserva a la cuenta",
  "boletos.emitidos": "Se emitieron boletos",
  "usuario.datos_completados": "Completó sus datos",
  "reloj.ajustado": "Ajustó el reloj de ensayo",
  "liquidacion.calculada": "Calculó la liquidación",
  "reporte_ventas.generado": "Generó el reporte previo",
  "archivo.subido": "Subió un archivo",
  "archivo.eliminado": "Borró un archivo",
  "rifador.perfil_publico_actualizado": "Actualizó su perfil público",
  "semilla.equipo_panel": "Cargó el equipo del panel (ensayo)",
  "semilla.pendientes": "Cargó casos pendientes (ensayo)",
  // Módulo «dinero y entrega» (A6 no vendido, A7, A8).
  "boleto.anulado": "Anuló un boleto",
  "pago.devuelto": "Devolvió un pago",
  "pago.estado_cambiado": "Cambió el estado de un pago",
  "rifa.estado_cambiado": "Cambió el estado de la rifa",
  "rifa.ganador_no_vendido_resuelto": "Resolvió el ganador no vendido",
  "conciliacion.conciliada": "Concilió la rifa",
  "conciliacion.corte_leido": "Leyó el corte de la pasarela",
  "conciliacion.partida_abierta": "Abrió una partida en la conciliación",
  "contracargo.recibido": "Llegó un contracargo",
  "desembolso.creado": "Se creó el desembolso",
  "desembolso.ajustado": "Ajustó el desembolso",
  "desembolso.aprobar_mayor": "Aprobó un desembolso sobre el umbral",
  "desembolso.segunda_aprobacion_pedida": "Pidió la segunda aprobación del desembolso",
  "desembolso.retenido": "Retuvo el desembolso",
  "desembolso.liberado": "Liberó el desembolso",
  "devolucion.pedida": "Pidió una devolución",
  "devolucion.aprobar": "Aprobó una devolución",
  "devolucion.retenida": "Retuvo una devolución",
  "devolucion.liberada": "Liberó una devolución",
  "entrega.creada": "Se abrió la entrega del premio",
  "entrega.ganador_verificado": "Verificó la identidad del ganador",
  "entrega.codigo_generado": "Generó el código de entrega",
  "entrega.agendada": "Agendó la entrega",
  "entrega.acta_registrada": "Registró el acta de entrega",
  "entrega.declaracion_recibida": "Recibió la declaración juramentada",
  "entrega.declaracion_vencida": "Venció el plazo de la declaración juramentada",
  "entrega.recibido_confirmado": "El ganador confirmó que recibió el premio",
  "entrega.cerrada": "Cerró la entrega",
  "entrega.vencida": "Venció el plazo de la entrega",
  "entrega.prescrita": "El premio prescribió",
  "entrega.plazo_reclamo_actualizado": "Actualizó el plazo para reclamar el premio",
  "entrega.pausada": "Pausó la entrega",
  "entrega.reanudada": "Reanudó la entrega",
  "entrega.incumplimiento": "Abrió un caso por incumplimiento de la entrega",
  "entrega.identidad_purgada": "Borró los datos de identidad del ganador (retención cumplida)",
};

/** Un código que no está en la lista se muestra legible: «rifa.ventas_cerradas» → «Rifa: ventas cerradas». */
export function accionLegible(codigo: string): string {
  const conocido = TEXTO_ACCION_API[codigo];
  if (conocido) return conocido;
  const [entidad = "", accion = ""] = codigo.split(".");
  const texto = (accion || entidad).replace(/_/g, " ");
  return accion ? `${entidad.charAt(0).toUpperCase()}${entidad.slice(1)}: ${texto}` : texto;
}

export function tipoAccion(accion: string): TipoAccionBitacora {
  if (/ingreso|sesion/.test(accion)) return "ingreso";
  if (/consult/.test(accion)) return "consulta";
  if (/export/.test(accion)) return "exportacion";
  if (/^sorteo|resultado|captura/.test(accion)) return "sorteo";
  if (/liquidacion|desembolso/.test(accion)) return "desembolso";
  if (/devoluci|por_devolver/.test(accion)) return "devolucion";
  if (/pago|boleto|reserva|compra/.test(accion)) return "compra";
  if (/rechaz|devuelt|devolver/.test(accion)) return "rechazo_rifa";
  if (/aprob|autoriz|radic/.test(accion)) return "aprobacion";
  if (/entrega/.test(accion)) return "entrega";
  if (/parametro|configuracion/.test(accion)) return "configuracion";
  if (/bloqueo|sancion/.test(accion)) return "bloqueo_sancion";
  return "otro";
}

export function origenDeRol(rol: string | null | undefined): OrigenBitacora {
  switch (rol) {
    case "administrador":
    case "fiscalizador":
      return "persona";
    case "rifador":
      return "rifador";
    case "comprador":
      return "comprador";
    default:
      return "sistema";
  }
}

export function idBitacora(id: number): string {
  return `BT-${String(id).padStart(7, "0")}`;
}

export function rifaDeEvento(e: C.EventoSalida): IdRifa | undefined {
  const r = e.datos?.rifa ?? e.datos?.rifa_codigo ?? e.datos?.codigo;
  return typeof r === "string" && r.startsWith("RF-") ? (r as IdRifa) : undefined;
}

/** `actores`: id de usuario de la API → persona del equipo (se aprende al ingresar). */
export function filaBitacora(e: C.EventoSalida, actores: Map<string, ClavePersona>): FilaBitacora {
  const clave = e.actor_id ? actores.get(e.actor_id) : undefined;
  const p = personaDe(clave);
  const rifa = rifaDeEvento(e);
  const motivo = typeof e.datos?.motivo === "string" ? e.datos.motivo : undefined;
  const rol = e.actor_rol ?? "sistema";
  return {
    id: idBitacora(e.id),
    cuando: aBogota(e.ocurrido_en),
    responsable: p?.nombre ?? (e.actor_id ? `Usuario ${e.actor_id.slice(0, 8)}` : "Sistema"),
    responsableDetalle: p?.rolTexto ?? rol.charAt(0).toUpperCase() + rol.slice(1),
    accion: accionLegible(e.accion),
    rifa: rifa ? { id: rifa, nombre: rifa } : undefined,
    detalle: `${e.entidad}${e.entidad_id ? ` · ${e.entidad_id}` : ""}`,
    motivo,
    origen: origenDeRol(e.actor_rol),
    tipo: tipoAccion(e.accion),
  };
}

export function actorDeEvento(e: C.EventoSalida, actores: Map<string, ClavePersona>): Actor {
  const clave = e.actor_id ? actores.get(e.actor_id) : undefined;
  if (clave) return { tipo: "persona", clave };
  if (!e.actor_id) return { tipo: "sistema" };
  return { tipo: "externo", nombre: `${e.actor_rol ?? "usuario"} ${e.actor_id.slice(0, 8)}` };
}

export function eventoHistorialDeBitacora(e: C.EventoSalida, actores: Map<string, ClavePersona>): EventoDetalle & EventoHistorial {
  const f = filaBitacora(e, actores);
  return { cuando: f.cuando, actor: actorDeEvento(e, actores), accion: f.accion, detalle: f.motivo, quien: f.responsable };
}

// ───────────────────────────── Segunda ronda: persona, permisos y doble aprobación ─────────────────────────────

const ROLES_PANEL: Rol[] = ["superadministrador", "operaciones", "finanzas", "moderacion", "cumplimiento", "fiscalizacion"];
export const TEXTO_ROL: Record<Rol, string> = {
  operaciones: "Operaciones",
  finanzas: "Finanzas",
  moderacion: "Moderación",
  cumplimiento: "Cumplimiento",
  superadministrador: "Superadministrador",
  fiscalizacion: "Fiscalización · solo lectura",
};

/** Rol del panel de una cuenta de la API (`roles` trae el rol fino; «fiscalizador» es el viejo). */
export function rolDe(roles: string[]): Rol | null {
  const r = ROLES_PANEL.find((x) => roles.includes(x));
  if (r) return r;
  if (roles.includes("fiscalizador")) return "fiscalizacion";
  if (roles.includes("administrador")) return "superadministrador";
  return null;
}

/** Persona del panel a partir de `UsuarioPublico` (segunda ronda: `usuario_panel`, `roles` finos). */
export function personaDeUsuarioApi(u: C.UsuarioPublico): Persona | null {
  const rol = rolDe(u.roles);
  const clave = u.usuario_panel ?? null;
  if (!rol || !clave) return null;
  const nombre = [u.nombres, u.apellidos].filter(Boolean).join(" ") || u.nombre_publico;
  const iniciales = nombre
    .split(/\s+/)
    .map((p) => p.charAt(0).toUpperCase())
    .slice(0, 2)
    .join("");
  return { clave: clave as ClavePersona, nombre, iniciales: rol === "fiscalizacion" && /\d/.test(clave) ? "F1" : iniciales, rol, rolTexto: TEXTO_ROL[rol] };
}

export function personaDeEquipo(p: C.PersonaEquipo): Persona | null {
  const rol = (p.rol as Rol | null) ?? rolDe(p.roles);
  const clave = p.clave ?? p.usuario_panel;
  if (!rol || !clave) return null;
  const iniciales = p.nombre
    .split(/\s+/)
    .map((x) => x.charAt(0).toUpperCase())
    .slice(0, 2)
    .join("");
  return { clave: clave as ClavePersona, nombre: p.nombre, iniciales, rol, rolTexto: TEXTO_ROL[rol] };
}

const ACCION_DOBLE: Record<string, AccionDobleAprobacion> = {
  "rifa.reabrir": "reabrir_rifa",
  "sorteo.corregir": "corregir_resultado",
  "configuracion.cambiar_parametro": "cambiar_porcentajes",
};

/** `AprobacionSalida` (doble aprobación genérica) → `DobleAprobacion` del panel. */
export function dobleAprobacion(a: C.AprobacionSalida): DobleAprobacion {
  const quien = (p: C.PersonaRef | null | undefined) => claveONombre(p?.clave ?? p?.nombre);
  return {
    accion: ACCION_DOBLE[a.accion] ?? (a.accion as AccionDobleAprobacion),
    motivo: { codigo: a.motivo.codigo, detalle: a.motivo.detalle },
    primera: { quien: quien(a.primera.quien), cuando: aBogota(a.primera.cuando) ?? "" },
    segunda: a.segunda?.cuando ? { quien: quien(a.segunda.quien), cuando: aBogota(a.segunda.cuando) } : undefined,
    rechazo: a.rechazo?.cuando
      ? {
          quien: quien(a.rechazo.quien),
          cuando: aBogota(a.rechazo.cuando),
          motivo: { codigo: a.rechazo.motivo_codigo ?? "otro", detalle: a.rechazo.motivo_detalle ?? "" },
        }
      : undefined,
  };
}

// ───────────────────────────── Segunda ronda: A4 sin N+1 ─────────────────────────────

/** Fila de A4 con los campos que la API ya trae en la cola (sin pedir el detalle de cada rifa). */
export function filaRevisionDeFila(f: C.RifaPanelFila, reapertura?: C.AprobacionSalida | null): FilaRevision {
  const recibido = aBogota(f.enviada_en) ?? "";
  const fallan = (f.reglas_que_fallan ?? []).map((c) => REGLA_POR_CLAVE[c] ?? (c as CodigoRegla));
  return {
    id: f.codigo as IdRifa,
    nombre: f.nombre ?? f.codigo,
    rifadorId: (f.rifador_codigo ?? "") as IdUsuario,
    rifador: f.rifador,
    riesgo: (f.riesgo as Riesgo | null | undefined) ?? riesgoPorReglas(fallan.length),
    premio: f.valor_premio ?? 0,
    porcentajePremio: porcentajeDe(f.porcentaje_premio),
    loteria: loteriaDe(f.loteria_codigo ?? f.loteria),
    recibido,
    vence: aBogota(f.vence) ?? (recibido ? masHoras(recibido, 72) : ""),
    estado: ESTADO_REVISION[f.estado] ?? (f.estado === "en_revision" ? "por_revisar" : "aprobada"),
    reglasQueFallan: fallan,
    reapertura: reapertura ? dobleAprobacion(reapertura) : undefined,
  };
}

/** Acciones de reapertura (A4 · Rechazadas) según el pedido pendiente y lo que la API dice que puedes hacer. */
export function accionesReapertura(reapertura: C.AprobacionSalida | null | undefined, puedePedir: boolean): AccionOfrecida<AccionRevision>[] {
  if (!reapertura || reapertura.estado !== "pendiente") return puedePedir ? [{ accion: "pedir_reapertura" }] : [];
  const bloqueo = (permitido: boolean) =>
    permitido
      ? undefined
      : { razon: (/pediste/i.test(reapertura.razon ?? "") ? "misma_persona" : "lo_decide_otra_persona") as "misma_persona" | "lo_decide_otra_persona", texto: reapertura.razon ?? "La segunda aprobación la da otra persona." };
  const b1 = bloqueo(reapertura.puedes_aprobar);
  const b2 = bloqueo(reapertura.puedes_rechazar);
  return [
    b1 ? { accion: "aprobar_reapertura", bloqueo: b1 } : { accion: "aprobar_reapertura" },
    b2 ? { accion: "rechazar_reapertura", bloqueo: b2 } : { accion: "rechazar_reapertura" },
  ];
}

// ───────────────────────────── Segunda ronda: liquidación con cuenta ─────────────────────────────

export function cuentaDestino(l: C.LiquidacionSalida, nit?: string | null): CuentaDestino {
  const c = l.cuenta_destino;
  return {
    titular: c?.titular ?? "",
    nit: nit ?? "",
    tipo: (c?.tipo === "corriente" ? "corriente" : c?.tipo === "ahorros" ? "ahorros" : "") as CuentaDestino["tipo"],
    terminacion: c?.ultimos4 ?? "",
    verificada: "",
  };
}

/** `linea_desembolso` de la API → pasos de la línea de tiempo del panel. */
export function lineaDesembolso(l: C.LiquidacionSalida): PasoLineaTiempo[] {
  return (l.linea_desembolso ?? []).map((h) => ({ titulo: h.titulo, estado: h.estado, detalle: fhTexto(aBogota(h.fecha)) }));
}

// ───────────────────────────── Segunda ronda: bitácora /eventos ─────────────────────────────

export function filaBitacoraEvento(e: C.EventoPanel | C.EventoDetalle): FilaBitacora {
  const rolPanel = e.actor ? rolDe(e.actor.roles) : null;
  const rol = e.actor_rol ?? "sistema";
  const rifa = (e.rifa_codigo ?? rifaDeEvento(e)) as IdRifa | undefined;
  const motivo = typeof e.datos?.motivo === "string" ? e.datos.motivo : typeof e.datos?.motivo_detalle === "string" ? e.datos.motivo_detalle : undefined;
  return {
    id: e.codigo || idBitacora(e.id),
    cuando: aBogota(e.ocurrido_en),
    responsable: e.actor?.nombre ?? (e.actor_id ? `Usuario ${e.actor_id.slice(0, 8)}` : "Sistema"),
    responsableDetalle: rolPanel ? TEXTO_ROL[rolPanel] : rol.charAt(0).toUpperCase() + rol.slice(1),
    accion: accionLegible(e.accion),
    rifa: rifa ? { id: rifa, nombre: rifa } : undefined,
    detalle: `${e.entidad}${e.entidad_id ? ` · ${e.entidad_id}` : ""}`,
    motivo,
    origen: rolPanel ? "persona" : origenDeRol(e.actor_rol),
    tipo: tipoAccion(e.accion),
  };
}

export function actorDeEventoPanel(e: C.EventoPanel | C.EventoDetalle): Actor {
  if (e.actor?.clave) return { tipo: "persona", clave: e.actor.clave as ClavePersona };
  if (!e.actor_id) return { tipo: "sistema" };
  return { tipo: "externo", nombre: e.actor?.nombre ?? `${e.actor_rol ?? "usuario"} ${e.actor_id.slice(0, 8)}` };
}

/** «BT-0000039» → 39. */
export function numeroBitacora(id: string): number | null {
  const n = Number(id.replace(/\D/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
}

// ───────────────────────────── A-20 · ganador no vendido ─────────────────────────────

/**
 * A-10 con lo que la API ya da: vendidos y no vendidos del reporte (o, antes del reporte, vendidos y
 * disponibles de hoy). La API todavía no da el estado de cada número (BRECHAS-api.md §6.5).
 */
export function conteoNumeros(s: C.SorteoDetalle): ConteoNumeros | undefined {
  if (s.reporte) return { vendido: s.reporte.vendidos, no_vendido: s.reporte.no_vendidos };
  if (typeof s.vendidos === "number" && typeof s.emitidos === "number") return { vendido: s.vendidos, disponible: Math.max(0, s.emitidos - s.vendidos) };
  return undefined;
}

/**
 * `GET /admin/rifas/{codigo}/ganador-no-vendido` → `Reprogramacion` (A6 «Próximo a reprogramar»).
 * Con la regla automática (`sortear_de_nuevo`) la API programa otro intento: es la respuesta «aprobada».
 */
export function reprogramacionDe(nv: Record<string, unknown> | null, s: C.SorteoDetalle, loteria: Loteria): Reprogramacion | undefined {
  if (!nv) return undefined;
  const resolucion = (nv.resolucion ?? null) as { opcion?: string; origen?: string; cuando?: string } | null;
  const nuevo = (nv.nuevo_intento ?? null) as { intento?: number; fecha?: string } | null;
  if (!resolucion && !nuevo && nv.sin_resolver !== true) return undefined;
  const cuando = aBogota(resolucion?.cuando ?? s.confirmado_en) ?? "";
  return {
    // La decisión la toma la regla o una persona del panel; la API no dice quién (BRECHAS-api.md, A6).
    solicitada: { quien: "" as ClavePersona, cuando },
    nuevaFecha: aBogota(nuevo?.fecha) ?? "",
    loteria,
    respuesta: nuevo
      ? { tipo: "aprobada", cuando, detalle: `Intento ${nuevo.intento ?? 2}${resolucion?.origen === "regla" ? " · regla automática" : ""}` }
      : resolucion?.opcion === "devolver_a_compradores"
        ? { tipo: "negada", cuando, detalle: "Se devuelve el dinero a los compradores: la rifa queda cancelada." }
        : undefined,
  };
}
