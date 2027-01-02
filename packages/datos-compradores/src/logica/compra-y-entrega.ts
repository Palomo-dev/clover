/**
 * Comprar y recibir (tanda 2026): lugar de venta, compra mínima, combos, entrega premio por premio, código de entrega
 * y respaldo. Lógica pura que comparten la web y la app: qué se dice y qué se puede hacer en cada momento.
 */
import type { CasoRespaldo, LugarVenta, Municipio, PremioComboReclamo, PremioRifa, Reclamo, RespaldoPremio, RespaldoPublico, Rifa, TuLugar } from '../tipos';
import { ErrorDatos } from '../repositorio';
import type { SorteoRifa } from '../transparencia';
import { fecha, fechaHora, hora, miles, partesColombia, pesos } from './formato';
import { horaConSegundos } from './transparencia';

// ---- Identidad de quien ganó -------------------------------------------------------------------

/** Si alguien ya comprobó quién es. Con `en_persona` puede acordar la entrega, pero nadie ha visto su cédula. */
export const identidadVista = (r: Reclamo): boolean => r.identidadVista ?? (r.pasos.identidad === 'hecho' && r.modalidadIdentidad !== 'en_persona');

/** En qué va su verificación en la app: la de quien escogió hacerlo en persona no frena la entrega. */
export const pasoIdentidad = (r: Reclamo): Reclamo['pasos']['identidad'] => (r.enLaApp === 'en_revision' ? 'en_revision' : r.enLaApp === 'rechazada' ? 'rechazado' : r.pasos.identidad);

/** Lo que se dice mientras nadie ha visto su cédula, y el enlace para verificarse sin esperar a ese día. */
export function identidadEnPersona(r: Reclamo): { texto: string; enlace?: string } | undefined {
  if (r.pasos.identidad !== 'hecho' || identidadVista(r)) return undefined;
  if (r.enLaApp === 'en_revision') return { texto: 'Estamos revisando tus fotos' };
  if (r.enLaApp === 'rechazada') return { texto: 'Falta repetir una foto', enlace: 'Repetir la foto' };
  return { texto: 'Muestras tu cédula al recibir', ...(r.enLaApp ? { enlace: 'Verificarme aquí mismo' } : {}) };
}

// ---- Dónde se vende ----------------------------------------------------------------------------

const CORTOS: Record<string, string> = {
  'Santiago de Cali': 'Cali',
  'Bogotá, D.C.': 'Bogotá',
  'Bogotá D.C.': 'Bogotá',
  'Cartagena de Indias': 'Cartagena',
  'San José de Cúcuta': 'Cúcuta',
};

export const nombreCorto = (nombre: string): string => CORTOS[nombre] ?? nombre;

const unir = (n: string[]) => (n.length < 2 ? (n[0] ?? '') : `${n.slice(0, -1).join(', ')} y ${n[n.length - 1]}`);

/** «Cali», «Cali y Palmira», «5 municipios», «Antioquia», «Colombia». */
export function nombreLugar(lugar: LugarVenta): string {
  if (lugar.tipo === 'pais') return 'Colombia';
  const nombres = lugar.lugares.map((l) => nombreCorto(l.nombre));
  if (nombres.length === 0) return lugar.texto;
  if (nombres.length <= 2) return unir(nombres);
  return `${nombres.length} ${lugar.tipo === 'municipio' ? 'municipios' : 'departamentos'}`;
}

/** La chapa de la tarjeta: «Todo el país», «Solo Medellín», «Valle del Cauca». */
export function alcance(lugar: LugarVenta | undefined): string | undefined {
  if (!lugar) return undefined;
  if (lugar.tipo === 'pais') return 'Todo el país';
  const nombre = nombreLugar(lugar);
  return lugar.tipo === 'municipio' && lugar.lugares.length === 1 ? `Solo ${nombre}` : nombre;
}

/** Más cerca primero: lo de tu municipio, lo de tu departamento y lo de todo el país. */
export function porCercania(rifas: Rifa[]): Record<LugarVenta['tipo'], Rifa[]> {
  const de = (t: LugarVenta['tipo']) => rifas.filter((r) => (r.lugar?.tipo ?? 'pais') === t);
  return { municipio: de('municipio'), departamento: de('departamento'), pais: de('pais') };
}

