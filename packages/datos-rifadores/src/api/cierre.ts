/** Sorteo con número aleatorio, sellos, entrega del premio, desembolso y descargas: de la API al dominio. */
import type { DiaSorteo, SelloBoletos } from '../transparencia';
import type {
  ActaEntrega,
  ClaveDescarga,
  ClaveExtracto,
  DatosPasoVivienda,
  DescargaDisponible,
  Entrega,
  EntregaCombo,
  EstadoEntregaPremio,
  Extracto,
  FormatoDescarga,
  Liquidacion,
  PasoLinea,
  PasoVivienda,
  PedidoDescarga,
  PremioCombo,
  ResultadoSorteo,
  TramiteVivienda,
} from '../tipos';
import type * as C from './contrato';
import { enBogota, instante } from './fechas';

// ---- Día del sorteo (TR2)

export interface DiaSorteoApi {
  rifa: string;
  nombre?: string | null;
  tipo_sorteo: string;
  sorteo: { estado: string; programado_para: string } | null;
  preparacion?: { que: string; hecho: boolean; detalle: string | null }[];
  enlace?: string;
  redes?: string[];
  audiencia?: Record<string, unknown> | null;
  resultado?: {
    numero_aleatorio: string;
    numero_ganador: string;
    vendido: boolean | null;
    ganador_publico: string | null;
    transaccion_corta: string | null;
    recibido_en: string | null;
  } | null;
  reprogramacion?: {
    necesaria: boolean;
    motivo: string | null;
    boletos_que_siguen: number | null;
    ultima: { fecha_propuesta: string | null; nueva_fecha: string | null; solicitada: { en: string | null } | null } | null;
  };
}

const RED: Record<string, string> = { youtube: 'YouTube', facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok' };
export const nombreRed = (red: string): string => RED[red.toLowerCase()] ?? red;

/** Una semana después, a la misma hora: el punto de partida del formulario. La persona la cambia. */
function semanaDespues(fecha: string): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 7);
  return d.toISOString().slice(0, 10);
}

