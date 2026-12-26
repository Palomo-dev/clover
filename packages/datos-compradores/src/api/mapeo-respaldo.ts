/**
 * Respaldo de entrega Clover: de las respuestas de `backend/app/modulos/respaldo` a los tipos del dominio.
 * Las salidas no tienen esquema en el OpenAPI: se leen con tolerancia, como las del premio.
 */
import type { CasoRespaldo, EstadoCasoRespaldo, MotivoRespaldo, RespaldoPremio, RespaldoPublico } from '../tipos';
import { abierto, fechaApi, numeroDeValor, pesosDe, textoDe } from './mapeo';
import { franjaEnPalabras } from '../logica/parametros';

const ESTADOS = ['activo', 'en_uso', 'cerrado', 'anulado'] as const;
const ESTADOS_CASO: readonly EstadoCasoRespaldo[] = [
  'por_llamar', 'por_cotizar', 'espera_ganador', 'por_aprobar', 'compra_aprobada', 'entregado', 'cancelado',
];
const MOTIVOS: readonly MotivoRespaldo[] = ['no_entregado', 'otra_cosa', 'danado'];
const PASOS = ['pediste', 'rifador', 'premio', 'entrega'] as const;

/** `GET /respaldos/{codigo}` → lo que ve cualquiera. */
export function respaldoPublicoDe(x: unknown): RespaldoPublico {
  const o = abierto(x);
  const rifa = abierto(o.rifa);
  const enlace = textoDe(o.enlace);
  const documento = textoDe(o.documento);
  const sorteo = textoDe(rifa.sorteo) ?? textoDe(o.sorteo);
  const cerrado = textoDe(o.cerrado_en);
  return {
    codigo: textoDe(o.codigo) ?? '',
    // Un estado que no conocemos no se da por activo.
    estado: ESTADOS.find((e) => e === o.estado) ?? 'cerrado',
    estadoTexto: textoDe(o.estado_texto) ?? '',
    emitido: fechaApi(textoDe(o.emitido)),
    responde: textoDe(o.responde) ?? '',
    texto: textoDe(o.texto) ?? '',
    rifa: {
      id: textoDe(rifa.codigo) ?? '',
      premio: textoDe(rifa.premio) ?? '',
      premios: (Array.isArray(rifa.premios) ? rifa.premios : []).map((p) => textoDe(p) ?? textoDe(abierto(p).nombre) ?? '').filter((p) => p !== ''),
    },
    rifador: textoDe(o.rifador) ?? textoDe(abierto(o.rifador).nombre) ?? '',
    cubreHasta: pesosDe(numeroDeValor(o.cubre_hasta)),
    diasEntrega: numeroDeValor(o.dias_entrega) ?? 0,
    usos: Array.isArray(o.usos) ? o.usos.length : (numeroDeValor(o.usos) ?? 0),
    aviso: textoDe(o.aviso) ?? '',
    ...(enlace ? { enlace } : {}),
    ...(documento ? { documento } : {}),
    ...(sorteo ? { fechaSorteo: fechaApi(sorteo) } : {}),
    ...(cerrado ? { cerradoEn: fechaApi(cerrado) } : {}),
  };
}

/** Un premio equivalente: el que se propone o el que ya se aceptó. */
function equivalenteDe(x: unknown): { descripcion: string; valor: number; porQue?: string; foto?: string } | undefined {
  const o = abierto(x);
  const descripcion = textoDe(o.descripcion);
  if (!descripcion) return undefined;
  const porQue = textoDe(o.por_que);
  const foto = textoDe(o.foto_ref);
  return { descripcion, valor: pesosDe(numeroDeValor(o.valor)), ...(porQue ? { porQue } : {}), ...(foto ? { foto } : {}) };
}

function casoDe(x: unknown): CasoRespaldo | undefined {
  const o = abierto(x);
  const estado = ESTADOS_CASO.find((e) => e === o.estado);
  if (!estado) return undefined;
  const propuesta = equivalenteDe(o.propuesta);
  const equivalenteAceptado = equivalenteDe(o.equivalente_aceptado);
  const cita = abierto(o.cita);
  const franja = textoDe(cita.franja);
  const recibido = textoDe(o.recibido_en);
  const entregado = textoDe(o.entregado_en);
  return {
    codigo: textoDe(o.codigo) ?? '',
    estado,
    motivo: MOTIVOS.find((m) => m === o.motivo) ?? 'no_entregado',
    pedidoEn: fechaApi(textoDe(o.pedido_en)),
    direccion: textoDe(o.direccion) ?? '',
    pasos: (Array.isArray(o.pasos) ? o.pasos : []).map((p, i) => ({
      clave: PASOS.find((c) => c === abierto(p).clave) ?? PASOS[Math.min(i, PASOS.length - 1)] ?? 'pediste',
      texto: textoDe(abierto(p).texto) ?? '',
      hecho: abierto(p).hecho === true,
      ...(textoDe(abierto(p).en) ? { en: fechaApi(textoDe(abierto(p).en)) } : {}),
    })),
    ...(propuesta ? { propuesta } : {}),
    ...(equivalenteAceptado ? { equivalenteAceptado } : {}),
    ...(textoDe(cita.fecha) ? { cita: { fecha: fechaApi(textoDe(cita.fecha)), ...(franja ? { franja: franjaEnPalabras(franja) } : {}) } } : {}),
    ...(recibido ? { recibidoEn: fechaApi(recibido) } : {}),
    ...(entregado ? { entregadoEn: fechaApi(entregado) } : {}),
    faltaDeclaracion: o.falta_declaracion === true,
  };
}

/** `GET /premios/{boleto_id}/respaldo` y sus acciones → el respaldo de un premio. */
export function respaldoPremioDe(x: unknown): RespaldoPremio {
  const o = abierto(x);
  const premio = abierto(o.premio);
  const [respaldo, enlace, aviso, vence] = [textoDe(o.respaldo) ?? textoDe(abierto(o.respaldo).codigo), textoDe(o.enlace), textoDe(o.aviso), textoDe(o.vence_rifador)];
  const porQueNo = abierto(o.por_que_no);
  const textoPorQueNo = textoDe(porQueNo.texto);
  const acciones = abierto(o.acciones);
  const valor = numeroDeValor(premio.valor);
  const caso = casoDe(o.caso);
  return {
    rifaId: textoDe(o.rifa_codigo) ?? '',
    premio: textoDe(o.premio) ?? textoDe(premio.nombre) ?? '',
    ...(valor !== undefined ? { valorPremio: valor } : {}),
    ...(respaldo ? { respaldo } : {}),
    ...(enlace ? { enlace } : {}),
    ...(aviso ? { aviso } : {}),
    puedePedir: o.puede_pedir === true,
    ...(textoPorQueNo ? { porQueNo: { codigo: textoDe(porQueNo.codigo) ?? '', texto: textoPorQueNo } } : {}),
    ...(vence ? { venceRifador: fechaApi(vence) } : {}),
    ...(caso ? { caso } : {}),
    puedeResponder: acciones.responder_propuesta === true,
    puedeConfirmar: acciones.confirmar_recibido === true,
  };
}