/** «Desde 5: $ 10.000», o nada si se puede comprar de a uno. */
export function textoMinimo(rifa: Pick<Rifa, 'compraMinima' | 'pagoMinimo' | 'precioBoleto' | 'moneda'>): string | undefined {
  const n = rifa.compraMinima ?? 1;
  return n > 1 ? `Desde ${n}: ${pesos(rifa.pagoMinimo ?? n * rifa.precioBoleto, rifa.moneda)}` : undefined;
}

/**
 * ¿Se puede comprar desde ese municipio? `undefined` si no se sabe la ciudad. Los códigos del DANE de un municipio
 * empiezan por los dos de su departamento. La respuesta que vale es la del servidor, al reservar y al pagar.
 */
export function seCompraDesde(lugar: LugarVenta | undefined, municipio: string | undefined): boolean | undefined {
  if (!lugar || lugar.tipo === 'pais') return true;
  if (!municipio) return undefined;
  return lugar.codigos.includes(lugar.tipo === 'departamento' ? municipio.slice(0, 2) : municipio);
}

// ---- Dónde está la persona al comprar ----------------------------------------------------------

export interface LugaresDeError {
  lugar?: LugarVenta;
  tuLugar?: TuLugar;
}

/** Los lugares de un `fuera_de_lugar`; `null` si el error es otro. */
export function lugaresDeError(e: unknown): LugaresDeError | null {
  if (!(e instanceof ErrorDatos) || e.codigo !== 'fuera_de_lugar') return null;
  const d = (e.detalle ?? {}) as LugaresDeError;
  return { ...(d.lugar ? { lugar: d.lugar } : {}), ...(d.tuLugar ? { tuLugar: d.tuLugar } : {}) };
}

/** Hace falta la ubicación para seguir: la rifa es local y no se sabe dónde está la persona, o la norma la exige. */
export const pideUbicacion = (e: unknown): boolean => e instanceof ErrorDatos && (e.codigo === 'lugar_desconocido' || e.codigo === 'ubicacion_requerida');

/** Con más de un kilómetro de error, cerca de un límite no se sabe en qué municipio está. */
const POCO_EXACTA = 1000;

export type VeredictoLugar = 'aqui' | 'fuera' | 'fuera-del-pais' | 'borde';

/** Lo que dice la ubicación del dispositivo antes de abrir la pasarela, para no cobrar y devolver. */
export function veredicto(lugar: LugarVenta | undefined, municipio: Pick<Municipio, 'codigoDane'> | null, precision?: number): VeredictoLugar {
  if (!municipio) return 'fuera-del-pais';
  if (seCompraDesde(lugar, municipio.codigoDane) !== false) return 'aqui';
  return (precision ?? 0) > POCO_EXACTA ? 'borde' : 'fuera';
}

/** «Medellín e Itagüí». */
export const conY = (a: string, b: string) => `${a} ${/^h?i(?![aeo])/i.test(b) ? 'e' : 'y'} ${b}`;

/** « Tus números siguen reservados 7 minutos.», o nada si no hay reserva. */
export const minutosReservados = (seg: number | null | undefined) => {
  if (typeof seg !== 'number' || seg <= 0) return '';
  const m = Math.max(1, Math.floor(seg / 60));
  return ` Tus números siguen reservados ${m} ${m === 1 ? 'minuto' : 'minutos'}.`;
};

// ---- Compra mínima -----------------------------------------------------------------------------

/** Cuántos boletos hay que llevar: el mínimo de la rifa o, si quedan menos, uno. */
export function minimoDe(rifa: Pick<Rifa, 'compraMinima'>, libres?: number): number {
  const n = rifa.compraMinima ?? 1;
  return libres !== undefined && libres < n ? 1 : n;
}

// ---- Combos ------------------------------------------------------------------------------------

/** «los 3», para las frases del combo. */
export const cuantosPremios = (rifa: Pick<Rifa, 'premios'>): number => rifa.premios?.length ?? 0;
export const esCombo = (rifa: Pick<Rifa, 'esCombo' | 'premios'>): boolean => Boolean(rifa.esCombo) && cuantosPremios(rifa) > 1;