/** `null` si la rifa va con lotería o todavía no tiene un sorteo programado. */
export function diaSorteoDesdeApi(d: DiaSorteoApi): DiaSorteo | null {
  if (d.tipo_sorteo !== 'gna' || !d.sorteo) return null;
  const cuando = enBogota(d.sorteo.programado_para);
  const r = d.resultado;
  const estado: DiaSorteo['estado'] = r ? (r.vendido ? 'con_ganador' : 'sin_vender') : d.sorteo.estado === 'solicitado' || d.sorteo.estado === 'sin_respuesta' ? 'en_vivo' : 'preparacion';
  const pendiente = (d.preparacion ?? []).findIndex((p) => !p.hecho);
  const dia: DiaSorteo = {
    rifaId: d.rifa,
    titulo: d.nombre ?? '',
    tipo: 'aleatorio',
    fecha: cuando.fecha,
    hora: cuando.hora,
    instante: cuando.instante,
    estado,
    preparacion: (d.preparacion ?? []).map((p, i) => ({
      paso: `paso-${i + 1}`,
      titulo: p.que,
      estado: p.hecho ? 'hecho' : i === pendiente ? 'actual' : 'pendiente',
      ...(p.detalle ? { detalle: p.detalle } : {}),
    })),
    conduce: 'clover',
    enlace: (d.enlace ?? '').replace(/^https?:\/\//, ''),
    redes: (d.redes ?? []).map(nombreRed),
    // La API no dice a cuántas personas se les avisó; con 0 la pantalla no lo menciona.
    avisados: 0,
  };
  if (estado === 'en_vivo') {
    dia.pasos = [
      { paso: 'numero_pedido', titulo: 'Número pedido', estado: 'hecho' },
      { paso: 'esperando', titulo: 'Esperando el número con su prueba', estado: 'actual' },
      { paso: 'ganador', titulo: 'Boleto ganador', estado: 'pendiente' },
    ];
  }
  if (r) {
    dia.resultado = {
      numero: r.numero_ganador,
      numeroAlAzar: `…${r.numero_aleatorio.slice(-8)}`,
      vendido: r.vendido ?? false,
      ...(r.ganador_publico ? { ganador: { nombre: r.ganador_publico, ciudad: '' } } : {}),
      registrado: instante(r.recibido_en) ?? cuando.instante,
      prueba: r.transaccion_corta ?? '',
    };
  }
  const rep = d.reprogramacion;
  if (rep?.necesaria) {
    const propuesta = rep.ultima?.nueva_fecha ?? rep.ultima?.fecha_propuesta;
    const p = propuesta ? enBogota(propuesta) : { fecha: semanaDespues(cuando.fecha), hora: cuando.hora };
    const enviada = instante(rep.ultima?.solicitada?.en);
    dia.reprogramacion = {
      fechaPropuesta: p.fecha,
      horaPropuesta: p.hora,
      motivo: rep.motivo ?? 'El sorteo no se pudo hacer',
      soporte: 'Prueba del sorteo y grabación',
      boletosQueSiguen: rep.boletos_que_siguen ?? 0,
      ...(enviada ? { enviada } : {}),
    };
  }
  return dia;
}

// ---- Sellos (TR3)

export interface SellosApi {
  rifa: string;
  nombre: string | null;
  vendidos_con_huella: number;
  sellado: number;
  sellando: number;
  pendiente: number;
  demorado: number;
  ultimo_sello: string | null;
  demorados: { numero: string | number | null; intento: number; intentos_maximos: number; proximo_intento: string | null }[];
}

export function selloDesdeApi(s: SellosApi): SelloBoletos {
  const ultimoSello = instante(s.ultimo_sello);
  return {
    rifaId: s.rifa,
    titulo: s.nombre ?? '',
    vendidos: s.vendidos_con_huella,
    sellados: s.sellado,
    sellando: s.sellando + s.pendiente,
    demorados: s.demorado,
    ...(ultimoSello ? { ultimoSello } : {}),
    listaDemorados: s.demorados.map((d) => ({ numero: String(d.numero ?? ''), intento: d.intento, intentos: d.intentos_maximos, proximo: instante(d.proximo_intento) ?? '' })),
    horasRevision: 24,
    verificador: 'goclover.app/verificar',
  };
}

// ---- Entrega (R16)

export interface EntregaApi {
  rifa_codigo: string;
  estado: string;
  estado_interno: string;
  vence: string | null;
  pide_codigo_verificacion: boolean;
  ganador: { nombre_publico: string; numero: string; nombre_completo?: string | null; ciudad?: string | null; identidad_verificada_en?: string | null; verificacion_en_persona?: boolean } | null;
  coordinacion: {
    propuesta_por: string;
    fecha: string | null;
    franja: string | null;
    lugar: string | null;
    quien_entrega: string | null;
    acordada: boolean;
    telefono_entrega?: string | null;
    direccion_ganador?: string | null;
    comentario?: string | null;
  } | null;
  puede_proponer: boolean;
  puede_registrar_acta: boolean;
  faltan_para_aceptar?: string[];
  ayuda: string | null;
  acta: { numero: string; entregado_en: string; lugar: string | null } | null;
  exige_tarjeta_propiedad: boolean;
  declaracion_ganador: { estado: string; texto: string } | null;
  correccion: string | { texto?: string; motivo?: string; detalle?: string | null } | null;
  franjas: string[];
  premio?: { id: string | null; orden: number; nombre: string | null; valor: number | null } | null;
  combo?: ComboEntregaApi | null;
  vivienda?: ViviendaApi | null;
}

export interface ComboEntregaApi {
  total: number;
  entregados: number;
  texto: string;
  ayuda: string;
  premios: {
    id: string | null;
    orden: number;
    nombre: string | null;
    categoria_codigo: string | null;
    valor: number | null;
    estado: string;
    estado_texto: string;
    vence: string | null;
    vencida: boolean;
    cita: { fecha: string; franja: string | null; lugar: string | null } | null;
    cita_notaria: { notaria: string; fecha: string; hora: string } | null;
    acta_registrada_en: string | null;
    validada_en: string | null;
  }[];
}

export interface ViviendaApi {
  pasos: { codigo: string; texto: string; estado: 'hecho' | 'actual' | 'pendiente'; fecha: string | null; detalle: string | null }[];
  cita: { notaria: string; fecha: string; hora: string } | null;
  gastos?: string | { texto?: string | null } | null;
  documentos?: { tipo: string; texto: string; referencia: string | null; subido: string | null; falta: boolean }[];
  que_llevar?: { titulo: string; detalle: string }[];
  puede_editar?: boolean;
}

const ESTADOS_PREMIO: readonly string[] = [
  'espera_identidad',
  'por_coordinar',
  'cita_acordada',
  'en_escritura',
  'en_registro',
  'acta_en_revision',
  'por_corregir',
  'validada',
  'atrasado',
  'prescrito',
] satisfies EstadoEntregaPremio[];

/** El tipo según el código de la categoría, como lo decide el servidor. */
export function tipoPorCategoria(codigo: string | null | undefined): PremioCombo['tipo'] {
  const c = codigo ?? '';
  return /vivienda|inmueble|casa|apart/.test(c) ? 'vivienda' : /moto|carro|veh/.test(c) ? 'vehiculo' : 'articulo';
}

function comboDesdeApi(c: ComboEntregaApi): EntregaCombo {
  return {
    total: c.total,
    entregados: c.entregados,
    texto: c.texto,
    ayuda: c.ayuda,
    premios: c.premios.map((p) => {
      const vence = instante(p.vence);
      const validada = instante(p.validada_en);
      const acta = instante(p.acta_registrada_en);
      return {
        id: p.id ?? '',
        orden: p.orden,
        nombre: p.nombre ?? '',
        tipo: tipoPorCategoria(p.categoria_codigo),
        categoria: p.categoria_codigo ?? '',
        valor: p.valor ?? 0,
        estado: ESTADOS_PREMIO.includes(p.estado) ? (p.estado as EstadoEntregaPremio) : 'por_coordinar',
        estadoTexto: p.estado_texto,
        ...(vence ? { vence } : {}),
        ...(validada ? { validada } : {}),
        ...(acta ? { acta } : {}),
        ...(p.cita ? { cita: { fecha: p.cita.fecha, ...(p.cita.franja ? { franja: p.cita.franja } : {}), ...(p.cita.lugar ? { lugar: p.cita.lugar } : {}) } } : {}),
        ...(p.cita_notaria ? { citaNotaria: p.cita_notaria } : {}),
      };
    }),
  };
}

function viviendaDesdeApi(v: ViviendaApi): TramiteVivienda {
  const gastos = typeof v.gastos === 'string' ? v.gastos : v.gastos?.texto;
  return {
    pasos: v.pasos.map((p) => ({ codigo: p.codigo, texto: p.texto, estado: p.estado, ...(p.fecha ? { fecha: p.fecha.slice(0, 10) } : {}), ...(p.detalle ? { detalle: p.detalle } : {}) })),
    ...(v.cita ? { cita: v.cita } : {}),
    documentos: (v.documentos ?? []).map((d) => {
      const subido = instante(d.subido);
      return { tipo: d.tipo as PasoVivienda, texto: d.texto, falta: d.falta, ...(d.referencia ? { referencia: d.referencia } : {}), ...(subido ? { subido } : {}) };
    }),
    queLlevar: v.que_llevar ?? [],
    ...(gastos ? { gastos } : {}),
    puedeEditar: v.puede_editar ?? false,
  };
}

export const pasoViviendaParaApi = (d: DatosPasoVivienda) => ({
  fecha: d.fecha,
  ...(d.archivoRef ? { archivo_ref: d.archivoRef } : {}),
  ...(d.notaria ? { notaria: d.notaria } : {}),
  ...(d.hora ? { hora: d.hora } : {}),
  ...(d.numero ? { numero: d.numero } : {}),
  ...(d.aNombreDeQuienGano ? { a_nombre_de_quien_gano: true } : {}),
});

/** Pone en el resultado la identidad ya verificada: `/entrega` solo da el nombre completo cuando Clover la confirmó. */
export function conIdentidad(r: ResultadoSorteo, e: EntregaApi | null): ResultadoSorteo {
  const nombre = e?.ganador?.nombre_completo;
  if (!nombre || !r.ganadorEntrega) return r;
  const cuando = instante(e.ganador?.identidad_verificada_en ?? null);
  const ciudad = e.ganador?.ciudad ?? r.ganadorEntrega.ciudad;
  // Muestra su cédula el día de la entrega: se puede coordinar, pero nadie la ha visto. Lo dice el servidor.
  const sinVer = e.ganador?.verificacion_en_persona === true && !cuando && r.ganadorEntrega.verificacionIdentidad !== 'verificada';
  return {
    ...r,
    ...(r.ganador ? { ganador: { ...r.ganador, nombre, ciudad, verificado: cuando?.slice(0, 10) ?? '' } } : {}),
    ganadorEntrega: { ...r.ganadorEntrega, nombreCompleto: nombre, ciudad, verificacionIdentidad: 'verificada', verificacionTexto: sinVer ? r.ganadorEntrega.verificacionTexto : 'Identidad verificada', ...(cuando ? { identidadVerificada: cuando } : {}) },
    ...(r.lineaGanador ? { lineaGanador: r.lineaGanador.map((p) => ({ ...p, ...(sinVer && p.paso === 'identidad_verificada' ? {} : { estado: 'hecho' as const }), ...(cuando && p.paso === 'identidad_verificada' ? { fecha: cuando } : {}) })) } : {}),
  };
}

export function entregaDesdeApi(e: EntregaApi): Entrega {
  const c = e.coordinacion;
  const fecha = e.acta?.entregado_en ?? c?.fecha;
  const lugar = e.acta?.lugar ?? c?.lugar;
  const vence = instante(e.vence);
  const correccion = typeof e.correccion === 'string' ? e.correccion : (e.correccion?.texto ?? ([e.correccion?.motivo, e.correccion?.detalle].filter(Boolean).map((x) => String(x).replace(/\.?$/, '.')).join(' ') || undefined));
  return {
    rifaId: e.rifa_codigo,
    estado: e.estado === 'Validada' || e.estado === 'Pendiente de validación' ? e.estado : 'Por coordinar',
    ...(fecha ? { fecha: fecha.slice(0, 10) } : {}),
    ...(lugar ? { lugar } : {}),
    ...(e.acta ? { acta: e.acta.numero } : {}),
    ...(e.declaracion_ganador?.estado === 'recibida' ? { declaracion: e.declaracion_ganador.texto } : {}),
    puedeProponer: e.puede_proponer,
    puedeRegistrarActa: e.puede_registrar_acta,
    franjas: e.franjas,
    ...(c?.franja ? { franja: c.franja } : {}),
    ...(c ? { acordada: c.acordada, propuestaPor: c.propuesta_por === 'ganador' ? ('ganador' as const) : ('rifador' as const) } : {}),
    ...(c?.quien_entrega ? { quienEntrega: c.quien_entrega } : {}),
    ...(c?.telefono_entrega ? { telefonoEntrega: c.telefono_entrega } : {}),
    ...(c?.direccion_ganador ? { direccionGanador: c.direccion_ganador } : {}),
    ...(c?.comentario && c.propuesta_por === 'ganador' ? { comentarioGanador: c.comentario } : {}),
    ...(e.faltan_para_aceptar?.length ? { faltaParaAceptar: true } : {}),
    pideCodigo: e.pide_codigo_verificacion,
    exigeTarjetaPropiedad: e.exige_tarjeta_propiedad,
    ...(vence ? { vence } : {}),
    ...(e.ayuda ? { ayuda: e.ayuda } : {}),
    ...(correccion ? { correccion } : {}),
    ...(e.ganador ? { ganador: { nombre: e.ganador.nombre_publico, numero: e.ganador.numero } } : {}),
    ...(e.premio?.id ? { premio: { id: e.premio.id, orden: e.premio.orden, nombre: e.premio.nombre ?? '', valor: e.premio.valor ?? 0 } } : {}),
    ...(e.combo ? { combo: comboDesdeApi(e.combo) } : {}),
    ...(e.vivienda ? { vivienda: viviendaDesdeApi(e.vivienda) } : {}),
  };
}

export function actaParaApi(a: ActaEntrega, ahora: string): C.ActaEntrada {
  return {
    entregado_en: ahora,
    ...(a.codigo ? { codigo_verificacion: a.codigo } : {}),
    ...(a.lugar ? { lugar: a.lugar } : {}),
    ...(a.serial ? { serial: a.serial } : {}),
    ...(a.fotoPremioRef ? { foto_premio_ref: a.fotoPremioRef } : {}),
    ...(a.fotoConGanadorRef ? { foto_con_ganador_ref: a.fotoConGanadorRef } : {}),
    ...(a.tarjetaPropiedadRef ? { tarjeta_propiedad_ref: a.tarjetaPropiedadRef } : {}),
    autoriza_fotos: a.autorizaFotos ?? false,
    autoriza_publicar: a.autorizaPublicar ?? false,
    ...(a.firmaEntregaRef ? { firma_entrega_ref: a.firmaEntregaRef, firma_entrega_en: ahora } : {}),
    ...(a.firmaRecibeRef ? { firma_recibe_ref: a.firmaRecibeRef, firma_recibe_en: ahora } : {}),
    declaracion_rifador_aceptada: a.aceptaDeclaracion,
    cedula_vista_en_persona: a.cedulaVistaEnPersona ?? false,
  };
}

// ---- Desembolso (R17)

export interface DesembolsoApi {
  desembolso: number;
  estado: string;
  linea: { paso: string; titulo: string; estado: PasoLinea['estado']; fecha: string | null; nota: string | null }[];
  doble_aprobacion: { requerida: boolean; texto: string } | null;
  sale_solo: boolean;
  pagos_solos_texto: string | null;
  programado_para: string | null;
  en_revision_texto: string | null;
  pago_devuelto?: { motivo: string | null } | null;
  comprobante?: { referencia: string | null; terminacion: string | null } | null;
  combo?: ComboEntregaApi | null;
}

const PASO: Record<string, Liquidacion['linea'][number]['estado']> = {
  entrega_registrada: 'Entrega registrada',
  en_revision: 'En revisión',
  aprobado: 'Aprobado',
  transferido: 'Transferido',
};

/** Lo que `GET …/desembolso` sabe mejor que la liquidación: en qué va el pago, si sale solo y cuándo. */
export function conDesembolso(l: Liquidacion, d: DesembolsoApi): Liquidacion {
  const linea = d.linea
    .filter((h) => h.paso in PASO && h.estado !== 'pendiente')
    .map((h) => ({
      estado: PASO[h.paso] ?? ('Entrega registrada' as const),
      ...(h.fecha ? { fecha: enBogota(h.fecha).fecha } : {}),
      ...(h.estado === 'actual' ? { actual: true } : {}),
      ...(h.nota ? { nota: h.nota } : h.estado === 'actual' && d.en_revision_texto ? { nota: d.en_revision_texto } : {}),
    }));
  const programado = instante(d.programado_para);
  return {
    ...l,
    desembolso: d.desembolso,
    ...(linea.length ? { linea } : {}),
    ...(d.doble_aprobacion ? { dobleAprobacion: d.doble_aprobacion.requerida, textoDobleAprobacion: d.doble_aprobacion.texto } : {}),
    estadoTexto: d.estado,
    saleSolo: d.sale_solo,
    ...(programado ? { programadoPara: programado } : {}),
    ...(d.pagos_solos_texto ? { textoPagoSolo: d.pagos_solos_texto } : {}),
    ...(d.pago_devuelto ? { devuelto: d.pago_devuelto.motivo ? { motivo: d.pago_devuelto.motivo } : {} } : {}),
    ...(d.comprobante
      ? { comprobante: { ...(d.comprobante.referencia ? { referencia: d.comprobante.referencia } : {}), ...(d.comprobante.terminacion ? { terminaEn: d.comprobante.terminacion } : {}) } }
      : {}),
    ...(d.combo ? { combo: { total: d.combo.total, entregados: d.combo.entregados, texto: d.combo.texto, ayuda: d.combo.ayuda } } : {}),
  };
}

// ---- Extracto

export interface ExtractoApi {
  desde: string;
  hasta: string;
  resumen: { clave: string; texto: string; valor: number }[];
  por_rifa: { codigo: string; nombre: string; vendido: number; transferido: number; guardadas: number; te_queda: number; estado: string }[];
}

export function extractoDesdeApi(e: ExtractoApi): Extracto {
  return {
    desde: e.desde,
    hasta: e.hasta,
    resumen: e.resumen.map((x) => ({ clave: x.clave as ClaveExtracto, texto: x.texto, valor: x.valor })),
    porRifa: e.por_rifa.map((f) => ({ rifaId: f.codigo, titulo: f.nombre, vendido: f.vendido, transferido: f.transferido, guardadas: f.guardadas, teQueda: f.te_queda, estado: f.estado })),
  };
}

// ---- Descargas

const CLAVES: readonly string[] = [
  'reglamento',
  'afiche',
  'numeros_disponibles',
  'comprobante_publicacion',
  'reporte_ventas',
  'reporte_previo',
  'liquidacion',
  'transferencia',
  'acta_resultado',
  'prueba_sorteo',
] satisfies ClaveDescarga[];

export function descargaDesdeApi(d: C.DocumentoSalida): DescargaDisponible | null {
  if (!CLAVES.includes(d.clave)) return null;
  return { clave: d.clave as ClaveDescarga, titulo: d.titulo, detalle: d.detalle, formatos: d.formatos as FormatoDescarga[], disponible: d.disponible };
}

export const TIPO_FORMATO: Record<FormatoDescarga, string> = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv',
  zip: 'application/zip',
};