/** «Apartamento», «Carro», «Moto», «Nevera»: el premio en una palabra, para chapas y pestañas. */
export function palabraPremio(p: Pick<PremioRifa, 'nombre' | 'tipo' | 'categoria'>): string {
  if (p.tipo === 'vehiculo') return /\bmoto/i.test(`${p.nombre} ${p.categoria ?? ''}`) ? 'Moto' : 'Carro';
  return p.nombre.split(' ')[0] ?? p.nombre;
}

// ---- Entrega premio por premio -----------------------------------------------------------------

export type AccionPremio = 'acta' | 'recibi' | 'pasos' | 'coordinar' | 'propuesta' | 'cita' | 'verificar' | 'pedir' | 'respaldo' | null;

export interface FilaPremio {
  apoyo: string;
  chapa: { texto: string; tono: 'exito' | 'activa' | 'pendiente' | 'alerta'; icono: 'check' | 'poliza' | 'reloj' | 'alerta' | 'fecha' | 'documento' };
  accion: AccionPremio;
}

const horaCorta = (h: string) => h.replace(/^0/, '');

/** El premio de la rifa (con foto, papeles y datos) que corresponde al de la entrega. */
export const premioDeLaRifa = (rifa: Pick<Rifa, 'premios'>, p: Pick<PremioComboReclamo, 'id' | 'nombre'>): PremioRifa | undefined =>
  rifa.premios?.find((x) => x.id === p.id) ?? rifa.premios?.find((x) => x.nombre === p.nombre);

/** `responde`: quién cubre si el rifador no entrega («Clover» o «la aseguradora»). `pedidoEl`: ya se pidió que responda. */
export function filaDePremio(p: PremioComboReclamo, d: { responde: string; pedidoEl?: string | undefined; conRespaldo?: boolean; /** Para saber si ya es el día de la cita. */ hoy?: Date }): FilaPremio {
  const recibido = corto(p).startsWith('la ') ? 'Recibida' : 'Recibido';
  if (p.entregado) return { apoyo: p.recibidoEn ? `${recibido} el ${fecha(p.recibidoEn)}` : recibido, chapa: { texto: recibido, tono: 'exito', icono: 'check' }, accion: 'acta' };
  const vence = p.venceEntrega ? fecha(p.venceEntrega) : '';
  if (d.pedidoEl) return { apoyo: `Lo pediste el ${fecha(d.pedidoEl)}`, chapa: { texto: `Responde ${d.responde}`, tono: 'activa', icono: 'poliza' }, accion: d.conRespaldo ? 'respaldo' : null };
  if (p.pausada) return { apoyo: 'Clover está revisando un caso', chapa: { texto: 'En pausa', tono: 'pendiente', icono: 'reloj' }, accion: null };
  if (p.vencida || p.estadoCodigo === 'atrasado') return { apoyo: vence ? `Debía llegar el ${vence}` : 'Ya pasó la fecha', chapa: { texto: 'No ha llegado', tono: 'alerta', icono: 'alerta' }, accion: 'pedir' };
  switch (p.estadoCodigo) {
    case 'cita_acordada':
      return {
        apoyo: p.cita ? `${fecha(p.cita.fecha)} · ${franjaCorta(p.cita.franja)}${ciudadCorta(p.cita.lugar)}` : 'Con fecha acordada',
        chapa: { texto: 'Cita acordada', tono: 'activa', icono: 'fecha' },
        accion: p.cita && d.hoy && Date.parse(`${p.cita.fecha.slice(0, 10)}T00:00:00-05:00`) > d.hoy.getTime() ? 'cita' : 'recibi',
      };
    case 'en_escritura':
    case 'en_registro':
      return {
        apoyo: p.estadoCodigo === 'en_registro' ? 'Se está registrando a tu nombre' : p.citaNotaria ? `Firma en la notaría el ${fecha(p.citaNotaria.fecha)} · ${horaCorta(p.citaNotaria.hora)}` : 'Falta la cita en la notaría',
        chapa: { texto: p.estado ?? 'En escritura', tono: 'pendiente', icono: 'reloj' },
        accion: 'pasos',
      };
    case 'acta_en_revision':
      return { apoyo: 'El rifador ya registró la entrega', chapa: { texto: 'Confirma tú', tono: 'activa', icono: 'documento' }, accion: 'recibi' };
    case 'por_corregir':
      return { apoyo: 'El rifador está corrigiendo el acta', chapa: { texto: p.estado ?? 'Por corregir', tono: 'pendiente', icono: 'documento' }, accion: 'cita' };
    case 'espera_identidad':
      return { apoyo: p.venceReclamo ? `Reclámal${recibido === 'Recibida' ? 'a' : 'o'} antes del ${fecha(p.venceReclamo)}` : 'Falta verificar tu identidad', chapa: { texto: 'Por reclamar', tono: 'pendiente', icono: 'reloj' }, accion: 'verificar' };
    case 'prescrito':
      return { apoyo: 'Se venció el plazo para reclamarlo', chapa: { texto: 'Prescrito', tono: 'pendiente', icono: 'reloj' }, accion: null };
    default:
      if (p.propuesta === 'mia') return { apoyo: 'Te avisamos cuando responda el rifador', chapa: { texto: 'Fecha propuesta', tono: 'pendiente', icono: 'reloj' }, accion: 'propuesta' };
      if (p.propuesta === 'rifador') return { apoyo: 'El rifador te propuso una fecha', chapa: { texto: 'Responde tú', tono: 'activa', icono: 'fecha' }, accion: 'propuesta' };
      return { apoyo: vence ? `Lo recibes máximo el ${vence}` : 'Falta acordar la entrega', chapa: { texto: p.estado ?? 'Por coordinar', tono: 'pendiente', icono: 'reloj' }, accion: 'coordinar' };
  }
}

/** « en Medellín», solo si el lugar es una ciudad y no una dirección larga. */
function ciudadCorta(lugar?: string): string {
  const ciudad = lugar && (/\ben ([^:,]+):/.exec(lugar)?.[1] ?? (/^[\p{L} .]{3,30}$/u.test(lugar) ? lugar : undefined));
  return ciudad ? ` en ${ciudad}` : '';
}

/** «la moto, el carro y el apartamento». */
export function enumerar(nombres: string[]): string {
  return nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}` : (nombres[0] ?? '');
}

/** «el carro», «la nevera», «el iPhone»: el premio dentro de una frase. */
export function premioEnFrase(p: Pick<PremioComboReclamo, 'nombre'> & { premioCorto?: string }): string {
  if (p.premioCorto) return p.premioCorto;
  // «Combo: nevera, televisor y celular» → «el combo».
  const primera = (p.nombre.split(' ')[0] ?? p.nombre).replace(/[:,]$/, '');
  const palabra = /^[a-z][A-Z]/.test(primera) ? primera : primera.toLowerCase();
  return `${/a$|^moto$/i.test(primera) ? 'la' : 'el'} ${palabra}`;
}

/** El premio en corto: «el carro» aunque se llame «Renault Kwid 2027», si la rifa dice que es un vehículo. */
export function corto(p: Pick<PremioComboReclamo, 'nombre' | 'categoriaCodigo'>): string {
  const pista = `${p.nombre} ${p.categoriaCodigo ?? ''}`;
  if (/\bmotos?\b/i.test(pista)) return 'la moto';
  if (/\bcarros?\b/i.test(pista)) return 'el carro';
  return premioEnFrase(p);
}

/** Lo que se comprueba antes de decir «lo recibí». */
export function casillasDe(p: Pick<PremioComboReclamo, 'nombre' | 'categoriaCodigo'>, tipo?: PremioRifa['tipo']): string[] {
  const femenino = corto(p).startsWith('la ');
  const nuevo = femenino ? 'Está nueva y es la de la rifa.' : 'Está nuevo y es el de la rifa.';
  if (tipo === 'vivienda') return ['Me dieron las llaves.', 'La escritura quedó registrada a mi nombre.', 'Firmé el acta de entrega.'];
  if (tipo === 'vehiculo' || /moto|carro/.test(corto(p))) return [nuevo, 'Me dieron la tarjeta de propiedad y el SOAT.', 'Firmé el acta de entrega.'];
  return [nuevo, 'Me dieron la factura y la garantía.', 'Firmé el acta de entrega.'];
}

/** «El apartamento sigue pendiente.» */
export function loQueSigue(otros: Pick<PremioComboReclamo, 'nombre' | 'categoriaCodigo'>[]): string {
  if (otros.length === 0) return 'Con este ya los tienes todos.';
  const uno = otros.length === 1 ? otros[0] : undefined;
  if (uno) return `Solo confirmas este premio. ${corto(uno).replace(/^./, (l) => l.toUpperCase())} sigue pendiente.`;
  return `Solo confirmas este premio. Los otros ${otros.length} siguen pendientes.`;
}

/** Cita en la notaría como archivo de calendario (.ics), con aviso el día antes. */
export function citaIcs(c: { notaria: string; fecha: string; hora: string }, titulo: string, uid: string): string {
  const inicio = new Date(/T/.test(c.fecha) ? c.fecha : `${c.fecha}T${c.hora.padStart(5, '0')}:00-05:00`);
  const utc = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const limpio = (t: string) => t.replace(/([,;\\])/g, '\\$1');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Clover//Entrega//ES',
    'BEGIN:VEVENT',
    `UID:${uid}@goclover.app`,
    `DTSTAMP:${utc(new Date())}`,
    `DTSTART:${utc(inicio)}`,
    `DTEND:${utc(new Date(inicio.getTime() + 60 * 60 * 1000))}`,
    `SUMMARY:${limpio(titulo)}`,
    `LOCATION:${limpio(c.notaria)}`,
    'BEGIN:VALARM',
    'TRIGGER:-P1D',
    'ACTION:DISPLAY',
    `DESCRIPTION:${limpio(titulo)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

/** Primero lo que ya se recibió y después lo que llega antes. */
export function porFecha(premios: PremioComboReclamo[]): PremioComboReclamo[] {
  const cuando = (p: PremioComboReclamo) => Date.parse(p.recibidoEn ?? p.cita?.fecha ?? p.citaNotaria?.fecha ?? p.venceEntrega ?? '') || Infinity;
  return [...premios].sort((a, b) => Number(b.entregado) - Number(a.entregado) || cuando(a) - cuando(b) || a.orden - b.orden);
}

// ---- Código de entrega -------------------------------------------------------------------------

export type EstadoCodigo = 'sin-pedir' | 'pedido' | 'visible' | 'usado' | 'bloqueado';

export function estadoDelCodigo(c: Reclamo['codigoEntrega']): EstadoCodigo {
  if (!c) return 'sin-pedir';
  if (c.validadoEn) return 'usado';
  // Al pedir uno nuevo se levanta el bloqueo: si llegó un código, se muestra.
  if (c.codigo) return 'visible';
  if (c.bloqueado) return 'bloqueado';
  return c.generadoEn ? 'pedido' : 'sin-pedir';
}

// ---- Respaldo de entrega -----------------------------------------------------------------------

export const RESPALDO_NO_ES_SEGURO = 'No es un seguro ni una póliza. Es un compromiso de Clover S.A.S.';

const ESTADO: Record<RespaldoPublico['estado'], string> = { activo: 'Activo', en_uso: 'En uso', cerrado: 'Cerrado', anulado: 'Anulado' };
export const estadoRespaldo = (r: Pick<RespaldoPublico, 'estado'>) => ESTADO[r.estado];

/** Lo que se escribe a mano si el QR no se puede leer: «goclover.app/rc/00142». */
export const enlaceRespaldo = (r: Pick<RespaldoPublico, 'codigo' | 'enlace'>) => r.enlace ?? `goclover.app/rc/${r.codigo.replace(/^RC-/, '')}`;

/** «RC-00142», «rc 142», «RC00142». Los códigos de boleto empiezan por CLV. */
export const esCodigoRespaldo = (codigo: string) => /^\s*RC[-\s]?\d/i.test(codigo);

/** Saca el código de lo que trae un QR: «https://goclover.app/rc/00142» o «RC-00142». */
export function respaldoDeQr(texto: string): string | null {
  const m = texto.match(/\/rc\/(?:rc-)?(\d{1,8})\b/i) ?? texto.match(/\bRC-(\d{1,8})\b/i);
  return m?.[1] ? `RC-${m[1].padStart(5, '0')}` : null;
}

/** Lo que dice el verificador de un respaldo que existe. */
export function respuestaRespaldo(r: RespaldoPublico, consultado: Date): { titulo: string; texto: string } {
  switch (r.estado) {
    case 'activo':
      return { titulo: 'Es real y está activo', texto: `Consultado el ${fechaHora(consultado)}` };
    case 'en_uso':
      return { titulo: 'Clover está respondiendo', texto: `El rifador no entregó en ${r.diasEntrega} días` };
    case 'cerrado':
      return { titulo: 'Cerrado: premio entregado', texto: r.entregadoEn ? `Se entregó el ${fecha(r.entregadoEn)}` : r.cerradoEn ? `Se cerró el ${fecha(r.cerradoEn)}` : `Consultado el ${fechaHora(consultado)}` };
    default:
      return { titulo: 'Está anulado', texto: 'Este respaldo ya no cubre ninguna rifa' };
  }
}

export type MomentoCaso = 'pedir' | 'espera' | 'curso' | 'propuesta' | 'comprado' | 'acordado' | 'recibido' | 'cumplido' | 'cancelado';

export function momentoCaso(r: RespaldoPremio): MomentoCaso {
  const c = r.caso;
  if (!c) return r.puedePedir ? 'pedir' : 'espera';
  if (c.estado === 'entregado') return 'cumplido';
  if (c.estado === 'cancelado') return 'cancelado';
  if (c.estado === 'espera_ganador' && c.propuesta) return 'propuesta';
  if (c.estado === 'compra_aprobada') return c.recibidoEn ? 'recibido' : c.cita ? 'acordado' : 'comprado';
  return 'curso';
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** «5 de enero». */
export function diaYMes(iso: string): string {
  const p = partesColombia(iso);
  return `${p.dia} de ${MESES[p.mes - 1]}`;
}

/** «Entre 09:00 y 12:00» → «Entre las 9:00 y las 12:00». */
export const franjaConArticulo = (franja: string): string => franja.replace(/(?:las )?\b0?(\d{1,2}:\d{2})/g, 'las $1');

/** «Entre 09:00 y 12:00» → «9:00 a 12:00». */
export const franjaCorta = (franja: string): string =>
  franja.replace(/^entre (?:las )?(.+) y (?:las )?(.+)$/i, '$1 a $2').replace(/\b0(\d:\d{2})/g, '$1');

/** La ciudad con que termina una dirección («Calle 00 # 00-00, Medellín»), si la escribieron. */
export function ciudadDeDireccion(direccion: string): string | undefined {
  const ultima = direccion.split(',').at(-1)?.trim() ?? '';
  return direccion.includes(',') && /^[\p{L}][\p{L} .]*$/u.test(ultima) && !/^(apto|apartamento|casa|torre|piso|barrio|int)\b/i.test(ultima) ? ultima : undefined;
}

export interface PasoCaso {
  titulo: string;
  texto?: string;
  estado: 'hecho' | 'actual' | 'pendiente';
}

/** Los cuatro pasos. Sin detalle de la fuente se dice lo que sí se sabe: cuándo se pidió y cuándo llega. */
export function pasosDelCaso(c: CasoRespaldo): PasoCaso[] {
  const actual = c.pasos.findIndex((p) => !p.hecho);
  return c.pasos.map((p, i) => {
    const sabido = p.clave === 'pediste' ? fechaHora(c.pedidoEn) : p.clave === 'entrega' && c.recibidoEn ? `Lo confirmaste el ${fecha(c.recibidoEn)}` : p.clave === 'entrega' && c.cita ? [fecha(c.cita.fecha), c.cita.franja && franjaCorta(c.cita.franja)].filter(Boolean).join(' · ') : undefined;
    const texto = p.detalle ?? (p.hecho && p.en ? fechaHora(p.en) : sabido);
    return { titulo: p.texto, estado: p.hecho ? 'hecho' : i === actual ? 'actual' : 'pendiente', ...(texto ? { texto } : {}) };
  });
}

/** Qué se revisó de los premios de un combo: «Revisamos la factura del carro y de la moto, y el certificado y el avalúo del apartamento.» */
export function papelesDelCombo(premios: PremioRifa[]): string {
  const juntos = (n: string[]) => (n.length < 2 ? (n[0] ?? '') : `${n.slice(0, -1).join(', ')} y ${n[n.length - 1]}`);
  const vivienda = premios.find((p) => p.tipo === 'vivienda');
  const vehiculos = premios.filter((p) => p.tipo === 'vehiculo').map((p) => (palabraPremio(p) === 'Moto' ? 'de la moto' : 'del carro'));
  if (!vivienda && vehiculos.length === 0) return 'Revisamos la factura y el serial de cada uno. Son nuevos y están a nombre del rifador.';
  const partes = [
    ...(vehiculos.length ? [`la factura ${juntos(vehiculos)}`] : []),
    ...(premios.some((p) => !p.tipo || p.tipo === 'articulo') ? ['la de los demás'] : []),
    ...(vivienda ? [`el certificado y el avalúo ${/^casa/i.test(vivienda.nombre) ? 'de la casa' : 'del apartamento'}`] : []),
  ];
  return `Revisamos ${partes.length === 2 ? partes.join(', y ') : juntos(partes)}.`;
}

/** Dirección que ya se dio para la entrega: «En Medellín: Calle 00 # 00-00» → «Calle 00 # 00-00, Medellín». */
export function direccionDeEntrega(lugar: string | undefined): string {
  const [antes, calle] = (lugar ?? '').split(/: (.+)/);
  if (!calle) return '';
  const ciudad = /\ben (.+)$/.exec(antes ?? '')?.[1];
  return ciudad && !calle.includes(ciudad) ? `${calle}, ${ciudad}` : calle;
}

/** Quién falta por hacer algo cuando el respaldo todavía no se puede pedir, y a dónde ir. */
export function porQueNoRespaldo(r: Pick<RespaldoPremio, 'porQueNo'>, premio: string): { titulo: string; texto: string; accion: string; destino: 'entrega' | 'identidad' | 'reclamo' } {
  const texto = r.porQueNo?.texto;
  switch (r.porQueNo?.codigo) {
    case 'PLAZO_VIGENTE':
      return { titulo: 'El rifador está a tiempo', texto: texto ?? `Todavía puede entregarte ${premio}.`, accion: 'Ver la entrega', destino: 'entrega' };
    case 'FALTA_VERIFICAR':
      return { titulo: 'Primero verifica tu identidad', texto: texto ?? 'Desde ahí corre el plazo del rifador.', accion: 'Verificar mi identidad', destino: 'identidad' };
    case 'ENTREGA_CERRADA':
      return { titulo: 'Esta entrega ya se cerró', texto: texto ?? 'Si algo salió mal, abre un reclamo.', accion: 'Abrir un reclamo', destino: 'reclamo' };
    case 'ENTREGA_PAUSADA':
      return { titulo: 'La entrega está en pausa', texto: texto ?? 'Clover está revisando un caso.', accion: 'Ver la entrega', destino: 'entrega' };
    default:
      return { titulo: 'Te ayudamos por otro camino', texto: texto ?? 'Esta rifa no tiene el respaldo de Clover. Abre un reclamo y te ayudamos.', accion: 'Abrir un reclamo', destino: 'reclamo' };
  }
}

/** Cómo va la escritura de una vivienda, en una frase. */
export function tituloEscritura(v: NonNullable<Reclamo['vivienda']>): 'Ya es tuyo' | 'Faltan las llaves' | 'Falta el registro' | 'Falta la escritura' {
  const hecho = (codigo: string) => v.pasos.find((x) => x.codigo === codigo)?.estado === 'hecho';
  if (v.pasos.every((x) => x.estado === 'hecho')) return 'Ya es tuyo';
  return hecho('registro') ? 'Faltan las llaves' : hecho('escritura') ? 'Falta el registro' : 'Falta la escritura';
}

// ---- El sorteo ---------------------------------------------------------------------------------

const TITULOS_PASO = ['Se cierra la lista de boletos', 'Se pide el número al azar', 'Llega el número', 'Las últimas cifras dan el ganador'] as const;
const ESPERA_PASO = ['', '', 'Segundos después', 'Al instante'] as const;

/** Los pasos del sorteo con las palabras de siempre; el estado y las horas salen de la fuente. */
export function pasosDelSorteo(s: Pick<SorteoRifa, 'tipo' | 'pasos' | 'momento'> & Partial<Pick<SorteoRifa, 'listaSellada'>>, ahora: Date): { titulo: string; texto: string; estado: 'hecho' | 'actual' | 'pendiente' }[] {
  const cuatro = s.tipo === 'numero_aleatorio' && s.pasos.length === TITULOS_PASO.length;
  const vendidos = s.listaSellada?.vendidos;
  return s.pasos.map((p, i) => {
    // Un cierre que todavía no llega no puede salir como hecho.
    const falta = p.estado === 'hecho' && p.en !== undefined && s.momento === 'antes' && Date.parse(p.en) > ahora.getTime();
    const estado = falta ? 'pendiente' : p.estado === 'en_curso' ? 'actual' : p.estado;
    if (!cuatro) return { titulo: p.titulo, texto: [p.en ? fechaHora(p.en) : '', p.detalle].filter(Boolean).join(' · '), estado };
    const cuando = !p.en ? '' : i === 0 ? fechaHora(p.en) : estado === 'hecho' ? horaConSegundos(p.en) : hora(p.en);
    const detalle = i === 0 && estado === 'hecho' && vendidos ? `${miles(vendidos)} boletos` : i === 3 && estado !== 'pendiente' ? (p.detalle ?? '') : '';
    return { titulo: TITULOS_PASO[i] ?? p.titulo, texto: [cuando, detalle].filter(Boolean).join(' · ') || (ESPERA_PASO[i] ?? ''), estado };
  });
}

/** ¿Ya tiene todo lo que ganó? Un combo se cierra cuando llegó el último premio. */
export const premioRecibido = (r: Pick<Reclamo, 'combo' | 'entrega'> | null | undefined): boolean =>
  r?.combo ? r.combo.entregados >= r.combo.total : (r?.entrega?.recibido ?? false);

/** En qué va lo que ganó: lo ya entregado no se vuelve a «reclamar». Un combo ya reclamado sigue premio por premio. */
export type AvancePremio = 'por_reclamar' | 'en_camino' | 'entregado';
export const avancePremio = (r: Pick<Reclamo, 'combo' | 'entrega' | 'pasos'> | null | undefined): AvancePremio => {
  if (!r) return 'por_reclamar';
  if (premioRecibido(r) || (!r.combo && r.entrega?.actaFirmada)) return 'entregado';
  return r.combo && r.pasos.identidad === 'hecho' ? 'en_camino' : 'por_reclamar';
};

/** El último paso de la línea de tiempo: «Entrega del premio» o, en un combo, «Entrega de los premios». */
export const yaSeEntrego = (linea: readonly { titulo: string; hecho: boolean }[]): boolean => linea.some((e) => /^Entrega de/.test(e.titulo) && e.hecho);

/** Cómo va la entrega de lo que ganó, en una frase: lo mismo que dice su premio paso por paso. */
export function textoEntrega(r: Pick<Reclamo, 'combo' | 'entrega' | 'pasos' | 'plazo' | 'rechazo' | 'variante'>, rifador: string): string {
  const { identidad, entrega } = r.pasos;
  const e = r.entrega;
  if (r.combo ? premioRecibido(r) : e?.recibido) return r.combo ? `Recibiste los ${r.combo.total} premios.` : 'Recibiste tu premio.';
  if (avancePremio(r) === 'entregado') return 'Ya te lo entregaron. Falta tu declaración para cerrar.';
  if (r.variante === 'vencido') return `El plazo para reclamar terminó el ${fecha(r.plazo)}.`;
  if (identidad === 'en_revision') return 'Recibimos tus fotos. Te avisamos en menos de 24 horas.';
  if (identidad === 'rechazado') return r.rechazo?.motivo ?? 'No pudimos confirmar que eres tú con esas fotos.';
  if (identidad !== 'hecho') return `Reclama ${r.combo ? 'tus premios' : 'tu premio'} antes del ${fecha(r.plazo)}.`;
  if (r.combo) return `Has recibido ${r.combo.entregados} de ${r.combo.total} premios.`;
  const franja = e ? e.franja.charAt(0).toLowerCase() + e.franja.slice(1) : '';
  if (entrega === 'hecho' && e) return `Entrega el ${fecha(e.fecha)}, ${franja}.`;
  const conPunto = (s: string) => (s.endsWith('.') ? s : `${s}.`);
  if (entrega === 'en_revision') return `Te avisamos cuando ${rifador} responda.`;
  return e && !e.acordada ? `${rifador} propuso entregarte tu premio el ${fecha(e.fecha)}, ${franja}.` : conPunto(`Acuerda fecha, hora y lugar con ${rifador}`);
}