/** Ruta del documento, o `null` si le falta la rifa o el caso. */
export function rutaDescarga(p: PedidoDescarga): string | null {
  const f = p.formato ?? 'pdf';
  if (p.clave === 'terminos') return '/legales/terminos.pdf';
  if (p.clave === 'terminos_rifadores') return '/legales/terminos-rifadores.pdf';
  if (p.clave === 'politica_datos') return '/legales/politica-datos.pdf';
  if (p.clave === 'archivo') return p.archivo ? `/archivos/${encodeURIComponent(p.archivo)}/contenido` : null;
  if (p.clave === 'extracto') {
    const q = new URLSearchParams({ ...(p.desde ? { desde: p.desde } : {}), ...(p.hasta ? { hasta: p.hasta } : {}) }).toString();
    return `/rifador/extracto.${f}${q ? `?${q}` : ''}`;
  }
  if (p.clave === 'respuesta_soporte') return p.caso ? `/rifador/soporte/${encodeURIComponent(p.caso)}/respuesta.pdf` : null;
  if (!p.rifaId) return null;
  const rifa = encodeURIComponent(p.rifaId);
  switch (p.clave) {
    case 'acta_resultado':
      return `/rifas/${rifa}/acta-resultado.pdf`;
    case 'acta_entrega':
      return `/rifador/rifas/${rifa}/acta-entrega.pdf${p.premioId ? `?premio=${encodeURIComponent(p.premioId)}` : ''}`;
    case 'prueba_sorteo':
      return `/rifas/${rifa}/prueba-sorteo.${f}`;
    case 'sellos':
      return `/rifador/rifas/${rifa}/sellos.csv`;
    default:
      return `/rifador/rifas/${rifa}/${p.clave.replace(/_/g, '-')}.${f}`;
  }
}

/** Nombre del archivo en `Content-Disposition` (`filename*=UTF-8''…` o `filename="…"`). */
export function nombreDescarga(cabecera: string | null, respaldo: string): string {
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(cabecera ?? '')?.[1];
  if (utf8) return decodeURIComponent(utf8);
  return /filename="?([^";]+)"?/i.exec(cabecera ?? '')?.[1] ?? respaldo;
}
